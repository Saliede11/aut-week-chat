// Chat rules. Pure logic: no network, no Cloudflare objects. `db` is { all(sql, ...p) -> rows[], run(sql, ...p) }.
// Everything here is synchronous, so inside a Durable Object each call runs to the end without interruption.

export const LIMITS = {
  dailyChars: 100,        // characters each account may write per (Tehran) day
  maxText: 100,           // one message
  minGapMs: 2000,         // between two messages of one account
  ttlMs: 24 * 3600 * 1000, // a message disappears 24 h after it was written
  hideAfterReports: 3,    // distinct reports that hide a message
  nickMin: 2, nickMax: 20,
  maxFetch: 200,
  registerPerIpDay: 40,
  tgMaxAgeSec: 24 * 3600, // how old a Telegram launch signature may be
  linkTtlMs: 10 * 60 * 1000, // 10 minutes for cross-device link code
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
    ts INTEGER NOT NULL, reports INTEGER DEFAULT 0, likes INTEGER DEFAULT 0, is_admin INTEGER DEFAULT 0)`);
  db.run(`CREATE TABLE IF NOT EXISTS reports(msg INTEGER, dev TEXT, PRIMARY KEY(msg, dev))`);
  db.run(`CREATE TABLE IF NOT EXISTS likes(msg INTEGER, dev TEXT, PRIMARY KEY(msg, dev))`);
  db.run(`CREATE TABLE IF NOT EXISTS sessions(tok TEXT PRIMARY KEY, dev TEXT NOT NULL, ts INTEGER NOT NULL)`);
  db.run(`CREATE TABLE IF NOT EXISTS links(code TEXT PRIMARY KEY, dev TEXT NOT NULL, ts INTEGER NOT NULL)`);
  db.run(`CREATE TABLE IF NOT EXISTS ipday(day TEXT, h TEXT, n INTEGER, PRIMARY KEY(day, h))`);
  // encrypted hand-over box between the browser tab and the Telegram Mini App (the server never has the key)
  db.run('CREATE TABLE IF NOT EXISTS relay(h TEXT PRIMARY KEY, b TEXT NOT NULL, ts INTEGER NOT NULL)');
  // Telegram accounts: tg = one-way hash of the Telegram user id (the id itself is never stored)
  try { db.run('ALTER TABLE devices ADD COLUMN tg TEXT'); } catch (e) { /* column already there */ }
  try { db.run('ALTER TABLE messages ADD COLUMN likes INTEGER DEFAULT 0'); } catch (e) { /* already there */ }
  try { db.run('ALTER TABLE messages ADD COLUMN is_admin INTEGER DEFAULT 0'); } catch (e) { /* already there */ }
  db.run('CREATE UNIQUE INDEX IF NOT EXISTS devices_tg ON devices(tg)');
  db.run('CREATE TABLE IF NOT EXISTS config(k TEXT PRIMARY KEY, v TEXT NOT NULL, ts INTEGER NOT NULL)');
  db.run('CREATE TABLE IF NOT EXISTS bot_subs(chat_id TEXT PRIMARY KEY, active INTEGER DEFAULT 1, updated_at INTEGER NOT NULL)');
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
const RESERVED = /^(admin|administrator|system|moderator|مدیر|ادمین|مدیریت|سیستم|پشتیبان|support)$/i;

export function validNick(raw) {
  const n = cleanText(raw);
  const len = [...n].length;
  if (len < LIMITS.nickMin || len > LIMITS.nickMax || !NICK_OK.test(n) || /^\d+$/.test(n)) throw new ChatError('bad_nick');
  if (RESERVED.test(n)) throw new ChatError('reserved_nick');
  return n;
}

// ---- devices & sessions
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
  const h = await sha256(token);
  let d = db.all('SELECT * FROM devices WHERE tok = ?', h)[0];
  if (!d) d = db.all('SELECT d.* FROM sessions s JOIN devices d ON d.id = s.dev WHERE s.tok = ?', h)[0];
  if (!d) throw new ChatError('unauthorized', 401);
  return touch(db, now, d);
}

function touch(db, now, d) {
  if (d.banned) throw new ChatError('banned', 403);
  if (d.qday !== dayKey(now)) { d.qday = dayKey(now); d.qused = 0; db.run('UPDATE devices SET qday = ?, qused = 0 WHERE id = ?', d.qday, d.id); }
  if (now - d.last_seen > 60000) { db.run('UPDATE devices SET last_seen = ? WHERE id = ?', now, d.id); d.last_seen = now; }
  return d;
}

// ---- Cross-device link code (links a standalone browser or secondary device to the exact same account & nickname)
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export async function createLinkCode(db, now, d) {
  db.run('DELETE FROM links WHERE ts <= ? OR dev = ?', now - LIMITS.linkTtlMs, d.id);
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  let code = '';
  for (let i = 0; i < 6; i++) code += CODE_CHARS[bytes[i] % CODE_CHARS.length];
  db.run('INSERT INTO links(code, dev, ts) VALUES(?, ?, ?)', await sha256(code), d.id, now);
  return { code, expiresInMs: LIMITS.linkTtlMs };
}

export async function redeemLinkCode(db, now, rawCode) {
  const code = String(rawCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) throw new ChatError('bad_code', 400);
  db.run('DELETE FROM links WHERE ts <= ?', now - LIMITS.linkTtlMs);
  const h = await sha256(code);
  const row = db.all('SELECT dev FROM links WHERE code = ?', h)[0];
  if (!row) throw new ChatError('bad_code', 404);
  db.run('DELETE FROM links WHERE code = ?', h);
  const d = db.all('SELECT * FROM devices WHERE id = ?', row.dev)[0];
  if (!d) throw new ChatError('not_found', 404);
  if (d.banned) throw new ChatError('banned', 403);
  const token = randomHex(32);
  db.run('INSERT INTO sessions(tok, dev, ts) VALUES(?, ?, ?)', await sha256(token), d.id, now);
  return { token, me: me(touch(db, now, d), now) };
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

export const me = (d, now) => ({
  nick: d.nick || '',
  nickLocked: !!d.nick,
  remaining: Math.max(0, LIMITS.dailyChars - d.qused),
  limit: LIMITS.dailyChars,
  resetAt: nextDayStart(now),
});

// One account can set only ONE nickname (shared across all devices of that account).
export function setNick(db, d, raw) {
  if (d.nick) throw new ChatError('nick_locked', 409);
  const nick = validNick(raw), lc = nick.toLowerCase();
  const clash = db.all('SELECT id FROM devices WHERE nick_lc = ? AND id <> ?', lc, d.id)[0];
  if (clash) throw new ChatError('nick_taken', 409);
  db.run('UPDATE devices SET nick = ?, nick_lc = ? WHERE id = ?', nick, lc, d.id);
  d.nick = nick;
  return nick;
}

// ---- messages & likes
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
  const id = db.all('INSERT INTO messages(dev, nick, text, ts, likes, is_admin) VALUES(?,?,?,?,0,0) RETURNING id', d.id, d.nick, text, now)[0].id;
  return { id, nick: d.nick, text, ts: now, likes: 0, liked: false, isAdmin: false };
}

export function listMessages(db, now, since, devId = null) {
  const rows = db.all(
    'SELECT id, nick, text, ts, COALESCE(likes, 0) AS likes, COALESCE(is_admin, 0) AS isAdmin FROM messages WHERE id > ? AND ts > ? AND reports < ? ORDER BY id LIMIT ?',
    Math.max(0, Number(since) || 0), now - LIMITS.ttlMs, LIMITS.hideAfterReports, LIMITS.maxFetch);
  let likedSet = null;
  if (devId) {
    likedSet = new Set(db.all('SELECT msg FROM likes WHERE dev = ?', devId).map((r) => r.msg));
  }
  return rows.map((r) => ({
    id: r.id,
    nick: r.nick,
    text: r.text,
    ts: r.ts,
    likes: Number(r.likes) || 0,
    liked: likedSet ? likedSet.has(r.id) : false,
    isAdmin: !!r.isAdmin,
  }));
}

export function toggleLike(db, d, msgId) {
  const m = db.all('SELECT id FROM messages WHERE id = ?', Number(msgId))[0];
  if (!m) throw new ChatError('not_found', 404);
  const had = db.all('SELECT 1 AS x FROM likes WHERE msg = ? AND dev = ?', m.id, d.id)[0];
  if (had) db.run('DELETE FROM likes WHERE msg = ? AND dev = ?', m.id, d.id);
  else db.run('INSERT INTO likes(msg, dev) VALUES(?, ?)', m.id, d.id);
  const count = db.all('SELECT COUNT(*) AS n FROM likes WHERE msg = ?', m.id)[0].n;
  db.run('UPDATE messages SET likes = ? WHERE id = ?', count, m.id);
  return { id: m.id, likes: count, liked: !had };
}

export function report(db, d, msgId) {
  const m = db.all('SELECT id, dev, COALESCE(is_admin, 0) AS isAdmin FROM messages WHERE id = ?', Number(msgId))[0];
  if (!m) throw new ChatError('not_found', 404);
  if (m.isAdmin || m.dev === 'admin') throw new ChatError('cannot_report');
  if (m.dev === d.id) throw new ChatError('own_message');
  const had = db.all('SELECT 1 AS x FROM reports WHERE msg = ? AND dev = ?', m.id, d.id)[0];
  if (!had) { db.run('INSERT INTO reports(msg, dev) VALUES(?, ?)', m.id, d.id); db.run('UPDATE messages SET reports = reports + 1 WHERE id = ?', m.id); }
  return db.all('SELECT reports FROM messages WHERE id = ?', m.id)[0].reports >= LIMITS.hideAfterReports;
}

// Delete expired messages (>24h), orphan reports/likes/links, and free nicknames of devices unseen for 30 days.
export function purge(db, now) {
  db.run('DELETE FROM relay WHERE ts <= ?', now - LIMITS.relayTtlMs);
  db.run('DELETE FROM links WHERE ts <= ?', now - LIMITS.linkTtlMs);
  db.run('DELETE FROM messages WHERE ts <= ?', now - LIMITS.ttlMs);
  db.run('DELETE FROM reports WHERE msg NOT IN (SELECT id FROM messages)');
  db.run('DELETE FROM likes WHERE msg NOT IN (SELECT id FROM messages)');
  db.run('UPDATE devices SET nick = NULL, nick_lc = NULL WHERE nick IS NOT NULL AND last_seen < ?', now - 30 * 24 * 3600 * 1000);
}

// ---- relay: short-lived encrypted handover box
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

// Erase account from server
export function forget(db, d) {
  db.run('DELETE FROM reports WHERE dev = ? OR msg IN (SELECT id FROM messages WHERE dev = ?)', d.id, d.id);
  db.run('DELETE FROM likes WHERE dev = ? OR msg IN (SELECT id FROM messages WHERE dev = ?)', d.id, d.id);
  db.run('DELETE FROM sessions WHERE dev = ?', d.id);
  db.run('DELETE FROM links WHERE dev = ?', d.id);
  db.run('DELETE FROM messages WHERE dev = ?', d.id);
  db.run('DELETE FROM devices WHERE id = ?', d.id);
}

// ---- creator & admin management tools
export function stats(db, now) {
  const by = (col) => db.all(`SELECT ${col} AS k, COUNT(*) AS n FROM devices GROUP BY ${col} ORDER BY n DESC`);
  const one = (sql, ...p) => db.all(sql, ...p)[0].n;
  return {
    devices: one('SELECT COUNT(*) AS n FROM devices'),
    activeToday: one('SELECT COUNT(*) AS n FROM devices WHERE last_seen >= ?', now - 24 * 3600 * 1000),
    active7d: one('SELECT COUNT(*) AS n FROM devices WHERE last_seen >= ?', now - 7 * 24 * 3600 * 1000),
    banned: one('SELECT COUNT(*) AS n FROM devices WHERE banned = 1'),
    withNick: one('SELECT COUNT(*) AS n FROM devices WHERE nick IS NOT NULL'),
    messagesNow: one('SELECT COUNT(*) AS n FROM messages WHERE ts > ?', now - LIMITS.ttlMs),
    likesNow: one('SELECT COUNT(*) AS n FROM likes'),
    reportedMessages: one('SELECT COUNT(*) AS n FROM messages WHERE reports > 0 AND ts > ?', now - LIMITS.ttlMs),
    linkedSessions: one('SELECT COUNT(*) AS n FROM sessions'),
    byPlatform: by('platform'), byOs: by('os'), byApp: by('app'),
  };
}
export function deviceList(db) {
  return db.all('SELECT id, platform, os, app, first_seen AS firstSeen, last_seen AS lastSeen, banned FROM devices ORDER BY last_seen DESC LIMIT 1000');
}
export function adminMessages(db, now) {
  return db.all(
    'SELECT id, dev, nick, text, ts, reports, COALESCE(likes, 0) AS likes, COALESCE(is_admin, 0) AS isAdmin FROM messages WHERE ts > ? ORDER BY id DESC LIMIT 200',
    now - LIMITS.ttlMs
  ).map((r) => ({ ...r, isAdmin: !!r.isAdmin }));
}
export function postAdminMessage(db, now, rawText) {
  const text = cleanText(rawText);
  if (!text) throw new ChatError('empty');
  if ([...text].length > 240) throw new ChatError('too_long');
  const id = db.all('INSERT INTO messages(dev, nick, text, ts, likes, is_admin) VALUES(?,?,?,?,0,1) RETURNING id', 'admin', 'مدیریت', text, now)[0].id;
  return { id, nick: 'مدیریت', text, ts: now, likes: 0, liked: false, isAdmin: true };
}
export function resetNick(db, deviceId) {
  if (!deviceId) throw new ChatError('not_found', 404);
  const d = db.all('SELECT id FROM devices WHERE id = ?', String(deviceId))[0];
  if (!d) throw new ChatError('not_found', 404);
  db.run('UPDATE devices SET nick = NULL, nick_lc = NULL WHERE id = ?', d.id);
  return d.id;
}
export function clearMessages(db) {
  db.run('DELETE FROM likes');
  db.run('DELETE FROM reports');
  db.run('DELETE FROM messages');
}
export function ban(db, { deviceId, messageId }, value = 1) {
  let id = deviceId;
  if (!id && messageId != null) { const m = db.all('SELECT dev FROM messages WHERE id = ?', Number(messageId))[0]; id = m && m.dev; }
  if (!id || id === 'admin') throw new ChatError('not_found', 404);
  db.run('UPDATE devices SET banned = ? WHERE id = ?', value ? 1 : 0, id);
  if (value) db.run('DELETE FROM messages WHERE dev = ?', id);
  return id;
}
export function removeMessage(db, id) {
  const mid = Number(id);
  db.run('DELETE FROM likes WHERE msg = ?', mid);
  db.run('DELETE FROM reports WHERE msg = ?', mid);
  db.run('DELETE FROM messages WHERE id = ?', mid);
}

// ---- Global runtime configuration (e.g. direct sync server URL set from Admin Panel)
export function cleanSyncUrl(raw) {
  const u = String(raw == null ? '' : raw).trim().replace(/\/+$/, '');
  if (!u) return '';
  if (u.length > 300 || /[\s\u0000-\u001f]/.test(u)) throw new ChatError('bad_url');
  let p;
  try { p = new URL(u); } catch (e) { throw new ChatError('bad_url'); }
  const local = p.hostname === 'localhost' || p.hostname === '127.0.0.1';
  if (p.protocol !== 'https:' && !(p.protocol === 'http:' && local)) throw new ChatError('bad_url');
  return u;
}
export function getConfig(db, k) {
  const row = db.all('SELECT v FROM config WHERE k = ?', String(k))[0];
  return row ? String(row.v || '') : '';
}
export function setSyncUrl(db, now, raw) {
  const u = cleanSyncUrl(raw);
  if (!u) db.run('DELETE FROM config WHERE k = ?', 'sync_url');
  else db.run('INSERT OR REPLACE INTO config(k, v, ts) VALUES(?, ?, ?)', 'sync_url', u, now);
  return u;
}
export function getSyncUrl(db, env) {
  return getConfig(db, 'sync_url') || String((env && env.SYNC_API_URL) || '').trim().replace(/\/+$/, '');
}

// ---- Weekly food menu digest subscriptions & cache (no message content is ever stored)
function normChatId(raw) {
  const s = String(raw == null ? '' : raw).trim();
  return /^-?\d{3,20}$/.test(s) ? s : '';
}
export function setBotSub(db, now, chatId, active = true) {
  const id = normChatId(chatId);
  if (!id) return false;
  if (active) db.run('INSERT OR REPLACE INTO bot_subs(chat_id, active, updated_at) VALUES(?, 1, ?)', id, now);
  else db.run('INSERT OR REPLACE INTO bot_subs(chat_id, active, updated_at) VALUES(?, 0, ?)', id, now);
  return true;
}
export function getBotSub(db, chatId) {
  const id = normChatId(chatId);
  if (!id) return null;
  const r = db.all('SELECT active FROM bot_subs WHERE chat_id = ?', id)[0];
  return r ? !!r.active : null;
}
export function removeBotSub(db, chatId) {
  const id = normChatId(chatId);
  if (!id) return;
  db.run('DELETE FROM bot_subs WHERE chat_id = ?', id);
}
export function listBotSubs(db) {
  return db.all('SELECT chat_id FROM bot_subs WHERE active = 1').map((r) => String(r.chat_id));
}
export function countBotSubs(db) {
  return db.all('SELECT COUNT(*) AS n FROM bot_subs WHERE active = 1')[0].n;
}
export function listAllBotUsers(db) {
  return db.all('SELECT chat_id FROM bot_subs').map((r) => String(r.chat_id));
}
export function countAllBotUsers(db) {
  return db.all('SELECT COUNT(*) AS n FROM bot_subs')[0].n;
}
export function extractAvailableSelves(rawMenu) {
  if (!Array.isArray(rawMenu)) return [];
  const seen = new Set();
  for (const day of rawMenu) {
    for (const meal of ['lunch', 'dinner']) {
      for (const row of (Array.isArray(day && day[meal]) ? day[meal] : [])) {
        const name = cleanText(row && row.self).slice(0, 60);
        if (name) seen.add(name);
      }
    }
  }
  return Array.from(seen);
}
export function sanitizeRawMenu(rawMenu) {
  if (!Array.isArray(rawMenu)) return [];
  const DAY_NAMES = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];
  const cleanMeal = (rows) => (Array.isArray(rows) ? rows : []).slice(0, 40).map((r) => {
    const self = cleanText(r && r.self).slice(0, 60);
    if (!self) return null;
    const foods = (Array.isArray(r && r.foods) ? r.foods : [])
      .map((f) => cleanText(f).slice(0, 120))
      .filter(Boolean)
      .slice(0, 20);
    const out = { self, foods };
    if (r && r.disabled) out.disabled = true;
    return out;
  }).filter(Boolean);

  return rawMenu.slice(0, 14).map((d, i) => {
    const dayIdx = Number.isInteger(d && d.dayIdx) && d.dayIdx >= 0 && d.dayIdx < 7 ? d.dayIdx : (i % 7);
    const out = {
      date: cleanText(d && d.date).slice(0, 24),
      dayIdx,
      dayName: cleanText(d && d.dayName).slice(0, 24) || DAY_NAMES[dayIdx] || '',
      lunch: cleanMeal(d && d.lunch),
      dinner: cleanMeal(d && d.dinner)
    };
    if (d && d.disabled) out.disabled = true;
    return out;
  });
}
export function filterRawMenu(rawMenu, selectedSelves) {
  if (!Array.isArray(rawMenu)) return [];
  const allow = Array.isArray(selectedSelves) && selectedSelves.length
    ? new Set(selectedSelves.map((s) => cleanText(s)).filter(Boolean))
    : null;
  return rawMenu.filter((day) => !(day && day.disabled)).map((day) => {
    const keepRow = (r) => r && !r.disabled && Array.isArray(r.foods) && r.foods.length > 0 && (!allow || allow.has(cleanText(r.self)));
    const lunch = (Array.isArray(day && day.lunch) ? day.lunch : []).filter(keepRow);
    const dinner = (Array.isArray(day && day.dinner) ? day.dinner : []).filter(keepRow);
    return { ...day, lunch, dinner };
  }).filter((d) => d.lunch.length || d.dinner.length);
}
export function countRawMenuFoods(rawMenu) {
  if (!Array.isArray(rawMenu)) return 0;
  let total = 0;
  for (const d of rawMenu) {
    if (d && d.disabled) continue;
    for (const meal of ['lunch', 'dinner']) {
      for (const row of (Array.isArray(d && d[meal]) ? d[meal] : [])) {
        if (row && !row.disabled && Array.isArray(row.foods)) total += row.foods.length;
      }
    }
  }
  return total;
}
export function getSelectedSelves(db) {
  const raw = getConfig(db, 'menu_selected_selves');
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.map((s) => cleanText(s).slice(0, 60)).filter(Boolean).slice(0, 40) : [];
  } catch (_) { return []; }
}
export function setSelectedSelves(db, now, list) {
  const cleaned = Array.isArray(list)
    ? Array.from(new Set(list.map((s) => cleanText(s).slice(0, 60)).filter(Boolean))).slice(0, 40)
    : [];
  if (!cleaned.length) db.run('DELETE FROM config WHERE k = ?', 'menu_selected_selves');
  else db.run('INSERT OR REPLACE INTO config(k, v, ts) VALUES(?, ?, ?)', 'menu_selected_selves', JSON.stringify(cleaned), now);
  return cleaned;
}
export function saveMenuDigest(db, now, payload) {
  const prev = getMenuDigest(db);
  const hasNewRaw = Array.isArray(payload && payload.rawMenu) && payload.rawMenu.length > 0;
  const rawMenu = hasNewRaw ? sanitizeRawMenu(payload.rawMenu) : (prev && Array.isArray(prev.rawMenu) ? prev.rawMenu : []);
  const messages = Array.isArray(payload && payload.messages)
    ? payload.messages.map((m) => String(m || '').slice(0, 4096)).filter(Boolean).slice(0, 10)
    : [];
  if (!messages.length && !rawMenu.length) throw new ChatError('empty_menu', 400);
  const availFromPayload = Array.isArray(payload && payload.availableSelves)
    ? payload.availableSelves.map((s) => cleanText(s).slice(0, 60)).filter(Boolean)
    : [];
  const availableSelves = Array.from(new Set([...extractAvailableSelves(rawMenu), ...availFromPayload])).slice(0, 40);
  const record = {
    weekStart: String((payload && payload.weekStart) || '').slice(0, 32),
    weekEnd: String((payload && payload.weekEnd) || '').slice(0, 32),
    title: cleanText((payload && payload.title) || 'منوی هفتگی سلف‌ها').slice(0, 140),
    customNote: payload && payload.customNote != null
      ? String(payload.customNote).replace(/\r/g, '').trim().slice(0, 400)
      : '',
    messages,
    rawMenu,
    originalRawMenu: hasNewRaw ? rawMenu : (prev && Array.isArray(prev.originalRawMenu) ? prev.originalRawMenu : rawMenu),
    availableSelves,
    sentAt: payload && payload.broadcast === false ? ((prev && prev.sentAt) || 0) : now,
    updatedAt: now
  };
  db.run('INSERT OR REPLACE INTO config(k, v, ts) VALUES(?, ?, ?)', 'weekly_menu', JSON.stringify(record), now);
  return record;
}
export function updateEditedMenu(db, now, payload) {
  const prev = getMenuDigest(db);
  if (!prev) throw new ChatError('no_menu', 404);
  const rawMenu = Array.isArray(payload && payload.rawMenu) ? sanitizeRawMenu(payload.rawMenu) : (prev.rawMenu || []);
  const title = payload && payload.title != null
    ? (cleanText(payload.title).slice(0, 140) || prev.title || 'منوی هفتگی سلف‌ها')
    : (prev.title || 'منوی هفتگی سلف‌ها');
  const customNote = payload && payload.customNote != null
    ? String(payload.customNote).replace(/\r/g, '').trim().slice(0, 400)
    : (prev.customNote || '');
  const availableSelves = Array.from(new Set([...(Array.isArray(prev.availableSelves) ? prev.availableSelves : []), ...extractAvailableSelves(rawMenu)])).slice(0, 40);
  const backup = Array.isArray(prev.originalRawMenu) && prev.originalRawMenu.length
    ? prev.originalRawMenu
    : (Array.isArray(prev.rawMenu) && prev.rawMenu.length ? prev.rawMenu : rawMenu);
  const record = {
    ...prev,
    title,
    customNote,
    rawMenu,
    originalRawMenu: backup,
    availableSelves,
    updatedAt: now
  };
  db.run('INSERT OR REPLACE INTO config(k, v, ts) VALUES(?, ?, ?)', 'weekly_menu', JSON.stringify(record), now);
  if (Array.isArray(payload && payload.selectedSelves)) {
    setSelectedSelves(db, now, payload.selectedSelves);
  }
  return record;
}
export function resetEditedMenu(db, now) {
  const prev = getMenuDigest(db);
  if (!prev) throw new ChatError('no_menu', 404);
  const restored = Array.isArray(prev.originalRawMenu) && prev.originalRawMenu.length ? prev.originalRawMenu : (prev.rawMenu || []);
  const record = {
    ...prev,
    rawMenu: restored,
    customNote: '',
    availableSelves: extractAvailableSelves(restored),
    updatedAt: now
  };
  db.run('INSERT OR REPLACE INTO config(k, v, ts) VALUES(?, ?, ?)', 'weekly_menu', JSON.stringify(record), now);
  return record;
}
export function getMenuDigest(db) {
  const raw = getConfig(db, 'weekly_menu');
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (_) { return null; }
}
