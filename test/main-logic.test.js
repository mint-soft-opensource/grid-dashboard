import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanUserAgent } from '../src/main/logic/ua.js';
import { restoreBounds } from '../src/main/logic/window-bounds.js';
import { toPersistentCookie, toSessionCookie, cookieId } from '../src/main/logic/cookie-logic.js';
import { hostPortOf, certKey, trustDecision } from '../src/main/logic/cert-logic.js';
import { credentialKey, AutoFillGuard, shouldPromptAuth, CancelMemory } from '../src/main/logic/auth-logic.js';
import { allowExternalOpen } from '../src/main/logic/input-logic.js';

test('cleanUserAgent: Electron·앱 토큰 제거, Chrome 토큰 유지', () => {
  const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) grid-dashboard/0.1.0 Chrome/140.0.7339.0 Electron/45.8.1 Safari/537.36';
  const out = cleanUserAgent(ua, 'grid-dashboard');
  assert.doesNotMatch(out, /Electron/);
  assert.doesNotMatch(out, /grid-dashboard/);
  assert.match(out, /Chrome\/140\.0\.7339\.0 Safari\/537\.36$/);
  assert.doesNotMatch(out, / {2}/);
});

const one = { workArea: { x: 0, y: 0, width: 1920, height: 1080 } };
const displays = { displays: [one], primary: one };
const fallback = { width: 1600, height: 900 };

test('restoreBounds: 분리된 모니터 위 저장 위치는 버리고 가운데 배치', () => {
  const b = restoreBounds({ x: 5000, y: 0, width: 800, height: 600 }, displays, fallback);
  assert.equal(b.x, undefined);
  assert.equal(b.y, undefined);
  assert.equal(b.width, 800);
});

test('restoreBounds: 화면 안 저장 위치는 그대로', () => {
  assert.deepEqual(restoreBounds({ x: 100, y: 50, width: 800, height: 600 }, displays, fallback), { x: 100, y: 50, width: 800, height: 600 });
});

test('restoreBounds: 저장값 없거나 화면보다 크면 기본·workArea 로 clamp', () => {
  assert.deepEqual(restoreBounds(null, displays, fallback), { width: 1600, height: 900 });
  const big = restoreBounds({ x: 0, y: 0, width: 4000, height: 3000 }, displays, fallback);
  assert.equal(big.width, 1920);
  assert.equal(big.height, 1080);
});

const sessionCookie = { name: '__Host-sid', value: 'v', domain: 'app.example.com', hostOnly: true, path: '/', secure: true, httpOnly: true, sameSite: 'lax', session: true };

test('toPersistentCookie: hostOnly 는 domain 생략, 30일 만료, 속성 유지', () => {
  const d = toPersistentCookie(sessionCookie, 1000);
  assert.equal(d.url, 'https://app.example.com/');
  assert.equal('domain' in d, false);
  assert.equal(d.expirationDate, 1000 + 30 * 86400);
  assert.deepEqual([d.name, d.value, d.path, d.secure, d.httpOnly, d.sameSite], ['__Host-sid', 'v', '/', true, true, 'lax']);
});

test('toPersistentCookie: 도메인 쿠키는 domain 유지, 선행 점 제거한 url', () => {
  const d = toPersistentCookie({ ...sessionCookie, name: 'a', domain: '.example.com', hostOnly: false, secure: false, path: '/app' }, 0);
  assert.equal(d.domain, '.example.com');
  assert.equal(d.url, 'http://example.com/app');
});

test('toPersistentCookie: 세션 쿠키가 아니면 null', () => {
  assert.equal(toPersistentCookie({ ...sessionCookie, session: false, expirationDate: 5 }, 0), null);
});

test('hostPortOf / certKey: 기본 포트 채움', () => {
  assert.deepEqual(hostPortOf('https://nas.local/x'), { host: 'nas.local', port: 443 });
  assert.deepEqual(hostPortOf('http://10.0.0.2:8080/'), { host: '10.0.0.2', port: 8080 });
  assert.equal(certKey('nas.local', 443), 'nas.local:443');
});

test('trustDecision: 같은 지문 trusted, 다른 지문 changed, 없으면 unknown', () => {
  const t = { 'nas.local:443': { fingerprint: 'sha256/A' } };
  assert.equal(trustDecision(t, 'nas.local', 443, 'sha256/A'), 'trusted');
  assert.equal(trustDecision(t, 'nas.local', 443, 'sha256/B'), 'changed');
  assert.equal(trustDecision(t, 'other', 443, 'sha256/A'), 'unknown');
});

test('credentialKey: 호스트·포트·realm·방식·프록시 구분', () => {
  const a = credentialKey({ host: 'h', port: 80, realm: 'R', scheme: 'basic', isProxy: false });
  const b = credentialKey({ host: 'h', port: 80, realm: 'R', scheme: 'basic', isProxy: true });
  assert.notEqual(a, b);
  assert.equal(a, credentialKey({ host: 'h', port: 80, realm: 'R', scheme: 'basic', isProxy: false }));
});

