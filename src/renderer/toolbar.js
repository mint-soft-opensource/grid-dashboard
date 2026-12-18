// 편집 모드 툴바.
import { h } from './dom.js';
import { S } from './strings.js';
import { LIMITS } from '../shared/config.js';

/** hooks: onTitle, onRows(delta), onCols(delta), onResetRatio, onCerts, onPersist(bool), onExport, onImport, onDone */
export function createToolbar(hooks) {
  const title = h('input', { type: 'text', class: 'title-input', placeholder: S.titlePlaceholder, maxlength: String(LIMITS.maxTitleLength), 'aria-label': S.titlePlaceholder, oninput: () => hooks.onTitle(title.value) });
  const rowsVal = h('output', { class: 'count' });
  const colsVal = h('output', { class: 'count' });
  const stepper = (label, out, fn) => h('span', { class: 'stepper' },
    h('span', { class: 'label', text: label }),
    h('button', { class: 'icon', 'aria-label': S.decrease(label), text: '−', onclick: () => fn(-1) }),
    out,
    h('button', { class: 'icon', 'aria-label': S.increase(label), text: '+', onclick: () => fn(1) }));
  const persist = h('input', { type: 'checkbox', onchange: () => hooks.onPersist(persist.checked) });

  const el = h('header', { id: 'toolbar' },
    title,
    stepper(S.rows, rowsVal, hooks.onRows),
    stepper(S.cols, colsVal, hooks.onCols),
    h('button', { class: 'btn', text: S.resetRatio, onclick: hooks.onResetRatio }),
    h('span', { class: 'spacer' }),
    h('label', { class: 'check' }, persist, h('span', { text: S.persistSession })),
    h('button', { class: 'btn', text: S.certManage, onclick: hooks.onCerts }),
    h('button', { class: 'btn', text: S.exportBtn, onclick: hooks.onExport }),
    h('button', { class: 'btn', text: S.importBtn, onclick: hooks.onImport }),
    h('button', { class: 'btn primary', text: S.done, onclick: hooks.onDone }));

  return {
    el,
    update(d) {
      if (document.activeElement !== title) title.value = d.title;
      rowsVal.value = String(d.grid.rows);
      colsVal.value = String(d.grid.cols);
      persist.checked = d.settings.persistSessionCookies;
    },
  };
}
