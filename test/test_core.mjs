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

// register + nick + single-nick lock
const a = await reg(), b = await reg('iOS 17'), c0 = await reg();
assert.equal(a.token.length, 64);
let r = await call('POST', '/v1/messages', { token: a.token, body: { text: 'سلام' } }); assert.equal(r.body.error, 'need_nick');
r = await call('POST', '/v1/nick', { token: a.token, body: { nick: 'ستاره' } }); assert.equal(r.status, 200, JSON.stringify(r));
assert.equal(r.body.me.nickLocked, true);
r = await call('POST', '/v1/nick', { token: a.token, body: { nick: 'نام دوم' } }); assert.equal(r.status, 409); assert.equal(r.body.error, 'nick_locked');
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
assert.equal(r.body.message.likes, 0); assert.equal(r.body.message.liked, false);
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

// likes (toggle on & off, reflected per-account)
const firstMsgId = r.body.message.id;
r = await call('POST', '/v1/like', { token: b.token, body: { id: firstMsgId } });
assert.equal(r.status, 200); assert.equal(r.body.likes, 1); assert.equal(r.body.liked, true);
assert.deepEqual(r.broadcastLike, { id: firstMsgId, likes: 1 });
r = await call('POST', '/v1/like', { token: c0.token, body: { id: firstMsgId } });
assert.equal(r.body.likes, 2); assert.equal(r.body.liked, true);
r = await call('POST', '/v1/like', { token: b.token, body: { id: firstMsgId } });
assert.equal(r.body.likes, 1); assert.equal(r.body.liked, false);

// cross-device link code + session auth share the exact same account, nickname & quota
r = await call('POST', '/v1/link-code', { token: a.token });
assert.equal(r.status, 200); assert.match(r.body.code, /^[A-Z0-9]{6}$/);
const linked = await call('POST', '/v1/link-redeem', { body: { code: r.body.code } });
assert.equal(linked.status, 200);
assert.equal(linked.body.me.nick, 'ستاره');
assert.equal(linked.body.me.remaining, 0); // same daily quota as primary device
// single-use code cannot be redeemed twice
assert.equal((await call('POST', '/v1/link-redeem', { body: { code: r.body.code } })).status, 404);
// cannot change nick from linked session either
assert.equal((await call('POST', '/v1/nick', { token: linked.body.token, body: { nick: 'تغییر' } })).body.error, 'nick_locked');
// liked flag in listMessages works from linked session
await call('POST', '/v1/like', { token: linked.body.token, body: { id: firstMsgId } });
let msgsForA = (await call('GET', '/v1/messages', { token: a.token })).body.messages;
assert.equal(msgsForA.find((m) => m.id === firstMsgId).liked, true);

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
assert.deepEqual(Object.keys(r.body.messages[0]).sort(), ['id', 'isAdmin', 'liked', 'likes', 'nick', 'text', 'ts']); // no device id ever leaves the server
T += 24 * 3600 * 1000 + 1000;
r = await call('GET', '/v1/messages', { token: b.token }); assert.equal(r.body.messages.length, 0);
assert.equal(db.all('SELECT COUNT(*) AS n FROM messages')[0].n, 0, 'old messages deleted from storage');
assert.equal(db.all('SELECT COUNT(*) AS n FROM likes')[0].n, 0, 'orphan likes deleted on purge');

// report + auto hide (3 distinct reporters), own message can't be reported
const c = await reg(), d3 = await reg();
await call('POST', '/v1/nick', { token: c.token, body: { nick: 'نفر سوم' } }); await call('POST', '/v1/nick', { token: d3.token, body: { nick: 'نفر چهارم' } });
r = await call('POST', '/v1/messages', { token: a.token, body: { text: 'پیام بد' } }); const bad = r.body.message.id;
assert.equal((await call('POST', '/v1/report', { token: a.token, body: { id: bad } })).body.error, 'own_message');
for (const t of [b.token, c.token]) assert.equal((await call('POST', '/v1/report', { token: t, body: { id: bad } })).body.hidden, false);
assert.equal((await call('POST', '/v1/report', { token: c.token, body: { id: bad } })).body.hidden, false, 'same reporter twice counts once');
assert.equal((await call('POST', '/v1/report', { token: d3.token, body: { id: bad } })).body.hidden, true);
assert.equal((await call('GET', '/v1/messages', { token: b.token })).body.messages.length, 0);

