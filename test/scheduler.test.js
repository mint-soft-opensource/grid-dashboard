import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  IDLE_DEFER_MS, ERROR_RETRY_MS, effectiveIntervalMs, isDue, shouldDeferForInput,
  remainingFraction, formatRemaining,
} from '../src/shared/scheduler.js';

const base = { lastLoadedAt: 0, intervalMs: 60000, loading: false, hidden: false };

test('isDue: 주기가 지나야 true', () => {
  assert.equal(isDue({ ...base, now: 59999 }), false);
  assert.equal(isDue({ ...base, now: 60000 }), true);
});

test('isDue: 절전 복귀로 여러 주기가 지나도 한 번 새로고침 후엔 false', () => {
  const now = 10 * 3600 * 1000;
  assert.equal(isDue({ ...base, now }), true);
  assert.equal(isDue({ ...base, now, lastLoadedAt: now }), false);
});

test('isDue: 로딩 중·숨김·주기 없음·아직 로드 안 됨은 false', () => {
  assert.equal(isDue({ ...base, now: 1e9, loading: true }), false);
  assert.equal(isDue({ ...base, now: 1e9, hidden: true }), false);
  assert.equal(isDue({ ...base, now: 1e9, intervalMs: null }), false);
  assert.equal(isDue({ ...base, now: 1e9, lastLoadedAt: null }), false);
});

test('effectiveIntervalMs: 주기 있으면 그대로, 꺼진 패널은 오류 시 30초 1회', () => {
  assert.equal(effectiveIntervalMs({ refreshSec: 60, failed: false, retriedOnce: false }), 60000);
  assert.equal(effectiveIntervalMs({ refreshSec: 60, failed: true, retriedOnce: true }), 60000);
  assert.equal(effectiveIntervalMs({ refreshSec: 0, failed: false, retriedOnce: false }), null);
  assert.equal(effectiveIntervalMs({ refreshSec: 0, failed: true, retriedOnce: false }), ERROR_RETRY_MS);
  assert.equal(effectiveIntervalMs({ refreshSec: 0, failed: true, retriedOnce: true }), null);
  assert.equal(ERROR_RETRY_MS, 30000);
});

test('shouldDeferForInput: 마지막 입력 후 30초 이내면 보류', () => {
  assert.equal(IDLE_DEFER_MS, 30000);
  assert.equal(shouldDeferForInput(100000, 80000), true);
  assert.equal(shouldDeferForInput(100000, 60000), false);
  assert.equal(shouldDeferForInput(100000, 0), false);
});

test('remainingFraction: 시작 1, 절반 0.5, 지나면 0', () => {
  const r = (now) => remainingFraction({ now, lastLoadedAt: 0, intervalMs: 1000 });
  assert.equal(r(0), 1);
  assert.equal(r(500), 0.5);
  assert.equal(r(5000), 0);
  assert.equal(remainingFraction({ now: 0, lastLoadedAt: null, intervalMs: 1000 }), 0);
});

test('formatRemaining: 초·분·시간 표기', () => {
  assert.equal(formatRemaining(45000), '45초');
  assert.equal(formatRemaining(240000), '4분');
  assert.equal(formatRemaining(3900000), '1시간 5분');
  assert.equal(formatRemaining(3600000), '1시간');
  assert.equal(formatRemaining(-5), '0초');
});

import { isNetworkError, crashBackoffMs } from '../src/shared/scheduler.js';

test('isDue: 오프라인이면 보류 (리뷰 I7)', () => {
  assert.equal(isDue({ ...base, now: 1e9, offline: true }), false);
});

test('isDue: 시계가 뒤로 점프하면 바로 새로고침 (리뷰 M10)', () => {
  assert.equal(isDue({ ...base, now: 1000, lastLoadedAt: 50000 }), true);
});

test('effectiveIntervalMs: 네트워크 오류는 30초 단기 재시도, 주기가 더 짧으면 주기 (리뷰 I7)', () => {
  assert.equal(effectiveIntervalMs({ refreshSec: 3600, failed: true, retriedOnce: false, networkError: true }), 30000);
  assert.equal(effectiveIntervalMs({ refreshSec: 10, failed: true, retriedOnce: false, networkError: true }), 10000);
  assert.equal(effectiveIntervalMs({ refreshSec: 0, failed: true, retriedOnce: true, networkError: true }), 30000);
});

test('isNetworkError: 연결 부재 계열 코드만', () => {
  for (const c of [-21, -105, -106, -109, -118, -137]) assert.equal(isNetworkError(c), true, String(c));
  for (const c of [-202, -3, -2, 404, 'crash']) assert.equal(isNetworkError(c), false, String(c));
});

test('crashBackoffMs: 2초부터 두 배씩, 5분 상한 (리뷰 M9)', () => {
  assert.equal(crashBackoffMs(1), 2000);
  assert.equal(crashBackoffMs(2), 4000);
  assert.equal(crashBackoffMs(4), 16000);
  assert.equal(crashBackoffMs(20), 300000);
});
