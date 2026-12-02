// Chat rules. Pure logic: no network, no Cloudflare objects. `db` is { all(sql, ...p) -> rows[], run(sql, ...p) }.
// Everything here is synchronous, so inside a Durable Object each call runs to the end without interruption.

export const LIMITS = {
  dailyChars: 100,        // characters each device may write per (Tehran) day
  maxText: 100,           // one message
  minGapMs: 2000,         // between two messages of one device
  ttlMs: 24 * 3600 * 1000, // a message disappears 24 h after it was written
  hideAfterReports: 3,    // distinct reports that hide a message
  nickMin: 2, nickMax: 20,
  maxFetch: 200,
  registerPerIpDay: 40,
  tgMaxAgeSec: 24 * 3600, // how old a Telegram launch signature may be
  relayTtlMs: 30 * 60 * 1000, relayMax: 1400000, relayMaxRows: 300, relayGapMs: 3000, relayPutPerIpDay: 200,
};

const TEHRAN_MS = 3.5 * 3600 * 1000; // Iran has no daylight saving time since 2022
export const dayKey = (now) => new Date(now + TEHRAN_MS).toISOString().slice(0, 10);
const nextDayStart = (now) => { const d = new Date(now + TEHRAN_MS); d.setUTCHours(24, 0, 0, 0); return d.getTime() - TEHRAN_MS; };

export class ChatError extends Error {
  constructor(code, status = 400, extra = {}) { super(code); this.code = code; this.status = status; this.extra = extra; }
}

export function migrate(db) {
  db.run(`CREATE TABLE IF NOT EXISTS devices(
    id TEXT PRIMARY KEY, tok TEXT UNIQUE NOT NULL, platform TEXT, os TEXT, app TEXT,
    first_seen INTEGER, last_seen INTEGER, nick TEXT, nick_lc TEXT UNIQUE,
    banned INTEGER DEFAULT 0, qday TEXT, qused INTEGER DEFAULT 0, last_msg INTEGER DEFAULT 0)`);
  db.run(`CREATE TABLE IF NOT EXISTS messages(
    id INTEGER PRIMARY KEY AUTOINCREMENT, dev TEXT NOT NULL, nick TEXT NOT NULL, text TEXT NOT NULL,
    ts INTEGER NOT NULL, reports INTEGER DEFAULT 0)`);
  db.run(`CREATE TABLE IF NOT EXISTS reports(msg INTEGER, dev TEXT, PRIMARY KEY(msg, dev))`);
  db.run(`CREATE TABLE IF NOT EXISTS ipday(day TEXT, h TEXT, n INTEGER, PRIMARY KEY(day, h))`);
  // encrypted hand-over box between the browser tab and the Telegram Mini App (the server never has the key)
  db.run('CREATE TABLE IF NOT EXISTS relay(h TEXT PRIMARY KEY, b TEXT NOT NULL, ts INTEGER NOT NULL)');
  // Telegram accounts: tg = one-way hash of the Telegram user id (the id itself is never stored)
  try { db.run('ALTER TABLE devices ADD COLUMN tg TEXT'); } catch (e) { /* column already there */ }
  db.run('CREATE UNIQUE INDEX IF NOT EXISTS devices_tg ON devices(tg)');
}

// ---- helpers
const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
export const randomHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
export async function sha256(s) { return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))); }

const clip = (v, n) => String(v == null ? '' : v).replace(/[^\w.\- ()/+]/g, '').slice(0, n);
const CTRL = /[\u0000-\u001f\u007f‎‏‪-‮⁦-⁩]/g;
export function cleanText(t) { return String(t == null ? '' : t).replace(CTRL, ' ').replace(/\s+/g, ' ').trim(); }
const LINK = /https?:|www\.|\w\.(com|ir|net|org|me|io|ac)\b|t\.me|@\w{3,}/i;
const NICK_OK = /^[\p{L}\p{N}\p{M}_ \u200c]+$/u;
const RESERVED = /^(admin|administrator|system|moderator|مدیر|ادمین|سیستم|پشتیبان|support)$/i;

export function validNick(raw) {
  const n = cleanText(raw);
  const len = [...n].length;
  if (len < LIMITS.nickMin || len > LIMITS.nickMax || !NICK_OK.test(n) || /^\d+$/.test(n)) throw new ChatError('bad_nick');
  if (RESERVED.test(n)) throw new ChatError('reserved_nick');
  return n;
}

