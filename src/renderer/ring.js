// 다음 새로고침까지 남은 시간을 보여주는 작은 원형 표시(패널 제목줄의 고유 요소).
const NS = 'http://www.w3.org/2000/svg';
const R = 6;
const C = 2 * Math.PI * R;

export function createRing() {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('class', 'ring');
  svg.setAttribute('aria-hidden', 'true');
  const track = document.createElementNS(NS, 'circle');
  const arc = document.createElementNS(NS, 'circle');
  for (const c of [track, arc]) {
    c.setAttribute('cx', '8');
    c.setAttribute('cy', '8');
    c.setAttribute('r', String(R));
  }
  track.setAttribute('class', 'ring-track');
  arc.setAttribute('class', 'ring-arc');
  arc.setAttribute('transform', 'rotate(-90 8 8)');
  arc.setAttribute('stroke-dasharray', `${C} ${C}`);
  svg.append(track, arc);
  return { el: svg, arc };
}

/** fraction: 1(방금 갱신) → 0(곧 갱신). null 이면 꺼짐 표시. */
export function setRing(ring, fraction) {
  ring.el.classList.toggle('off', fraction === null);
  const f = fraction === null ? 0 : fraction;
  ring.arc.setAttribute('stroke-dashoffset', String(C * (1 - f)));
}
