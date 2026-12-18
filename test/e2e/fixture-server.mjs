// E2E 용 로컬 서버: 일반 페이지, 세션 쿠키, Basic 인증, 404, 자체 서명 https,
// 그리고 리뷰 회귀용 페이지(iframe 자동 갱신, POST 결과, 다른 출처 인증 이미지, 자동 팝업).
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const page = (title, body) => `<!doctype html><meta charset="utf-8"><title>${title}</title>
<body style="font:20px system-ui;margin:16px;background:#f5f7fa;color:#123"><h1>${title}</h1>${body}
<p>${new Date().toLocaleTimeString()}</p><div style="height:3000px"></div></body>`;

export async function startFixtures() {
  const hits = {};
  const cookies = {};
  const record = (req) => {
    const p = req.url.split('?')[0];
    hits[p] = (hits[p] || 0) + 1;
    (cookies[p] ||= []).push(req.headers.cookie || '');
    return p;
  };

  let altBase = '';
  const ticker = '<iframe src="/ticker" width="320" height="90"></iframe>';
  const handler = (req, res) => {
    const p = record(req);
    const send = (code, html, headers = {}) => {
      res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', ...headers });
      res.end(html);
    };
    if (p.startsWith('/page/')) return send(200, page(`Page ${p.slice(6)}`, `<p>hit ${hits[p]}</p>`));
    if (p === '/session-cookie') {
      return send(200, page('Session', `<p>cookie: ${req.headers.cookie || '(없음)'}</p>`), { 'Set-Cookie': 'sid=abc123; Path=/; HttpOnly' });
    }
    if (p === '/basic') {
      const ok = req.headers.authorization === `Basic ${Buffer.from('user:pass').toString('base64')}`;
      if (!ok) return send(401, 'unauthorized', { 'WWW-Authenticate': 'Basic realm="Fixture"' });
      return send(200, page('Basic OK', '<p>인증 성공</p>'));
    }
    if (p === '/ticker') return send(200, '<!doctype html><meta http-equiv="refresh" content="1"><body>tick ' + hits[p] + '</body>');
    if (p === '/iframe-host') return send(200, page('Iframe host', ticker));
    if (p === '/iframe-404') return send(404, page('Iframe 404', ticker));
    if (p === '/post-form') {
      return send(200, page('Post form', '<form method="post" action="/post-result"><input name="a" value="1"></form><script>document.forms[0].submit()</script>'));
    }
    if (p === '/post-result') return send(200, page('Post result', `<p>${req.method} ${hits[p]}</p>`));
    if (p === '/xorigin-img') return send(200, page('Xorigin', `<img src="${altBase}/basic" width="10" height="10">`));
    if (p === '/autopopup') {
      return send(200, page('Autopopup', `<a id="l" href="/page/78" target="_blank" style="position:fixed;left:0;top:0;width:400px;height:200px;background:#cde">CLICK</a>
<script>window.open(location.origin + '/page/77', '_blank')</script>`));
    }
    return send(404, page('Not Found', '<p>404</p>'));
  };
  const server = http.createServer(handler);
  const altServer = http.createServer(handler); // 다른 포트 = 다른 출처
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  await new Promise((r) => altServer.listen(0, '127.0.0.1', r));
  const httpBase = `http://127.0.0.1:${server.address().port}`;
  altBase = `http://127.0.0.1:${altServer.address().port}`;

  let httpsServer = null;
  let httpsBase = null;
  try {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gd-tls-'));
    const key = path.join(dir, 'key.pem');
    const cert = path.join(dir, 'cert.pem');
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '1',
      '-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1'], { stdio: 'ignore' });
    httpsServer = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, (req, res) => {
      record({ ...req, url: `/tls${req.url}`, headers: req.headers });
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(page('TLS OK', '<p>자체 서명 인증서</p>'));
    });
    await new Promise((r) => httpsServer.listen(0, '127.0.0.1', r));
    httpsBase = `https://127.0.0.1:${httpsServer.address().port}`;
  } catch {
    httpsBase = null; // openssl 없으면 인증서 시나리오 생략
  }

  return {
    httpBase,
    httpsBase,
    hits,
    cookies,
    close: () => {
      server.close();
      altServer.close();
      httpsServer?.close();
    },
  };
}
