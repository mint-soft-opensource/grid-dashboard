// README 데모 영상용 로컬 페이지. 실제 서비스 대신 관제 화면처럼 보이는 페이지를 만들어
// 남의 사이트·로고가 영상에 나오지 않고, 언제 다시 찍어도 같은 장면이 나오게 한다.
import http from 'node:http';

const base = (title, body, { dark = true, script = '' } = {}) => `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<title>${title}</title><style>
*{box-sizing:border-box}html,body{margin:0;height:100%}
body{font:14px/1.4 "Segoe UI","Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif;padding:18px 20px;
${dark ? 'background:#0f141b;color:#d9e1ea' : 'background:#f4f6f9;color:#1b2430'};overflow:hidden}
h1{margin:0 0 12px;font-size:15px;font-weight:600;letter-spacing:.02em;${dark ? 'color:#8fa1b3' : 'color:#5b6878'}}
.big{font-size:44px;font-weight:700;letter-spacing:-.02em}
.muted{${dark ? 'color:#7d8b99' : 'color:#6b7685'}}
.pill{display:inline-block;padding:2px 8px;border-radius:999px;font-size:12px;font-weight:600}
.up{background:rgba(63,185,80,.15);color:#3fb950}.down{background:rgba(248,81,73,.15);color:#f85149}
</style></head><body>${body}${script ? `<script>${script}</script>` : ''}</body></html>`;

/** 서비스 상태(밝은 테마). 새로고침할 때마다 응답 시간이 조금씩 바뀌고, 가끔 한 곳이 '지연'. */
function status(n) {
  const rows = [['API 게이트웨이', 42], ['결제', 118], ['인증', 35], ['검색', 64], ['알림', 51], ['데이터베이스', 12]];
  const slow = n % 3 === 2 ? 3 : -1;
  const li = rows.map(([name, ms], i) => {
    const v = Math.round(ms * (0.85 + ((n * 7 + i * 13) % 30) / 100));
    const bad = i === slow;
    return `<tr><td><span class="dot" style="background:${bad ? '#d29922' : '#3fb950'}"></span>${name}</td>
<td class="r">${bad ? v * 6 : v} ms</td><td class="r"><span class="pill ${bad ? 'warn' : 'up'}">${bad ? '지연' : '정상'}</span></td></tr>`;
  }).join('');
  return base('서비스 상태', `<h1>서비스 상태 · 지난 24시간 가용성 99.98%</h1>
<style>table{width:100%;border-collapse:collapse;font-size:14px}td{padding:9px 4px;border-bottom:1px solid #e3e7ed}
.r{text-align:right}.dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:9px}
.warn{background:rgba(210,153,34,.15);color:#b7791f}</style><table>${li}</table>`, { dark: false });
}

/** CPU: 페이지 안에서 1초마다 움직이는 실시간 선 그래프. */
function cpu() {
  return base('CPU', `<h1>CPU 사용률 · web-01</h1><div class="big" id="v">--%</div><div class="muted">최근 60초</div>
<svg id="g" viewBox="0 0 300 120" preserveAspectRatio="none" style="width:100%;height:calc(100% - 120px);margin-top:10px">
<defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6cb6ff" stop-opacity=".45"/><stop offset="1" stop-color="#6cb6ff" stop-opacity="0"/></linearGradient></defs>
<path id="a" fill="url(#f)"/><path id="l" fill="none" stroke="#6cb6ff" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`, {
    script: `let d=[],x=38;for(let i=0;i<60;i++){x=Math.max(8,Math.min(92,x+(Math.random()-.48)*9));d.push(x)}
function draw(){const p=d.map((v,i)=>(i*300/59).toFixed(1)+','+(120-v*1.15).toFixed(1));
l.setAttribute('d','M'+p.join('L'));a.setAttribute('d','M0,120L'+p.join('L')+'L300,120Z');v.textContent=Math.round(d.at(-1))+'%'}
draw();setInterval(()=>{x=Math.max(8,Math.min(92,x+(Math.random()-.48)*11));d.push(x);d.shift();draw()},700);`,
  });
}

