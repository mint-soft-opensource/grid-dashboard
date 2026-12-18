// 만료 시각 없는 세션 쿠키를 같은 속성의 만료 있는 쿠키로 바꿔 재시작 후에도 로그인이 유지되게 한다.
// 기능을 끄면 바꿔 둔 쿠키를 다시 세션 쿠키로 되돌린다.
export const PERSIST_DAYS = 30;

/** 같은 쿠키(도메인·경로·이름)를 가리키는 키. */
export const cookieId = (c) => `${c.domain}|${c.path || '/'}|${c.name}`;

function baseDetails(cookie) {
  const host = cookie.domain.replace(/^\./, '');
  const details = {
    url: `${cookie.secure ? 'https' : 'http'}://${host}${cookie.path || '/'}`,
    name: cookie.name,
    value: cookie.value,
    path: cookie.path || '/',
    secure: !!cookie.secure,
    httpOnly: !!cookie.httpOnly,
    sameSite: cookie.sameSite || 'unspecified',
  };
  if (!cookie.hostOnly) details.domain = cookie.domain;
  return details;
}

export function toPersistentCookie(cookie, nowSec, days = PERSIST_DAYS) {
  if (!cookie || !cookie.session) return null;
  return { ...baseDetails(cookie), expirationDate: nowSec + days * 86400 };
}

/** 만료를 빼서 브라우저(앱)를 닫으면 사라지는 세션 쿠키로 되돌린다. */
export function toSessionCookie(cookie) {
  return baseDetails(cookie);
}
