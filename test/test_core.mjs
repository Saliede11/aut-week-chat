import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import { api } from '../src/api.js';
import * as C from '../src/core.js';

const raw = new DatabaseSync(':memory:');
const db = { all: (q, ...p) => raw.prepare(q).all(...p), run: (q, ...p) => { raw.prepare(q).run(...p); } };
C.migrate(db);
const env = { ADMIN_KEY: 'adm-secret' };
let T = Date.UTC(2026, 11, 1, 8, 0, 0); // 2026-12-01 11:30 Tehran
const call = (method, path, { token, body, search = '', key } = {}) =>
  api(db, T, { method, path, search: new URLSearchParams(search), headers: new Headers({ authorization: 'Bearer ' + (key || token || '') }), json: body }, env, 'iphash1');
const reg = async (os = 'Android 14') => (await call('POST', '/v1/register', { body: { platform: 'android', os, app: '0.7' } })).body;

// register + nick
const a = await reg(), b = await reg('iOS 17'), c0 = await reg();
assert.equal(a.token.length, 64);
let r = await call('POST', '/v1/messages', { token: a.token, body: { text: 'سلام' } }); assert.equal(r.body.error, 'need_nick');
r = await call('POST', '/v1/nick', { token: a.token, body: { nick: 'ستاره' } }); assert.equal(r.status, 200, JSON.stringify(r));
r = await call('POST', '/v1/nick', { token: b.token, body: { nick: 'ستاره' } }); assert.equal(r.body.error, 'nick_taken');
r = await call('POST', '/v1/nick', { token: b.token, body: { nick: 'ADMIN' } }); assert.equal(r.body.error, 'reserved_nick');
r = await call('POST', '/v1/nick', { token: b.token, body: { nick: '1234' } }); assert.equal(r.body.error, 'bad_nick');
r = await call('POST', '/v1/nick', { token: b.token, body: { nick: 'a<b>' } }); assert.equal(r.body.error, 'bad_nick');
r = await call('POST', '/v1/nick', { token: b.token, body: { nick: 'Moon walker' } }); assert.equal(r.status, 200);
r = await call('POST', '/v1/nick', { token: c0.token, body: { nick: 'ستارهٔ\u200cشمالی' } }); assert.equal(r.status, 200, 'hamza + ZWNJ allowed');
// auth
assert.equal((await call('GET', '/v1/me', { token: 'x' })).status, 401);
assert.equal((await call('GET', '/v1/me', { token: 'f'.repeat(64) })).status, 401);

// posting + quota (100 chars/day, counted per character)
r = await call('POST', '/v1/messages', { token: a.token, body: { text: 'سلام به همه' } });
assert.equal(r.status, 200); assert.equal(r.body.me.remaining, 100 - 11); assert.ok(r.broadcast && r.broadcast.id);
r = await call('POST', '/v1/messages', { token: a.token, body: { text: 'دوباره' } }); assert.equal(r.body.error, 'slow_down');
T += 3000;
r = await call('POST', '/v1/messages', { token: a.token, body: { text: 'x'.repeat(101) } }); assert.equal(r.body.error, 'too_long');
r = await call('POST', '/v1/messages', { token: a.token, body: { text: 'ببینید t.me/abc' } }); assert.equal(r.body.error, 'no_links');
r = await call('POST', '/v1/messages', { token: a.token, body: { text: '   ' } }); assert.equal(r.body.error, 'empty');
r = await call('POST', '/v1/messages', { token: a.token, body: { text: 'a'.repeat(80) } }); assert.equal(r.status, 200); assert.equal(r.body.me.remaining, 9);
T += 3000;
r = await call('POST', '/v1/messages', { token: a.token, body: { text: 'ده کاراکتر!!' } }); assert.equal(r.status, 429); assert.equal(r.body.error, 'quota'); assert.equal(r.body.remaining, 9);
T += 3000;
r = await call('POST', '/v1/messages', { token: a.token, body: { text: '123456789' } }); assert.equal(r.status, 200); assert.equal(r.body.me.remaining, 0);
// next Tehran day: quota resets (Tehran midnight = 20:30 UTC)
T = Date.UTC(2026, 11, 1, 20, 31, 0);
r = await call('GET', '/v1/me', { token: a.token }); assert.equal(r.body.me.remaining, 100);
r = await call('GET', '/v1/me', { token: b.token }); assert.equal(r.body.me.remaining, 100);

