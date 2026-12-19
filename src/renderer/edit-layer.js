// 편집 모드의 포인터 조작: 패널 이동, 크기 조절(칸 합치기), 빈 칸 끌어 합치기, 경계선 비율 조절.
import { h } from './dom.js';
import { movePanel, resizePanel, adjustTrackSizes, indexAtOffset, cellRect, isPlacementValid } from '../shared/layout.js';

const DRAG_THRESHOLD_PX = 4;
const MIN_TRACK_PX = 80;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const sum = (a) => a.reduce((x, y) => x + y, 0);

/** hooks: { getDashboard(), commit(next), onEdit(id), onAddAt(rect) } */
export function attachEditLayer(view, hooks) {
  const grid = view.grid;

  const cellAt = (ev) => {
    const t = view.trackPx();
    const r = grid.getBoundingClientRect();
    return {
      x: indexAtOffset(t.cols, t.colGap, ev.clientX - r.left - t.padLeft),
      y: indexAtOffset(t.rows, t.rowGap, ev.clientY - r.top - t.padTop),
    };
  };

  const makeGhost = () => {
    const g = h('div', { class: 'ghost' });
    grid.append(g);
    return g;
  };
  const placeGhost = (g, r, valid) => {
    g.style.gridArea = `${r.y + 1} / ${r.x + 1} / span ${r.h} / span ${r.w}`;
    g.classList.toggle('invalid', !valid);
  };

  /** 포인터 캡처 + move/up 정리를 한 곳에서. 이벤트는 window 에서 받아, 끄는 도중 대상이 다시 그려져
   *  캡처가 풀려도 끝을 놓치지 않는다. 버튼이 이미 떼어진 move 는 놓친 up 으로 보고 취소로 끝낸다. */
  const track = (e, onMove, onUp) => {
    const id = e.pointerId;
    e.target.setPointerCapture(id);
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
    const move = (ev) => {
      if (ev.pointerId !== id) return;
      if (ev.buttons === 0) {
        stop();
        onUp(ev, true);
        return;
      }
      onMove(ev);
    };
    const end = (ev) => {
      if (ev.pointerId !== id) return;
      stop();
      onUp(ev, ev.type === 'pointercancel');
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  function startPanelDrag(e, id, mode) {
    const d = hooks.getDashboard();
    const p = d.panels.find((q) => q.id === id);
    if (!p) return;
    const start = cellAt(e);
    const sx = e.clientX;
    const sy = e.clientY;
    let dragging = mode === 'resize';
    let ghost = dragging ? makeGhost() : null;
    let next = null;
    let rect = { ...p };
    view.panel(id)?.el.classList.add('dragging');

    track(e, (ev) => {
      if (!dragging) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < DRAG_THRESHOLD_PX) return;
        dragging = true;
        ghost = makeGhost();
      }
      const c = cellAt(ev);
      if (mode === 'move') {
        rect = { ...p, x: clamp(p.x + c.x - start.x, 0, d.grid.cols - p.w), y: clamp(p.y + c.y - start.y, 0, d.grid.rows - p.h) };
        next = movePanel(d.grid, d.panels, id, rect.x, rect.y);
      } else {
        rect = { ...p, w: clamp(c.x - p.x + 1, 1, d.grid.cols - p.x), h: clamp(c.y - p.y + 1, 1, d.grid.rows - p.y) };
        next = resizePanel(d.grid, d.panels, id, rect.w, rect.h);
      }
      placeGhost(ghost, rect, Boolean(next));
    }, (_ev, cancelled) => {
      ghost?.remove();
      view.panel(id)?.el.classList.remove('dragging');
      if (cancelled) return;
      if (!dragging) {
        hooks.onEdit(id);
        return;
      }
      const changed = rect.x !== p.x || rect.y !== p.y || rect.w !== p.w || rect.h !== p.h;
      if (next && changed) hooks.commit({ ...d, panels: next });
    });
  }

  /** 끈 뒤 따라오는 click 하나를 삼킨다(빈 칸 버튼의 1칸 추가가 겹쳐 열리지 않게). click 이 안 오면 다음 틱에 해제. */
  const swallowNextClick = () => {
    const stop = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
    window.addEventListener('click', stop, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 0);
  };

  /** 빈 칸을 끌어 여러 칸을 고르면 그 크기로 패널 추가. 끌지 않으면 버튼 click(1칸 추가)에 맡긴다. */
  function startCellSelect(e, cell) {
    const d = hooks.getDashboard();
    const start = { x: Number(cell.dataset.x), y: Number(cell.dataset.y) };
    const sx = e.clientX;
    const sy = e.clientY;
    let ghost = null;
    let rect = null;
    let valid = false;

    track(e, (ev) => {
      if (!ghost) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < DRAG_THRESHOLD_PX) return;
        ghost = makeGhost();
      }
      rect = cellRect(start, cellAt(ev));
      valid = isPlacementValid(d.grid, d.panels, rect);
      placeGhost(ghost, rect, valid);
    }, (_ev, cancelled) => {
      if (!ghost) return;
      ghost.remove();
      swallowNextClick();
      // 끄는 도중 격자가 다시 그려졌으면(빈 칸이 바뀜) 고른 영역이 더는 맞지 않으니 취소
      if (!cancelled && valid && cell.isConnected) hooks.onAddAt(rect);
    });
  }

  function startGutterDrag(e, gutter) {
    const d = hooks.getDashboard();
    const axis = gutter.dataset.axis;
    const index = Number(gutter.dataset.index);
    const t = view.trackPx();
    const trackPx = axis === 'col' ? t.cols : t.rows;
    const sizes = axis === 'col' ? d.grid.colSizes : d.grid.rowSizes;
    const contentPx = sum(trackPx);
    const sumFr = sum(sizes);
    const start = axis === 'col' ? e.clientX : e.clientY;
    let current = sizes;
    gutter.classList.add('active');

    track(e, (ev) => {
      const delta = (axis === 'col' ? ev.clientX : ev.clientY) - start;
      current = adjustTrackSizes(sizes, index, (delta * sumFr) / contentPx, (MIN_TRACK_PX * sumFr) / contentPx);
      if (axis === 'col') view.applyTemplate(current, d.grid.rowSizes);
      else view.applyTemplate(d.grid.colSizes, current);
      view.positionGutters();
    }, (_ev, cancelled) => {
      gutter.classList.remove('active');
      if (cancelled || current === sizes) {
        view.applyTemplate(d.grid.colSizes, d.grid.rowSizes);
        view.positionGutters();
        return;
      }
      const key = axis === 'col' ? 'colSizes' : 'rowSizes';
      hooks.commit({ ...d, grid: { ...d.grid, [key]: current } });
    });
  }

  grid.addEventListener('pointerdown', (e) => {
    if (!view.editMode || e.button !== 0) return;
    const gutter = e.target.closest('.gutter');
    if (gutter) return startGutterDrag(e, gutter);
    const handle = e.target.closest('.resize-handle');
    if (handle) return startPanelDrag(e, handle.dataset.id, 'resize');
    const empty = e.target.closest('.empty-cell');
    if (empty) return startCellSelect(e, empty);
    if (e.target.closest('button')) return;
    const cover = e.target.closest('.edit-cover');
    if (cover) startPanelDrag(e, cover.dataset.id, 'move');
  });

  grid.addEventListener('dblclick', (e) => {
    const gutter = view.editMode && e.target.closest('.gutter');
    if (!gutter) return;
    const d = hooks.getDashboard();
    const key = gutter.dataset.axis === 'col' ? 'colSizes' : 'rowSizes';
    hooks.commit({ ...d, grid: { ...d.grid, [key]: d.grid[key].map(() => 1) } });
  });
}
