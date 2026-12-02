// One-off feasibility test (admin only): can this server sign in through the university's CAS page and read the
// food site's weekly table, using the maintainer's OWN account? The password is used for this one request only:
// it is never stored, never logged and never returned. The answer holds only states, status codes and yes/no flags.
import { allowHost } from './probe.js';

const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';
const dec = (s) => String(s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x2F;/g, '/').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const attr = (tag, name) => { const m = tag.match(new RegExp('\\b' + name + '\\s*=\\s*("([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i')); return m ? dec(m[2] ?? m[3] ?? m[4]) : ''; };
const CAP = /captcha|security|امنیتی|کپچا/i;

class Jar {
  constructor() { this.m = new Map(); }
  put(host, setCookies) {
    const h = this.m.get(host) || new Map();
    for (const sc of setCookies) {
      const first = sc.split(';')[0]; const i = first.indexOf('=');
      if (i < 1) continue;
      const name = first.slice(0, i).trim(), val = first.slice(i + 1).trim();
      if (/max-age=0/i.test(sc) || /expires=[^;]*1970/i.test(sc) || val === '') h.delete(name); else h.set(name, val);
    }
    this.m.set(host, h);
  }
  header(host) { const h = this.m.get(host); return h ? [...h].map(([k, v]) => k + '=' + v).join('; ') : ''; }
}

export function parseLoginForm(html, base) {
  const forms = html.match(/<form\b[\s\S]*?<\/form>/gi) || [];
  for (const f of forms) {
    if (!/<input[^>]+type\s*=\s*["']?password/i.test(f)) continue;
    const open = f.match(/<form\b[^>]*>/i)[0];
    const action = new URL(attr(open, 'action') || base, base).href;
    const fields = []; let user = '', pass = '', captcha = false;
    for (const tag of f.match(/<input\b[^>]*>/gi) || []) {
      const name = attr(tag, 'name'), type = (attr(tag, 'type') || 'text').toLowerCase(), value = attr(tag, 'value');
      if (!name) continue;
      if (type === 'password') { pass = name; continue; }
      if (type === 'hidden') { fields.push([name, value]); continue; }
      if (type === 'text' || type === 'email' || type === 'tel' || type === 'number' || type === '') {
        if (CAP.test(name + ' ' + attr(tag, 'id') + ' ' + attr(tag, 'placeholder'))) captcha = true; else if (!pass) user = name; else if (!user) user = name;
      }
    }
    if (/<img[^>]+(captcha|security|verify)[^>]*>/i.test(f)) captcha = true;
    return { action, fields, user, pass, captcha };
  }
  return null;
}

export async function loginTest({ user, pass, group = '28', rest = '14' }, { fetch: f = fetch, allow = allowHost, start = 'https://food.aut.ac.ir/', timeoutMs = 30000 } = {}) {
  const t0 = Date.now();
  if (!user || !pass) return { state: 'bad_request' };
  const jar = new Jar(), steps = [];
  let phase = 'start';
  const hop = async (url, opt = {}) => {
    let cur = new URL(url), method = opt.method || 'GET', body = opt.body, res;
    for (let i = 0; i < 10; i++) {
      if (cur.protocol !== 'https:' || !allow(cur.hostname)) { steps.push({ url: cur.host + cur.pathname, skipped: 'outside_allowlist' }); return { res: null, url: cur, text: '' }; }
      const headers = { 'user-agent': UA, accept: 'text/html,*/*;q=0.8', 'accept-language': 'fa,en;q=0.7', ...(opt.headers || {}) };
      const ck = jar.header(cur.host); if (ck) headers.cookie = ck;
      phase = 'fetch ' + cur.host + cur.pathname;
      const th = Date.now();
      const init = { method, headers, redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) };
      if (body !== undefined) init.body = body;
      res = await f(cur.href, init);
      steps.push({ t: 'headers', ms: Date.now() - th });
      jar.put(cur.host, res.headers.getSetCookie ? res.headers.getSetCookie() : (res.headers.get('set-cookie') ? [res.headers.get('set-cookie')] : []));
      steps.push({ url: cur.host + cur.pathname, status: res.status });
      const loc = res.headers.get('location');
      if (res.status >= 300 && res.status < 400 && loc) { cur = new URL(loc, cur); method = 'GET'; body = undefined; opt = { ...opt, headers: { ...(opt.headers || {}) } }; delete opt.headers['content-type']; continue; }
      phase = 'body ' + cur.host + cur.pathname;
      const text = (await res.text()).slice(0, 400000);
      steps.push({ t: 'body', ms: Date.now() - th, bytes: text.length });
      return { res, url: cur, text };
    }
    return { res: null, url: cur, text: '' };
  };
  try {
    const first = await hop(start);
    if (!first.res) return { state: 'unreachable', steps, ms: Date.now() - t0 };
    if (first.res.status === 403 || first.res.status === 429) return { state: 'blocked', steps, ms: Date.now() - t0 };
    const form = parseLoginForm(first.text, first.url.href);
    if (!form) return { state: 'no_form', steps, finalHost: first.url.host, ms: Date.now() - t0 };
    if (form.captcha) return { state: 'captcha', steps, ms: Date.now() - t0 };
    if (!form.user || !form.pass) return { state: 'no_form', steps, ms: Date.now() - t0 };
    const params = new URLSearchParams();
    for (const [k, v] of form.fields) params.set(k, v);
    params.set(form.user, user); params.set(form.pass, pass);
    const sent = await hop(form.action, { method: 'POST', body: params.toString(), headers: { 'content-type': 'application/x-www-form-urlencoded' } });
    if (!sent.res) return { state: 'unexpected', steps, ms: Date.now() - t0 };
    const again = parseLoginForm(sent.text, sent.url.href);
    if (again) return { state: again.captcha ? 'captcha_after_submit' : 'rejected', steps, finalHost: sent.url.host, ms: Date.now() - t0 };
    if (sent.url.host !== 'food.aut.ac.ir') return { state: 'unexpected', steps, finalHost: sent.url.host, ms: Date.now() - t0 };
    const home = { status: sent.res.status, bytes: sent.text.length, logout: /logout|خروج/i.test(sent.text), groupSelect: /personGroup/i.test(sent.text) };
    // the same read-only call the site makes itself when a week is shown
    const body = new URLSearchParams({ personGroupId: String(group), restId: String(rest), isKiosk: 'false' }).toString();
    const rr = await hop('https://food.aut.ac.ir/Reserves/GetCurrentReservePage', { method: 'POST', body, headers: { 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8', 'x-requested-with': 'XMLHttpRequest' } });
    const reserve = rr.res ? { status: rr.res.status, bytes: rr.text.length, hasTable: rr.text.includes('summeryTable'), redirectedAway: rr.url.host !== 'food.aut.ac.ir' } : null;
    return { state: 'ok', steps, home, reserve, ms: Date.now() - t0 };
  } catch (e) {
    return { state: e && e.name === 'TimeoutError' ? 'timeout' : 'error', phase, err: String((e && e.name) || '') + ': ' + String((e && e.message) || '').replace(/\s+/g, ' ').slice(0, 120), steps, ms: Date.now() - t0 };
  }
}
