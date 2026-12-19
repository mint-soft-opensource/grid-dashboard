import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  rectsOverlap, isPlacementValid, panelAt, findFreeCell, movePanel, resizePanel,
  resizeGrid, adjustTrackSizes, indexAtOffset, cellRect,
} from '../src/shared/layout.js';

const grid = (rows, cols) => ({ rows, cols, colSizes: Array(cols).fill(1), rowSizes: Array(rows).fill(1) });
const P = (id, x, y, w = 1, h = 1) => ({ id, x, y, w, h, title: id, url: '', refreshSec: 0, zoom: 1 });

test('rectsOverlap: 맞닿기만 하면 겹침 아님', () => {
  assert.equal(rectsOverlap({ x: 0, y: 0, w: 1, h: 1 }, { x: 1, y: 0, w: 1, h: 1 }), false);
  assert.equal(rectsOverlap({ x: 0, y: 0, w: 2, h: 1 }, { x: 1, y: 0, w: 1, h: 1 }), true);
});

test('isPlacementValid: 격자 밖·겹침은 무효, 자기 자신은 무시', () => {
  const g = grid(2, 2);
  const ps = [P('a', 0, 0), P('b', 1, 1)];
  assert.equal(isPlacementValid(g, ps, { x: 1, y: 0, w: 1, h: 1 }), true);
  assert.equal(isPlacementValid(g, ps, { x: 1, y: 1, w: 1, h: 1 }), false);
  assert.equal(isPlacementValid(g, ps, { x: 0, y: 0, w: 1, h: 1 }, 'a'), true);
  assert.equal(isPlacementValid(g, ps, { x: 1, y: 0, w: 2, h: 1 }), false);
  assert.equal(isPlacementValid(g, ps, { x: 0, y: 0, w: 0, h: 1 }), false);
});

test('panelAt / findFreeCell: 걸친 칸까지 점유로 판정, 행 우선 탐색', () => {
  const ps = [P('a', 0, 0, 2, 1)];
  assert.equal(panelAt(ps, 1, 0).id, 'a');
  assert.equal(panelAt(ps, 0, 1), null);
  assert.deepEqual(findFreeCell(grid(2, 2), ps), { x: 0, y: 1 });
  assert.equal(findFreeCell(grid(1, 2), ps), null);
});

test('movePanel: 빈 곳으로 이동 성공, 점유된 곳은 null, 입력 불변', () => {
  const g = grid(2, 2);
  const ps = [P('a', 0, 0), P('b', 1, 1)];
  const moved = movePanel(g, ps, 'a', 1, 0);
  assert.deepEqual(moved.find((p) => p.id === 'a'), { ...ps[0], x: 1, y: 0 });
  assert.equal(ps[0].x, 0);
  assert.equal(movePanel(g, ps, 'a', 1, 1), null);
});

test('resizePanel: 이웃과 겹치거나 격자 밖이면 null', () => {
  const g = grid(2, 2);
  assert.equal(resizePanel(g, [P('a', 0, 0), P('b', 1, 0)], 'a', 2, 1), null);
  const ok = resizePanel(g, [P('a', 0, 0), P('b', 1, 1)], 'a', 2, 1);
  assert.equal(ok.find((p) => p.id === 'a').w, 2);
  assert.equal(resizePanel(g, [P('a', 0, 0)], 'a', 3, 1), null);
});

test('resizeGrid: 줄일 때 걸친 패널은 잘라 맞춤', () => {
  const r = resizeGrid(grid(2, 4), [P('a', 2, 0, 2, 2)], 2, 3);
  assert.equal(r.ok, true);
  assert.deepEqual(r.panels[0], P('a', 2, 0, 1, 2));
  assert.equal(r.grid.cols, 3);
  assert.equal(r.grid.colSizes.length, 3);
});

test('resizeGrid: 시작 칸이 잘린 패널은 빈 칸으로 1×1 이동', () => {
  const r = resizeGrid(grid(2, 4), [P('a', 3, 1)], 2, 3);
  assert.equal(r.ok, true);
  assert.deepEqual(r.panels[0], P('a', 0, 0));
});

