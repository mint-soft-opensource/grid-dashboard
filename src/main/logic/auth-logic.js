// HTTP 인증 자격증명 키와, 저장값이 틀렸을 때 무한 자동 입력을 막는 가드.
export const AUTOFILL_WINDOW_MS = 10000;
export const CANCEL_SUPPRESS_MS = 10 * 60 * 1000;

const originOf = (u) => {
  try {
    const o = new URL(u).origin;
    return o === 'null' ? null : o;
  } catch {
    return null;
  }
};

/**
 * 로그인 창을 띄울 요청인가. 페이지 이동·프록시·같은 출처 요청만 묻는다.
 * 다른 출처 하위 리소스(이미지 등)가 요구하는 인증은 피싱 통로라 Chrome 처럼 막는다.
 */
export function shouldPromptAuth({ isProxy, isRequestForNavigation, requestUrl, pageUrl }) {
  if (isProxy || isRequestForNavigation) return true;
  const a = originOf(requestUrl);
  return a !== null && a === originOf(pageUrl);
}

/** 사용자가 취소한 로그인 요청은 같은 패널·대상에 대해 잠시 다시 묻지 않는다. */
export class CancelMemory {
  #until = new Map();

  cancel(wcId, key, now) {
    this.#until.set(`${wcId}|${key}`, now + CANCEL_SUPPRESS_MS);
  }

  isSuppressed(wcId, key, now) {
    const t = this.#until.get(`${wcId}|${key}`);
    return t !== undefined && now < t;
  }

  clear(wcId) {
    for (const k of this.#until.keys()) if (k.startsWith(`${wcId}|`)) this.#until.delete(k);
  }
}

export function credentialKey({ host, port, realm, scheme, isProxy }) {
  return [isProxy ? 'proxy' : 'server', String(scheme || '').toLowerCase(), host, port, realm || ''].join('|');
}

export class AutoFillGuard {
  #last = new Map();

  canAutoFill(wcId, key, now) {
    const t = this.#last.get(`${wcId}|${key}`);
    return t === undefined || now - t >= AUTOFILL_WINDOW_MS;
  }

  mark(wcId, key, now) {
    this.#last.set(`${wcId}|${key}`, now);
  }
}
