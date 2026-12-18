// E2E 공용: 임시 userData 로 앱을 띄운다.
import { _electron as electron } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export function tempUserData() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'gd-e2e-'));
}

export async function launchApp(userDataDir, extraEnv = {}) {
  const electronPath = (await import('electron')).default;
  const app = await electron.launch({
    executablePath: electronPath,
    args: [ROOT],
    env: { ...process.env, DASHBOARD_USER_DATA: userDataDir, ...extraEnv },
  });
  const win = await app.firstWindow();
  await win.waitForLoadState('domcontentloaded');
  return { app, win };
}
