const { execSync, spawn } = require('child_process')
const path = require('path')
const fs = require('fs')
const { shell } = require('electron')

class DayZLauncher {
  constructor() {
    this.steamPath = null
    this.dayzPath = null
    this.workshopPath = null
    this.dayzInstalled = false
    this.dayzProcess = null
  }

  async detectPaths() {
    try {
      this.steamPath = this._findSteamPath()
      if (this.steamPath) {
        this.dayzPath = this._findDayZPath()
        if (this.dayzPath) {
          this.dayzInstalled = true
          this.workshopPath = this._findWorkshopPath()
        }
      }
    } catch (e) {
      console.error('[Launcher] Path detection error:', e.message)
    }
  }

  _findSteamPath() {
    const regPaths = [
      'HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam',
      'HKLM\\SOFTWARE\\Valve\\Steam',
      'HKCU\\SOFTWARE\\Valve\\Steam',
    ]
    for (const regPath of regPaths) {
      try {
        const output = execSync(`reg query "${regPath}" /v InstallPath`, { encoding: 'utf8', timeout: 5000 })
        const match = output.match(/InstallPath\s+REG_SZ\s+(.+)/i)
        if (match) {
          const steamDir = match[1].trim()
          if (fs.existsSync(steamDir)) return steamDir
        }
      } catch {}
    }
    const common = [
      'C:\\Program Files (x86)\\Steam',
      'C:\\Program Files\\Steam',
      'D:\\Steam', 'D:\\SteamLibrary',
      'E:\\Steam', 'E:\\SteamLibrary',
      'F:\\Steam', 'F:\\SteamLibrary',
    ]
    for (const p of common) {
      if (fs.existsSync(p) && fs.existsSync(path.join(p, 'steam.exe'))) return p
    }
    return null
  }

  _findDayZPath() {
    if (!this.steamPath) return null
    for (const libPath of this._getLibraryFolders()) {
      const dayzDir = path.join(libPath, 'steamapps', 'common', 'DayZ')
      if (fs.existsSync(dayzDir)) {
        if (fs.existsSync(path.join(dayzDir, 'DayZ_BE.exe')) || fs.existsSync(path.join(dayzDir, 'DayZ.exe'))) {
          return dayzDir
        }
      }
    }
    return null
  }

  _findWorkshopPath() {
    if (!this.steamPath) return null
    for (const libPath of this._getLibraryFolders()) {
      const workshopDir = path.join(libPath, 'steamapps', 'workshop', 'content', '221100')
      if (fs.existsSync(workshopDir)) return workshopDir
    }
    return null
  }

  _getLibraryFolders() {
    const folders = [this.steamPath]
    const vdfPath = path.join(this.steamPath, 'steamapps', 'libraryfolders.vdf')
    if (fs.existsSync(vdfPath)) {
      try {
        const content = fs.readFileSync(vdfPath, 'utf8')
        const pathMatches = content.match(/"path"\s+"([^"]+)"/g) || []
        for (const m of pathMatches) {
          const p = m.match(/"path"\s+"([^"]+)"/)?.[1]?.replace(/\\\\/g, '\\')
          if (p && fs.existsSync(p) && !folders.includes(p)) folders.push(p)
        }
      } catch {}
    }
    return folders
  }

  checkMods(mods) {
    if (!this.workshopPath || !Array.isArray(mods)) {
      return (mods || []).map(m => ({ ...m, installed: false, needsUpdate: false }))
    }
    return mods.map(mod => {
      if (!mod.workshopId) return { ...mod, installed: false, needsUpdate: false }
      const modDir = path.join(this.workshopPath, String(mod.workshopId))
      if (!fs.existsSync(modDir)) return { ...mod, installed: false, needsUpdate: false }
      try {
        const files = fs.readdirSync(modDir)
        if (files.length === 0) return { ...mod, installed: false, needsUpdate: false }
      } catch {
        return { ...mod, installed: false, needsUpdate: false }
      }
      return { ...mod, installed: true, needsUpdate: false }
    })
  }

  subscribeMods(workshopIds) {
    const results = []
    for (const id of workshopIds) {
      try {
        shell.openExternal(`steam://url/CommunityFilePage/${id}`)
        results.push({ id, opened: true })
      } catch {
        results.push({ id, opened: false })
      }
    }
    return results
  }

  async launchDayZ(serverInfo) {
    const { ip, port, mods } = serverInfo
    if (!this.dayzPath) return { success: false, error: 'DayZ installation not found' }
    if (this.isDayZRunning()) return { success: false, error: 'DayZ is already running' }

    let modParam = ''
    if (mods?.length && this.workshopPath) {
      const modPaths = []
      for (const mod of mods) {
        if (mod.workshopId) {
          const modDir = path.join(this.workshopPath, String(mod.workshopId))
          if (fs.existsSync(modDir)) modPaths.push(modDir)
        }
      }
      if (modPaths.length > 0) modParam = `-mod=${modPaths.join(';')}`
    }

    const args = [`-connect=${ip}`, `-port=${port || 2302}`]
    if (modParam) args.push(modParam)

    const exePath = path.join(this.dayzPath, 'DayZ_BE.exe')
    const fallbackExe = path.join(this.dayzPath, 'DayZ.exe')
    const exe = fs.existsSync(exePath) ? exePath : fallbackExe
    if (!fs.existsSync(exe)) return { success: false, error: 'DayZ executable not found' }

    try {
      this.dayzProcess = spawn(exe, args, { cwd: this.dayzPath, detached: true, stdio: 'ignore' })
      this.dayzProcess.unref()
      this.dayzProcess.on('exit', () => { this.dayzProcess = null })
      return { success: true, exe, args, modCount: mods?.length || 0 }
    } catch (e) {
      return { success: false, error: e.message }
    }
  }

  isDayZRunning() {
    if (this.dayzProcess && !this.dayzProcess.killed) return true
    try {
      const out = execSync('tasklist /FI "IMAGENAME eq DayZ_BE.exe" /NH', { encoding: 'utf8', timeout: 5000 })
      if (out.includes('DayZ_BE.exe')) return true
      const out2 = execSync('tasklist /FI "IMAGENAME eq DayZ.exe" /NH', { encoding: 'utf8', timeout: 5000 })
      if (out2.includes('DayZ.exe')) return true
    } catch {}
    return false
  }
}

module.exports = DayZLauncher
