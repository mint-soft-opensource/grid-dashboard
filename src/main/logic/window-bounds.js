// 저장된 창 위치가 지금 연결된 모니터 안에 있는지 확인한다(분리된 모니터 위에 창이 숨는 것 방지).
const MIN_VISIBLE = 100;
const TITLE_BAR = 40;

const horizontalOverlap = (b, a) => Math.min(b.x + b.width, a.x + a.width) - Math.max(b.x, a.x);

/**
 * @param saved 저장된 {x,y,width,height} 또는 null
 * @param screenInfo {displays: {workArea}[], primary: {workArea}}
 * @returns 창 옵션. 위치를 쓸 수 없으면 x,y 를 빼서 가운데 배치되게 한다.
 */
export function restoreBounds(saved, { displays, primary }, fallback) {
  const primaryArea = (primary ?? displays[0])?.workArea ?? { x: 0, y: 0, width: fallback.width, height: fallback.height };
  const valid = saved && [saved.width, saved.height].every((n) => Number.isFinite(n) && n > 0);
  const w = valid ? saved.width : fallback.width;
  const h = valid ? saved.height : fallback.height;
  const fit = (area) => ({ width: Math.min(w, area.width), height: Math.min(h, area.height) });
  if (!valid || !Number.isFinite(saved.x) || !Number.isFinite(saved.y)) return fit(primaryArea);
  // 제목줄(창 윗변)이 어떤 모니터 안에 있어야 사용자가 창을 잡아 옮길 수 있다.
  const host = displays.find(({ workArea: a }) =>
    saved.y >= a.y && saved.y <= a.y + a.height - TITLE_BAR && horizontalOverlap(saved, a) >= MIN_VISIBLE);
  if (!host) return fit(primaryArea);
  return { x: saved.x, y: saved.y, ...fit(host.workArea) };
}
