// Feasibility probe (admin only). Asks: can THIS server reach a university site, and what does its login page look like?
// It sends no credentials and returns no page content: only status codes, host+path of redirects, and yes/no flags.

export const allowHost = (h) => h === 'aut.ac.ir' || h.endsWith('.aut.ac.ir');

const FLAGS = {
  passwordField: /<input[^>]+type\s*=\s*["']?password/i,
  captcha: /captcha|recaptcha|hcaptcha|turnstile|کپچا|کد\s*امنیتی|کد\s*تصویر/i,
  captchaImage: /<img[^>]+(captcha|security|verify)[^>]*>/i,
  wafBlock: /access denied|error 1020|attention required|request blocked|forbidden/i,
  form: /<form[\s>]/i,
};

async function readCapped(res, max) {
  if (!res.body) return '';
  const rd = res.body.getReader();
  const dec = new TextDecoder('utf-8', { fatal: false });
  let out = '', n = 0;
  while (n < max) {
    const { done, value } = await rd.read();
    if (done) break;
    n += value.length;
    out += dec.decode(value, { stream: true });
  }
  try { await rd.cancel(); } catch (e) { /* already closed */ }
  return out;
}

export async function probe(rawUrl, { fetch: f = fetch, allow = allowHost, timeoutMs = 8000, maxHops = 6 } = {}) {
  let u;
  try { u = new URL(rawUrl); } catch (e) { return { error: 'bad_url' }; }
  if (u.protocol !== 'https:') return { error: 'https_only' };
  if (!allow(u.hostname)) return { error: 'host_not_allowed' };
  const hops = [];
  const t0 = Date.now();
  let cur = u, res = null, text = '';
  for (let i = 0; i <= maxHops; i++) {
    try {
      res = await f(cur.href, {
        method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(timeoutMs),
        headers: { 'user-agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36', accept: 'text/html,*/*;q=0.8', 'accept-language': 'fa,en;q=0.7' },
      });
    } catch (e) {
      hops.push({ url: cur.host + cur.pathname, error: e && e.name === 'TimeoutError' ? 'timeout' : 'network' });
      return { verdict: e && e.name === 'TimeoutError' ? 'timeout' : 'unreachable', hops, ms: Date.now() - t0 };
    }
    hops.push({ url: cur.host + cur.pathname, status: res.status });
    const loc = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && loc) {
      try { cur = new URL(loc, cur); } catch (e) { break; }
      if (cur.protocol !== 'https:' || !allow(cur.hostname)) { hops.push({ url: cur.host + cur.pathname, skipped: 'outside_allowlist' }); break; }
      continue;
    }
    text = await readCapped(res, 200000);
    break;
  }
  const last = hops[hops.length - 1] || {};
  const ct = res ? (res.headers.get('content-type') || '').split(';')[0] : '';
  const flags = {
    passwordField: FLAGS.passwordField.test(text),
    captcha: FLAGS.captcha.test(text) || FLAGS.captchaImage.test(text),
    forms: (text.match(/<form[\s>]/gi) || []).length,
    wafBlockText: last.status >= 400 && FLAGS.wafBlock.test(text),
  };
  let verdict = 'reachable';
  if (last.status === 403 || last.status === 429 || last.status === 503 || flags.wafBlockText) verdict = 'blocked';
  else if (!(last.status >= 200 && last.status < 300)) verdict = 'other';
  return { verdict, hops, finalStatus: last.status, contentType: ct, bytes: text.length, flags, server: res ? res.headers.get('server') || '' : '', ms: Date.now() - t0 };
}
