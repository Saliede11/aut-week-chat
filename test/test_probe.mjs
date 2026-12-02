import { probe, allowHost } from '../src/probe.js';
import http from 'node:http';
import assert from 'node:assert/strict';

const srv = http.createServer((q, r) => {
  if (q.url === '/login') { r.setHeader('content-type', 'text/html'); r.end('<form><input type="text" name="u"><input type="password" name="p"><img src="/captcha.png"></form>'); }
  else if (q.url === '/plain') { r.setHeader('content-type', 'text/html'); r.end('<form><input name="u"><input type=password name=p></form>'); }
  else if (q.url === '/go') { r.statusCode = 302; r.setHeader('location', '/login'); r.end(); }
  else if (q.url === '/out') { r.statusCode = 302; r.setHeader('location', 'https://evil.example.com/x'); r.end(); }
  else if (q.url === '/block') { r.statusCode = 403; r.end('Access denied'); }
  else if (q.url === '/slow') { /* never answers */ }
  else { r.statusCode = 404; r.end('no'); }
}).listen(0);
await new Promise((ok) => srv.on('listening', ok));
const port = srv.address().port;
// the probe is https-only; route its calls to the local http server
const f = (href, o) => fetch(href.replace('https://', 'http://').replace(/^(http:\/\/[^/]+)/, 'http://127.0.0.1:' + port), o);
const allow = (h) => h === 'x.aut.ac.ir';
const P = (p, extra = {}) => probe('https://x.aut.ac.ir' + p, { fetch: f, allow, timeoutMs: 800, ...extra });

assert.ok(allowHost('food.aut.ac.ir') && allowHost('aut.ac.ir'));
assert.ok(!allowHost('evilaut.ac.ir') && !allowHost('aut.ac.ir.evil.com') && !allowHost('google.com'));
assert.equal((await probe('http://x.aut.ac.ir/')).error, 'https_only');
assert.equal((await probe('https://google.com/')).error, 'host_not_allowed');
assert.equal((await probe('nonsense')).error, 'bad_url');

let r = await P('/login');
assert.equal(r.verdict, 'reachable'); assert.equal(r.flags.passwordField, true); assert.equal(r.flags.captcha, true); assert.equal(r.flags.forms, 1);
r = await P('/plain');
assert.equal(r.flags.passwordField, true); assert.equal(r.flags.captcha, false);
r = await P('/go');
assert.equal(r.hops.length, 2); assert.equal(r.hops[0].status, 302); assert.equal(r.finalStatus, 200);
r = await P('/out');
assert.equal(r.hops[r.hops.length - 1].skipped, 'outside_allowlist');
r = await P('/block');
assert.equal(r.verdict, 'blocked');
r = await P('/slow');
assert.equal(r.verdict, 'timeout');
assert.ok(!JSON.stringify(await P('/login')).includes('captcha.png'), 'no page content leaks');
srv.closeAllConnections?.(); srv.close();
console.log('probe tests ok');
