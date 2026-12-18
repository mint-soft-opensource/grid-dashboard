// 패널 새로고침 시각 계산. 하나의 1초 틱 루프가 이 함수들로 판단한다(패널별 setInterval 없음).
import { S } from '../renderer/strings.js';

export const IDLE_DEFER_MS = 30000;
export const ERROR_RETRY_MS = 30000;
const CRASH_BACKOFF_BASE_MS = 2000;
const CRASH_BACKOFF_MAX_MS = 300000;
// 네트워크가 아직 없을 때 나는 오류(절전 복귀 직후 등). 이 경우엔 주기와 무관하게 30초 뒤 다시 시도한다.
const NETWORK_ERRORS = new Set([-21, -105, -106, -109, -118, -137]);

export const isNetworkError = (code) => NETWORK_ERRORS.has(code);

/** 페이지가 연달아 죽을 때 재생성 간격: 2초부터 두 배씩, 5분 상한. */
export const crashBackoffMs = (count) => Math.min(CRASH_BACKOFF_MAX_MS, CRASH_BACKOFF_BASE_MS * 2 ** Math.max(0, count - 1));

/** 패널에 적용할 새로고침 간격(ms). 주기가 꺼진 패널은 오류 시 한 번만 30초 뒤 재시도. */
export function effectiveIntervalMs({ refreshSec, failed, retriedOnce, networkError = false }) {
  const base = refreshSec > 0 ? refreshSec * 1000 : null;
  if (failed && networkError) return base == null ? ERROR_RETRY_MS : Math.min(base, ERROR_RETRY_MS);
  if (base != null) return base;
  if (failed && !retriedOnce) return ERROR_RETRY_MS;
  return null;
}

/** 지금 새로고침할 차례인가. 기한이 여러 번 지났어도 lastLoadedAt 기준이라 한 번만 true. */
export function isDue({ now, lastLoadedAt, intervalMs, loading, hidden, offline = false }) {
  if (intervalMs == null || loading || hidden || offline || lastLoadedAt == null) return false;
  if (now < lastLoadedAt) return true; // 시계가 뒤로 점프함 → 기다리지 않고 기준을 다시 잡는다
  return now >= lastLoadedAt + intervalMs;
}

export function shouldDeferForInput(now, lastInputAt) {
  return lastInputAt > 0 && now - lastInputAt < IDLE_DEFER_MS;
}

/** 다음 새로고침까지 남은 비율(1 → 0). 링 표시에 쓴다. */
export function remainingFraction({ now, lastLoadedAt, intervalMs }) {
  if (intervalMs == null || lastLoadedAt == null || intervalMs <= 0) return 0;
  const left = lastLoadedAt + intervalMs - now;
  return Math.min(1, Math.max(0, left / intervalMs));
}

export function formatRemaining(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s < 60) return S.secs(s);
  const m = Math.floor(s / 60);
  if (m < 60) return S.mins(m);
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return S.hours(h, rm);
}
