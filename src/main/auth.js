// HTTP 인증(Basic/Digest/NTLM, 프록시 포함): 렌더러 대화상자로 묻고, 원하면 safeStorage 로 암호화해 기억한다.
import { app, ipcMain, safeStorage } from 'electron';
import path from 'node:path';
import { AutoFillGuard, CancelMemory, credentialKey, shouldPromptAuth } from './logic/auth-logic.js';
import { readJson, writeJsonAtomic } from './store.js';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function canEncrypt() {
  if (!safeStorage.isEncryptionAvailable()) return false;
  // 리눅스에서 키링이 없으면 평문 수준(basic_text)이라 저장하지 않는다.
  if (process.platform === 'linux' && safeStorage.getSelectedStorageBackend?.() === 'basic_text') return false;
  return true;
}

export function installAuth({ userDataDir, getWindow }) {
  const file = path.join(userDataDir, 'credentials.json');
  let creds = readJson(file, (v) => ({ ok: isObj(v), value: v }), {}).value;
  const guard = new AutoFillGuard();
  const cancels = new CancelMemory();
  // 같은 대상(키)에 대한 요청은 대화상자 하나로 묶는다: key → { requestId, waiters: [{ callback, wcId }] }
  const pendingByKey = new Map();
  const keyOfRequest = new Map();
  let nextId = 1;
  const fromMainWindow = (e) => e.sender === getWindow()?.webContents;

  const stored = (key) => {
    const c = creds[key];
    if (!c || !canEncrypt()) return null;
    try {
      return { username: c.username, password: safeStorage.decryptString(Buffer.from(c.password, 'base64')) };
    } catch {
      return null;
    }
  };

  app.on('login', (event, webContents, details, authInfo, callback) => {
    event.preventDefault();
    const win = getWindow();
    if (!webContents || !win) {
      callback();
      return;
    }
    // 다른 출처의 하위 리소스(이미지 등)가 요구하는 인증은 묻지도, 저장값을 보내지도 않는다(피싱 통로).
    const allowed = shouldPromptAuth({
      isProxy: authInfo.isProxy,
      isRequestForNavigation: details?.isRequestForNavigation,
      requestUrl: details?.url,
      pageUrl: webContents.getURL(),
    });
    if (!allowed) {
      callback();
      return;
    }
    const wcId = webContents.id;
    const key = credentialKey(authInfo);
    const now = Date.now();
    if (cancels.isSuppressed(wcId, key, now)) {
      callback();
      return;
    }
    const saved = stored(key);
    if (saved && guard.canAutoFill(wcId, key, now)) {
      guard.mark(wcId, key, now);
      callback(saved.username, saved.password);
      return;
    }
    const open = pendingByKey.get(key);
    if (open) {
      open.waiters.push({ callback, wcId });
      return;
    }
    const requestId = nextId++;
    pendingByKey.set(key, { requestId, waiters: [{ callback, wcId }] });
    keyOfRequest.set(requestId, key);
    win.webContents.send('auth:request', {
      requestId, wcId, host: authInfo.host, port: authInfo.port, realm: authInfo.realm, isProxy: authInfo.isProxy,
    });
  });

  ipcMain.on('auth:respond', (e, requestId, answer) => {
    if (!fromMainWindow(e)) return;
    const key = keyOfRequest.get(requestId);
    const group = key && pendingByKey.get(key);
    if (!group) return;
    keyOfRequest.delete(requestId);
    pendingByKey.delete(key);
    const ok = answer && typeof answer.username === 'string' && typeof answer.password === 'string';
    const now = Date.now();
    for (const w of group.waiters) {
      if (ok) {
        guard.mark(w.wcId, key, now);
        w.callback(answer.username, answer.password);
      } else {
        // 취소한 패널은 10분간(또는 수동 새로고침 전까지) 다시 묻지 않는다.
        cancels.cancel(w.wcId, key, now);
        w.callback();
      }
    }
    if (ok && answer.remember && canEncrypt()) {
      creds = { ...creds, [key]: { username: answer.username, password: safeStorage.encryptString(answer.password).toString('base64') } };
      writeJsonAtomic(file, creds).catch(() => {});
    }
  });

  ipcMain.on('auth:clear-cancel', (e, wcId) => {
    if (fromMainWindow(e) && Number.isInteger(wcId)) cancels.clear(wcId);
  });

  ipcMain.handle('auth:can-remember', (e) => fromMainWindow(e) && canEncrypt());
}
