const { Tray, Menu, nativeImage } = require('electron')
const path = require('path')

function createTray(mainWindow, app) {
  const iconPath = path.join(__dirname, 'assets', 'tray-icon.png')
  let icon
  try {
    icon = nativeImage.createFromPath(iconPath)
  } catch {
    icon = nativeImage.createEmpty()
  }

  const tray = new Tray(icon)
  tray.setToolTip('DownBad — DayZ Network')

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Show DownBad',
      click: () => { mainWindow.show(); mainWindow.focus() },
    },
    { type: 'separator' },
    {
      label: 'Servers',
      click: () => {
        mainWindow.show(); mainWindow.focus()
        mainWindow.webContents.executeJavaScript(`window.location.hash = '#/servers'`).catch(() => {})
      },
    },
    {
      label: 'My Profile',
      click: () => {
        mainWindow.show(); mainWindow.focus()
        mainWindow.webContents.executeJavaScript(`window.location.hash = '#/profile'`).catch(() => {})
      },
    },
    {
      label: 'Bounty Board',
      click: () => {
        mainWindow.show(); mainWindow.focus()
        mainWindow.webContents.executeJavaScript(`window.location.hash = '#/bounties'`).catch(() => {})
      },
    },
    { type: 'separator' },
    { label: `v${app.getVersion()}`, enabled: false },
    {
      label: 'Quit DownBad',
      click: () => { app.isQuitting = true; app.quit() },
    },
  ])

  tray.setContextMenu(contextMenu)
  tray.on('click', () => {
    if (mainWindow.isVisible()) mainWindow.focus()
    else mainWindow.show()
  })

  return tray
}

module.exports = { createTray }
