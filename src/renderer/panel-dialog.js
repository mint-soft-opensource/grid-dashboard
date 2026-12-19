// 패널 설정 대화상자: 제목, URL, 자동 새로고침, 배율, 삭제.
import { h } from './dom.js';
import { S } from './strings.js';
import { LIMITS, normalizeUrl } from '../shared/config.js';

const CUSTOM = -1;

/** @returns {Promise<{action:'save', panel} | {action:'delete'} | {action:'cancel'}>} */
export function openPanelDialog(model, { isNew }) {
  return new Promise((resolve) => {
    const presetSecs = S.refreshOptions.map(([v]) => v);
    const isPreset = presetSecs.includes(model.refreshSec);

    const title = h('input', { type: 'text', value: model.title, maxlength: String(LIMITS.maxTitleLength), placeholder: S.untitled });
    const url = h('input', { type: 'text', value: model.url, placeholder: S.urlPlaceholder, spellcheck: 'false' });
    const urlErr = h('p', { class: 'field-error', hidden: true, text: S.urlInvalid });
    const refresh = h('select', {}, S.refreshOptions.map(([v, label]) => h('option', { value: String(v), text: label })));
    refresh.value = String(isPreset ? model.refreshSec : CUSTOM);
    const custom = h('input', { type: 'number', min: String(LIMITS.minRefreshSec), max: String(LIMITS.maxRefreshSec), step: '1', value: String(model.refreshSec || 60) });
    const customWrap = h('span', { class: 'inline', hidden: refresh.value !== String(CUSTOM) }, custom, h('span', { text: S.fCustomSec }));
    const customErr = h('p', { class: 'field-error', hidden: true, text: S.customSecInvalid });
    refresh.addEventListener('change', () => {
      customWrap.hidden = refresh.value !== String(CUSTOM);
    });
    const zoom = h('select', {}, S.zoomOptions.map((z) => h('option', { value: String(z / 100), text: `${z}%` })));
    const zoomPct = Math.round(model.zoom * 100);
    if (!S.zoomOptions.includes(zoomPct)) zoom.append(h('option', { value: String(model.zoom), text: `${zoomPct}%` }));
    zoom.value = String(S.zoomOptions.includes(zoomPct) ? zoomPct / 100 : model.zoom);

    let result = { action: 'cancel' };
    const dlg = h('dialog', { class: 'dialog' },
      h('form', { method: 'dialog', onsubmit: (e) => {
        e.preventDefault();
        // 주소 칸이 비어 있으면 자리만 잡고(주소 없는 패널) 나중에 ⚙ 로 넣는다. 잘못 적은 주소만 막는다.
        const raw = url.value.trim();
        const u = raw ? normalizeUrl(raw) : '';
        urlErr.hidden = !raw || Boolean(u);
        let refreshSec = Number(refresh.value);
        if (refreshSec === CUSTOM) {
          refreshSec = Math.round(Number(custom.value));
          const ok = Number.isFinite(refreshSec) && refreshSec >= LIMITS.minRefreshSec && refreshSec <= LIMITS.maxRefreshSec;
          customErr.hidden = ok;
          if (!ok) return;
        }
        if (raw && !u) return url.focus();
        result = { action: 'save', panel: { ...model, title: title.value.trim(), url: u, refreshSec, zoom: Number(zoom.value) } };
        dlg.close();
      } },
      h('h2', { text: isNew ? S.dlgNewPanel : S.dlgEditPanel }),
      h('label', {}, h('span', { text: S.fTitle }), title),
      h('label', {}, h('span', { text: S.fUrl }), url),
      urlErr,
      h('div', { class: 'two' },
        h('label', {}, h('span', { text: S.fRefresh }), h('span', { class: 'inline' }, refresh, customWrap)),
        h('label', {}, h('span', { text: S.fZoom }), zoom)),
      customErr,
      h('div', { class: 'row dialog-actions' },
        isNew ? null : h('button', { type: 'button', class: 'btn danger', text: S.remove, onclick: () => {
          result = { action: 'delete' };
          dlg.close();
        } }),
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'btn', text: S.cancel, onclick: () => dlg.close() }),
        h('button', { type: 'submit', class: 'btn primary', text: S.save })),
      ));
    dlg.addEventListener('close', () => {
      dlg.remove();
      resolve(result);
    });
    document.body.append(dlg);
    dlg.showModal();
    (model.url ? title : url).focus();
  });
}
