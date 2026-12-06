import { reply, hookSecret, hookOk, setup, tgApi, DEFAULT_WEB_URL } from '../src/bot.js';
import assert from 'node:assert/strict';

const priv = (text) => ({ update_id: 1, message: { message_id: 1, chat: { id: 42, type: 'private' }, from: { id: 42 }, text } });
// replies
let r = reply(priv('/start'));
assert.equal(r.chat_id, 42); assert.ok(r.text.includes('برنامهٔ هفتگی'));
assert.equal(r.reply_markup.inline_keyboard[0][0].web_app.url, DEFAULT_WEB_URL);
assert.equal(reply(priv('/start@polycobs_bot'), 'https://x.test/').reply_markup.inline_keyboard[0][0].web_app.url, 'https://x.test/');
assert.ok(reply(priv('/start ref123')).text.includes('شروع'));
assert.ok(reply(priv('/help')).text.startsWith('راهنما'));
assert.ok(reply(priv('/privacy')).text.startsWith('حریم'));
assert.ok(reply(priv('hello')).text.includes('/help'));
// ignored updates
assert.equal(reply({ message: { chat: { id: 1, type: 'group' }, text: '/start' } }), null);
assert.equal(reply({ message: { chat: { id: 1, type: 'private' } } }), null);      // no text (sticker, photo)
assert.equal(reply({ edited_message: {} }), null);
assert.equal(reply(null), null);
assert.equal(reply(priv('')) .text.includes('/help'), true);
// secret check
const T = '123:abc';
const sec = await hookSecret(T);
assert.match(sec, /^[0-9a-f]{48}$/);   // Telegram accepts A-Z a-z 0-9 _ -, 1..256
assert.equal(await hookOk(sec, T), true);
assert.equal(await hookOk('x' + sec.slice(1), T), false);
assert.equal(await hookOk('', T), false);
assert.equal(await hookOk(sec, ''), false);
assert.notEqual(await hookSecret('other:token'), sec);
assert.ok(!sec.includes('abc'), 'secret does not contain the token');
// setup: all five calls, with the right payloads, token only in the URL path
const calls = [];
const f = async (url, o) => { calls.push({ url, body: JSON.parse(o.body) }); return { status: 200, json: async () => ({ ok: true }) }; };
const out = await setup({ token: T, hookUrl: 'https://w.test/tg/hook' }, f);
assert.deepEqual(Object.keys(out), ['setWebhook', 'setMyCommands', 'setChatMenuButton', 'setMyShortDescription', 'setMyDescription']);
assert.ok(Object.values(out).every((x) => x.ok));
assert.ok(calls.every((c) => c.url.startsWith('https://api.telegram.org/bot' + T + '/')));
const wh = calls[0].body; assert.equal(wh.url, 'https://w.test/tg/hook'); assert.equal(wh.secret_token, sec); assert.deepEqual(wh.allowed_updates, ['message']);
assert.equal(calls[2].body.menu_button.web_app.url, DEFAULT_WEB_URL); assert.equal(calls[2].body.menu_button.type, 'web_app');
assert.ok(calls[3].body.short_description.length <= 120 && calls[4].body.description.length <= 512);
assert.ok(calls[1].body.commands.every((c) => /^[a-z]{1,32}$/.test(c.command) && c.description.length >= 3 && c.description.length <= 256));
assert.ok(!JSON.stringify(out).includes(T), 'result never shows the token');
// failures are reported without throwing and without the token
const bad = async () => ({ status: 401, json: async () => ({ ok: false, description: 'Unauthorized' }) });
assert.deepEqual(await tgApi(T, 'getMe', {}, bad), { ok: false, description: 'Unauthorized' });
const down = async () => { throw new Error('boom ' + T); };
assert.deepEqual(await tgApi(T, 'getMe', {}, down), { ok: false, description: 'network' });
console.log('BOT OK');
