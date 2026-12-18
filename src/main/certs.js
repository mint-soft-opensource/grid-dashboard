// 자체 서명·사설 인증서: 기본 거부, 사용자가 패널에서 신뢰한 호스트:포트+지문만 허용.
import { app, ipcMain } from 'electron';
import path from 'node:path';
import { certKey, hostPortOf, trustDecision } from './logic/cert-logic.js';
import { readJson, writeJsonAtomic } from './store.js';
import { S } from '../renderer/strings.js';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function installCerts({ userDataDir, getWindow }) {
  const file = path.join(userDataDir, 'trusted-certs.json');
  let trusted = readJson(file, (v) => ({ ok: isObj(v), value: v }), {}).value;
  const save = () => writeJsonAtomic(file, trusted);
  const fromMainWindow = (e) => e.sender === getWindow()?.webContents;

  app.on('certificate-error', (event, webContents, url, error, certificate, callback, isMainFrame) => {
    event.preventDefault();
    let hp;
    try {
      hp = hostPortOf(url);
    } catch {
      callback(false);
      return;
    }
    const decision = trustDecision(trusted, hp.host, hp.port, certificate.fingerprint);
    if (decision === 'trusted') {
      callback(true);
      return;
    }
    callback(false);
    const win = getWindow();
    if (!isMainFrame || !win || webContents.getType() !== 'webview') return;
    win.webContents.send('cert:error', {
      wcId: webContents.id,
      url,
      host: hp.host,
      port: hp.port,
      error,
      fingerprint: certificate.fingerprint,
      subject: certificate.subjectName,
      issuer: certificate.issuerName,
      validExpiry: certificate.validExpiry,
      changed: decision === 'changed',
    });
  });

  ipcMain.handle('cert:trust', (e, info) => {
    if (!fromMainWindow(e)) throw new Error(S.certInvalid);
    if (!info || typeof info.host !== 'string' || !Number.isInteger(info.port) || typeof info.fingerprint !== 'string') {
      throw new Error(S.certInvalid);
    }
    trusted = { ...trusted, [certKey(info.host, info.port)]: { fingerprint: info.fingerprint, addedAt: Date.now() } };
    return save();
  });

  ipcMain.handle('cert:list', (e) => (!fromMainWindow(e) ? [] :
    Object.entries(trusted).map(([key, v]) => ({ key, fingerprint: v.fingerprint, addedAt: v.addedAt }))));

  ipcMain.handle('cert:remove', (e, key) => {
    if (!fromMainWindow(e) || !Object.hasOwn(trusted, key)) return undefined;
    const { [key]: _removed, ...rest } = trusted;
    trusted = rest;
    return save();
  });
}