// ---- devices
// ipHash is a hash that changes every day (made by the caller); the table is cleared the next day.
export async function register(db, now, info, ipHash) {
  const day = dayKey(now);
  db.run('DELETE FROM ipday WHERE day <> ?', day);
  if (ipHash) {
    const row = db.all('SELECT n FROM ipday WHERE day = ? AND h = ?', day, ipHash)[0];
    if (row && row.n >= LIMITS.registerPerIpDay) throw new ChatError('too_many_registrations', 429);
    if (row) db.run('UPDATE ipday SET n = n + 1 WHERE day = ? AND h = ?', day, ipHash);
    else db.run('INSERT INTO ipday(day, h, n) VALUES(?, ?, 1)', day, ipHash);
  }
  const token = randomHex(32), id = randomHex(8);
  db.run('INSERT INTO devices(id, tok, platform, os, app, first_seen, last_seen, qday, qused) VALUES(?,?,?,?,?,?,?,?,0)',
    id, await sha256(token), clip(info.platform, 16), clip(info.os, 24), clip(info.app, 16), now, now, day);
  return { token, id };
}

export async function auth(db, now, token) {
  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) throw new ChatError('unauthorized', 401);
  const d = db.all('SELECT * FROM devices WHERE tok = ?', await sha256(token))[0];
  if (!d) throw new ChatError('unauthorized', 401);
  return touch(db, now, d);
}

function touch(db, now, d) {
  if (d.banned) throw new ChatError('banned', 403);
  if (d.qday !== dayKey(now)) { d.qday = dayKey(now); d.qused = 0; db.run('UPDATE devices SET qday = ?, qused = 0 WHERE id = ?', d.qday, d.id); }
  if (now - d.last_seen > 60000) { db.run('UPDATE devices SET last_seen = ? WHERE id = ?', now, d.id); d.last_seen = now; }
  return d;
}

// ---- Telegram sign-in. The Mini App hands us `initData`; Telegram signs it with a key made from the bot token.
const enc = (s) => new TextEncoder().encode(s);
async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', typeof key === 'string' ? enc(key) : key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, typeof data === 'string' ? enc(data) : data));
}
function sameText(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }

export async function verifyInitData(initData, botToken, now) {
  if (!botToken) throw new ChatError('tg_not_configured', 503);
  if (typeof initData !== 'string' || initData.length < 20 || initData.length > 4096) throw new ChatError('bad_tg', 401);
  let params;
  try { params = new URLSearchParams(initData); } catch (e) { throw new ChatError('bad_tg', 401); }
  const given = params.get('hash');
  if (!given || !/^[0-9a-f]{64}$/.test(given)) throw new ChatError('bad_tg', 401);
  const rows = [];
  params.forEach((v, k) => { if (k !== 'hash') rows.push(k + '=' + v); });
  rows.sort();
  const secret = await hmac('WebAppData', botToken);
  const calc = hex(await hmac(secret, rows.join('\n')));
  if (!sameText(calc, given)) throw new ChatError('bad_tg', 401);
  const at = Number(params.get('auth_date'));
  if (!Number.isFinite(at) || now / 1000 - at > LIMITS.tgMaxAgeSec || at - now / 1000 > 300) throw new ChatError('tg_expired', 401);
  let u; try { u = JSON.parse(params.get('user') || ''); } catch (e) { u = null; }
  if (!u || !Number.isSafeInteger(u.id) || u.is_bot) throw new ChatError('bad_tg', 401);
  return { tg: hex(await hmac('aw-tg|' + botToken, String(u.id))).slice(0, 32) };
}

export async function tgAuth(db, now, initData, env, info = {}) {
  const { tg } = await verifyInitData(initData, env.BOT_TOKEN, now);
  let d = db.all('SELECT * FROM devices WHERE tg = ?', tg)[0];
  const day = dayKey(now);
  if (!d) {
    db.run('INSERT INTO devices(id, tok, tg, platform, os, app, first_seen, last_seen, qday, qused) VALUES(?,?,?,?,?,?,?,?,?,0)',
      randomHex(8), randomHex(32), tg, clip(info.platform, 16), clip(info.os, 24), clip(info.app, 16), now, now, day);
    d = db.all('SELECT * FROM devices WHERE tg = ?', tg)[0];
  } else {
    const p = info.platform ? clip(info.platform, 16) : d.platform, o = info.os ? clip(info.os, 24) : d.os, a = info.app ? clip(info.app, 16) : d.app;
    if (p !== d.platform || o !== d.os || a !== d.app) { db.run('UPDATE devices SET platform = ?, os = ?, app = ? WHERE id = ?', p, o, a, d.id); d.platform = p; d.os = o; d.app = a; }
  }
  return touch(db, now, d);
}

