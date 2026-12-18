// 작은 DOM 도우미와 토스트.
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null) el.append(c);
  return el;
}

/** action: { label, onClick } 을 주면 버튼이 붙고, 누르면 토스트가 닫힌다. */
export function toast(message, kind = 'info', ms = 4500, action = null) {
  const box = document.getElementById('toasts');
  const t = h('div', { class: `toast toast-${kind}`, role: 'status' }, h('span', { text: message }));
  if (action) {
    t.append(h('button', { class: 'btn toast-action', type: 'button', text: action.label, onclick: () => {
      t.remove();
      action.onClick();
    } }));
  }
  box.append(t);
  setTimeout(() => t.classList.add('out'), ms);
  setTimeout(() => t.remove(), ms + 400);
}

export const timeText = (ms) =>
  new Date(ms).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