test('AutoFillGuard: 같은 대상 10초 내 재요청은 자동 입력 금지', () => {
  const g = new AutoFillGuard();
  assert.equal(g.canAutoFill(1, 'k', 0), true);
  g.mark(1, 'k', 0);
  assert.equal(g.canAutoFill(1, 'k', 5000), false);
  assert.equal(g.canAutoFill(2, 'k', 5000), true);
  assert.equal(g.canAutoFill(1, 'k', 11000), true);
});

test('cleanUserAgent: 공백 있는 앱 이름은 공백 뺀 토큰도 제거', () => {
  const ua = 'Mozilla/5.0 (KHTML, like Gecko) GridDashboard/0.1.0 Chrome/156.0 Safari/537.36';
  assert.equal(cleanUserAgent(ua, 'Grid Dashboard'), 'Mozilla/5.0 (KHTML, like Gecko) Chrome/156.0 Safari/537.36');
});

test('restoreBounds: 보조 모니터 위 큰 창은 주 모니터 크기로 줄이지 않음 (리뷰 I4)', () => {
  const laptop = { workArea: { x: 0, y: 0, width: 1366, height: 728 } };
  const ext = { workArea: { x: 1366, y: 0, width: 2560, height: 1400 } };
  const saved = { x: 1500, y: 100, width: 2000, height: 1200 };
  assert.deepEqual(restoreBounds(saved, { displays: [ext, laptop], primary: laptop }, fallback), saved);
});

test('restoreBounds: 제목줄이 화면 위로 벗어난 위치는 버림 (리뷰 I4)', () => {
  const b = restoreBounds({ x: 100, y: -500, width: 800, height: 600 }, displays, fallback);
  assert.equal(b.y, undefined);
});

test('hostPortOf: wss 기본 포트는 443, ws 는 80 (리뷰 I5)', () => {
  assert.deepEqual(hostPortOf('wss://nas.local/ws'), { host: 'nas.local', port: 443 });
  assert.deepEqual(hostPortOf('ws://nas.local/ws'), { host: 'nas.local', port: 80 });
});

test('shouldPromptAuth: 다른 출처 하위 리소스는 묻지 않음 (리뷰 I6)', () => {
  const base = { isProxy: false, isRequestForNavigation: false, pageUrl: 'https://news.example/' };
  assert.equal(shouldPromptAuth({ ...base, requestUrl: 'https://evil.example/x.png' }), false);
  assert.equal(shouldPromptAuth({ ...base, requestUrl: 'https://news.example/api' }), true);
  assert.equal(shouldPromptAuth({ ...base, isRequestForNavigation: true, requestUrl: 'https://nas.local/' }), true);
  assert.equal(shouldPromptAuth({ ...base, isProxy: true, requestUrl: 'https://evil.example/' }), true);
  assert.equal(shouldPromptAuth({ ...base, pageUrl: '', requestUrl: 'https://a/' }), false);
});

test('CancelMemory: 취소한 패널·대상은 10분간 다시 묻지 않고, clear 로 해제 (리뷰 M5)', () => {
  const m = new CancelMemory();
  m.cancel(1, 'k', 0);
  assert.equal(m.isSuppressed(1, 'k', 60000), true);
  assert.equal(m.isSuppressed(2, 'k', 60000), false);
  assert.equal(m.isSuppressed(1, 'k', 601000), false);
  m.cancel(1, 'k', 0);
  m.clear(1);
  assert.equal(m.isSuppressed(1, 'k', 1000), false);
});

test('allowExternalOpen: 최근 5초 내 사용자 입력이 있을 때만 외부 브라우저 열기 (리뷰 M7)', () => {
  assert.equal(allowExternalOpen(10000, 6000), true);
  assert.equal(allowExternalOpen(10000, 4000), false);
  assert.equal(allowExternalOpen(10000, 0), false);
});

test('cookieId: 도메인·경로·이름으로 같은 쿠키를 식별 (리뷰 M8)', () => {
  assert.equal(cookieId({ domain: '.ex.com', path: '/a', name: 'sid' }), '.ex.com|/a|sid');
  assert.equal(cookieId({ domain: 'ex.com', name: 'sid' }), 'ex.com|/|sid');
});

test('toSessionCookie: 만료를 빼서 다시 세션 쿠키로 (리뷰 M8)', () => {
  const c = { name: 'sid', value: 'v', domain: 'ex.com', hostOnly: true, path: '/', secure: true, httpOnly: true, sameSite: 'lax', session: false, expirationDate: 9e9 };
  assert.deepEqual(toSessionCookie(c), { url: 'https://ex.com/', name: 'sid', value: 'v', path: '/', secure: true, httpOnly: true, sameSite: 'lax' });
});