export const me = (d, now) => ({ nick: d.nick || '', remaining: Math.max(0, LIMITS.dailyChars - d.qused), limit: LIMITS.dailyChars, resetAt: nextDayStart(now) });

export function setNick(db, d, raw) {
  const nick = validNick(raw), lc = nick.toLowerCase();
  const clash = db.all('SELECT id FROM devices WHERE nick_lc = ? AND id <> ?', lc, d.id)[0];
  if (clash) throw new ChatError('nick_taken', 409);
  db.run('UPDATE devices SET nick = ?, nick_lc = ? WHERE id = ?', nick, lc, d.id);
  d.nick = nick;
  return nick;
}

// ---- messages
export function postMessage(db, now, d, rawText) {
  if (!d.nick) throw new ChatError('need_nick', 409);
  const text = cleanText(rawText), len = [...text].length;
  if (!len) throw new ChatError('empty');
  if (len > LIMITS.maxText) throw new ChatError('too_long');
  if (LINK.test(text)) throw new ChatError('no_links');
  if (now - d.last_msg < LIMITS.minGapMs) throw new ChatError('slow_down', 429);
  const left = LIMITS.dailyChars - d.qused;
  if (len > left) throw new ChatError('quota', 429, { remaining: Math.max(0, left), resetAt: nextDayStart(now) });
  db.run('UPDATE devices SET qused = qused + ?, last_msg = ? WHERE id = ?', len, now, d.id);
  d.qused += len; d.last_msg = now;
  const id = db.all('INSERT INTO messages(dev, nick, text, ts) VALUES(?,?,?,?) RETURNING id', d.id, d.nick, text, now)[0].id;
  return { id, nick: d.nick, text, ts: now };
}

export function listMessages(db, now, since) {
  return db.all(
    'SELECT id, nick, text, ts FROM messages WHERE id > ? AND ts > ? AND reports < ? ORDER BY id LIMIT ?',
    Math.max(0, Number(since) || 0), now - LIMITS.ttlMs, LIMITS.hideAfterReports, LIMITS.maxFetch);
}

export function report(db, d, msgId) {
  const m = db.all('SELECT id, dev FROM messages WHERE id = ?', Number(msgId))[0];
  if (!m) throw new ChatError('not_found', 404);
  if (m.dev === d.id) throw new ChatError('own_message');
  const had = db.all('SELECT 1 AS x FROM reports WHERE msg = ? AND dev = ?', m.id, d.id)[0];
  if (!had) { db.run('INSERT INTO reports(msg, dev) VALUES(?, ?)', m.id, d.id); db.run('UPDATE messages SET reports = reports + 1 WHERE id = ?', m.id); }
  return db.all('SELECT reports FROM messages WHERE id = ?', m.id)[0].reports >= LIMITS.hideAfterReports;
}

// Delete what is older than 24 h (messages) and report rows of deleted messages; free nicknames of devices unseen for 30 days.
export function purge(db, now) {
  db.run('DELETE FROM relay WHERE ts <= ?', now - LIMITS.relayTtlMs);
  db.run('DELETE FROM messages WHERE ts <= ?', now - LIMITS.ttlMs);
  db.run('DELETE FROM reports WHERE msg NOT IN (SELECT id FROM messages)');
  db.run('UPDATE devices SET nick = NULL, nick_lc = NULL WHERE nick IS NOT NULL AND last_seen < ?', now - 30 * 24 * 3600 * 1000);
}

