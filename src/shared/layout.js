// 격자 배치 계산. 입력을 바꾸지 않는 순수 함수만 둔다.
import { LIMITS } from './config.js';

const round4 = (v) => Math.round(v * 1e4) / 1e4;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function rectsOverlap(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

export function isPlacementValid(grid, panels, rect, ignoreId) {
  const { x, y, w, h } = rect;
  if (![x, y, w, h].every(Number.isInteger)) return false;
  if (x < 0 || y < 0 || w < 1 || h < 1 || x + w > grid.cols || y + h > grid.rows) return false;
  return !panels.some((p) => p.id !== ignoreId && rectsOverlap(p, rect));
}

/** 두 칸(끄는 시작·끝)을 감싸는 직사각형. 끄는 방향과 무관. */
export function cellRect(a, b) {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x) + 1, h: Math.abs(a.y - b.y) + 1 };
}

export function panelAt(panels, x, y) {
  return panels.find((p) => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h) ?? null;
}

export function findFreeCell(grid, panels) {
  for (let y = 0; y < grid.rows; y++) {
    for (let x = 0; x < grid.cols; x++) {
      if (!panelAt(panels, x, y)) return { x, y };
    }
  }
  return null;
}

function replacePanel(grid, panels, id, patch) {
  const target = panels.find((p) => p.id === id);
  if (!target) return null;
  const next = { ...target, ...patch };
  if (!isPlacementValid(grid, panels, next, id)) return null;
  return panels.map((p) => (p.id === id ? next : p));
}

export function movePanel(grid, panels, id, x, y) {
  return replacePanel(grid, panels, id, { x, y });
}

export function resizePanel(grid, panels, id, w, h) {
  return replacePanel(grid, panels, id, { w, h });
}

function resizeSizes(sizes, n) {
  if (n <= sizes.length) return sizes.slice(0, n);
  const avg = sizes.length ? round4(sizes.reduce((a, b) => a + b, 0) / sizes.length) : 1;
  return [...sizes, ...Array(n - sizes.length).fill(avg)];
}

/**
 * 행·열 수를 바꾼다. 잘리는 영역에 걸친 패널은 잘라 맞추고,
 * 시작 칸이 잘려나간 패널은 남은 빈 칸으로 1×1로 옮긴다. 자리가 없으면 거부.
 */
export function resizeGrid(grid, panels, rows, cols) {
  rows = clamp(rows, LIMITS.minTracks, LIMITS.maxTracks);
  cols = clamp(cols, LIMITS.minTracks, LIMITS.maxTracks);
  const next = {
    rows,
    cols,
    colSizes: resizeSizes(grid.colSizes, cols),
    rowSizes: resizeSizes(grid.rowSizes, rows),
  };
  const placed = new Map();
  const homeless = [];
  for (const p of panels) {
    if (p.x < cols && p.y < rows) {
      placed.set(p.id, { ...p, w: Math.min(p.w, cols - p.x), h: Math.min(p.h, rows - p.y) });
    } else {
      homeless.push(p);
    }
  }
  let missing = 0;
  for (const p of homeless) {
    const cell = findFreeCell(next, [...placed.values()]);
    if (!cell) {
      missing++;
      continue;
    }
    placed.set(p.id, { ...p, ...cell, w: 1, h: 1 });
  }
  if (missing) return { ok: false, homeless: missing };
  return { ok: true, grid: next, panels: panels.map((p) => placed.get(p.id)) };
}

/** index 와 index+1 트랙 사이 경계를 deltaFr 만큼 옮긴다. 두 트랙의 합은 유지. */
export function adjustTrackSizes(sizes, index, deltaFr, minFr) {
  const a = sizes[index];
  const b = sizes[index + 1];
  if (a === undefined || b === undefined) return sizes.slice();
  const total = a + b;
  const min = Math.min(minFr, total / 2);
  const nextA = round4(clamp(a + deltaFr, min, total - min));
  const out = sizes.slice();
  out[index] = nextA;
  out[index + 1] = round4(total - nextA);
  return out;
}

/** 격자 시작점에서 offsetPx 떨어진 위치가 몇 번째 트랙인지. 간격의 절반씩을 양쪽 트랙에 준다. */
export function indexAtOffset(trackPx, gapPx, offsetPx) {
  let edge = 0;
  for (let i = 0; i < trackPx.length - 1; i++) {
    edge += trackPx[i];
    if (offsetPx < edge + gapPx / 2) return i;
    edge += gapPx;
  }
  return Math.max(0, trackPx.length - 1);
}

/**
 * 편집 모드 경계선 손잡이 구간. 여러 칸에 걸친 패널이 가로지르는 부분은 빼서
 * 합친 패널 위로 선이 지나가지 않게 한다.
 * @returns {{axis:'col'|'row', index:number, from:number, to:number}[]} index 번째 경계, [from, to) 트랙 범위
 */
export function gutterSegments(grid, panels) {
  const segs = [];
  const scan = (axis, boundaries, length, crosses) => {
    for (let i = 0; i < boundaries; i++) {
      let from = null;
      for (let k = 0; k <= length; k++) {
        const open = k < length && !panels.some((p) => crosses(p, i, k));
        if (open && from === null) from = k;
        if (!open && from !== null) {
          segs.push({ axis, index: i, from, to: k });
          from = null;
        }
      }
    }
  };
  // 열 경계 i(i열|i+1열)를 k행에서 가로지르는 패널
  scan('col', grid.cols - 1, grid.rows, (p, i, k) => p.x <= i && p.x + p.w > i + 1 && p.y <= k && p.y + p.h > k);
  scan('row', grid.rows - 1, grid.cols, (p, i, k) => p.y <= i && p.y + p.h > i + 1 && p.x <= k && p.x + p.w > k);
  return segs;
}