// admin panel endpoints: stats, messages moderation, official announce, reset-nick, clear-messages, ban
assert.equal((await call('GET', '/admin/stats', { key: 'nope' })).status, 401);
assert.equal((await call('GET', '/admin/stats', {})).status, 401);
r = await call('GET', '/admin/stats', { key: 'adm-secret' });
assert.equal(r.body.devices, 5); assert.equal(JSON.stringify(r.body.byPlatform), JSON.stringify([{ k: 'android', n: 5 }]));
assert.ok(r.body.byOs.find((x) => x.k === 'iOS 17'));
assert.equal(r.body.reportedMessages, 1);
r = await call('GET', '/admin/devices', { key: 'adm-secret' });
const keys = Object.keys(r.body.devices[0]).sort(); assert.deepEqual(keys, ['app', 'banned', 'firstSeen', 'id', 'lastSeen', 'os', 'platform']);

// official announcement
const ann = await call('POST', '/admin/announce', { key: 'adm-secret', body: { text: 'اطلاعیه مهم مدیریت' } });
assert.equal(ann.status, 200);
assert.equal(ann.body.message.nick, 'مدیریت');
assert.equal(ann.body.message.isAdmin, true);
assert.equal((await call('POST', '/v1/report', { token: b.token, body: { id: ann.body.message.id } })).body.error, 'cannot_report');
const admList = await call('GET', '/admin/messages', { key: 'adm-secret' });
assert.equal(admList.status, 200);
assert.ok(admList.body.messages.length >= 2);
assert.equal((await call('POST', '/admin/clear-messages', { key: 'adm-secret', body: {} })).status, 200);
assert.equal((await call('GET', '/admin/messages', { key: 'adm-secret' })).body.messages.length, 0);

// reset-nick allows user to pick a new nick
r = await call('POST', '/admin/reset-nick', { key: 'adm-secret', body: { deviceId: c.id } });
assert.equal(r.status, 200);
assert.equal((await call('GET', '/v1/me', { token: c.token })).body.me.nickLocked, false);
assert.equal((await call('POST', '/v1/nick', { token: c.token, body: { nick: 'نام جدید سوم' } })).status, 200);

// ban by message
T += 3000;
const bad2 = (await call('POST', '/v1/messages', { token: a.token, body: { text: 'تخلف' } })).body.message.id;
r = await call('POST', '/admin/ban', { key: 'adm-secret', body: { messageId: bad2 } }); assert.ok(r.body.banned);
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

// admin global syncUrl management + public /v1/config
assert.equal((await call('GET', '/v1/config')).body.syncUrl, '');
assert.equal((await call('POST', '/admin/sync-url', { body: { syncUrl: 'https://x.devtunnels.ms' } })).status, 401);
assert.equal((await call('POST', '/admin/sync-url', { key: 'adm-secret', body: { syncUrl: 'http://evil.example.com' } })).body.error, 'bad_url');
r = await call('POST', '/admin/sync-url', { key: 'adm-secret', body: { syncUrl: 'https://demo-8787.inc1.devtunnels.ms///' } });
assert.equal(r.status, 200);
assert.equal(r.body.syncUrl, 'https://demo-8787.inc1.devtunnels.ms');
assert.equal((await call('GET', '/v1/config')).body.syncUrl, 'https://demo-8787.inc1.devtunnels.ms');
assert.equal((await call('GET', '/admin/stats', { key: 'adm-secret' })).body.syncUrl, 'https://demo-8787.inc1.devtunnels.ms');
r = await call('POST', '/admin/sync-url', { key: 'adm-secret', body: { syncUrl: '' } });
assert.equal(r.status, 200); assert.equal(r.body.syncUrl, '');
assert.equal((await call('GET', '/v1/config')).body.syncUrl, '');