// ---- relay: a short-lived box. The Mini App makes a secret pairing id and a key; the browser tab puts an encrypted
// package into the box under the pairing id; the Mini App takes it out and decrypts it. The key never reaches this server.
export async function relayPut(db, now, pair, blob, ipHash) {
  if (typeof pair !== 'string' || !/^[0-9a-f]{32}$/.test(pair)) throw new ChatError('bad_pair');
  if (typeof blob !== 'string' || !blob.length || blob.length > LIMITS.relayMax || !/^[A-Za-z0-9_-]+$/.test(blob)) throw new ChatError('bad_blob');
  db.run('DELETE FROM relay WHERE ts <= ?', now - LIMITS.relayTtlMs);
  const h = await sha256(pair);
  const old = db.all('SELECT ts FROM relay WHERE h = ?', h)[0];
  if (old && now - old.ts < LIMITS.relayGapMs) throw new ChatError('slow_down', 429);
  if (!old && db.all('SELECT COUNT(*) AS n FROM relay')[0].n >= LIMITS.relayMaxRows) throw new ChatError('busy', 503);
  if (ipHash) {
    const day = dayKey(now), key = 'p' + ipHash;
    db.run('DELETE FROM ipday WHERE day <> ?', day);
    const row = db.all('SELECT n FROM ipday WHERE day = ? AND h = ?', day, key)[0];
    if (row && row.n >= LIMITS.relayPutPerIpDay) throw new ChatError('too_many_requests', 429);
    if (row) db.run('UPDATE ipday SET n = n + 1 WHERE day = ? AND h = ?', day, key); else db.run('INSERT INTO ipday(day, h, n) VALUES(?, ?, 1)', day, key);
  }
  db.run('INSERT OR REPLACE INTO relay(h, b, ts) VALUES(?, ?, ?)', h, blob, now);
}
export async function relayGet(db, now, pair) {
  if (typeof pair !== 'string' || !/^[0-9a-f]{32}$/.test(pair)) throw new ChatError('bad_pair');
  db.run('DELETE FROM relay WHERE ts <= ?', now - LIMITS.relayTtlMs);
  const r = db.all('SELECT b, ts FROM relay WHERE h = ?', await sha256(pair))[0];
  if (!r) throw new ChatError('empty_box', 404);
  return r;
}
export async function relayDel(db, pair) {
  if (typeof pair !== 'string' || !/^[0-9a-f]{32}$/.test(pair)) throw new ChatError('bad_pair');
  db.run('DELETE FROM relay WHERE h = ?', await sha256(pair));
}

// The member asks to erase this device from the server: the device row, its messages and its reports.
export function forget(db, d) {
  db.run('DELETE FROM reports WHERE dev = ? OR msg IN (SELECT id FROM messages WHERE dev = ?)', d.id, d.id);
  db.run('DELETE FROM messages WHERE dev = ?', d.id);
  db.run('DELETE FROM devices WHERE id = ?', d.id);
}

// ---- creator tools (no message text, no nickname is ever returned here)
export function stats(db, now) {
  const by = (col) => db.all(`SELECT ${col} AS k, COUNT(*) AS n FROM devices GROUP BY ${col} ORDER BY n DESC`);
  const one = (sql, ...p) => db.all(sql, ...p)[0].n;
  return {
    devices: one('SELECT COUNT(*) AS n FROM devices'),
    activeToday: one('SELECT COUNT(*) AS n FROM devices WHERE last_seen >= ?', now - 24 * 3600 * 1000),
    active7d: one('SELECT COUNT(*) AS n FROM devices WHERE last_seen >= ?', now - 7 * 24 * 3600 * 1000),
    banned: one('SELECT COUNT(*) AS n FROM devices WHERE banned = 1'),
    withNick: one('SELECT COUNT(*) AS n FROM devices WHERE nick IS NOT NULL'),
    messagesNow: one('SELECT COUNT(*) AS n FROM messages'),
    byPlatform: by('platform'), byOs: by('os'), byApp: by('app'),
  };
}
export function deviceList(db) {
  return db.all('SELECT id, platform, os, app, first_seen AS firstSeen, last_seen AS lastSeen, banned FROM devices ORDER BY last_seen DESC LIMIT 1000');
}
export function ban(db, { deviceId, messageId }, value = 1) {
  let id = deviceId;
  if (!id && messageId != null) { const m = db.all('SELECT dev FROM messages WHERE id = ?', Number(messageId))[0]; id = m && m.dev; }
  if (!id) throw new ChatError('not_found', 404);
  db.run('UPDATE devices SET banned = ? WHERE id = ?', value ? 1 : 0, id);
  if (value) db.run('DELETE FROM messages WHERE dev = ?', id);
  return id;
}
export function removeMessage(db, id) { db.run('DELETE FROM messages WHERE id = ?', Number(id)); }
