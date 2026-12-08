import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { api } from '../src/api.js';
import * as C from '../src/core.js';
import { ADMIN_HTML } from '../src/admin-ui.js';

const raw = new DatabaseSync(':memory:');
const db = { all: (q, ...p) => raw.prepare(q).all(...p), run: (q, ...p) => { raw.prepare(q).run(...p); } };
C.migrate(db); C.migrate(db); // migrating twice must be harmless
const TOKEN = '123456:TEST-bot-token';
const env = { ADMIN_KEY: 'adm', BOT_TOKEN: TOKEN };
let T = Date.UTC(2026, 11, 2, 8, 0, 0);

// verify Admin UI HTML inline JS parses cleanly
const mScript = ADMIN_HTML.match(/<script>([\s\S]*)<\/script>/);
assert.ok(mScript, 'ADMIN_HTML contains script block');
new vm.Script(mScript[1]);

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
const alicePhone = makeInit({ id: 111111, first_name: 'Alice', username: 'alice_real' });
const aliceDesktop = makeInit({ id: 111111, first_name: 'Alice' });
const bob = makeInit({ id: 222222, first_name: 'Bob' });

// valid sign-in creates exactly one account per Telegram user; no Telegram data is stored
let r = await call('POST', '/v1/tg', { init: alicePhone, hdr: { 'x-aw-platform': 'android', 'x-aw-os': 'TG 9.1', 'x-aw-app': '0.9' } });
assert.equal(r.status, 200, JSON.stringify(r));
assert.equal(r.body.me.nick, '');
r = await call('POST', '/v1/tg', { init: aliceDesktop }); assert.equal(r.status, 200);
assert.equal(db.all('SELECT COUNT(*) AS n FROM devices')[0].n, 1, 'same Telegram user = same account');
const dump = JSON.stringify(db.all('SELECT * FROM devices'));
for (const bad of ['111111', 'alice_real', 'Alice']) assert.ok(!dump.includes(bad), 'stored: ' + bad);
assert.equal(db.all('SELECT platform, os, app FROM devices')[0].os, 'TG 9.1', 'info kept when a later request has none');

// forged / tampered / wrong bot / old / future / bot users are rejected
const tamper = alicePhone.replace('111111', '999999');
assert.equal((await call('POST', '/v1/tg', { init: tamper })).body.error, 'bad_tg');
assert.equal((await call('POST', '/v1/tg', { init: makeInit({ id: 1 }, undefined, '999:OTHER-token') })).body.error, 'bad_tg');
assert.equal((await call('POST', '/v1/tg', { init: makeInit({ id: 1 }, Math.floor(T / 1000) - 25 * 3600) })).body.error, 'tg_expired');
assert.equal((await call('POST', '/v1/tg', { init: makeInit({ id: 1 }, Math.floor(T / 1000) + 3600) })).body.error, 'tg_expired');
assert.equal((await call('POST', '/v1/tg', { init: makeInit({ id: 1, is_bot: true }) })).body.error, 'bad_tg');
assert.equal((await call('POST', '/v1/tg', { init: 'hash=' + '0'.repeat(64) })).body.error, 'bad_tg');
assert.equal((await call('POST', '/v1/tg', { init: alicePhone.replace(/hash=[0-9a-f]+/, 'hash=' + 'a'.repeat(64)) })).body.error, 'bad_tg');
r = await api(db, T, { method: 'POST', path: '/v1/tg', search: new URLSearchParams(), headers: new Headers({ 'x-tg-init': alicePhone }), json: {} }, { ADMIN_KEY: 'a' }, 'ip');
assert.equal(r.body.error, 'tg_not_configured');

// one nickname per account across all devices + like + link code for standalone browser
assert.equal((await call('POST', '/v1/nick', { init: alicePhone, body: { nick: 'ماه‌گرد' } })).status, 200);
assert.equal((await call('GET', '/v1/me', { init: aliceDesktop })).body.me.nick, 'ماه‌گرد');
assert.equal((await call('POST', '/v1/nick', { init: aliceDesktop, body: { nick: 'اسم دوم' } })).body.error, 'nick_locked');
assert.equal((await call('POST', '/v1/nick', { init: bob, body: { nick: 'ماه‌گرد' } })).body.error, 'nick_taken');
assert.equal((await call('POST', '/v1/nick', { init: bob, body: { nick: 'Bob the' } })).status, 200);

// link-code links standalone browser to Alice's exact account & nickname
const codeRes = await call('POST', '/v1/link-code', { init: alicePhone });
assert.equal(codeRes.status, 200);
const aliceWeb = await call('POST', '/v1/link-redeem', { body: { code: codeRes.body.code } });
assert.equal(aliceWeb.body.me.nick, 'ماه‌گرد');
assert.equal(aliceWeb.body.me.nickLocked, true);

r = await call('POST', '/v1/messages', { init: alicePhone, body: { text: 'سلام از تلگرام' } }); assert.equal(r.status, 200); assert.equal(r.body.me.remaining, 100 - 14);
const msgId = r.body.message.id;
T += 3000;
r = await call('POST', '/v1/messages', { token: aliceWeb.body.token, body: { text: 'x'.repeat(88) } }); assert.equal(r.body.error, 'quota', 'quota follows the person across linked browser');

// like from Bob & Alice desktop
assert.equal((await call('POST', '/v1/like', { init: bob, body: { id: msgId } })).body.likes, 1);
assert.equal((await call('GET', '/v1/messages', { init: bob })).body.messages[0].liked, true);
assert.equal((await call('GET', '/v1/messages', { init: aliceDesktop })).body.messages[0].liked, false);

// ban by message locks out all devices & linked web session
r = await call('POST', '/admin/ban', { token: 'adm', body: { messageId: msgId } }); assert.equal(r.status, 200);
assert.equal((await call('GET', '/v1/me', { init: aliceDesktop })).body.error, 'banned');
assert.equal((await call('GET', '/v1/me', { token: aliceWeb.body.token })).body.error, 'banned');

// forget removes the Telegram account too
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
await call('PUT', '/relay/' + pair, { body: { b: blob } }); T += 31 * 60 * 1000;
assert.equal((await call('GET', '/relay/' + pair)).status, 404); assert.equal(db.all('SELECT COUNT(*) AS n FROM relay')[0].n, 0);
let blocked = 0; for (let i = 0; i < 210; i++) { T += 4000; const x = await call('PUT', '/relay/' + crypto.randomBytes(16).toString('hex'), { body: { b: blob }, ip: 'flood' }); if (x.status === 429) blocked++; }
assert.ok(blocked >= 1, 'relay flood blocked ' + blocked);
r = await api(db, T, { method: 'GET', path: '/admin/devices', search: new URLSearchParams(), headers: new Headers({ authorization: 'Bearer adm' }), json: null }, env, 'ip');
assert.ok(!JSON.stringify(r.body).includes('tg'), 'no tg column in admin output');
console.log('TG + RELAY OK');
