const { app, BrowserWindow, ipcMain, shell, dialog, screen, globalShortcut } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { spawn, execSync } = require('child_process');

const APPS_FILE = path.join(app.getPath('userData'), 'apps.json');
const HOME_HTML = path.join(__dirname, 'index.html');
const KEYBOARD_HTML = path.join(__dirname, 'keyboard.html');
const APP_ICON = path.join(__dirname, '..', 'assets', 'icon.ico');
const BRIDGE_SCRIPT = path.join(__dirname, '..', 'bridge', 'osk_bridge.py');

let mainWin = null;
let oskWin = null;
let oskBridge = null;
let oskOpen = false;
let mouseHudWin = null;
let mouseActive = false;
let isQuitting = false;

function sendToBridge(line) {
  if (oskBridge && !oskBridge.killed && oskBridge.stdin.writable) {
    oskBridge.stdin.write(line + '\n');
  }
}

function killBridge() {
  if (!oskBridge) return;
  const pid = oskBridge.pid;

  try {
    if (oskBridge.stdin && !oskBridge.stdin.destroyed) {
      oskBridge.stdin.end();
    }
  } catch {}

  if (process.platform === 'win32' && pid) {
    try {
      execSync(`taskkill /pid ${pid} /T /F`, { stdio: 'ignore', windowsHide: true });
    } catch {}
  } else {
    try {
      oskBridge.kill('SIGKILL');
    } catch {}
  }

  oskBridge = null;
}

function quitHyperion() {
  if (isQuitting) return;
  isQuitting = true;

  globalShortcut.unregisterAll();
  killBridge();

  if (oskWin && !oskWin.isDestroyed()) oskWin.destroy();
  if (mouseHudWin && !mouseHudWin.isDestroyed()) mouseHudWin.destroy();
  if (mainWin && !mainWin.isDestroyed()) mainWin.destroy();

  app.quit();
}

function syncOverlaysToDisplay() {
  const display = mainWin && !mainWin.isDestroyed()
    ? screen.getDisplayMatching(mainWin.getBounds())
    : screen.getPrimaryDisplay();
  const { x, y, width, height } = display.workArea;

  if (oskWin && !oskWin.isDestroyed()) {
    const oskWidth = Math.min(920, width - 80);
    const oskHeight = 410;
    oskWin.setBounds({
      x: x + Math.round((width - oskWidth) / 2),
      y: y + height - oskHeight - 36,
      width: oskWidth,
      height: oskHeight
    });
  }

  if (mouseHudWin && !mouseHudWin.isDestroyed()) {
    const hudWidth = 430;
    const hudHeight = 40;
    mouseHudWin.setBounds({
      x: x + Math.round((width - hudWidth) / 2),
      y: y + 16,
      width: hudWidth,
      height: hudHeight
    });
  }
}

function setOSKVisible(visible) {
  if (!oskWin || oskWin.isDestroyed()) return;
  oskOpen = visible;

  if (visible) {
    oskWin.setAlwaysOnTop(true, 'screen-saver');
    syncOverlaysToDisplay();
    oskWin.showInactive();
    sendToBridge('ACTIVE 1');
  } else {
    oskWin.hide();
    sendToBridge('ACTIVE 0');
  }

  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send('osk-state', oskOpen);
  }
}

function toggleOSK() {
  setOSKVisible(!oskOpen);
}

function switchDisplay() {
  if (!mainWin || mainWin.isDestroyed()) return;
  const displays = screen.getAllDisplays();
  if (displays.length < 2) return;

  const current = screen.getDisplayMatching(mainWin.getBounds());
  const nextIndex = (displays.findIndex(d => d.id === current.id) + 1) % displays.length;
  const nextDisplay = displays[nextIndex];

  mainWin.setFullScreen(false);
  mainWin.setBounds(nextDisplay.bounds);
  setTimeout(() => {
    mainWin.setFullScreen(true);
    syncOverlaysToDisplay();
  }, 60);
}

