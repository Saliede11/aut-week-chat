import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { api } from '../src/api.js';
import * as C from '../src/core.js';

const raw = new DatabaseSync(':memory:');
const db = { all: (q, ...p) => raw.prepare(q).all(...p), run: (q, ...p) => { raw.prepare(q).run(...p); } };
C.migrate(db); C.migrate(db); // migrating twice must be harmless
const TOKEN = '123456:TEST-bot-token';
const env = { ADMIN_KEY: 'adm', BOT_TOKEN: TOKEN };
let T = Date.UTC(2026, 11, 2, 8, 0, 0);

// the documented way Telegram signs the launch data
function makeInit(user, authDate = Math.floor(T / 1000), token = TOKEN, extra = {}) {
  const f = { auth_date: String(authDate), query_id: 'AAH' + Math.random().toString(36).slice(2), user: JSON.stringify(user), signature: 'sigsigsig', ...extra };
  const check = Object.keys(f).sort().map((k) => k + '=' + f[k]).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  const hash = crypto.createHmac('sha256', secret).update(check).digest('hex');
  return new URLSearchParams({ ...f, hash }).toString();
}
const call = (method, path, { init, token, body, search = '', ip = 'ip1', hdr = {} } = {}) => {
  const h = { ...hdr }; if (init) h['x-tg-init'] = init; if (token) h.authorization = 'Bearer ' + token;
  return api(db, T, { method, path, search: new URLSearchParams(search), headers: new Headers(h), json: body }, env, ip);
};
const alice = makeInit({ id: 111111, first_name: 'Alice', username: 'alice_real' });
const bob = makeInit({ id: 222222, first_name: 'Bob' });

// valid sign-in creates exactly one account per Telegram user; no Telegram data is stored
let r = await call('POST', '/v1/tg', { init: alice, hdr: { 'x-aw-platform': 'android', 'x-aw-os': 'TG 9.1', 'x-aw-app': '0.9' } });
assert.equal(r.status, 200, JSON.stringify(r));
assert.equal(r.body.me.nick, '');
r = await call('POST', '/v1/tg', { init: makeInit({ id: 111111, first_name: 'Alice' }) }); assert.equal(r.status, 200);
assert.equal(db.all('SELECT COUNT(*) AS n FROM devices')[0].n, 1, 'same Telegram user = same account');
const dump = JSON.stringify(db.all('SELECT * FROM devices'));
for (const bad of ['111111', 'alice_real', 'Alice']) assert.ok(!dump.includes(bad), 'stored: ' + bad);
assert.equal(db.all('SELECT platform, os, app FROM devices')[0].os, 'TG 9.1', 'info kept when a later request has none');

// forged / tampered / wrong bot / old / future / bot users are rejected
const tamper = alice.replace('111111', '999999');
assert.equal((await call('POST', '/v1/tg', { init: tamper })).body.error, 'bad_tg');
assert.equal((await call('POST', '/v1/tg', { init: makeInit({ id: 1 }, undefined, '999:OTHER-token') })).body.error, 'bad_tg');
assert.equal((await call('POST', '/v1/tg', { init: makeInit({ id: 1 }, Math.floor(T / 1000) - 25 * 3600) })).body.error, 'tg_expired');
assert.equal((await call('POST', '/v1/tg', { init: makeInit({ id: 1 }, Math.floor(T / 1000) + 3600) })).body.error, 'tg_expired');
assert.equal((await call('POST', '/v1/tg', { init: makeInit({ id: 1, is_bot: true }) })).body.error, 'bad_tg');
assert.equal((await call('POST', '/v1/tg', { init: 'hash=' + '0'.repeat(64) })).body.error, 'bad_tg');
assert.equal((await call('POST', '/v1/tg', { init: alice.replace(/hash=[0-9a-f]+/, 'hash=' + 'a'.repeat(64)) })).body.error, 'bad_tg');
r = await api(db, T, { method: 'POST', path: '/v1/tg', search: new URLSearchParams(), headers: new Headers({ 'x-tg-init': alice }), json: {} }, { ADMIN_KEY: 'a' }, 'ip');
assert.equal(r.body.error, 'tg_not_configured');

