import type { AppUpdater } from 'electron-updater'
import {
  GITHUB_LATEST_RELEASE_API,
  GITHUB_RELEASES_URL,
  GITHUB_REPO_NAME,
  GITHUB_REPO_OWNER,
  compareSemver,
  createInitialUpdateState,
  formatReleaseNotes,
  isAllowedGitHubReleaseUrl,
  normalizeVersion,
  type UpdateState,
} from '../shared/updater'

export type UpdaterLike = Pick<
  AppUpdater,
  | 'autoDownload'
  | 'autoInstallOnAppQuit'
  | 'allowPrerelease'
  | 'setFeedURL'
  | 'on'
  | 'checkForUpdates'
  | 'downloadUpdate'
  | 'quitAndInstall'
>

export interface AppUpdaterDeps {
  autoUpdater: UpdaterLike
  currentVersion: string
  isPackaged: boolean
  isDev: boolean
  sendStatus: (state: UpdateState) => void
  openExternal: (url: string) => Promise<void> | void
  flushBeforeInstall: () => void
  approveWindowClose: () => void
  fetchFn?: typeof fetch
}

export interface AppUpdaterController {
  getState: () => UpdateState
  checkForUpdates: () => Promise<UpdateState>
  downloadUpdate: () => Promise<{ success: boolean; error?: string }>
  quitAndInstall: () => { success: boolean; error?: string }
  openReleases: (rawUrl?: string) => Promise<{ success: boolean; error?: string }>
}

interface GitHubReleaseAsset {
  name?: string
  browser_download_url?: string
}

interface GitHubReleasePayload {
  tag_name?: string
  name?: string
  body?: string
  published_at?: string
  html_url?: string
  assets?: GitHubReleaseAsset[]
}

function isMissingMetadataError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err ?? '')
  return /404|latest\.yml|enoent|cannot find latest|unable to find latest/i.test(message)
}

function formatUpdaterError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err ?? 'Update check failed')
  const trimmed = message.replace(/\s+/g, ' ').trim()
  if (!trimmed) return 'Update check failed.'
  return trimmed.length > 220 ? `${trimmed.slice(0, 217)}...` : trimmed
}

