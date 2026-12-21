/**
 * Browser API Mock Bridge
 * 
 * Provides graceful fallback stubs when the application is previewed
 * inside a standard web browser (where Electron's native IPC preload is absent).
 * This prevents white/black screens caused by `window.api is undefined`.
 */

export function setupBrowserApiMock() {
  if (typeof window === 'undefined') return
  if (window.api) return

  console.warn(
    '[Write Your Thoughts] No Electron environment detected. Running with browser mock bridge.'
  )

  const createMockService = (serviceName: string) => {
    return new Proxy({}, {
      get(_target, prop: string) {
        if (prop === 'then' || prop === 'catch') return undefined
        return (...args: any[]) => {
          console.debug(`[BrowserMock] ${serviceName}.${prop} called with:`, args)
          if (prop.startsWith('get') || prop.startsWith('fetch') || prop.startsWith('list')) {
            if (prop.endsWith('All') || prop.endsWith('List') || prop === 'getByBook' || prop === 'getByChapter') {
              return Promise.resolve([])
            }
            return Promise.resolve(null)
          }
          if (prop.startsWith('on') || prop.startsWith('watch')) {
            return () => {}
          }
          return Promise.resolve({ success: true })
        }
      }
    })
  }

  const mockApi: any = new Proxy({ isMock: true }, {
    get(target, prop: string) {
      if (prop in target) return (target as any)[prop]

      if (prop === 'system') {
        return {
          getDiagnostics: async () => ({
            appVersion: 'browser-preview',
            electronVersion: 'none',
            platform: navigator.platform || 'web',
            arch: 'web',
            osRelease: navigator.userAgent,
          }),
          onDeepLink: (_cb: any) => () => {},
          consumePendingDeepLink: async () => null,
        }
      }

      if (prop === 'archive') {
        return {
          exportWorkspace: async (_options?: { exportedByUserId?: string }) => ({ success: false }),
          importWorkspace: async (_options?: { targetUser?: { id: string } }) => ({ success: false }),
        }
      }

      if (prop === 'window') {
        return {
          minimize: () => console.log('[BrowserMock] Window minimize'),
          maximize: () => console.log('[BrowserMock] Window maximize'),
          close: () => console.log('[BrowserMock] Window close'),
          onMaximized: (_cb: any) => () => {},
          onUnmaximized: (_cb: any) => () => {},
          onPrepareClose: (_cb: any) => () => {},
        }
      }

      if (prop === 'auth') {
        return {
          storeUser: async (user: any) => {
            if (user?.id) {
              localStorage.setItem(`wyt_user_${user.id}`, JSON.stringify(user))
            }
            return user
          },
          getStoredUser: async (userId: string) => {
            const raw = localStorage.getItem(`wyt_user_${userId}`)
            return raw ? JSON.parse(raw) : null
          },
          countGuestBooks: async () => 0,
          migrateGuestBooks: async () => ({ migratedBooks: 0, migratedVersions: 0 }),
        }
      }

      if (prop === 'settings') {
        return {
          get: async (userId: string) => {
            const raw = localStorage.getItem(`wyt_settings_${userId}`)
            return raw ? JSON.parse(raw) : null
          },
          update: async (settings: any) => {
            if (settings?.userId) {
              localStorage.setItem(`wyt_settings_${settings.userId}`, JSON.stringify(settings))
            }
            return settings
          }
        }
      }

      if (prop === 'books') {
        return {
          getAll: async () => [],
          getDeleted: async () => [],
          getById: async () => null,
          create: async (data: any) => ({ id: crypto.randomUUID(), ...data }),
          update: async (data: any) => data,
          delete: async () => ({ success: true }),
          restore: async () => null,
          permanentDelete: async () => ({ success: true }),
          emptyTrash: async () => ({ success: true, deletedCount: 0 }),
        }
      }

      if (prop === 'maps') {
        return {
          list: async () => [],
          create: async ({ name }: { bookId: string; name: string }) => ({ id: crypto.randomUUID(), name }),
          rename: async ({ mapId, name }: { mapId: string; name: string }) => ({ id: mapId, name }),
          delete: async () => {},
          load: async () => ({ pins: [], image: null }),
          setImage: async () => {},
          savePin: async (pin: any) => pin,
          removePin: async () => {},
          loadFeatures: async (mapId: string) => localStorage.getItem(`wyt-parchment-map-${mapId}`),
          saveFeatures: async ({ mapId, payload }: { mapId: string; payload: string }) => {
            localStorage.setItem(`wyt-parchment-map-${mapId}`, payload)
          },
        }
      }

      if (prop === 'kokoro') {
        return {
          status: async () => ({ runtimeInstalled: false, modelInstalled: false }),
          available: async () => false,
          speak: async () => { throw new Error('Open the desktop app to use Kokoro.') },
          cancel: async () => {},
        }
      }

      if (prop === 'optionalTools') {
        return {
          comfyuiStatus: async () => ({ running: false, installed: false, checkpoints: [] }),
          ollamaListModels: async () => ({ running: false, models: [] }),
          ollamaPullModel: async () => ({ success: false, error: 'Open the desktop app to download Ollama models.' }),
          ollamaDeleteModel: async () => ({ success: false, error: 'Desktop app required.' }),
          downloadOllamaInstaller: async () => ({ success: false, error: 'Open the desktop app to download Ollama.' }),
          downloadKokoro: async () => ({ success: false, error: 'Open the desktop app to download Kokoro voices.' }),
          removeKokoro: async () => ({ success: false, error: 'Desktop app required.' }),
          cancel: async () => {},
          onProgress: () => () => {},
        }
      }

      if (prop === 'themes') {
        return {
          saveAsset: async (bytes: Uint8Array) => {
            const arr = Array.from(bytes)
            let bin = ''
            for (const b of arr) bin += String.fromCharCode(b)
            const dataUrl = `data:image/png;base64,${btoa(bin)}`
            const assetId = crypto.randomUUID()
            try { localStorage.setItem(`wyt-theme-asset-${assetId}`, dataUrl) } catch {}
            return { assetId, mime: 'image/png', dataUrl }
          },
          loadAsset: async (assetId: string) => localStorage.getItem(`wyt-theme-asset-${assetId}`),
          deleteAsset: async (assetId: string) => {
            localStorage.removeItem(`wyt-theme-asset-${assetId}`)
          },
          loadCustom: async () => localStorage.getItem('wyt-custom-themes'),
          saveCustom: async (payload: string) => {
            try { localStorage.setItem('wyt-custom-themes', payload) } catch {}
          },
        }
      }

      if (prop === 'export') {
        return {
          audiobookFolder: async () => null,
          audiobookChapter: async () => '',
          book: async () => ({ success: false, error: 'Open the desktop app to export manuscripts.' }),
          openFile: async () => ({ success: false, error: 'Open the desktop app to open exported files.' }),
          showInFolder: async () => ({ success: false, error: 'Open the desktop app to reveal exported files.' }),
        }
      }

      if (prop === 'referencePages') {
        return {
          load: async () => ({ fields: {}, links: [] }),
          loadByBook: async () => [],
          save: async () => null,
        }
      }

      if (prop === 'updater') {
        const unsupportedState = {
          status: 'unsupported',
          currentVersion: 'browser-preview',
          availableVersion: null,
          releaseName: null,
          releaseDate: null,
          releaseNotes: null,
          releaseUrl: 'https://github.com/Arziii/Write-your-Thoughts/releases',
          downloadUrl: null,
          canAutoInstall: false,
          checkedAt: null,
          progress: null,
          message: 'App updates are only available in the desktop application.',
        }
        return {
          getState: async () => unsupportedState,
          checkForUpdates: async () => unsupportedState,
          downloadUpdate: async () => ({ success: false, error: 'App updates are only available in the desktop application.' }),
          quitAndInstall: async () => ({ success: false, error: 'App updates are only available in the desktop application.' }),
          openReleases: async () => ({ success: false, error: 'Open GitHub Releases directly from your browser.' }),
          onStatus: () => () => {},
        }
      }

      if (prop === 'database') {
        return {
          getBuffer: async () => {
            throw new Error('Open the desktop app to back up your workspace.')
          },
          restoreBuffer: async () => {
            throw new Error('Open the desktop app to restore your workspace.')
          },
          canAutoBackup: async () => false,
          getPendingSync: async () => [],
          getPendingSyncCount: async () => 0,
          markSyncComplete: async () => ({ success: true }),
          markSyncBatchComplete: async () => ({ success: true }),
          getEntityRow: async () => null,
          upsertEntityRow: async () => ({ success: true }),
          upsertCloudRow: async () => ({ success: true }),
          deleteCloudRow: async () => ({ deleted: true }),
        }
      }

      return createMockService(prop)
    }
  })

  ;(window as any).api = mockApi
}
