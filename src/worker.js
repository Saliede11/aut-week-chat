import { DurableObject } from 'cloudflare:workers';
import { api } from './api.js';
import * as C from './core.js';
import { probe } from './probe.js';
import { loginTest } from './logintest.js';

const CORS = {
  'access-control-allow-origin': '*', // access is by secret token in a header, never by cookies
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
    if (url.pathname === '/admin/probe') {
      // feasibility check for the maintainer only: can this server reach a university site? (no credentials, no page content returned)
      const key = (request.headers.get('authorization') || '').replace(/^Bearer /i, '');
      if (!env.ADMIN_KEY || !key || (await C.sha256(key)) !== (await C.sha256(env.ADMIN_KEY))) return json({ error: 'unauthorized' }, 401);
      const r = await probe(url.searchParams.get('url') || '');
      return json({ ...r, colo: (request.cf && request.cf.colo) || '', country: (request.cf && request.cf.country) || '' });
    }
    if (url.pathname === '/admin/login-test' && request.method === 'POST') {
      // one-off maintainer test with the maintainer's own account: nothing is stored, logged or returned except states and flags
      const key = (request.headers.get('authorization') || '').replace(/^Bearer /i, '');
      if (!env.ADMIN_KEY || !key || (await C.sha256(key)) !== (await C.sha256(env.ADMIN_KEY))) return json({ error: 'unauthorized' }, 401);
      let b = {}; try { b = await request.json(); } catch (e) { b = {}; }
      return json(await loginTest({ user: String(b.user || ''), pass: String(b.pass || ''), group: b.group, rest: b.rest }));
    }
    const stub = env.ROOM.get(env.ROOM.idFromName('main'));
    const h = new Headers(request.headers);
    h.delete('x-iph');
    if (url.pathname === '/v1/register' || (url.pathname.startsWith('/relay/') && request.method === 'PUT')) {
      // only a one-day hash of the address is kept (to slow down mass sign-ups); the address itself is never stored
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

  async fetch(request) {
    const url = new URL(request.url);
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
    if (r.broadcast || r.relayPut) await this.ensureAlarm();
    return new Response(JSON.stringify(r.body), { status: r.status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
  }

  // WebSocket (hibernating: the object sleeps, and costs nothing, while nobody talks)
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
        reply({ t: 'ready', me: C.me(d, now), messages: C.listMessages(this.db, now, m.since) });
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
