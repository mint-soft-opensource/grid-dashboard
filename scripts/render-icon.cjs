// build/icon.svg 를 앱 아이콘 PNG 로 렌더링한다. 실행: npm run icon
// - build/icon.png (1024, macOS 규격 여백): electron-builder 가 macOS .icns 와 Linux 아이콘을 만든다.
// - build/icon.ico: Windows 용. 작은 크기(16~32px)에서 뭉개지지 않게 여백을 줄인 판을 크기별로 따로 렌더링해 담는다.
// - src/assets/icon.png (512): 창 아이콘(Linux, 개발 실행).
// - 인자로 미리보기 경로를 주면 여러 크기·배경에서의 모습을 한 장으로 저장한다.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const svg = fs.readFileSync(path.join(root, 'build/icon.svg'), 'utf8');
// Windows 판: 둥근 사각형(100~924) 바깥 여백을 4% 로 줄인다.
const svgWin = svg.replace('viewBox="0 0 1024 1024"', 'viewBox="64 64 896 896"');
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];

/** PNG 항목으로 된 .ico (Windows Vista 이상 지원). */
function ico(images) {
  const head = Buffer.alloc(6);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  const dir = Buffer.alloc(16 * images.length);
  let offset = head.length + dir.length;
  images.forEach(({ size, buf }, i) => {
    const o = i * 16;
    dir.writeUInt8(size >= 256 ? 0 : size, o);
    dir.writeUInt8(size >= 256 ? 0 : size, o + 1);
    dir.writeUInt16LE(1, o + 4);
    dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(buf.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += buf.length;
  });
  return Buffer.concat([head, dir, ...images.map((im) => im.buf)]);
}
const preview = process.argv.find((a) => a.endsWith('.png') && a.includes('preview'));

const page = `<!doctype html><body><script>
  const img = new Image();
  const imgWin = new Image();
  window.render = (size, win) => new Promise((ok) => {
    const c = document.createElement('canvas'); c.width = c.height = size;
    c.getContext('2d').drawImage(win ? imgWin : img, 0, 0, size, size); ok(c.toDataURL('image/png'));
  });
  window.sheet = () => {
    const sizes = [512, 256, 128, 64, 32, 16];
    const c = document.createElement('canvas'); c.width = 1200; c.height = 760;
    const g = c.getContext('2d');
    [['#0b0d10', 0], ['#f3f4f6', 380]].forEach(([bg, y]) => {
      g.fillStyle = bg; g.fillRect(0, y, 1200, 380);
      let x = 20;
      for (const s of sizes) { const d = Math.min(s, 300); g.drawImage(img, x, y + 20, d, d); x += d + 24; }
      // 오른쪽: Windows 판 실제 크기(48·32·24·16)
      x = 900;
      for (const s of [48, 32, 24, 16]) { g.drawImage(imgWin, x, y + 300, s, s); x += s + 18; }
    });
    return c.toDataURL('image/png');
  };
  window.ready = Promise.all([[img, '${Buffer.from(svg).toString('base64')}'], [imgWin, '${Buffer.from(svgWin).toString('base64')}']]
    .map(([im, b64]) => new Promise((ok) => { im.onload = ok; im.src = 'data:image/svg+xml;base64,' + b64; })));
</script>`;

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
  await win.loadURL(`data:text/html;base64,${Buffer.from(page).toString('base64')}`);
  await win.webContents.executeJavaScript('ready');
  const save = async (file, size) => {
    const url = await win.webContents.executeJavaScript(`render(${size})`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
    console.log(`${path.relative(root, file)} ${size}px`);
  };
  await save(path.join(root, 'build/icon.png'), 1024);
  await save(path.join(root, 'src/assets/icon.png'), 512);
  const images = [];
  for (const size of ICO_SIZES) {
    const url = await win.webContents.executeJavaScript(`render(${size}, true)`);
    images.push({ size, buf: Buffer.from(url.split(',')[1], 'base64') });
  }
  fs.writeFileSync(path.join(root, 'build/icon.ico'), ico(images));
  console.log(`build/icon.ico ${ICO_SIZES.join('·')}px`);
  if (preview) {
    const url = await win.webContents.executeJavaScript('sheet()');
    fs.writeFileSync(preview, Buffer.from(url.split(',')[1], 'base64'));
    console.log(`preview ${preview}`);
  }
  app.quit();
});
