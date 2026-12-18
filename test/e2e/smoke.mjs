// E2E 스모크: 실제 앱을 띄워 격자·새로고침·편집·재시작 유지·세션 쿠키·인증서·Basic 인증을 확인한다.
// 실행: npm run test:e2e   (인터넷 필요: github.com 표시 확인)
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { launchApp, tempUserData, ROOT } from './launch.mjs';
import { startFixtures } from './fixture-server.mjs';

const OUT = path.join(ROOT, 'test/e2e/out');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];

async function step(name, fn) {
  try {
    await fn();
    results.push(['PASS', name]);
    console.log(`PASS  ${name}`);
  } catch (e) {
    results.push(['FAIL', name]);
    console.log(`FAIL  ${name}\n      ${String(e?.message || e).split('\n')[0]}`);
  }
}

async function waitFor(fn, timeoutMs, label) {
  const end = Date.now() + timeoutMs;
  for (;;) {
    try {
      if (await fn()) return;
    } catch { /* 재시도 */ }
    if (Date.now() > end) throw new Error(`시간 초과: ${label}`);
    await sleep(250);
  }
}

const sendMenu = (app, cmd) => app.evaluate(({ BrowserWindow }, c) => BrowserWindow.getAllWindows()[0].webContents.send('menu', c), cmd);
const readDash = (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'dashboard.json'), 'utf8'));
const panelSel = (id) => `section.panel[data-id="${id}"]`;

const fx = await startFixtures();
const dir = tempUserData();
const P = (id, x, y, url, refreshSec = 0, title = '') => ({ id, x, y, w: 1, h: 1, title, url, refreshSec, zoom: 1 });
fs.writeFileSync(path.join(dir, 'dashboard.json'), JSON.stringify({
  version: 1,
  title: 'E2E 대시보드',
  grid: { rows: 2, cols: 2, colSizes: [1, 1], rowSizes: [1, 1] },
  panels: [
    P('p1', 0, 0, `${fx.httpBase}/page/1`, 5, '5초 새로고침'),
    P('p2', 1, 0, `${fx.httpBase}/session-cookie`, 0, '세션 쿠키'),
    P('p3', 0, 1, 'https://github.com/', 0, 'GitHub'),
    P('p4', 1, 1, `${fx.httpBase}/missing`, 0, '없는 페이지'),
  ],
  settings: { persistSessionCookies: true },
}));

let { app, win } = await launchApp(dir);

await step('2×2 보기 모드에 패널 4개 표시', async () => {
  await waitFor(async () => (await win.locator('section.panel').count()) === 4, 10000, '패널 4개');
  assert.equal(await win.locator('body.mode-view').count(), 1);
});

await step('5초 주기 패널이 자동 새로고침됨', async () => {
  await waitFor(() => (fx.hits['/page/1'] || 0) >= 2, 15000, '/page/1 두 번째 요청');
});

await step('iframe 차단 사이트(github.com)가 표시됨', async () => {
  await waitFor(async () => (await win.locator(`${panelSel('p3')} .dot-ok`).count()) === 1, 30000, 'github 로드 완료');
});

await step('404 응답은 빨간 점과 코드 배지', async () => {
  await waitFor(async () => (await win.locator(`${panelSel('p4')} .badge-err:not([hidden])`).textContent()) === '404', 10000, '404 배지');
});

await win.screenshot({ path: path.join(OUT, '1-view-2x2.png') });

await step('크게 보기 → Esc 로 복귀', async () => {
  await win.locator(`${panelSel('p1')} button[aria-label="크게 보기"]`).click();
  assert.equal(await win.locator(`${panelSel('p1')}.maximized`).count(), 1);
  await win.keyboard.press('Escape');
  assert.equal(await win.locator(`${panelSel('p1')}.maximized`).count(), 0);
});

const tlsUrl = fx.httpsBase ? `${fx.httpsBase}/` : null;

await step('편집 모드: 열 2개 추가 → 4×2', async () => {
  await sendMenu(app, 'toggle-edit');
  await win.locator('body.mode-edit').waitFor();
  await win.getByRole('button', { name: '열 늘리기' }).click();
  await win.getByRole('button', { name: '열 늘리기' }).click();
  await waitFor(() => readDash(dir).grid.cols === 4, 5000, 'cols 4 저장');
});

await step('빈 칸 클릭 → 새 패널 추가(자체 서명 https)', async () => {
  assert.ok(tlsUrl, 'openssl 없음 — 인증서 시나리오 생략');
  await win.locator('.empty-cell').first().click();
  const dlg = win.locator('dialog[open]');
  await dlg.locator('input[type=text]').nth(0).fill('사내 서버');
  await dlg.locator('input[type=text]').nth(1).fill(tlsUrl);
  await dlg.locator('button[type=submit]').click();
  await waitFor(() => readDash(dir).panels.length === 5, 5000, '패널 5개 저장');
});

const tlsPanel = () => win.locator(`section.panel:has(.title[title="${tlsUrl}"])`);

