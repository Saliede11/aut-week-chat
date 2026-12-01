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
  if (d.banned) throw new ChatError('banned', 403);
  if (d.qday !== dayKey(now)) { d.qday = dayKey(now); d.qused = 0; db.run('UPDATE devices SET qday = ?, qused = 0 WHERE id = ?', d.qday, d.id); }
  if (now - d.last_seen > 60000) { db.run('UPDATE devices SET last_seen = ? WHERE id = ?', now, d.id); d.last_seen = now; }
  return d;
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
  db.run('DELETE FROM messages WHERE ts <= ?', now - LIMITS.ttlMs);
  db.run('DELETE FROM reports WHERE msg NOT IN (SELECT id FROM messages)');
  db.run('UPDATE devices SET nick = NULL, nick_lc = NULL WHERE nick IS NOT NULL AND last_seen < ?', now - 30 * 24 * 3600 * 1000);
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
