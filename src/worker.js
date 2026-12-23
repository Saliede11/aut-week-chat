import { DurableObject } from 'cloudflare:workers';
import { api } from './api.js';
import * as C from './core.js';
import { reply, parseCommand, parseMenuCallback, buildMenuKeyboard, buildInteractiveMenuView, sendMenuChunks, broadcastMenuDigest, broadcastInteractiveMenu, broadcastAnnouncement, BOT_TEXT, hookOk, setup, tgApi, DEFAULT_WEB_URL } from './bot.js';
import { probe } from './probe.js';
import { loginTest } from './logintest.js';
import { ADMIN_HTML } from './admin-ui.js';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, x-tg-init, x-aw-platform, x-aw-os, x-aw-app',
  'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'access-control-max-age': '86400',
};
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...CORS } });

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const url = new URL(request.url);
    if (url.pathname === '/' || url.pathname === '/health') return json({ ok: true, service: 'aut-week-chat' });
    if (url.pathname === '/admin' && request.method === 'GET') {
      return new Response(ADMIN_HTML, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
    }
    const adminOk = async () => {
      const key = (request.headers.get('authorization') || '').replace(/^Bearer /i, '');
      return !!env.ADMIN_KEY && !!key && (await C.sha256(key)) === (await C.sha256(env.ADMIN_KEY));
    };
    if (url.pathname === '/tg/hook' && request.method === 'POST') {
      if (!(await hookOk(request.headers.get('x-telegram-bot-api-secret-token'), env.BOT_TOKEN))) return json({ error: 'unauthorized' }, 401);
      const stub = env.ROOM.get(env.ROOM.idFromName('main'));
      return await stub.fetch(new Request(request.url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-aw-hook': '1' }, body: await request.text() }));
    }
    if (url.pathname === '/admin/tg-setup' && request.method === 'POST') {
      if (!(await adminOk())) return json({ error: 'unauthorized' }, 401);
      if (!env.BOT_TOKEN) return json({ error: 'tg_not_configured' }, 400);
      let body = {}; try { body = await request.json(); } catch (_) {}
      const webUrl = (body && body.webUrl) || env.WEB_URL || DEFAULT_WEB_URL;
      return json(await setup({ token: env.BOT_TOKEN, webUrl, hookUrl: url.origin + '/tg/hook' }));
    }
    if (url.pathname === '/admin/probe' && request.method === 'POST') {
      if (!(await adminOk())) return json({ error: 'unauthorized' }, 401);
      let body = {}; try { body = await request.json(); } catch (_) {}
      return json(await probe(body && body.url ? body.url : 'https://food.aut.ac.ir/'));
    }
    if (url.pathname === '/admin/login-test' && request.method === 'POST') {
      if (!(await adminOk())) return json({ error: 'unauthorized' }, 401);
      let body = {}; try { body = await request.json(); } catch (_) {}
      return json(await loginTest(body || {}));
    }
    const stub = env.ROOM.get(env.ROOM.idFromName('main'));
    const h = new Headers(request.headers);
    h.delete('x-iph');
    if (url.pathname === '/v1/register' || (url.pathname.startsWith('/relay/') && request.method === 'PUT')) {
      const ip = request.headers.get('cf-connecting-ip') || '';
      h.set('x-iph', (await C.sha256(ip + '|' + C.dayKey(Date.now()) + '|' + (env.ADMIN_KEY || ''))).slice(0, 24));
    }
    const res = await stub.fetch(new Request(request, { headers: h }));
    if (res.status === 101) return res;
    const out = new Response(res.body, res);
    for (const k in CORS) out.headers.set(k, CORS[k]);
    return out;
  },
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const sql = ctx.storage.sql;
    this.db = { all: (q, ...p) => sql.exec(q, ...p).toArray(), run: (q, ...p) => { sql.exec(q, ...p); } };
    ctx.blockConcurrencyWhile(async () => C.migrate(this.db));
  }

  bcast(obj) {
    const s = JSON.stringify(obj);
    for (const ws of this.ctx.getWebSockets()) { try { ws.send(s); } catch (e) { /* closed */ } }
  }

  async ensureAlarm() {
    if ((await this.ctx.storage.getAlarm()) == null) await this.ctx.storage.setAlarm(Date.now() + 10 * 60 * 1000);
  }

  async alarm() {
    C.purge(this.db, Date.now());
    if (this.db.all('SELECT 1 AS x FROM messages LIMIT 1').length || this.db.all('SELECT 1 AS x FROM relay LIMIT 1').length) await this.ensureAlarm();
  }

  async _handleTgHook(update) {
    const token = this.env.BOT_TOKEN;
    const webUrl = this.env.WEB_URL || DEFAULT_WEB_URL;
    const now = Date.now();
    if (!token || !update) return;

    // Handle inline glass menu navigation & subscribe/unsubscribe buttons
    const cb = update.callback_query;
    if (cb && cb.message && cb.message.chat && cb.message.chat.type === 'private') {
      const chatId = cb.message.chat.id;
      const parsedCb = parseMenuCallback(cb.data);
      if (parsedCb && parsedCb.kind === 'menu') {
        const cur = C.getMenuDigest(this.db);
        const selectedSelves = C.getSelectedSelves(this.db);
        const filteredMenu = cur ? C.filterRawMenu(cur.rawMenu, selectedSelves) : [];
        const sub = C.getBotSub(this.db, chatId) !== false;
        const view = buildInteractiveMenuView({
          digest: cur,
          filteredMenu,
          dayIdx: parsedCb.dayIdx,
          meal: parsedCb.meal,
          view: parsedCb.view,
          webUrl,
          subscribed: sub
        });
        await tgApi(token, 'answerCallbackQuery', {
          callback_query_id: cb.id,
          ...(view ? {} : { text: 'منوی فعالی برای نمایش پیدا نشد.' })
        });
        if (view) {
          await tgApi(token, 'editMessageText', {
            chat_id: chatId,
            message_id: cb.message.message_id,
            ...view
          });
        }
        return;
      }
      if (parsedCb && parsedCb.kind === 'sub') {
        C.setBotSub(this.db, now, chatId, parsedCb.active);
        await tgApi(token, 'answerCallbackQuery', {
          callback_query_id: cb.id,
          text: parsedCb.active ? 'ارسال خودکار منوی هفتگی فعال شد ✓' : 'ارسال خودکار منوی هفتگی لغو شد.'
        });
        let nextMarkup = buildMenuKeyboard(webUrl, parsedCb.active);
        if (parsedCb.hasMenuState) {
          const cur = C.getMenuDigest(this.db);
          const filteredMenu = cur ? C.filterRawMenu(cur.rawMenu, C.getSelectedSelves(this.db)) : [];
          const view = buildInteractiveMenuView({
            digest: cur,
            filteredMenu,
            dayIdx: parsedCb.dayIdx,
            meal: parsedCb.meal,
            view: parsedCb.view,
            webUrl,
            subscribed: parsedCb.active
          });
          if (view && view.reply_markup) nextMarkup = view.reply_markup;
        }
        await tgApi(token, 'editMessageReplyMarkup', {
          chat_id: chatId,
          message_id: cb.message.message_id,
          reply_markup: nextMarkup
        });
      }
      return;
    }

    const parsed = parseCommand(update);
    if (!parsed) return;
    const { chatId, cmd } = parsed;

    // Register first-time bot users without overriding an explicit prior opt-out
    if (cmd === '/menu_on') {
      C.setBotSub(this.db, now, chatId, true);
    } else if (cmd === '/menu_off') {
      C.setBotSub(this.db, now, chatId, false);
    } else if (C.getBotSub(this.db, chatId) === null) {
      C.setBotSub(this.db, now, chatId, true);
    }

    if (cmd === '/menu') {
      const cur = C.getMenuDigest(this.db);
      const sub = C.getBotSub(this.db, chatId) !== false;
      const filteredMenu = cur ? C.filterRawMenu(cur.rawMenu, C.getSelectedSelves(this.db)) : [];
      const view = cur ? buildInteractiveMenuView({ digest: cur, filteredMenu, dayIdx: 0, meal: 'a', view: 'day', webUrl, subscribed: sub }) : null;
      if (view) {
        const res = await tgApi(token, 'sendMessage', { chat_id: chatId, ...view });
        if (!res.ok && res.errorCode === 403) C.removeBotSub(this.db, chatId);
      } else if (cur && cur.messages && cur.messages.length && !(cur.rawMenu && cur.rawMenu.length)) {
        const res = await sendMenuChunks(token, chatId, cur.messages, webUrl, sub);
        if (res.blocked) C.removeBotSub(this.db, chatId);
      } else {
        await tgApi(token, 'sendMessage', {
          chat_id: chatId,
          text: BOT_TEXT.menu_empty,
          reply_markup: buildMenuKeyboard(webUrl, sub)
        });
      }
      return;
    }

    const sub = C.getBotSub(this.db, chatId) !== false;
    const r = reply(update, webUrl, sub);
    if (r) await tgApi(token, 'sendMessage', r);
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/tg/hook' && request.headers.get('x-aw-hook') === '1') {
      let update = null; try { update = await request.json(); } catch (_) {}
      await this._handleTgHook(update);
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json; charset=utf-8' } });
    }
    if (url.pathname === '/v1/ws') {
      if (request.headers.get('upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    let body = null;
    if (request.method === 'POST' || request.method === 'PUT') { try { body = await request.json(); } catch (e) { body = {}; } }
    const r = await api(this.db, Date.now(), { method: request.method, path: url.pathname, search: url.searchParams, headers: request.headers, json: body }, this.env, request.headers.get('x-iph'));
    if (r.broadcast) this.bcast({ t: 'msg', m: r.broadcast });
    if (r.broadcastLike) this.bcast({ t: 'like', ...r.broadcastLike });
    if (r.menuBroadcast && this.env.BOT_TOKEN) {
      const webUrl = this.env.WEB_URL || DEFAULT_WEB_URL;
      const view = buildInteractiveMenuView({
        digest: r.menuBroadcast.digest,
        filteredMenu: r.menuBroadcast.filteredMenu,
        dayIdx: 0,
        meal: 'a',
        view: 'day',
        webUrl,
        subscribed: true
      });
      const d = view
        ? await broadcastInteractiveMenu(this.env.BOT_TOKEN, r.menuBroadcast.subs, view)
        : await broadcastMenuDigest(this.env.BOT_TOKEN, r.menuBroadcast.subs, r.menuBroadcast.messages || [], webUrl);
      for (const bid of d.blockedIds) C.removeBotSub(this.db, bid);
      r.body = { ...r.body, sent: d.sent, failed: d.failed, removedBlocked: d.blockedIds.length, mode: view ? 'interactive' : 'chunks' };
    }
    if (r.botBroadcast && this.env.BOT_TOKEN) {
      const webUrl = this.env.WEB_URL || DEFAULT_WEB_URL;
      const d = await broadcastAnnouncement(this.env.BOT_TOKEN, r.botBroadcast.chatIds, r.botBroadcast.text, {
        webUrl,
        attachAppButton: r.botBroadcast.attachAppButton !== false
      });
      for (const bid of d.blockedIds) C.removeBotSub(this.db, bid);
      r.body = { ...r.body, sent: d.sent, failed: d.failed, removedBlocked: d.blockedIds.length };
    }
    if (r.broadcast || r.relayPut) await this.ensureAlarm();
    return new Response(JSON.stringify(r.body), { status: r.status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
  }

  async webSocketMessage(ws, raw) {
    const reply = (o) => { try { ws.send(JSON.stringify(o)); } catch (e) { /* closed */ } };
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    const now = Date.now();
    try {
      if (m.t === 'ping') { reply({ t: 'pong' }); return; }
      if (m.t === 'auth') {
        const d = typeof m.init === 'string' && m.init
          ? await C.tgAuth(this.db, now, m.init, this.env, { platform: m.platform, os: m.os, app: m.app })
          : await C.auth(this.db, now, m.token);
        ws.serializeAttachment(typeof m.init === 'string' && m.init ? { init: m.init } : { tok: m.token });
        reply({ t: 'ready', me: C.me(d, now), messages: C.listMessages(this.db, now, m.since, d.id) });
        return;
      }
      const att = ws.deserializeAttachment();
      if (!att || !(att.tok || att.init)) { reply({ t: 'error', code: 'unauthorized' }); return; }
      const d = att.init ? await C.tgAuth(this.db, now, att.init, this.env) : await C.auth(this.db, now, att.tok);
      if (m.t === 'send') {
        const msg = C.postMessage(this.db, now, d, m.text);
        this.bcast({ t: 'msg', m: msg });
        reply({ t: 'me', me: C.me(d, now) });
        await this.ensureAlarm();
      } else if (m.t === 'like') {
        const res = C.toggleLike(this.db, d, m.id);
        this.bcast({ t: 'like', id: res.id, likes: res.likes });
        reply({ t: 'liked', ...res });
      } else if (m.t === 'nick') {
        C.setNick(this.db, d, m.nick);
        reply({ t: 'me', me: C.me(d, now) });
      }
    } catch (e) {
      reply({ t: 'error', code: e instanceof C.ChatError ? e.code : 'server', ...(e && e.extra ? e.extra : {}) });
    }
  }

  webSocketClose(ws, code) { try { ws.close(code, 'bye'); } catch (e) { /* already closed */ } }
}