// chat with Telegram identity: nickname + quota per person
assert.equal((await call('POST', '/v1/nick', { init: alice, body: { nick: 'ماه‌گرد' } })).status, 200);
assert.equal((await call('POST', '/v1/nick', { init: bob, body: { nick: 'ماه‌گرد' } })).body.error, 'nick_taken');
assert.equal((await call('POST', '/v1/nick', { init: bob, body: { nick: 'Bob the' } })).status, 200);
r = await call('POST', '/v1/messages', { init: alice, body: { text: 'سلام از تلگرام' } }); assert.equal(r.status, 200); assert.equal(r.body.me.remaining, 100 - 14);
T += 3000;
r = await call('POST', '/v1/messages', { init: makeInit({ id: 111111 }), body: { text: 'x'.repeat(88) } }); assert.equal(r.body.error, 'quota', 'quota follows the person, not the launch');
r = await call('GET', '/v1/messages', { init: bob }); assert.equal(r.body.messages.length, 1);
// old device-token users still work next to Telegram users
const reg = (await call('POST', '/v1/register', { body: { platform: 'android', os: 'Android 14', app: '0.8' } })).body;
assert.equal((await call('GET', '/v1/me', { token: reg.token })).status, 200);
// ban by message, then the person is locked out even with a fresh signature
const mid = (await call('GET', '/v1/messages', { init: bob })).body.messages[0].id;
r = await call('POST', '/admin/ban', { token: 'adm', body: { messageId: mid } }); assert.equal(r.status, 200);
assert.equal((await call('GET', '/v1/me', { init: makeInit({ id: 111111 }) })).body.error, 'banned');
// forget removes the Telegram account too, a new launch makes a fresh one
assert.equal((await call('POST', '/v1/forget', { init: bob })).status, 200);
assert.equal(db.all("SELECT COUNT(*) AS n FROM devices WHERE nick = 'Bob the'")[0].n, 0);
r = await call('GET', '/v1/me', { init: bob }); assert.equal(r.status, 200); assert.equal(r.body.me.nick, '');

// ---- relay
const pair = crypto.randomBytes(16).toString('hex'), blob = Buffer.from('ciphertext-bytes-' + 'x'.repeat(100)).toString('base64url');
assert.equal((await call('GET', '/relay/' + pair)).status, 404);
assert.equal((await call('PUT', '/relay/short', { body: { b: blob } })).body.error, 'bad_pair');
assert.equal((await call('PUT', '/relay/' + pair, { body: { b: 'not base64url!!' } })).body.error, 'bad_blob');
assert.equal((await call('PUT', '/relay/' + pair, { body: { b: 'A'.repeat(1400001) } })).body.error, 'bad_blob');
r = await call('PUT', '/relay/' + pair, { body: { b: blob } }); assert.equal(r.status, 200); assert.ok(r.relayPut);
assert.equal((await call('PUT', '/relay/' + pair, { body: { b: blob } })).body.error, 'slow_down');
assert.equal(db.all('SELECT COUNT(*) AS n FROM relay')[0].n, 1);
assert.ok(!JSON.stringify(db.all('SELECT h FROM relay')).includes(pair), 'pairing id itself is not stored');
r = await call('GET', '/relay/' + pair); assert.equal(r.body.b, blob);
T += 4000; await call('PUT', '/relay/' + pair, { body: { b: blob + 'AA' } }); r = await call('GET', '/relay/' + pair); assert.equal(r.body.b, blob + 'AA', 'newer package replaces older');
assert.equal((await call('GET', '/relay/' + crypto.randomBytes(16).toString('hex'))).status, 404, 'other pairing ids see nothing');
assert.equal((await call('DELETE', '/relay/' + pair)).status, 200);
assert.equal((await call('GET', '/relay/' + pair)).status, 404);
// expiry after 30 minutes
await call('PUT', '/relay/' + pair, { body: { b: blob } }); T += 31 * 60 * 1000;
assert.equal((await call('GET', '/relay/' + pair)).status, 404); assert.equal(db.all('SELECT COUNT(*) AS n FROM relay')[0].n, 0);
// per-address flood limit
let blocked = 0; for (let i = 0; i < 210; i++) { T += 4000; const x = await call('PUT', '/relay/' + crypto.randomBytes(16).toString('hex'), { body: { b: blob }, ip: 'flood' }); if (x.status === 429) blocked++; }
assert.ok(blocked >= 1, 'relay flood blocked ' + blocked);
// stats never contain Telegram ids/nicknames
r = await api(db, T, { method: 'GET', path: '/admin/devices', search: new URLSearchParams(), headers: new Headers({ authorization: 'Bearer adm' }), json: null }, env, 'ip');
assert.ok(!JSON.stringify(r.body).includes('tg'), 'no tg column in admin output');
console.log('TG + RELAY OK');
