// 세션 쿠키 강제 유지: 새 세션 쿠키를 만료 30일짜리로 다시 기록해 재시작 후에도 로그인이 남게 한다.
// 바꾼 쿠키 목록을 기억해 두었다가, 사용자가 기능을 끄면 다시 세션 쿠키로 되돌린다.
// (Partitioned/CHIPS 쿠키는 Electron 쿠키 API 에 파티션 정보가 없어 구분하지 못한다.)
import path from 'node:path';
import { cookieId, toPersistentCookie, toSessionCookie } from './logic/cookie-logic.js';
import { readJson, writeJsonAtomic } from './store.js';

const FLUSH_DELAY_MS = 5000;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function installCookiePersistence(ses, userDataDir) {
  const file = path.join(userDataDir, 'converted-cookies.json');
  const converted = new Map(Object.entries(readJson(file, (v) => ({ ok: isObj(v), value: v }), {}).value));
  let enabled = true;
  let flushTimer = null;
  const flushSoon = () => {
    clearTimeout(flushTimer);
    flushTimer = setTimeout(() => {
      ses.cookies.flushStore().catch(() => {});
      writeJsonAtomic(file, Object.fromEntries(converted)).catch(() => {});
    }, FLUSH_DELAY_MS);
  };

  ses.cookies.on('changed', (_event, cookie, cause, removed) => {
    if (removed) {
      // 사이트가 지우거나 만료된 쿠키는 목록에서도 뺀다(덮어쓰기는 곧 새 값이 들어온다).
      if (cause !== 'overwrite' && converted.delete(cookieId(cookie))) flushSoon();
      return;
    }
    if (!enabled || !cookie.session) return;
    const details = toPersistentCookie(cookie, Math.floor(Date.now() / 1000));
    if (!details) return;
    ses.cookies.set(details).then(() => {
      const { value: _v, ...meta } = cookie;
      converted.set(cookieId(cookie), meta);
      flushSoon();
    }, () => {});
  });

  async function revertAll() {
    for (const [id, meta] of converted) {
      const host = meta.domain.replace(/^\./, '');
      const url = `${meta.secure ? 'https' : 'http'}://${host}${meta.path || '/'}`;
      const current = (await ses.cookies.get({ url, name: meta.name }).catch(() => [])).find((c) => cookieId(c) === id);
      if (current && !current.session) await ses.cookies.set(toSessionCookie(current)).catch(() => {});
    }
    converted.clear();
    flushSoon();
  }

  return {
    setEnabled(on) {
      const next = Boolean(on);
      if (enabled && !next && converted.size > 0) revertAll();
      enabled = next;
    },
    flush: () => {
      clearTimeout(flushTimer);
      return Promise.all([
        ses.cookies.flushStore().catch(() => {}),
        writeJsonAtomic(file, Object.fromEntries(converted)).catch(() => {}),
      ]);
    },
  };
}
