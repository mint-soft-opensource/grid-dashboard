// 사용자가 신뢰한 자체 서명 인증서 판단. 호스트:포트 별로 지문 하나를 기억한다.
export function hostPortOf(url) {
  const u = new URL(url);
  const secure = u.protocol === 'https:' || u.protocol === 'wss:';
  const port = u.port ? Number(u.port) : secure ? 443 : 80;
  return { host: u.hostname, port };
}

export function certKey(host, port) {
  return `${host}:${port}`;
}

/** @returns {'trusted'|'changed'|'unknown'} */
export function trustDecision(trusted, host, port, fingerprint) {
  const entry = trusted?.[certKey(host, port)];
  if (!entry) return 'unknown';
  return entry.fingerprint === fingerprint ? 'trusted' : 'changed';
}
