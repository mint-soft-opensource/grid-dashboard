// HTTP 인증(Basic/Digest/NTLM, 프록시 포함) 로그인 대화상자. 여러 요청이 오면 하나씩 묻는다.
import { h } from './dom.js';
import { S } from './strings.js';

let queue = Promise.resolve();

/** @returns {Promise<{username, password, remember} | null>} */
export function askCredentials(req, { panelTitle, canRemember }) {
  const run = () => new Promise((resolve) => {
    let answer = null;
    const user = h('input', { type: 'text', autocomplete: 'username', spellcheck: 'false' });
    const pass = h('input', { type: 'password', autocomplete: 'current-password' });
    const remember = h('input', { type: 'checkbox', disabled: !canRemember });
    const where = `${req.isProxy ? `${S.authProxy} · ` : ''}${req.host}:${req.port}${req.realm ? ` · ${req.realm}` : ''}`;
    const dlg = h('dialog', { class: 'dialog' },
      h('form', { method: 'dialog', onsubmit: (e) => {
        e.preventDefault();
        answer = { username: user.value, password: pass.value, remember: remember.checked };
        dlg.close();
      } },
      h('h2', { text: S.authTitle }),
      panelTitle ? h('p', { class: 'muted', text: panelTitle }) : null,
      h('p', { class: 'mono', text: where }),
      h('label', {}, h('span', { text: S.username }), user),
      h('label', {}, h('span', { text: S.password }), pass),
      h('label', { class: 'check', title: canRemember ? '' : S.rememberUnavailable }, remember, h('span', { text: S.rememberCred })),
      canRemember ? null : h('p', { class: 'muted small', text: S.rememberUnavailable }),
      h('div', { class: 'row dialog-actions' },
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'btn', text: S.cancel, onclick: () => dlg.close() }),
        h('button', { type: 'submit', class: 'btn primary', text: S.login })),
      ));
    dlg.addEventListener('close', () => {
      dlg.remove();
      resolve(answer);
    });
    document.body.append(dlg);
    dlg.showModal();
    user.focus();
  });
  const p = queue.then(run, run);
  queue = p.catch(() => {});
  return p;
}
