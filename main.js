'use strict';
const { app, BrowserWindow, ipcMain, dialog, clipboard, nativeImage, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

const IMAGE_EXT = ['png', 'bmp', 'jpg', 'jpeg', 'gif', 'webp', 'ico'];
const SAVE_EXT = ['png', 'bmp', 'jpg', 'jpeg'];
const MIME = { png: 'image/png', bmp: 'image/bmp', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', ico: 'image/x-icon' };
const extOf = p => path.extname(p).slice(1).toLowerCase();

app.setAppUserModelId('io.github.madarapremawardhana.maddysmemory');
Menu.setApplicationMenu(null);

function readImage(p) {
  try {
    const ext = extOf(p);
    if (!IMAGE_EXT.includes(ext)) return { error: `${path.basename(p)} is not a supported picture type.` };
    const data = fs.readFileSync(p);
    return { path: p, name: path.basename(p), dataUrl: `data:${MIME[ext]};base64,${data.toString('base64')}` };
  } catch (e) {
    return { error: `Could not open ${path.basename(p)}: ${e.message}` };
  }
}

function fileFromArgs(argv) {
  const args = argv.slice(app.isPackaged ? 1 : 2);
  const f = args.find(a => !a.startsWith('-') && IMAGE_EXT.includes(extOf(a)) && fs.existsSync(a));
  return f ? path.resolve(f) : null;
}

function createWindow(initialFile) {
  const win = new BrowserWindow({
    width: 1000,
    height: 740,
    minWidth: 420,
    minHeight: 320,
    frame: false,
    show: false,
    backgroundColor: '#c0c0c0',
    title: "Maddy's Memory",
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  win.initialFile = initialFile;
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
  win.once('ready-to-show', () => win.show());

  win.on('close', e => {
    if (!win.forceClose) {
      e.preventDefault();
      win.webContents.send('close-request');
    }
  });
  win.on('maximize', () => win.webContents.send('maximized', true));
  win.on('unmaximize', () => win.webContents.send('maximized', false));
  win.on('focus', () => win.webContents.send('focus', true));
  win.on('blur', () => win.webContents.send('focus', false));

  // Never navigate away from the app (e.g. when a file is dropped outside the drop zone).
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  return win;
}

const senderWin = e => BrowserWindow.fromWebContents(e.sender);

ipcMain.handle('open-image', async e => {
  const r = await dialog.showOpenDialog(senderWin(e), {
    title: 'Open',
    properties: ['openFile'],
    filters: [
      { name: 'All Picture Files', extensions: IMAGE_EXT },
      { name: 'All Files', extensions: ['*'] },
    ],
  });
  if (r.canceled || !r.filePaths.length) return null;
  return readImage(r.filePaths[0]);
});

ipcMain.handle('initial-file', e => {
  const w = senderWin(e);
  const f = w && w.initialFile;
  if (w) w.initialFile = null;
  return f ? readImage(f) : null;
});

ipcMain.handle('save-dialog', async (e, suggested) => {
  const def = path.isAbsolute(suggested || '') ? suggested : path.join(app.getPath('pictures'), suggested || 'untitled.png');
  const order = { png: 0, bmp: 1, jpg: 2, jpeg: 2 }[extOf(def)] ?? 0;
  const filters = [
    { name: 'PNG (*.png)', extensions: ['png'] },
    { name: '24-bit Bitmap (*.bmp)', extensions: ['bmp'] },
    { name: 'JPEG (*.jpg)', extensions: ['jpg', 'jpeg'] },
  ];
  filters.unshift(...filters.splice(order, 1));
  const r = await dialog.showSaveDialog(senderWin(e), { title: 'Save As', defaultPath: def, filters });
  return r.canceled ? null : r.filePath;
});

ipcMain.handle('write-file', async (_e, p, b64) => {
  if (typeof p !== 'string' || !SAVE_EXT.includes(extOf(p))) return { error: 'Pictures can only be saved as PNG, BMP or JPEG.' };
  try {
    await fs.promises.writeFile(p, Buffer.from(b64, 'base64'));
    return { ok: true };
  } catch (err) {
    return { error: `Could not save ${path.basename(p)}: ${err.message}` };
  }
});

ipcMain.handle('clip-write', (_e, dataUrl) => {
  clipboard.writeImage(nativeImage.createFromDataURL(dataUrl));
  return true;
});
ipcMain.handle('clip-read', () => {
  const img = clipboard.readImage();
  return img.isEmpty() ? null : img.toDataURL();
});

ipcMain.on('win', (e, action) => {
  const w = senderWin(e);
  if (!w) return;
  if (action === 'min') w.minimize();
  else if (action === 'max') (w.isMaximized() ? w.unmaximize() : w.maximize());
  else if (action === 'close') w.close();
});
ipcMain.on('force-close', e => {
  const w = senderWin(e);
  if (w) { w.forceClose = true; w.close(); }
});

app.whenReady().then(() => {
  createWindow(fileFromArgs(process.argv));
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(null); });
});
app.on('window-all-closed', () => app.quit());
