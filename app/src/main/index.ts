import { app, shell, session, BrowserWindow, ipcMain, Menu, type MenuItemConstructorOptions } from 'electron'
import { join, resolve } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { initDatabase, flushSaveDb } from './database/init'
import { registerIpcHandlers } from './ipc/handlers'
import { buildRendererCsp, isAllowedExternalUrl } from '../shared/security'
import electronUpdaterPkg from 'electron-updater'
import { createAppUpdaterController } from './updater'
const { autoUpdater } = electronUpdaterPkg

let mainWindow: BrowserWindow | null = null
let pendingDeepLink: string | null = process.argv.find((arg) => arg.startsWith('wyt://')) ?? null
let closeHandlerReady = false
let closeApproved = false
let closeRequest: ReturnType<typeof setTimeout> | undefined
let closeSequence = 0

// Deep linking setup
const PROTOCOL = 'wyt'

if (process.defaultApp) {
  if (process.argv.length >= 2) {
    app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, [resolve(process.argv[1])])
  }
} else {
  app.setAsDefaultProtocolClient(PROTOCOL)
}

const gotTheLock = app.requestSingleInstanceLock()

if (!gotTheLock) {
  app.quit()
} else {
  app.on('second-instance', (_event, commandLine, _workingDirectory) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
      
      const url = commandLine.find(arg => arg.startsWith(`${PROTOCOL}://`))
      if (url) {
        pendingDeepLink = url
        mainWindow.webContents.send('deep-link', url)
      }
    }
  })
}

// macOS deep linking
app.on('open-url', (event, url) => {
  event.preventDefault()
  pendingDeepLink = url
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
    mainWindow.webContents.send('deep-link', url)
  }
})

function createWindow(): void {
  closeHandlerReady = false
  closeApproved = false
  const iconPath = join(__dirname, '../../build/icon.ico')
  console.log('[Main] Icon path:', iconPath)

  mainWindow = new BrowserWindow({
    title: 'Write Your Thoughts',
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    show: true, // Show immediately — don't wait for ready-to-show in dev
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#0d0e14',
    autoHideMenuBar: true,
    icon: iconPath,
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      // Keep local WASM/dev HMR relaxed in development, enforce webSecurity in packaged builds.
      webSecurity: !is.dev,
    },
  })

  mainWindow.show()
  mainWindow.focus()

  mainWindow.on('close', event => {
    if (!closeHandlerReady || closeApproved || !mainWindow) return
    event.preventDefault()
    if (closeRequest) return
    closeRequest = setTimeout(() => { closeRequest = undefined }, 10_000)
    mainWindow.webContents.send('window:prepare-close', ++closeSequence)
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    if (isAllowedExternalUrl(details.url)) {
      void shell.openExternal(details.url)
    } else {
      console.warn('[Security] Blocked disallowed external URL:', details.url)
    }
    return { action: 'deny' }
  })

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const currentUrl = mainWindow?.webContents.getURL() || ''
    const devRendererUrl = is.dev ? process.env['ELECTRON_RENDERER_URL'] : undefined
    let sameApp = false
    try {
      const parsed = new URL(url)
      if (devRendererUrl && parsed.origin === new URL(devRendererUrl).origin) {
        sameApp = true
      } else if (!is.dev && parsed.protocol === 'file:' && currentUrl.startsWith('file://')) {
        sameApp = parsed.pathname === new URL(currentUrl).pathname
      }
    } catch {
      sameApp = false
    }
    if (!sameApp) {
      event.preventDefault()
      if (isAllowedExternalUrl(url)) {
        void shell.openExternal(url)
      } else {
        console.warn('[Security] Blocked disallowed navigation:', url)
      }
    }
  })

  mainWindow.webContents.on('context-menu', (_event, params) => {
    const template: MenuItemConstructorOptions[] = []

    if (params.isEditable) {
      if (params.dictionarySuggestions?.length) {
        for (const suggestion of params.dictionarySuggestions.slice(0, 5)) {
          template.push({
            label: suggestion,
            click: () => mainWindow?.webContents.replaceMisspelling(suggestion),
          })
        }
        template.push({ type: 'separator' })
      }

      template.push(
        { role: 'undo', enabled: params.editFlags.canUndo },
        { role: 'redo', enabled: params.editFlags.canRedo },
        { type: 'separator' },
        { role: 'cut', enabled: params.editFlags.canCut },
        { role: 'copy', enabled: params.editFlags.canCopy },
        { role: 'paste', enabled: params.editFlags.canPaste },
        { role: 'delete', enabled: params.editFlags.canDelete },
        { type: 'separator' },
        { role: 'selectAll', enabled: params.editFlags.canSelectAll }
      )
    } else if (params.selectionText.trim().length > 0) {
      template.push(
        { role: 'copy' },
        { role: 'selectAll' }
      )
    }

    if (template.length > 0 && mainWindow) {
      Menu.buildFromTemplate(template).popup({ window: mainWindow })
    }
  })

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    console.error('[Main] Renderer process gone:', details.reason)
    closeHandlerReady = false
    if (closeRequest) {
      clearTimeout(closeRequest)
      closeRequest = undefined
    }
  })

  // Open DevTools in dev so we can see renderer errors
  if (is.dev) {
    mainWindow.webContents.openDevTools({ mode: 'detach' })
  }

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  // Log renderer errors to main process console
  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription) => {
    console.error('[Renderer] Failed to load:', errorCode, errorDescription)
  })

  mainWindow.webContents.on('console-message', (_event, level, message) => {
    if (level >= 2) {
      console.error('[Renderer Console]', message)
    }
  })

  // Window control events
  mainWindow.on('maximize', () => mainWindow?.webContents.send('window:maximized'))
  mainWindow.on('unmaximize', () => mainWindow?.webContents.send('window:unmaximized'))
}