function setMouseMode(active) {
  mouseActive = active;
  sendToBridge(active ? 'MOUSE 1' : 'MOUSE 0');

  if (mouseHudWin && !mouseHudWin.isDestroyed()) {
    if (active) {
      mouseHudWin.setAlwaysOnTop(true, 'screen-saver');
      syncOverlaysToDisplay();
      mouseHudWin.showInactive();
    } else {
      mouseHudWin.hide();
    }
  }

  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send('mouse-state', mouseActive);
  }
}

function toggleMouseMode() {
  setMouseMode(!mouseActive);
}

function createMouseHudWindow() {
  const { width } = screen.getPrimaryDisplay().workAreaSize;
  const hudWidth = 430;
  const hudHeight = 40;

  mouseHudWin = new BrowserWindow({
    width: hudWidth,
    height: hudHeight,
    x: Math.round((width - hudWidth) / 2),
    y: 16,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: false,
    show: false
  });

  mouseHudWin.setIgnoreMouseEvents(true);

  const hudHtml = `
    <!DOCTYPE html>
    <html><head><meta charset="UTF-8"><style>
      html, body { margin: 0; width: 100%; height: 100%; background: transparent; overflow: hidden; display: flex; align-items: center; justify-content: center; font-family: 'Segoe UI', sans-serif; }
      .pill { display: flex; align-items: center; gap: 10px; padding: 6px 16px; border-radius: 999px; background: rgba(7, 11, 20, 0.9); border: 1.5px solid rgba(56, 189, 248, 0.55); color: #f8fafc; font-size: 12px; font-weight: 600; letter-spacing: 0.04em; box-shadow: 0 8px 24px rgba(0,0,0,0.6); }
      .dot { width: 8px; height: 8px; border-radius: 50%; background: #38bdf8; box-shadow: 0 0 8px #38bdf8; }
      .muted { color: #94a3b8; font-weight: 500; }
    </style></head>
    <body>
      <div class="pill">
        <span class="dot"></span>
        <span>MODO MOUSE</span>
        <span class="muted">A/RT: Clique · X/LT: Direito · Back+Start: Sair</span>
      </div>
    </body></html>
  `;

  mouseHudWin.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(hudHtml));
}

