const { app, BrowserWindow, Tray, Menu, Notification, nativeImage, ipcMain, screen } = require('electron');
const path = require('path');

// ── 全局引用（防止 GC 回收） ──
let mainWindow = null;
let tray = null;
let isQuitting = false;

// ── 创建图标 ──
function createTrayIcon() {
  // 16x16 番茄色小圆点作为托盘图标
  const size = 16;
  const canvas = Buffer.alloc(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const x = i % size;
    const y = Math.floor(i / size);
    const cx = size / 2, cy = size / 2, r = 6;
    const dist = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
    if (dist < r) {
      canvas[i * 4] = 255;     // R
      canvas[i * 4 + 1] = 80;  // G
      canvas[i * 4 + 2] = 70;  // B
      canvas[i * 4 + 3] = 255; // A
    }
  }
  return nativeImage.createFromBuffer(canvas, { width: size, height: size });
}

// ── 创建窗口 ──
function createWindow() {
  const { width: screenWidth } = screen.getPrimaryDisplay().workAreaSize;

  mainWindow = new BrowserWindow({
    width: 420,
    height: 620,
    resizable: false,
    titleBarStyle: 'hiddenInset',
    vibrancy: 'under-window',
    visualEffectState: 'active',
    backgroundColor: '#1a1b2e00',
    transparent: true,
    hasShadow: true,
    show: false,
    center: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'pomodoro.html'));

  // 优雅显示
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    // 开发模式打开 DevTools
    if (process.argv.includes('--dev')) {
      mainWindow.webContents.openDevTools({ mode: 'detach' });
    }
  });

  // 关闭窗口 → 隐藏到托盘（macOS 惯例）
  mainWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ── 创建托盘 ──
function createTray() {
  tray = new Tray(createTrayIcon());
  tray.setToolTip('🍅 番茄钟');

  updateTrayMenu();
  updateTrayTitle('--:--');

  tray.on('click', () => {
    if (mainWindow) {
      mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show();
    }
  });
}

// ── 更新托盘标题 ──
function updateTrayTitle(timeStr) {
  if (!tray) return;
  if (process.platform === 'darwin') {
    tray.setTitle(`🍅 ${timeStr}`);
  }
}

// ── 更新托盘菜单 ──
function updateTrayMenu(running = false, mode = 'focus') {
  if (!tray) return;

  const modeLabel = { focus: '🍅 专注', short: '☕ 短休息', long: '🌿 长休息' };

  const contextMenu = Menu.buildFromTemplate([
    {
      label: '⏱ 番茄钟',
      enabled: false,
    },
    { type: 'separator' },
    {
      label: running ? '⏸ 暂停' : '▶ 开始',
      click: () => mainWindow?.webContents.send('timer:toggle'),
    },
    {
      label: '↺ 重置',
      click: () => mainWindow?.webContents.send('timer:reset'),
    },
    {
      label: '⏭ 跳过',
      click: () => mainWindow?.webContents.send('timer:skip'),
    },
    { type: 'separator' },
    {
      label: '🍅 专注模式',
      type: 'radio',
      checked: mode === 'focus',
      click: () => mainWindow?.webContents.send('timer:switchMode', 'focus'),
    },
    {
      label: '☕ 短休息',
      type: 'radio',
      checked: mode === 'short',
      click: () => mainWindow?.webContents.send('timer:switchMode', 'short'),
    },
    {
      label: '🌿 长休息',
      type: 'radio',
      checked: mode === 'long',
      click: () => mainWindow?.webContents.send('timer:switchMode', 'long'),
    },
    { type: 'separator' },
    {
      label: '📌 始终置顶',
      type: 'checkbox',
      checked: mainWindow?.isAlwaysOnTop() ?? false,
      click: (item) => {
        mainWindow?.setAlwaysOnTop(item.checked);
      },
    },
    { type: 'separator' },
    {
      label: '显示窗口',
      click: () => mainWindow?.show(),
    },
    {
      label: '退出番茄钟',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
}

// ── Dock 图标 Badge ──
function updateDockBadge(timeStr) {
  if (process.platform === 'darwin' && app.dock) {
    app.dock.setBadge(timeStr);
  }
}

// ── IPC 处理器 ──
function setupIPC() {
  // 更新托盘显示
  ipcMain.on('tray:update', (_event, { time, running, mode }) => {
    updateTrayTitle(time);
    updateTrayMenu(running, mode);
    updateDockBadge(running ? time : '');
  });

  // 原生通知
  ipcMain.on('notify:send', (_event, { title, body }) => {
    if (Notification.isSupported()) {
      const notif = new Notification({ title, body, icon: createTrayIcon() });
      notif.show();
      // 点击通知时显示窗口
      notif.on('click', () => {
        mainWindow?.show();
        mainWindow?.focus();
      });
    }
  });

  // 窗口置顶切换
  ipcMain.on('window:alwaysOnTop', (_event, flag) => {
    mainWindow?.setAlwaysOnTop(flag);
    updateTrayMenu(
      mainWindow?.webContents?.isLoading() === false,
      'focus'
    );
  });
}

// ── App 生命周期 ──
app.whenReady().then(() => {
  setupIPC();
  createWindow();
  createTray();

  app.on('activate', () => {
    if (!mainWindow) {
      createWindow();
    } else {
      mainWindow.show();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  isQuitting = true;
});
