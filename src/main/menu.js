// 앱 메뉴와 단축키. 기본 reload 역할은 넣지 않는다(대시보드 전체가 다시 로드되므로).
import { app, Menu } from 'electron';
import { S } from '../renderer/strings.js';

export function buildMenu(send) {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    {
      label: S.menuFile,
      submenu: [isMac ? { role: 'close', label: S.menuCloseWindow } : { role: 'quit', label: S.menuQuit }],
    },
    {
      label: S.menuEdit,
      submenu: [
        { role: 'undo', label: S.menuUndo },
        { role: 'redo', label: S.menuRedo },
        { type: 'separator' },
        { role: 'cut', label: S.menuCut },
        { role: 'copy', label: S.menuCopy },
        { role: 'paste', label: S.menuPaste },
        { role: 'selectAll', label: S.menuSelectAll },
      ],
    },
    {
      label: S.menuView,
      submenu: [
        { label: S.menuEditMode, accelerator: 'CmdOrCtrl+E', click: () => send('toggle-edit') },
        { label: S.menuToggleHeaders, accelerator: 'CmdOrCtrl+Shift+H', click: () => send('toggle-headers') },
        { label: S.menuRefreshAll, accelerator: 'CmdOrCtrl+Shift+R', click: () => send('refresh-all') },
        { type: 'separator' },
        { role: 'togglefullscreen', label: S.menuFullscreen },
        ...(app.isPackaged ? [] : [{ type: 'separator' }, { role: 'toggleDevTools', label: S.menuDevTools }]),
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}