export function createAppUpdaterController(deps: AppUpdaterDeps): AppUpdaterController {
  const {
    autoUpdater,
    currentVersion,
    isPackaged,
    isDev,
    sendStatus,
    openExternal,
    flushBeforeInstall,
    approveWindowClose,
    fetchFn = fetch,
  } = deps

  let state: UpdateState = createInitialUpdateState(currentVersion)
  let inFlightCheck: Promise<UpdateState> | null = null

  const emit = (patch: Partial<UpdateState>): UpdateState => {
    state = { ...state, ...patch }
    sendStatus({ ...state })
    return { ...state }
  }

  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.allowPrerelease = false

  try {
    autoUpdater.setFeedURL({
      provider: 'github',
      owner: GITHUB_REPO_OWNER,
      repo: GITHUB_REPO_NAME,
      releaseType: 'release',
    })
  } catch (err) {
    console.warn('[AutoUpdater] Could not set GitHub feed URL:', err)
  }

  autoUpdater.on('checking-for-update', () => {
    console.log('[AutoUpdater] Checking for update...')
    emit({ status: 'checking', message: null, progress: null })
  })

  autoUpdater.on('update-available', (info) => {
    const availableVersion = normalizeVersion(String(info?.version ?? '')) || null
    const releaseUrl = availableVersion
      ? `${GITHUB_RELEASES_URL}/tag/v${availableVersion}`
      : GITHUB_RELEASES_URL
    console.log('[AutoUpdater] Update available:', availableVersion)
    emit({
      status: 'available',
      availableVersion,
      releaseName: info?.releaseName ?? (availableVersion ? `v${availableVersion}` : null),
      releaseDate: info?.releaseDate ?? null,
      releaseNotes: formatReleaseNotes(info?.releaseNotes),
      releaseUrl: isAllowedGitHubReleaseUrl(releaseUrl) ? releaseUrl : GITHUB_RELEASES_URL,
      downloadUrl: null,
      canAutoInstall: true,
      checkedAt: new Date().toISOString(),
      progress: null,
      message: null,
    })
  })

  autoUpdater.on('update-not-available', () => {
    console.log('[AutoUpdater] Update not available.')
    emit({
      status: 'not-available',
      availableVersion: null,
      releaseName: null,
      releaseDate: null,
      releaseNotes: null,
      releaseUrl: GITHUB_RELEASES_URL,
      downloadUrl: null,
      canAutoInstall: false,
      checkedAt: new Date().toISOString(),
      progress: null,
      message: null,
    })
  })

  autoUpdater.on('download-progress', (progress) => {
    const percent = Number.isFinite(progress?.percent) ? Math.max(0, Math.min(100, progress.percent)) : 0
    emit({
      status: 'downloading',
      progress: {
        percent,
        transferred: Number(progress?.transferred) || 0,
        total: Number(progress?.total) || 0,
        bytesPerSecond: Number(progress?.bytesPerSecond) || 0,
      },
      message: null,
    })
  })

  autoUpdater.on('update-downloaded', (info) => {
    const downloadedVersion = normalizeVersion(String(info?.version ?? state.availableVersion ?? '')) || state.availableVersion
    console.log('[AutoUpdater] Update downloaded. Ready to install:', downloadedVersion)
    emit({
      status: 'downloaded',
      availableVersion: downloadedVersion,
      releaseName: info?.releaseName ?? state.releaseName,
      releaseDate: info?.releaseDate ?? state.releaseDate,
      releaseNotes: formatReleaseNotes(info?.releaseNotes) ?? state.releaseNotes,
      canAutoInstall: true,
      progress: state.progress ? { ...state.progress, percent: 100 } : null,
      message: null,
    })
  })

  autoUpdater.on('error', (err) => {
    console.error('[AutoUpdater] Error:', err)
    if (inFlightCheck && isMissingMetadataError(err)) {
      return
    }
    emit({
      status: 'error',
      progress: null,
      message: formatUpdaterError(err),
    })
  })

  const checkViaGitHubApi = async (reason: 'dev' | 'missing-metadata'): Promise<UpdateState> => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 10_000)
    try {
      const response = await fetchFn(GITHUB_LATEST_RELEASE_API, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': `Write-Your-Thoughts/${state.currentVersion}`,
        },
        signal: controller.signal,
      })

      if (response.status === 404) {
        return emit({
          status: 'not-available',
          availableVersion: null,
          releaseName: null,
          releaseDate: null,
          releaseNotes: null,
          releaseUrl: GITHUB_RELEASES_URL,
          downloadUrl: null,
          canAutoInstall: false,
          checkedAt: new Date().toISOString(),
          progress: null,
          message: 'No published GitHub releases found yet.',
        })
      }

      if (!response.ok) {
        return emit({
          status: 'error',
          progress: null,
          checkedAt: new Date().toISOString(),
          message: `GitHub Releases check failed (HTTP ${response.status}).`,
        })
      }

      const payload = (await response.json()) as GitHubReleasePayload
      const latestVersion = normalizeVersion(payload?.tag_name ?? '')
      if (!latestVersion) {
        return emit({
          status: 'not-available',
          availableVersion: null,
          releaseName: null,
          releaseDate: null,
          releaseNotes: null,
          releaseUrl: GITHUB_RELEASES_URL,
          downloadUrl: null,
          canAutoInstall: false,
          checkedAt: new Date().toISOString(),
          progress: null,
          message: 'No versioned GitHub release found.',
        })
      }

      const releaseUrl = payload.html_url && isAllowedGitHubReleaseUrl(payload.html_url)
        ? payload.html_url
        : `${GITHUB_RELEASES_URL}/tag/v${latestVersion}`
      const exeAsset = Array.isArray(payload.assets)
        ? payload.assets.find(
            (asset) =>
              typeof asset?.name === 'string' &&
              asset.name.toLowerCase().endsWith('.exe') &&
              typeof asset.browser_download_url === 'string' &&
              isAllowedGitHubReleaseUrl(asset.browser_download_url)
          )
        : undefined
      const downloadUrl = exeAsset?.browser_download_url ?? releaseUrl

      if (compareSemver(latestVersion, state.currentVersion) > 0) {
        const manualHint =
          reason === 'dev'
            ? 'Automatic installation is available in packaged builds. Download the installer from GitHub Releases.'
            : 'Update metadata (latest.yml) was not found on this release. Download the installer manually from GitHub Releases.'
        return emit({
          status: 'available',
          availableVersion: latestVersion,
          releaseName: payload.name || `v${latestVersion}`,
          releaseDate: payload.published_at || null,
          releaseNotes: formatReleaseNotes(payload.body),
          releaseUrl,
          downloadUrl,
          canAutoInstall: false,
          checkedAt: new Date().toISOString(),
          progress: null,
          message: manualHint,
        })
      }

      return emit({
        status: 'not-available',
        availableVersion: null,
        releaseName: payload.name || null,
        releaseDate: payload.published_at || null,
        releaseNotes: formatReleaseNotes(payload.body),
        releaseUrl,
        downloadUrl: null,
        canAutoInstall: false,
        checkedAt: new Date().toISOString(),
        progress: null,
        message: null,
      })
    } catch (err) {
      return emit({
        status: 'error',
        progress: null,
        checkedAt: new Date().toISOString(),
        message: formatUpdaterError(err),
      })
    } finally {
      clearTimeout(timer)
    }
  }

  return {
    getState: () => ({ ...state }),

    checkForUpdates: async () => {
      if (state.status === 'downloading') return { ...state }
      if (inFlightCheck) return inFlightCheck

      const run = (async () => {
        emit({ status: 'checking', message: null, progress: null })

        if (!isPackaged || isDev) {
          return checkViaGitHubApi('dev')
        }

        try {
          await autoUpdater.checkForUpdates()
          return { ...state }
        } catch (err) {
          if (isMissingMetadataError(err)) {
            return checkViaGitHubApi('missing-metadata')
          }
          return emit({
            status: 'error',
            progress: null,
            checkedAt: new Date().toISOString(),
            message: formatUpdaterError(err),
          })
        }
      })()

      inFlightCheck = run
      try {
        return await run
      } finally {
        inFlightCheck = null
      }
    },

    downloadUpdate: async () => {
      if (state.status !== 'available' || !state.canAutoInstall) {
        return { success: false, error: 'No auto-installable update is currently available.' }
      }
      try {
        emit({
          status: 'downloading',
          progress: { percent: 0, transferred: 0, total: 0, bytesPerSecond: 0 },
          message: null,
        })
        await autoUpdater.downloadUpdate()
        return { success: true }
      } catch (err) {
        const message = formatUpdaterError(err)
        emit({ status: 'error', progress: null, message })
        return { success: false, error: message }
      }
    },

    quitAndInstall: () => {
      if (state.status !== 'downloaded') {
        return { success: false, error: 'No downloaded update is ready to install.' }
      }
      try {
        flushBeforeInstall()
        approveWindowClose()
        autoUpdater.quitAndInstall(false, true)
        return { success: true }
      } catch (err) {
        const message = formatUpdaterError(err)
        emit({ status: 'error', message })
        return { success: false, error: message }
      }
    },

    openReleases: async (rawUrl?: string) => {
      const candidate = rawUrl?.trim() || state.releaseUrl || GITHUB_RELEASES_URL
      const target = isAllowedGitHubReleaseUrl(candidate) ? candidate : GITHUB_RELEASES_URL
      try {
        await openExternal(target)
        return { success: true }
      } catch (err) {
        return { success: false, error: formatUpdaterError(err) }
      }
    },
  }
}
