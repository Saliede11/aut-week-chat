// HTTP-shaped rules on top of core.js. Returns { status, body, broadcast?, broadcastLike? }; knows nothing about Cloudflare.
import * as C from './core.js';

const ok = (body, extra = {}) => ({ status: 200, body, ...extra });

export async function api(db, now, req, env, ipHash) {
  try {
    const { method, path } = req;
    if (path.startsWith('/admin/')) return await admin(db, now, req, env);
    if (method === 'POST' && path === '/v1/register') {
      const b = req.json || {};
      const r = await C.register(db, now, { platform: b.platform, os: b.os, app: b.app }, ipHash);
      return ok({ token: r.token, id: r.id, me: C.me({ nick: '', qused: 0 }, now) });
    }
    if (method === 'POST' && path === '/v1/link-redeem') {
      const res = await C.redeemLinkCode(db, now, (req.json || {}).code);
      return ok(res);
    }
    if (method === 'GET' && path === '/v1/config') return ok({ syncUrl: C.getSyncUrl(db, env) });
    if (path.startsWith('/relay/')) return await relay(db, now, req, ipHash);
    if (!path.startsWith('/v1/')) return { status: 404, body: { error: 'not_found' } };
    const d = await who(db, now, req, env);
    if (path === '/v1/tg' && (method === 'POST' || method === 'GET')) return ok({ me: C.me(d, now) });
    if (method === 'GET' && path === '/v1/me') return ok({ me: C.me(d, now) });
    if (method === 'POST' && path === '/v1/nick') { C.setNick(db, d, (req.json || {}).nick); return ok({ me: C.me(d, now) }); }
    if (method === 'POST' && path === '/v1/link-code') return ok(await C.createLinkCode(db, now, d));
    if (method === 'GET' && path === '/v1/messages') {
      C.purge(db, now);
      return ok({ messages: C.listMessages(db, now, req.search.get('since'), d.id), me: C.me(d, now) });
    }
    if (method === 'POST' && path === '/v1/messages') {
      const m = C.postMessage(db, now, d, (req.json || {}).text);
      return ok({ message: m, me: C.me(d, now) }, { broadcast: m });
    }
    if (method === 'POST' && path === '/v1/like') {
      const res = C.toggleLike(db, d, (req.json || {}).id);
      return ok(res, { broadcastLike: { id: res.id, likes: res.likes } });
    }
    if (method === 'POST' && path === '/v1/forget') { C.forget(db, d); return ok({ ok: true }); }
    if (method === 'POST' && path === '/v1/report') return ok({ hidden: C.report(db, d, (req.json || {}).id) });
    return { status: 404, body: { error: 'not_found' } };
  } catch (e) {
    if (e instanceof C.ChatError) return { status: e.status, body: { error: e.code, ...e.extra } };
    return { status: 500, body: { error: 'server' } };
  }
}

export async function who(db, now, req, env) {
  const init = req.headers.get('x-tg-init');
  if (init) return C.tgAuth(db, now, init, env, { platform: req.headers.get('x-aw-platform'), os: req.headers.get('x-aw-os'), app: req.headers.get('x-aw-app') });
  return C.auth(db, now, (req.headers.get('authorization') || '').replace(/^Bearer /i, ''));
}

async function relay(db, now, req, ipHash) {
  const pair = req.path.slice('/relay/'.length);
  if (req.method === 'PUT') { await C.relayPut(db, now, pair, (req.json || {}).b, ipHash); return ok({ ok: true }, { relayPut: true }); }
  if (req.method === 'GET') { const r = await C.relayGet(db, now, pair); return ok({ b: r.b, ts: r.ts }); }
  if (req.method === 'DELETE') { await C.relayDel(db, pair); return ok({ ok: true }); }
  return { status: 405, body: { error: 'method' } };
}

async function admin(db, now, req, env) {
  const key = (req.headers.get('authorization') || '').replace(/^Bearer /i, '');
  if (!env.ADMIN_KEY || !key || (await C.sha256(key)) !== (await C.sha256(env.ADMIN_KEY))) return { status: 401, body: { error: 'unauthorized' } };
  const b = req.json || {};
  if (req.method === 'GET' && req.path === '/admin/stats') {
    return ok({ ...C.stats(db, now), hasBotToken: !!env.BOT_TOKEN, webUrl: env.WEB_URL || 'https://saliede11.github.io/aut-week-web/', syncUrl: C.getSyncUrl(db, env) });
  }
  if (req.method === 'POST' && req.path === '/admin/sync-url') {
    return ok({ syncUrl: C.setSyncUrl(db, now, b.syncUrl) });
  }
  if (req.method === 'GET' && req.path === '/admin/devices') return ok({ devices: C.deviceList(db) });
  if (req.method === 'GET' && req.path === '/admin/messages') {
    C.purge(db, now);
    return ok({ messages: C.adminMessages(db, now) });
  }
  if (req.method === 'POST' && req.path === '/admin/announce') {
    const m = C.postAdminMessage(db, now, b.text);
    return ok({ message: m }, { broadcast: m });
  }
  if (req.method === 'POST' && req.path === '/admin/reset-nick') return ok({ reset: C.resetNick(db, b.deviceId) });
  if (req.method === 'POST' && req.path === '/admin/clear-messages') { C.clearMessages(db); return ok({ ok: true }); }
  if (req.method === 'POST' && req.path === '/admin/ban') return ok({ banned: C.ban(db, b, 1) });
  if (req.method === 'POST' && req.path === '/admin/unban') return ok({ unbanned: C.ban(db, b, 0) });
  if (req.method === 'POST' && req.path === '/admin/delete') { C.removeMessage(db, b.id); return ok({ ok: true }); }
  return { status: 404, body: { error: 'not_found' } };
}
