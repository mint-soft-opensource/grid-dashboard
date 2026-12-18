// 신뢰한 인증서 목록(편집 모드 툴바에서 연다).
import { h } from './dom.js';
import { S } from './strings.js';

export async function openCertList(api) {
  const list = h('ul', { class: 'cert-list' });
  const refill = async () => {
    const items = await api.listTrustedCerts();
    list.replaceChildren(...(items.length
      ? items.map((c) => h('li', {},
        h('div', {}, h('strong', { text: c.key }), h('p', { class: 'mono small', text: c.fingerprint })),
        h('button', { class: 'btn danger', text: S.remove, onclick: async () => {
          await api.removeTrustedCert(c.key);
          refill();
        } })))
      : [h('li', { class: 'muted', text: S.certListEmpty })]));
  };
  const dlg = h('dialog', { class: 'dialog' },
    h('h2', { text: S.certListTitle }),
    list,
    h('p', { class: 'muted small', text: S.certRemoveNote }),
    h('div', { class: 'row dialog-actions' }, h('span', { class: 'spacer' }),
      h('button', { class: 'btn primary', text: S.close, onclick: () => dlg.close() })));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  await refill();
  dlg.showModal();
}
