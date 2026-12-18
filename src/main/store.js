// JSON 설정 파일 읽기/쓰기. 손상 파일은 .bak 으로 옮기고, 쓰기는 임시 파일 + rename 으로 원자적으로.
import fs from 'node:fs';
import fsp from 'node:fs/promises';

function moveAside(file) {
  try {
    fs.renameSync(file, `${file}.${Date.now()}.bak`); // 이전 백업을 덮어쓰지 않도록 시각을 붙인다
  } catch {
    // 옮기지 못해도 기본값으로 시작한다(다음 저장에서 덮어씀).
  }
}

/** @returns {{value: any, recovered: boolean}} */
export function readJson(file, validate, fallback) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    // 없음(ENOENT)이든 읽을 수 없음(EACCES·EISDIR)이든 기본값으로 시작한다. 파일은 건드리지 않는다.
    return { value: fallback, recovered: false };
  }
  try {
    const r = validate(JSON.parse(text.replace(/^\uFEFF/, '')));
    if (r.ok) return { value: r.value, recovered: false };
  } catch {
    // JSON 파싱 실패 → 아래에서 복구
  }
  moveAside(file);
  return { value: fallback, recovered: true };
}

const RETRY_CODES = new Set(['EPERM', 'EBUSY', 'EACCES']);
const RETRIES = 4;
const RETRY_MS = 50;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sleepSync = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** 종료 직전이나 작은 설정 파일처럼 끝날 때까지 기다려야 할 때 쓴다. Windows 백신 등의 잠금은 잠시 재시도. */
export function writeJsonAtomicSync(file, data) {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  for (let i = 0; ; i++) {
    try {
      fs.renameSync(tmp, file);
      return;
    } catch (e) {
      if (i >= RETRIES || !RETRY_CODES.has(e.code)) {
        fs.rmSync(tmp, { force: true });
        throw e;
      }
      sleepSync(RETRY_MS);
    }
  }
}

export async function writeJsonAtomic(file, data) {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8');
  for (let i = 0; ; i++) {
    try {
      await fsp.rename(tmp, file);
      return;
    } catch (e) {
      if (i >= RETRIES || !RETRY_CODES.has(e.code)) {
        await fsp.rm(tmp, { force: true });
        throw e;
      }
      await sleep(RETRY_MS);
    }
  }
}