// weekly food menu digest subscriptions + cache + duplicate-week guard
assert.equal((await call('GET', '/v1/menu')).body.menu, null);
assert.equal(C.countBotSubs(db), 0);
C.setBotSub(db, T, '123456789', true);
C.setBotSub(db, T, '987654321', true);
C.setBotSub(db, T, '987654321', false);
assert.equal(C.countBotSubs(db), 1);
assert.equal(C.countAllBotUsers(db), 2);
assert.deepEqual(C.listBotSubs(db), ['123456789']);
assert.deepEqual(C.listAllBotUsers(db).sort(), ['123456789', '987654321']);
assert.equal((await call('GET', '/admin/menu-status')).status, 401);
assert.equal((await call('POST', '/admin/menu-digest', { body: { weekStart: '1405/10/05', messages: ['test'] } })).status, 401);
const sampleRawMenu = [
  { date: '1405/10/05', dayIdx: 0, dayName: 'شنبه', lunch: [{ self: 'پلی‌فود', foods: ['جوجه'] }, { self: 'سلف خواهران', foods: ['قورمه'] }], dinner: [{ self: 'سلف برادران', foods: ['ماکارونی'] }] }
];
// dry-run cache (broadcast: false) populates availableSelves without sending
r = await call('POST', '/admin/menu-digest', { key: 'adm-secret', body: { weekStart: '1405/10/05', title: 'منوی هفته', rawMenu: sampleRawMenu, broadcast: false } });
assert.equal(r.status, 200);
assert.equal(r.body.cached, true);
assert.equal(r.menuBroadcast, undefined);
assert.deepEqual((await call('GET', '/admin/menu-status', { key: 'adm-secret' })).body.availableSelves, ['پلی‌فود', 'سلف خواهران', 'سلف برادران']);
// saving selectedSelves filters menu status and broadcast
r = await call('POST', '/admin/menu-selves', { key: 'adm-secret', body: { selectedSelves: ['پلی‌فود', 'سلف برادران'] } });
assert.equal(r.status, 200);
assert.equal(r.body.filteredFoodCount, 2);
assert.equal((await call('GET', '/admin/menu-status', { key: 'adm-secret' })).body.totalFoodCount, 3);
// actual broadcast sends even if dry-run cached the same week first
r = await call('POST', '/admin/menu-digest', { key: 'adm-secret', body: { weekStart: '1405/10/05', weekEnd: '1405/10/11', title: 'منوی هفته', messages: ['<b>شنبه</b> ناهار: قورمه‌سبزی'], rawMenu: sampleRawMenu } });
assert.equal(r.status, 200);
assert.equal(r.body.subscribers, 1);
assert.deepEqual(r.menuBroadcast.subs, ['123456789']);
assert.equal(r.menuBroadcast.filteredMenu[0].lunch.length, 1);
assert.equal(r.menuBroadcast.filteredMenu[0].lunch[0].self, 'پلی‌فود');
assert.equal((await call('GET', '/v1/menu')).body.menu.weekStart, '1405/10/05');
assert.equal((await call('GET', '/admin/menu-status', { key: 'adm-secret' })).body.lastWeek, '1405/10/05');
// duplicate week guard
r = await call('POST', '/admin/menu-digest', { key: 'adm-secret', body: { weekStart: '1405/10/05', messages: ['dup'] } });
assert.equal(r.body.alreadySent, true);
assert.equal(r.menuBroadcast, undefined);
// force resend works
r = await call('POST', '/admin/menu-digest', { key: 'adm-secret', body: { weekStart: '1405/10/05', messages: ['forced'], force: true } });
assert.equal(r.menuBroadcast.messages[0], 'forced');
r = await call('POST', '/admin/menu-broadcast', { key: 'adm-secret', body: {} });
assert.equal(r.status, 200);
assert.deepEqual(r.menuBroadcast.subs, ['123456789']);
// admin Menu Studio save (per-day/per-row/customNote/title edits) & reset to original raw scan
const editedMenu = [
  { date: '1405/10/05', dayIdx: 0, dayName: 'شنبه', lunch: [{ self: 'پلی‌فود', foods: ['جوجه ویژه'] }, { self: 'سلف خواهران', foods: ['قورمه'] }], dinner: [{ self: 'سلف برادران', foods: ['ماکارونی'], disabled: true }] },
  { date: '1405/10/06', dayIdx: 1, dayName: 'یکشنبه', disabled: true, lunch: [{ self: 'پلی‌فود', foods: ['کوبیده'] }], dinner: [] }
];
r = await call('POST', '/admin/menu-save', { key: 'adm-secret', body: { title: 'منوی ویرایش‌شده', customNote: 'مهلت تا چهارشنبه', selectedSelves: ['پلی‌فود'], rawMenu: editedMenu } });
assert.equal(r.status, 200);
assert.equal(r.body.title, 'منوی ویرایش‌شده');
assert.equal(r.body.customNote, 'مهلت تا چهارشنبه');
assert.equal(r.body.filteredFoodCount, 1);
const msAfterSave = (await call('GET', '/admin/menu-status', { key: 'adm-secret' })).body;
assert.equal(msAfterSave.hasOriginal, true);
assert.equal(msAfterSave.rawMenu.length, 2);
assert.equal(msAfterSave.customNote, 'مهلت تا چهارشنبه');
r = await call('POST', '/admin/menu-reset', { key: 'adm-secret', body: {} });
assert.equal(r.status, 200);
assert.equal(r.body.customNote, '');
assert.equal(r.body.rawMenu.length, 1);
assert.equal(r.body.rawMenu[0].lunch[0].foods[0], 'جوجه');
// admin bot DM broadcast targets all users or only menu subscribers
assert.equal((await call('POST', '/admin/bot-broadcast', { body: { text: 'x' } })).status, 401);
assert.equal((await call('POST', '/admin/bot-broadcast', { key: 'adm-secret', body: { text: '  ' } })).body.error, 'empty');
r = await call('POST', '/admin/bot-broadcast', { key: 'adm-secret', body: { text: 'اطلاعیه برای همه', audience: 'all' } });
assert.equal(r.status, 200);
assert.equal(r.body.totalTargets, 2);
assert.deepEqual(r.botBroadcast.chatIds.sort(), ['123456789', '987654321']);
r = await call('POST', '/admin/bot-broadcast', { key: 'adm-secret', body: { text: 'اطلاعیه برای مشترکین', audience: 'menu_subs', attachAppButton: false } });
assert.equal(r.body.totalTargets, 1);
assert.equal(r.botBroadcast.attachAppButton, false);
C.removeBotSub(db, '123456789');
C.removeBotSub(db, '987654321');
assert.equal(C.countBotSubs(db), 0);
assert.equal(C.countAllBotUsers(db), 0);

// a member erases their device (and linked sessions/likes)
const f = await reg(); await call('POST', '/v1/nick', { token: f.token, body: { nick: 'رفتنی' } }); T += 3000;
await call('POST', '/v1/messages', { token: f.token, body: { text: 'خداحافظ' } });
assert.equal((await call('POST', '/v1/forget', { token: f.token })).status, 200);
assert.equal((await call('GET', '/v1/me', { token: f.token })).status, 401);
assert.equal(db.all("SELECT COUNT(*) AS n FROM messages WHERE nick = 'رفتنی'")[0].n, 0);
assert.equal(db.all("SELECT COUNT(*) AS n FROM devices WHERE nick = 'رفتنی'")[0].n, 0);
const g = await reg(); assert.equal((await call('POST', '/v1/nick', { token: g.token, body: { nick: 'رفتنی' } })).status, 200);
console.log('CHAT CORE OK');
