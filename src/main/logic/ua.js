// 일부 사이트(예: Google 로그인)는 임베디드 브라우저를 막으므로 Electron·앱 토큰을 지워 일반 Chrome UA로 보이게 한다.
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function cleanUserAgent(ua, appName) {
  let out = ua.replace(/\s*Electron\/\S+/g, '');
  for (const name of new Set([appName, appName.replace(/\s+/g, '')])) {
    out = out.replace(new RegExp(`\\s*${escapeRe(name)}/\\S+`, 'g'), '');
  }
  return out.replace(/\s{2,}/g, ' ').trim();
}