test('resizeGrid: 옮길 자리가 없으면 거부하고 개수 보고', () => {
  const full = [P('a', 0, 0), P('b', 1, 0), P('c', 0, 1), P('d', 1, 1)];
  assert.deepEqual(resizeGrid(grid(2, 2), full, 1, 2), { ok: false, homeless: 2 });
});

test('resizeGrid: 늘리면 새 트랙은 기존 평균 크기, 범위는 1~10으로 clamp', () => {
  const g = { rows: 1, cols: 2, colSizes: [1, 3], rowSizes: [1] };
  const r = resizeGrid(g, [], 1, 3);
  assert.deepEqual(r.grid.colSizes, [1, 3, 2]);
  assert.equal(resizeGrid(g, [], 0, 11).grid.rows, 1);
  assert.equal(resizeGrid(g, [], 0, 11).grid.cols, 10);
});

test('adjustTrackSizes: 인접 두 트랙만 바뀌고 합 유지, 최소값 보장', () => {
  assert.deepEqual(adjustTrackSizes([1, 1, 1], 0, 0.5, 0.2), [1.5, 0.5, 1]);
  assert.deepEqual(adjustTrackSizes([1, 1, 1], 0, 2, 0.2), [1.8, 0.2, 1]);
  assert.deepEqual(adjustTrackSizes([1, 1, 1], 1, -2, 0.2), [1, 0.2, 1.8]);
});

test('indexAtOffset: 간격 포함 위치를 트랙 번호로, 범위 밖은 clamp', () => {
  assert.equal(indexAtOffset([100, 200, 100], 4, 150), 1);
  assert.equal(indexAtOffset([100, 200, 100], 4, 50), 0);
  assert.equal(indexAtOffset([100, 200, 100], 4, 350), 2);
  assert.equal(indexAtOffset([100, 200, 100], 4, -5), 0);
  assert.equal(indexAtOffset([100, 200, 100], 4, 9999), 2);
});

import { gutterSegments } from '../src/shared/layout.js';

test('gutterSegments: 합친 패널이 가로지르는 경계선 구간은 뺀다', () => {
  const grid = { rows: 2, cols: 4 };
  const panels = [{ id: 'm', x: 2, y: 0, w: 2, h: 2 }, { id: 'a', x: 0, y: 0, w: 1, h: 1 }];
  const segs = gutterSegments(grid, panels);
  // 열 경계 2(2|3열 사이)는 두 행 모두 합친 패널이 덮으므로 없음
  assert.deepEqual(segs.filter((s) => s.axis === 'col').map((s) => [s.index, s.from, s.to]), [[0, 0, 2], [1, 0, 2]]);
  // 행 경계 0 은 0~1열만 남는다
  assert.deepEqual(segs.filter((s) => s.axis === 'row').map((s) => [s.index, s.from, s.to]), [[0, 0, 2]]);
});

test('gutterSegments: 가운데만 막히면 위아래 두 조각', () => {
  const segs = gutterSegments({ rows: 3, cols: 2 }, [{ id: 'w', x: 0, y: 1, w: 2, h: 1 }]);
  assert.deepEqual(segs.filter((s) => s.axis === 'col').map((s) => [s.index, s.from, s.to]), [[0, 0, 1], [0, 2, 3]]);
});

test('cellRect: 두 칸을 감싸는 직사각형, 끄는 방향과 무관', () => {
  assert.deepEqual(cellRect({ x: 1, y: 0 }, { x: 2, y: 1 }), { x: 1, y: 0, w: 2, h: 2 });
  assert.deepEqual(cellRect({ x: 2, y: 1 }, { x: 1, y: 0 }), { x: 1, y: 0, w: 2, h: 2 });
  assert.deepEqual(cellRect({ x: 0, y: 2 }, { x: 0, y: 2 }), { x: 0, y: 2, w: 1, h: 1 });
  assert.deepEqual(cellRect({ x: 3, y: 0 }, { x: 0, y: 1 }), { x: 0, y: 0, w: 4, h: 2 });
});