// listing, TTL, since
T = Date.UTC(2026, 11, 1, 8, 0, 0) + 10000;
r = await call('POST', '/v1/messages', { token: b.token, body: { text: 'من اینجام' } }); assert.equal(r.status, 200);
r = await call('GET', '/v1/messages', { token: b.token }); assert.equal(r.body.messages.length, 4, JSON.stringify(r.body.messages));
const last = r.body.messages[1].id;
r = await call('GET', '/v1/messages', { token: b.token, search: 'since=' + last }); assert.equal(r.body.messages.length, 2);
assert.deepEqual(Object.keys(r.body.messages[0]).sort(), ['id', 'nick', 'text', 'ts']); // no device id ever leaves the server
T += 24 * 3600 * 1000 + 1000;
r = await call('GET', '/v1/messages', { token: b.token }); assert.equal(r.body.messages.length, 0);
assert.equal(db.all('SELECT COUNT(*) AS n FROM messages')[0].n, 0, 'old messages deleted from storage');

// report + auto hide (3 distinct reporters), own message can't be reported
const c = await reg(), d3 = await reg();
for (const x of [c, d3]) { x.n = 1; }
await call('POST', '/v1/nick', { token: c.token, body: { nick: 'نفر سوم' } }); await call('POST', '/v1/nick', { token: d3.token, body: { nick: 'نفر چهارم' } });
r = await call('POST', '/v1/messages', { token: a.token, body: { text: 'پیام بد' } }); const bad = r.body.message.id;
assert.equal((await call('POST', '/v1/report', { token: a.token, body: { id: bad } })).body.error, 'own_message');
for (const t of [b.token, c.token]) assert.equal((await call('POST', '/v1/report', { token: t, body: { id: bad } })).body.hidden, false);
assert.equal((await call('POST', '/v1/report', { token: c.token, body: { id: bad } })).body.hidden, false, 'same reporter twice counts once');
assert.equal((await call('POST', '/v1/report', { token: d3.token, body: { id: bad } })).body.hidden, true);
assert.equal((await call('GET', '/v1/messages', { token: b.token })).body.messages.length, 0);

// admin: stats / devices never show nicknames or text; ban by message id
assert.equal((await call('GET', '/admin/stats', { key: 'nope' })).status, 401);
assert.equal((await call('GET', '/admin/stats', {})).status, 401);
r = await call('GET', '/admin/stats', { key: 'adm-secret' });
assert.equal(r.body.devices, 5); assert.equal(JSON.stringify(r.body.byPlatform), JSON.stringify([{ k: "android", n: 5 }]));
assert.ok(r.body.byOs.find((x) => x.k === 'iOS 17'));
r = await call('GET', '/admin/devices', { key: 'adm-secret' });
const keys = Object.keys(r.body.devices[0]).sort(); assert.deepEqual(keys, ['app', 'banned', 'firstSeen', 'id', 'lastSeen', 'os', 'platform']);
r = await call('POST', '/admin/ban', { key: 'adm-secret', body: { messageId: bad } }); assert.ok(r.body.banned);
assert.equal((await call('GET', '/v1/me', { token: a.token })).status, 403);
r = await call('POST', '/admin/unban', { key: 'adm-secret', body: { deviceId: r.body.banned } }); assert.equal((await call('GET', '/v1/me', { token: a.token })).status, 200);

// registration flood per (hashed) address
let blocked = 0; for (let i = 0; i < 45; i++) { const x = await call('POST', '/v1/register', { body: {} }); if (x.status === 429) blocked++; }
assert.ok(blocked >= 1, 'flood blocked: ' + blocked);
T += 24 * 3600 * 1000; await call('POST', '/v1/register', { body: {} });
assert.equal(db.all('SELECT COUNT(*) AS n FROM ipday')[0].n, 1, 'old day counters removed');
// junk in device info is cleaned
const j = await call('POST', '/v1/register', { body: { platform: '<script>alert(1)</script>', os: 'x'.repeat(200), app: 5 } });
const row = db.all('SELECT platform, os, app FROM devices WHERE id = ?', j.body.id)[0]; assert.ok(!/[<>]/.test(row.platform) && row.os.length <= 24, JSON.stringify(row));
// a member erases their device
const f = await reg(); await call('POST', '/v1/nick', { token: f.token, body: { nick: 'رفتنی' } }); T += 3000;
await call('POST', '/v1/messages', { token: f.token, body: { text: 'خداحافظ' } });
assert.equal((await call('POST', '/v1/forget', { token: f.token })).status, 200);
assert.equal((await call('GET', '/v1/me', { token: f.token })).status, 401);
assert.equal(db.all("SELECT COUNT(*) AS n FROM messages WHERE nick = 'رفتنی'")[0].n, 0);
assert.equal(db.all("SELECT COUNT(*) AS n FROM devices WHERE nick = 'رفتنی'")[0].n, 0);
// the nickname is free again
const g = await reg(); assert.equal((await call('POST', '/v1/nick', { token: g.token, body: { nick: 'رفتنی' } })).status, 200);
console.log('CHAT CORE OK');