await step('새 패널을 2×2 로 늘리기(칸 합치기)', async () => {
  const handle = tlsPanel().locator('.resize-handle');
  const hb = await handle.boundingBox();
  const gb = await win.locator('#grid').boundingBox();
  await win.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await win.mouse.down();
  await win.mouse.move(gb.x + gb.width - 20, gb.y + gb.height - 20, { steps: 8 });
  await win.mouse.up();
  await waitFor(() => {
    const p = readDash(dir).panels.find((q) => q.url === tlsUrl);
    return p && p.w === 2 && p.h === 2;
  }, 5000, '2×2 저장');
});

await step('경계선을 끌어 열 비율 조절', async () => {
  const g = win.locator('.gutter-col').first();
  const b = await g.boundingBox();
  await win.mouse.move(b.x + b.width / 2, b.y + 40);
  await win.mouse.down();
  await win.mouse.move(b.x + b.width / 2 + 120, b.y + 40, { steps: 6 });
  await win.mouse.up();
  await waitFor(() => readDash(dir).grid.colSizes[0] > readDash(dir).grid.colSizes[1], 5000, '비율 저장');
});

await win.screenshot({ path: path.join(OUT, '2-edit-4x2-merged.png') });

await step('편집 완료 후 자체 서명 인증서 경고 → 신뢰 → 표시', async () => {
  await win.getByRole('button', { name: '완료' }).click();
  const trust = tlsPanel().locator('.overlay button', { hasText: '이 사이트 인증서 신뢰' });
  await trust.waitFor({ timeout: 10000 });
  await win.screenshot({ path: path.join(OUT, '3-cert-warning.png') });
  await trust.click();
  await waitFor(async () => (await tlsPanel().locator('.dot-ok').count()) === 1, 10000, 'https 로드 완료');
  assert.ok((fx.hits['/tls/'] || 0) >= 1);
});

await win.screenshot({ path: path.join(OUT, '4-view-4x2-merged.png') });

await step('제목 바꾸기는 창 제목에 반영', async () => {
  await sendMenu(app, 'toggle-edit');
  await win.locator('.title-input').fill('관제 화면');
  await waitFor(async () => (await win.title()) === '관제 화면', 3000, '창 제목');
  await waitFor(() => readDash(dir).title === '관제 화면', 3000, '제목 저장');
  await sendMenu(app, 'toggle-edit');
});

const cookieHitsBefore = (fx.cookies['/session-cookie'] || []).length;
await sleep(6000); // 쿠키 flush 대기
await app.close();
({ app, win } = await launchApp(dir));

await step('재시작 후 격자·합친 칸·비율·제목 유지', async () => {
  await waitFor(async () => (await win.locator('section.panel').count()) === 5, 10000, '패널 5개');
  const d = readDash(dir);
  assert.equal(d.grid.cols, 4);
  assert.equal(await win.title(), '관제 화면');
  const box = await tlsPanel().boundingBox();
  const p1 = await win.locator(panelSel('p1')).boundingBox();
  assert.ok(box.height > p1.height * 1.8, '합친 패널 높이가 두 칸');
});

await step('재시작 후 세션 쿠키 유지(강제 유지)', async () => {
  await waitFor(() => (fx.cookies['/session-cookie'] || []).length > cookieHitsBefore, 10000, '재요청');
  const last = fx.cookies['/session-cookie'].at(-1);
  assert.match(last, /sid=abc123/);
});

await step('재시작 후 신뢰한 인증서는 경고 없이 표시', async () => {
  await waitFor(async () => (await tlsPanel().locator('.dot-ok').count()) === 1, 10000, 'https 자동 허용');
});

await step('Basic 인증 대화상자 → 로그인 → 페이지 표시, 기억하기 저장', async () => {
  await sendMenu(app, 'toggle-edit');
  await win.getByRole('button', { name: '행 늘리기' }).click();
  await win.locator('.empty-cell').first().click();
  let dlg = win.locator('dialog[open]');
  await dlg.locator('input[type=text]').nth(1).fill(`${fx.httpBase}/basic`);
  await dlg.locator('button[type=submit]').click();
  await sendMenu(app, 'toggle-edit');
  dlg = win.locator('dialog[open]');
  await dlg.locator('input[autocomplete=username]').waitFor({ timeout: 10000 });
  await win.screenshot({ path: path.join(OUT, '5-basic-auth.png') });
  await dlg.locator('input[autocomplete=username]').fill('user');
  await dlg.locator('input[type=password]').fill('pass');
  const canRemember = await dlg.locator('label.check input').isEnabled();
  if (canRemember) await dlg.locator('label.check input').check();
  await dlg.locator('button[type=submit]').click();
  const basicPanel = win.locator(`section.panel:has(.title[title="${fx.httpBase}/basic"])`);
  await waitFor(async () => (await basicPanel.locator('.dot-ok').count()) === 1, 10000, 'Basic 인증 통과');
  if (canRemember) await waitFor(() => fs.existsSync(path.join(dir, 'credentials.json')), 3000, 'credentials.json');
});

await win.screenshot({ path: path.join(OUT, '6-final.png') });
await app.close();
fx.close();

const failed = results.filter(([r]) => r === 'FAIL').length;
console.log(`\n${results.length - failed}/${results.length} 통과 · 스크린샷: ${OUT}`);
process.exit(failed ? 1 : 0);
