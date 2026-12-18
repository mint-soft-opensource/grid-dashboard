// 대시보드 설정 로드/저장/가져오기/내보내기 IPC. 메인 창에서 온 요청만 받는다.
import { dialog, ipcMain } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';
import { defaultDashboard, validateDashboard } from '../shared/config.js';
import { readJson, writeJsonAtomicSync } from './store.js';
import { S } from '../renderer/strings.js';

const JSON_FILTERS = [{ name: S.jsonFilter, extensions: ['json'] }];

/** onSettings(settings) 는 로드·저장 때마다 호출된다(쿠키 유지 설정 반영용). */
export function registerDashboardIpc({ userDataDir, getWindow, onSettings }) {
  const file = path.join(userDataDir, 'dashboard.json');
  const fromMainWindow = (e) => e.sender === getWindow()?.webContents;

  // 작은 파일이라 동기로 쓴다: 저장이 끝나야 응답하므로 실패를 렌더러가 알 수 있고, 종료에 잘리지 않는다.
  const save = (data) => {
    const r = validateDashboard(data);
    if (!r.ok) throw new Error(r.error);
    onSettings(r.value.settings);
    writeJsonAtomicSync(file, r.value);
  };

  ipcMain.handle('dashboard:load', (e) => {
    if (!fromMainWindow(e)) throw new Error('forbidden');
    const { value, recovered } = readJson(file, validateDashboard, defaultDashboard());
    onSettings(value.settings);
    return { dashboard: value, recovered };
  });

  ipcMain.handle('dashboard:save', (e, data) => {
    if (!fromMainWindow(e)) throw new Error('forbidden');
    save(data);
  });

  // 창을 닫는 순간(beforeunload)에 남은 변경을 확실히 쓰기 위한 동기 저장.
  ipcMain.on('dashboard:save-sync', (e, data) => {
    if (!fromMainWindow(e)) {
      e.returnValue = false;
      return;
    }
    try {
      save(data);
      e.returnValue = true;
    } catch {
      e.returnValue = false;
    }
  });

  ipcMain.handle('dashboard:export', async (e, data) => {
    if (!fromMainWindow(e)) return { ok: false };
    const r = validateDashboard(data);
    if (!r.ok) return { ok: false, error: r.error };
    const res = await dialog.showSaveDialog(getWindow(), { defaultPath: 'dashboard.json', filters: JSON_FILTERS });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    try {
      await fs.writeFile(res.filePath, JSON.stringify(r.value, null, 2), 'utf8');
    } catch (err) {
      return { ok: false, error: err.message };
    }
    return { ok: true };
  });

  ipcMain.handle('dashboard:import', async (e) => {
    if (!fromMainWindow(e)) return { ok: false };
    const res = await dialog.showOpenDialog(getWindow(), { properties: ['openFile'], filters: JSON_FILTERS });
    if (res.canceled || !res.filePaths[0]) return { ok: false, canceled: true };
    let parsed;
    try {
      parsed = JSON.parse((await fs.readFile(res.filePaths[0], 'utf8')).replace(/^\uFEFF/, ''));
    } catch {
      return { ok: false, error: S.importUnreadable };
    }
    const r = validateDashboard(parsed);
    return r.ok ? { ok: true, dashboard: r.value } : { ok: false, error: r.error };
  });
}
