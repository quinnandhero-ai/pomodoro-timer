const { contextBridge, ipcRenderer } = require('electron');

// ── 安全桥接：暴露有限 API 给渲染进程 ──
contextBridge.exposeInMainWorld('pomodoroAPI', {
  // 更新托盘内容
  updateTray: (data) => ipcRenderer.send('tray:update', data),

  // 发送原生通知
  sendNotification: (title, body) => ipcRenderer.send('notify:send', { title, body }),

  // 窗口置顶
  setAlwaysOnTop: (flag) => ipcRenderer.send('window:alwaysOnTop', flag),

  // 监听主进程事件
  onToggle: (callback) => ipcRenderer.on('timer:toggle', callback),
  onReset: (callback) => ipcRenderer.on('timer:reset', callback),
  onSkip: (callback) => ipcRenderer.on('timer:skip', callback),
  onSwitchMode: (callback) => ipcRenderer.on('timer:switchMode', (_event, mode) => callback(mode)),

  // 清理监听器
  removeAllListeners: (channel) => ipcRenderer.removeAllListeners(channel),
});
