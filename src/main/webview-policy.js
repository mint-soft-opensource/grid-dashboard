// 패널(webview)과 그 팝업 창에 적용하는 보안·탐색 정책.
import { app, shell } from 'electron';
import { allowExternalOpen } from './logic/input-logic.js';

export const PARTITION = 'persist:dashboard';
const UNRESPONSIVE_KILL_MS = 30000;
const POPUP_SIZE = { width: 600, height: 700 };
// 사용자 조작으로 보는 입력. mouseMove 같은 잦은 이벤트는 제외한다.
const USER_INPUT = new Set(['mouseDown', 'mouseWheel', 'keyDown', 'rawKeyDown', 'touchStart', 'gestureTap']);

const isHttp = (url) => /^https?:\/\//i.test(url);
const isAllowedSrc = (src) => !src || src === 'about:blank' || isHttp(src);

const popupWebPreferences = () => ({ partition: PARTITION, sandbox: true, contextIsolation: true, nodeIntegration: false });

/** 패널별 마지막 사용자 입력 시각(ms). 키 입력은 iframe 안에서 해도 잡힌다. */
const lastInput = new Map();
export const lastInputAt = (wcId) => lastInput.get(wcId) || 0;

function applyGuestPolicy(wc, onEscape) {
  const id = wc.id;
  const markInput = () => lastInput.set(id, Date.now());
  const byUser = () => allowExternalOpen(Date.now(), lastInputAt(id));
  wc.on('input-event', (_event, input) => {
    if (USER_INPUT.has(input.type)) markInput();
  });

  wc.setWindowOpenHandler(({ url, disposition }) => {
    // 사용자가 누르지 않은 새 창·새 탭(새로고침할 때마다 여는 페이지 등)은 막는다.
    if (!isHttp(url) || !byUser()) return { action: 'deny' };
    // 크기 지정 팝업(OAuth 로그인 창 등)은 같은 세션의 앱 안 창으로 열어야 로그인이 이어진다.
    if (disposition === 'new-window') {
      return { action: 'allow', overrideBrowserWindowOptions: { ...POPUP_SIZE, autoHideMenuBar: true, webPreferences: popupWebPreferences() } };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });

  wc.on('will-navigate', (event, legacyUrl) => {
    const url = event.url ?? legacyUrl;
    if (isHttp(url) || url.startsWith('about:')) return;
    event.preventDefault();
    if (/^(mailto|tel):/i.test(url) && byUser()) shell.openExternal(url);
  });

  // 자동 새로고침이 페이지의 "나가시겠습니까?"(beforeunload)에 막혀 멈추지 않게 한다.
  // 입력 중인 패널은 새로고침 자체가 30초 미뤄지므로 입력 내용 보호는 그쪽이 맡는다.
  wc.on('will-prevent-unload', (event) => event.preventDefault());

  wc.on('before-input-event', (_event, input) => {
    if (input.type === 'keyDown') markInput();
    if (input.type === 'keyDown' && input.key === 'Escape') onEscape();
  });

  let killTimer = null;
  wc.on('unresponsive', () => {
    clearTimeout(killTimer);
    killTimer = setTimeout(() => {
      if (!wc.isDestroyed()) wc.forcefullyCrashRenderer();
    }, UNRESPONSIVE_KILL_MS);
  });
  wc.on('responsive', () => clearTimeout(killTimer));
  wc.on('destroyed', () => {
    clearTimeout(killTimer);
    lastInput.delete(id);
  });
}

/** 앱 전체에 한 번 설치. getMainWindow 는 현재 메인 창(없으면 null). */
export function installWebviewPolicy(getMainWindow) {
  const sendEscape = () => getMainWindow()?.webContents.send('guest:escape');

  app.on('web-contents-created', (_event, wc) => {
    const type = wc.getType();
    if (type === 'webview') {
      applyGuestPolicy(wc, sendEscape);
      return;
    }
    if (type === 'window') {
      // 메인 창의 렌더러는 webview 부착 규칙만 적용, 팝업 창은 게스트 규칙 적용.
      // (BrowserWindow 생성자 안에서 호출되므로 메인 창 판별은 다음 틱에서 한다.)
      wc.on('will-attach-webview', (event, webPreferences, params) => {
        delete webPreferences.preload;
        webPreferences.nodeIntegration = false;
        webPreferences.contextIsolation = true;
        webPreferences.sandbox = true;
        // 기본(same-origin) 줌은 같은 사이트 패널끼리 배율을 공유한다. 패널마다 따로 둔다.
        webPreferences.zoomMode = 'isolated';
        params.partition = PARTITION;
        if (!isAllowedSrc(params.src)) event.preventDefault();
      });
      setImmediate(() => {
        if (wc.isDestroyed() || wc === getMainWindow()?.webContents) return;
        applyGuestPolicy(wc, () => {});
      });
    }
  });
}