function createKeyboardWindow() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  const oskWidth = Math.min(920, width - 80);
  const oskHeight = 410;

  oskWin = new BrowserWindow({
    width: oskWidth,
    height: oskHeight,
    x: Math.round((width - oskWidth) / 2),
    y: height - oskHeight - 36,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: false,
    show: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  oskWin.loadFile(KEYBOARD_HTML);
}

function startBridge() {
  const isPackaged = app.isPackaged;
  const command = isPackaged
    ? path.join(process.resourcesPath, 'osk_bridge.exe')
    : 'python';
  const args = isPackaged ? [] : [BRIDGE_SCRIPT];

  oskBridge = spawn(command, args, {
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
    env: { ...process.env, PYTHONIOENCODING: 'utf-8' }
  });

  let stdoutBuffer = '';
  oskBridge.stdout.on('data', (chunk) => {
    stdoutBuffer += chunk.toString('utf8');
    const lines = stdoutBuffer.split(/\r?\n/);
    stdoutBuffer = lines.pop();

    for (const line of lines) {
      const cmd = line.trim();
      if (!cmd) continue;
      if (cmd === 'TOGGLE') {
        toggleOSK();
      } else if (cmd === 'MOUSE_TOGGLE') {
        toggleMouseMode();
      } else if (oskOpen && oskWin && !oskWin.isDestroyed()) {
        oskWin.webContents.send('osk-nav', cmd);
      }
    }
  });

  oskBridge.stderr.on('data', (err) => {
    console.error('[OSK Bridge]', err.toString());
  });
}

function getTargetDisplay() {
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  return displays.find(d => d.id !== primary.id) || primary;
}

function createWindow() {
  const targetDisplay = getTargetDisplay();
  const { x, y, width, height } = targetDisplay.bounds;

  mainWin = new BrowserWindow({
    x,
    y,
    width,
    height,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#070b14',
    icon: APP_ICON,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  mainWin.once('ready-to-show', () => {
    mainWin.setBounds(targetDisplay.bounds);
    mainWin.setFullScreen(true);
    mainWin.show();
    syncOverlaysToDisplay();
  });

  // Intercepta window.close() do YouTube TV (ao apertar B) e garante saída limpa no menu
  mainWin.on('close', (e) => {
    if (isQuitting) return;

    const currentUrl = mainWin.webContents.getURL() || '';
    const isOnHome = currentUrl.startsWith('file://') && currentUrl.includes('index.html');

    e.preventDefault();
    if (!isOnHome) {
      setOSKVisible(false);
      mainWin.loadFile(HOME_HTML);
    } else {
      quitHyperion();
    }
  });

  mainWin.webContents.on('render-process-gone', () => {
    if (!isQuitting && mainWin && !mainWin.isDestroyed()) {
      mainWin.loadFile(HOME_HTML);
    }
  });

  mainWin.on('closed', () => {
    quitHyperion();
  });

  mainWin.loadFile(HOME_HTML, { query: { boot: '1' } });

  ipcMain.handle('get-apps', () => {
    if (!fs.existsSync(APPS_FILE)) return null;
    try {
      return JSON.parse(fs.readFileSync(APPS_FILE, 'utf-8'));
    } catch {
      return null;
    }
  });

  ipcMain.handle('save-apps', (event, appsList) => {
    fs.writeFileSync(APPS_FILE, JSON.stringify(appsList, null, 2), 'utf-8');
    return true;
  });

  ipcMain.handle('pick-file', async (event, fileType) => {
    const filters = fileType === 'image'
      ? [{ name: 'Imagens', extensions: ['png', 'jpg', 'jpeg', 'webp'] }]
      : [{ name: 'Programas e Jogos', extensions: ['exe', 'lnk', 'bat'] }];

    const result = await dialog.showOpenDialog(mainWin, {
      properties: ['openFile'],
      filters
    });

    if (result.canceled || !result.filePaths.length) return null;

    const selectedPath = result.filePaths[0];
    return {
      rawPath: selectedPath,
      fileUrl: pathToFileURL(selectedPath).href,
      baseName: path.basename(selectedPath, path.extname(selectedPath))
    };
  });

  ipcMain.on('launch-app', (event, item) => {
    if (item.type === 'web') {
      const options = item.userAgent ? { userAgent: item.userAgent } : {};
      mainWin.loadURL(item.target, options);
    } else if (item.type === 'uri') {
      shell.openExternal(item.target);
    } else if (item.type === 'exe') {
      shell.openPath(item.target);
    }

    const needsMouse = /netflix|spotify/i.test(item.name || '');
    if (needsMouse) {
      setMouseMode(true);
    }
  });

  ipcMain.on('go-home', () => {
    setOSKVisible(false);
    mainWin.loadFile(HOME_HTML);
  });

  ipcMain.on('gamepad-key', (event, keyCode) => {
    mainWin.webContents.sendInputEvent({ type: 'keyDown', keyCode });
    mainWin.webContents.sendInputEvent({ type: 'keyUp', keyCode });
  });

  ipcMain.on('osk-type', (event, payload) => {
    if (payload.kind === 'char') {
      sendToBridge(`CHAR ${payload.value}`);
    } else if (payload.kind === 'vk') {
      sendToBridge(`VK ${payload.value}`);
    }
  });

  ipcMain.on('osk-close', () => setOSKVisible(false));
  ipcMain.on('quit-app', () => quitHyperion());

  mainWin.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'Home') {
      setOSKVisible(false);
      mainWin.loadFile(HOME_HTML);
    }
  });
}

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

app.whenReady().then(() => {
  createWindow();
  createKeyboardWindow();
  createMouseHudWindow();
  startBridge();
  globalShortcut.register('CommandOrControl+Shift+K', toggleOSK);
  globalShortcut.register('CommandOrControl+Shift+M', toggleMouseMode);
  globalShortcut.register('CommandOrControl+Shift+D', switchDisplay);
});

app.on('before-quit', () => {
  isQuitting = true;
  killBridge();
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  killBridge();
});

app.on('window-all-closed', () => {
  quitHyperion();
});