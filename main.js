const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, shell, dialog } = require('electron')
const path = require('path')
const { autoUpdater } = require('electron-updater')
const DayZLauncher = require('./dayz-launcher')
const { createTray } = require('./tray')

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) { app.quit(); process.exit(0) }

let mainWindow = null
let splashWindow = null
let tray = null
const launcher = new DayZLauncher()

function createSplash() {
  splashWindow = new BrowserWindow({
    width: 400,
    height: 340,
    frame: false,
    transparent: false,
    resizable: false,
    alwaysOnTop: true,
    icon: path.join(__dirname, 'assets', 'icon.ico'),
    backgroundColor: '#0a0a0a',
    webPreferences: { contextIsolation: true },
  })
  splashWindow.loadFile('splash.html')
  splashWindow.center()
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: 'DownBad — DayZ Network',
    icon: path.join(__dirname, 'assets', 'icon.ico'),
    backgroundColor: '#0a0a0a',
    frame: false,
    titleBarStyle: 'hidden',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  mainWindow.loadURL('https://downbadapp.com')

  mainWindow.webContents.on('did-finish-load', () => {
    // Inject custom titlebar CSS and HTML into the page
    mainWindow.webContents.insertCSS(`
      /* Push page content down to make room for titlebar */
      body { padding-top: 32px !important; }

      /* Custom titlebar */
      #db-titlebar {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        height: 32px;
        background: #0d0d0d;
        border-bottom: 1px solid #1a1a1a;
        display: flex;
        align-items: center;
        z-index: 99999;
        -webkit-app-region: drag;
        user-select: none;
        font-family: 'Segoe UI', sans-serif;
      }
      #db-titlebar .db-logo {
        width: 18px;
        height: 18px;
        margin: 0 10px;
        border-radius: 3px;
        -webkit-app-region: no-drag;
      }
      #db-titlebar .db-title {
        font-size: 11px;
        font-weight: 600;
        color: #999;
        letter-spacing: 2px;
        text-transform: uppercase;
        flex: 1;
      }
      #db-titlebar .db-title span {
        color: #c62828;
      }
      #db-titlebar .db-controls {
        display: flex;
        -webkit-app-region: no-drag;
      }
      #db-titlebar .db-controls button {
        width: 46px;
        height: 32px;
        border: none;
        background: transparent;
        color: #888;
        font-size: 12px;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: background 0.15s, color 0.15s;
      }
      #db-titlebar .db-controls button:hover {
        background: #1a1a1a;
        color: #fff;
      }
      #db-titlebar .db-controls button.db-close:hover {
        background: #c62828;
        color: #fff;
      }
      /* Fix sidebar position */
      .sidebar { top: 32px !important; height: calc(100vh - 32px) !important; }
      .main { margin-top: 0 !important; }
    `).catch(() => {})

    mainWindow.webContents.executeJavaScript(`
      if (!document.getElementById('db-titlebar')) {
        const bar = document.createElement('div');
        bar.id = 'db-titlebar';
        bar.innerHTML = \`
          <img class="db-logo" src="https://downbadapp.com/favicon-32.png" alt="DB" onerror="this.style.display='none'">
          <div class="db-title"><span>DOWN</span>BAD — DAYZ NETWORK</div>
          <div class="db-controls">
            <button onclick="window.__electron__.minimize()" title="Minimize">─</button>
            <button onclick="window.__electron__.maximize()" title="Maximize">☐</button>
            <button class="db-close" onclick="window.__electron__.close()" title="Close">✕</button>
          </div>
        \`;
        document.body.prepend(bar);
      }
    `).catch(() => {})

    // Close splash and show main window
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close()
      splashWindow = null
    }
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('steam://') || url.startsWith('https://steamcommunity.com')) {
      shell.openExternal(url)
      return { action: 'deny' }
    }
    if (!url.startsWith('https://downbadapp.com')) {
      shell.openExternal(url)
      return { action: 'deny' }
    }
    return { action: 'allow' }
  })

  mainWindow.on('close', (e) => {
    if (!app.isQuitting) {
      e.preventDefault()
      mainWindow.hide()
    }
  })
}

app.whenReady().then(async () => {
  createSplash()
  createWindow()
  tray = createTray(mainWindow, app)

  await launcher.detectPaths()
  console.log('[Launcher] Steam:', launcher.steamPath || 'not found')
  console.log('[Launcher] DayZ:', launcher.dayzPath || 'not found')
  console.log('[Launcher] Workshop:', launcher.workshopPath || 'not found')

  autoUpdater.checkForUpdatesAndNotify().catch(() => {})
})

// ── IPC: Window controls ──
ipcMain.on('window:minimize', () => mainWindow?.minimize())
ipcMain.on('window:maximize', () => {
  if (mainWindow?.isMaximized()) mainWindow.unmaximize()
  else mainWindow?.maximize()
})
ipcMain.on('window:close', () => mainWindow?.hide())

// ── IPC: Launcher features ──
ipcMain.handle('launcher:status', async () => ({
  isDesktopApp: true,
  version: app.getVersion(),
  steamPath: launcher.steamPath,
  dayzPath: launcher.dayzPath,
  dayzInstalled: launcher.dayzInstalled,
  workshopPath: launcher.workshopPath,
}))

ipcMain.handle('launcher:check-mods', async (_, mods) => launcher.checkMods(mods))
ipcMain.handle('launcher:subscribe-mods', async (_, ids) => launcher.subscribeMods(ids))
ipcMain.handle('launcher:connect', async (_, info) => launcher.launchDayZ(info))
ipcMain.handle('launcher:is-running', async () => launcher.isDayZRunning())

// ── Auto-updater ──
autoUpdater.on('update-available', (info) => {
  mainWindow?.webContents.executeJavaScript(
    `window.__DOWNBAD_UPDATE__ = { available: true, version: "${info.version}" }`
  ).catch(() => {})
})

autoUpdater.on('update-downloaded', (info) => {
  dialog.showMessageBox(mainWindow, {
    type: 'info',
    title: 'Update Ready',
    message: `DownBad Launcher v${info.version} is ready to install.`,
    buttons: ['Restart Now', 'Later'],
    icon: path.join(__dirname, 'assets', 'icon-256.png'),
  }).then(({ response }) => {
    if (response === 0) {
      app.isQuitting = true
      autoUpdater.quitAndInstall()
    }
  })
})

// ── Lifecycle ──
app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
  }
})

app.on('window-all-closed', () => {})
app.on('before-quit', () => { app.isQuitting = true })