app.whenReady().then(async () => {
  electronApp.setAppUserModelId('com.writeyourthoughts.app')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // Initialize SQLite — if it fails, log but continue so UI still loads
  try {
    await initDatabase()
    console.log('[Main] Database initialized successfully')
  } catch (err) {
    console.error('[Main] Database initialization failed:', err)
  }

  // Register IPC handlers
  registerIpcHandlers(ipcMain)

  const updaterController = createAppUpdaterController({
    autoUpdater,
    currentVersion: app.getVersion(),
    isPackaged: app.isPackaged,
    isDev: is.dev,
    sendStatus: (status) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('updater:status', status)
      }
    },
    openExternal: (url) => shell.openExternal(url),
    flushBeforeInstall: () => flushSaveDb(),
    approveWindowClose: () => {
      closeApproved = true
      closeHandlerReady = false
      if (closeRequest) {
        clearTimeout(closeRequest)
        closeRequest = undefined
      }
    },
  })

  ipcMain.handle('system:consumePendingDeepLink', () => {
    const url = pendingDeepLink
    pendingDeepLink = null
    return url
  })
  ipcMain.handle('updater:getState', () => updaterController.getState())
  ipcMain.handle('updater:checkForUpdates', () => updaterController.checkForUpdates())
  ipcMain.handle('updater:downloadUpdate', () => updaterController.downloadUpdate())
  ipcMain.handle('updater:quitAndInstall', () => updaterController.quitAndInstall())
  ipcMain.handle('updater:openReleases', (_event, url?: string) => updaterController.openReleases(url))

  // Window control handlers
  ipcMain.on('window:minimize', () => mainWindow?.minimize())
  ipcMain.on('window:maximize', () => {
    if (mainWindow?.isMaximized()) {
      mainWindow.unmaximize()
    } else {
      mainWindow?.maximize()
    }
  })
  ipcMain.on('window:close', () => mainWindow?.close())
  ipcMain.on('window:save-handler-ready', event => {
    if (event.sender === mainWindow?.webContents) closeHandlerReady = true
  })
  ipcMain.on('window:prepared-close', (event, requestId: number, saved: boolean) => {
    if (event.sender !== mainWindow?.webContents || !closeRequest || requestId !== closeSequence) return
    clearTimeout(closeRequest)
    closeRequest = undefined
    if (saved === true) {
      closeApproved = true
      mainWindow?.close()
    }
  })

  // Attach Content-Security-Policy header to renderer document responses.
  const rendererCsp = buildRendererCsp(is.dev)
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const devRendererUrl = is.dev ? process.env['ELECTRON_RENDERER_URL'] : undefined
    const isRendererDoc =
      details.resourceType === 'mainFrame' ||
      details.url.startsWith('file://') ||
      Boolean(devRendererUrl && details.url.startsWith(devRendererUrl))
    if (!isRendererDoc) {
      callback({ responseHeaders: details.responseHeaders })
      return
    }
    const headers: Record<string, string | string[]> = { ...(details.responseHeaders || {}) }
    delete headers['content-security-policy']
    delete headers['Content-Security-Policy']
    headers['Content-Security-Policy'] = [rendererCsp]
    callback({ responseHeaders: headers })
  })

  createWindow()

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })

  // Start a non-blocking update check after launch in packaged builds
  if (!is.dev) {
    setTimeout(() => {
      void updaterController.checkForUpdates().catch((err) => {
        console.error('[AutoUpdater] Startup update check failed:', err)
      })
    }, 4000)
  }
})

app.on('before-quit', () => {
  flushSaveDb()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
