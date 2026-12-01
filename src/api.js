// HTTP-shaped rules on top of core.js. Returns { status, body, broadcast? }; knows nothing about Cloudflare.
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
    if (!path.startsWith('/v1/')) return { status: 404, body: { error: 'not_found' } };
    const d = await C.auth(db, now, (req.headers.get('authorization') || '').replace(/^Bearer /i, ''));
    if (method === 'GET' && path === '/v1/me') return ok({ me: C.me(d, now) });
    if (method === 'POST' && path === '/v1/nick') { C.setNick(db, d, (req.json || {}).nick); return ok({ me: C.me(d, now) }); }
    if (method === 'GET' && path === '/v1/messages') {
      C.purge(db, now);
      return ok({ messages: C.listMessages(db, now, req.search.get('since')), me: C.me(d, now) });
    }
    if (method === 'POST' && path === '/v1/messages') {
      const m = C.postMessage(db, now, d, (req.json || {}).text);
      return ok({ message: m, me: C.me(d, now) }, { broadcast: m });
    }
    if (method === 'POST' && path === '/v1/forget') { C.forget(db, d); return ok({ ok: true }); }
    if (method === 'POST' && path === '/v1/report') return ok({ hidden: C.report(db, d, (req.json || {}).id) });
    return { status: 404, body: { error: 'not_found' } };
  } catch (e) {
    if (e instanceof C.ChatError) return { status: e.status, body: { error: e.code, ...e.extra } };
    return { status: 500, body: { error: 'server' } };
  }
}

async function admin(db, now, req, env) {
  const key = (req.headers.get('authorization') || '').replace(/^Bearer /i, '');
  if (!env.ADMIN_KEY || !key || (await C.sha256(key)) !== (await C.sha256(env.ADMIN_KEY))) return { status: 401, body: { error: 'unauthorized' } };
  const b = req.json || {};
  if (req.path === '/admin/stats') return ok(C.stats(db, now));
  if (req.path === '/admin/devices') return ok({ devices: C.deviceList(db) });
  if (req.path === '/admin/ban') return ok({ banned: C.ban(db, b, 1) });
  if (req.path === '/admin/unban') return ok({ unbanned: C.ban(db, b, 0) });
  if (req.path === '/admin/delete') { C.removeMessage(db, b.id); return ok({ ok: true }); }
  return { status: 404, body: { error: 'not_found' } };
}