/** 배포 파이프라인: 새로고침할 때마다 단계가 하나씩 진행된다. */
function deploy(n) {
  const stages = ['소스', '빌드', '테스트', '보안 검사', '배포'];
  const at = n % (stages.length + 1);
  const cells = stages.map((s, i) => {
    const st = i < at ? 'done' : i === at ? 'run' : 'wait';
    return `<div class="st ${st}"><div class="ic">${st === 'done' ? '✓' : st === 'run' ? '●' : ''}</div>${s}</div>`;
  }).join('<div class="ln"></div>');
  return base('배포 파이프라인', `<h1>배포 파이프라인 · main #${1280 + Math.floor(n / 6)}</h1>
<style>.row{display:flex;align-items:center;margin-top:26px}.st{display:flex;flex-direction:column;align-items:center;gap:8px;font-size:12px;color:#7d8b99;min-width:54px}
.ic{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font-weight:700;border:2px solid #2c3642;color:#0f141b}
.done .ic{background:#3fb950;border-color:#3fb950}.done{color:#cfe3d3}.run .ic{border-color:#d29922;color:#d29922;animation:p 1s infinite}.run{color:#e9c46a}
.ln{flex:1;height:2px;background:#2c3642;margin-bottom:22px}@keyframes p{50%{opacity:.35}}
.meta{margin-top:30px;display:grid;grid-template-columns:1fr 1fr;gap:10px}.box{background:#161d26;border-radius:8px;padding:10px 12px}</style>
<div class="row">${cells}</div><div class="meta"><div class="box"><div class="muted">진행</div><b>${at >= stages.length ? '완료' : stages[at] + ' 중'}</b></div>
<div class="box"><div class="muted">소요</div><b>${2 + at}분 ${(n * 17) % 60}초</b></div></div>`);
}

/** 세계 시각: 페이지 안에서 1초마다 바뀐다. */
function clock() {
  return base('세계 시각', `<h1>세계 시각</h1><style>.c{display:flex;justify-content:space-between;align-items:baseline;padding:10px 0;border-bottom:1px solid #1f2833}
.t{font-size:30px;font-weight:700;font-variant-numeric:tabular-nums}</style><div id="c"></div>`, {
    script: `const zs=[['서울','Asia/Seoul'],['런던','Europe/London'],['뉴욕','America/New_York'],['샌프란시스코','America/Los_Angeles']];
function t(){c.innerHTML=zs.map(([n,z])=>'<div class="c"><span class="muted">'+n+'</span><span class="t">'+new Date().toLocaleTimeString('en-GB',{timeZone:z,hourCycle:'h23'})+'</span></div>').join('')}
t();setInterval(t,1000);`,
  });
}

/** 트래픽: 합친 넓은 칸에 들어갈 막대 그래프와 핵심 수치. */
function traffic(n) {
  const bars = Array.from({ length: 48 }, (_, i) => 30 + Math.round(45 * Math.abs(Math.sin((i + n) / 6)) + ((i * 37 + n * 11) % 20)));
  return base('트래픽', `<h1>트래픽 · 지난 4시간</h1><style>.k{display:flex;gap:28px;margin-bottom:12px}.k div{display:flex;flex-direction:column}
.bars{display:flex;align-items:flex-end;gap:3px;height:calc(100% - 110px)}.bars i{flex:1;background:linear-gradient(#6cb6ff,#3d7fd9);border-radius:2px 2px 0 0;animation:g .6s ease-out both}
@keyframes g{from{transform:scaleY(0);transform-origin:bottom}}</style>
<div class="k"><div><span class="muted">요청/초</span><span class="big">${(1840 + (n * 37) % 300).toLocaleString('ko-KR')}</span></div>
<div><span class="muted">오류율</span><span class="big">0.${(n * 3) % 9 + 1}%</span></div>
<div><span class="muted">전일 대비</span><span class="big"><span class="pill up" style="font-size:22px">▲ 12%</span></span></div></div>
<div class="bars">${bars.map((b) => `<i style="height:${b}%"></i>`).join('')}</div>`);
}

const PAGES = { '/status': status, '/cpu': cpu, '/deploy': deploy, '/clock': clock, '/traffic': traffic };

export async function startDemoServer(port = 8088) {
  const hits = {};
  const server = http.createServer((req, res) => {
    const p = req.url.split('?')[0];
    const page = PAGES[p];
    if (!page) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('not found');
      return;
    }
    hits[p] = (hits[p] || 0) + 1;
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(page(hits[p]));
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve));
  return { port: server.address().port, close: () => server.close() };
}
