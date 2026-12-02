import { loginTest, parseLoginForm } from '../src/logintest.js';
import http from 'node:http';
import assert from 'node:assert/strict';

let mode = 'normal';
const sessions = new Set();
const srv = http.createServer(async (q, r) => {
  const [, host, ...rest] = q.url.split('/'); const path = '/' + rest.join('/');
  let body = ''; for await (const c of q) body += c;
  const ck = q.headers.cookie || '';
  const send = (code, h, t) => { r.writeHead(code, h); r.end(t || ''); };
  const login = (err) => `<form method="post" action="/cas/login?service=https%3A%2F%2Ffood.aut.ac.ir%2Fsignin"><input type="hidden" name="execution" value="E1S1"><input type="hidden" name="_eventId" value="submit"><input type="text" name="username">${mode === 'captcha' ? '<input type="text" name="captchaCode"><img src="/captcha.png">' : ''}<input type="password" name="password"><input type="submit" value="Login">${err || ''}</form>`;
  if (host === 'food.aut.ac.ir') {
    if (path === '/' && !ck.includes('FOOD=ok')) return send(302, { location: 'https://accounts.aut.ac.ir/cas/login?service=https%3A%2F%2Ffood.aut.ac.ir%2Fsignin' });
    if (path === '/') return send(200, { 'content-type': 'text/html' }, '<a href="/logout">خروج</a><select id="personGroupId"></select>');
    if (path.startsWith('/signin')) return send(302, { location: 'https://food.aut.ac.ir/', 'set-cookie': 'FOOD=ok; path=/; HttpOnly' });
    if (path === '/Reserves/GetCurrentReservePage') {
      if (!ck.includes('FOOD=ok')) return send(302, { location: 'https://food.aut.ac.ir/Account/Login' });
      assert.ok(body.includes('personGroupId=28') && body.includes('restId=14'));
      return send(200, { 'content-type': 'application/json' }, '{"x":"<table class=summeryTable></table>"}');
    }
  }
  if (host === 'accounts.aut.ac.ir') {
    if (path.startsWith('/cas/login') && q.method === 'GET') return send(200, { 'content-type': 'text/html', 'set-cookie': 'JSESSIONID=abc; path=/' }, login());
    if (path.startsWith('/cas/login') && q.method === 'POST') {
      if (!ck.includes('JSESSIONID=abc')) return send(400, {}, 'no session');
      const p = new URLSearchParams(body);
      if (p.get('execution') !== 'E1S1' || p.get('_eventId') !== 'submit') return send(400, {}, 'missing hidden');
      if (p.get('username') === 'stu' && p.get('password') === 's3cret!&=') return send(302, { location: 'https://food.aut.ac.ir/signin?ticket=ST-1' });
      return send(200, { 'content-type': 'text/html' }, login('<p>bad</p>'));
    }
  }
  send(404, {}, 'nf');
}).listen(0);
await new Promise((ok) => srv.on('listening', ok));
const port = srv.address().port;
const f = (href, o) => { const u = new URL(href); return fetch(`http://127.0.0.1:${port}/${u.host}${u.pathname}${u.search}`, o); };
const T = (cred) => loginTest(cred, { fetch: f, allow: (h) => h.endsWith('aut.ac.ir'), timeoutMs: 1500 });

let r = await T({ user: 'stu', pass: 's3cret!&=' });
assert.equal(r.state, 'ok'); assert.equal(r.home.logout, true); assert.equal(r.reserve.hasTable, true); assert.equal(r.reserve.status, 200);
assert.ok(r.steps.some((s) => s.url && s.url.startsWith('accounts.aut.ac.ir')));
assert.ok(!JSON.stringify(r).includes('s3cret'), 'password never echoed');
r = await T({ user: 'stu', pass: 'wrong' });
assert.equal(r.state, 'rejected');
mode = 'captcha';
r = await T({ user: 'stu', pass: 'x' });
assert.equal(r.state, 'captcha');
mode = 'normal';
assert.equal((await T({ user: '', pass: '' })).state, 'bad_request');
const pf = parseLoginForm('<form action="/a"><input name="u" type="text"><input name="p" type="password"><input type="hidden" name="h" value="a&amp;b"></form>', 'https://x.aut.ac.ir/');
assert.deepEqual([pf.user, pf.pass, pf.fields[0][1], pf.action], ['u', 'p', 'a&b', 'https://x.aut.ac.ir/a']);
assert.equal(parseLoginForm('<form><input name="q"></form>', 'https://x.aut.ac.ir/'), null);
srv.closeAllConnections?.(); srv.close();
console.log('login tests ok');
