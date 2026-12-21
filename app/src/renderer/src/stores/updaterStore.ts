import { create } from 'zustand'
import { createInitialUpdateState, type UpdateState } from '../../../shared/updater'
import { flushEditorSaves } from '../hooks/useEditorSave'
import { flushMapSaves } from '../components/world/map-editor/mapSaveQueue'

interface UpdaterStore {
  state: UpdateState
  initialized: boolean
  dismissedVersion: string | null
  init: () => () => void
  checkForUpdates: () => Promise<UpdateState>
  downloadUpdate: () => Promise<{ success: boolean; error?: string }>
  installUpdate: () => Promise<{ success: boolean; error?: string }>
  openReleases: (url?: string) => Promise<{ success: boolean; error?: string }>
  dismissBanner: () => void
}

export const useUpdaterStore = create<UpdaterStore>((set, get) => ({
  state: createInitialUpdateState('1.1.2'),
  initialized: false,
  dismissedVersion: null,

  init: () => {
    let active = true
    const unsubscribe = window.api.updater?.onStatus?.((next) => {
      if (active && next) {
        set({ state: next, initialized: true })
      }
    })
    void window.api.updater
      ?.getState?.()
      .then((initial) => {
        if (active && initial) {
          set({ state: initial, initialized: true })
        }
      })
      .catch(() => {
        if (active) set({ initialized: true })
      })
    return () => {
      active = false
      unsubscribe?.()
    }
  },

  checkForUpdates: async () => {
    set((prev) => ({
      state: { ...prev.state, status: 'checking', message: null, progress: null },
    }))
    try {
      const next = await window.api.updater.checkForUpdates()
      if (next) set({ state: next, initialized: true })
      return next ?? get().state
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Update check failed.'
      const fallback: UpdateState = {
        ...get().state,
        status: 'error',
        progress: null,
        checkedAt: new Date().toISOString(),
        message,
      }
      set({ state: fallback, initialized: true })
      return fallback
    }
  },

  downloadUpdate: async () => {
    try {
      return await window.api.updater.downloadUpdate()
    } catch (err) {
      const error = err instanceof Error ? err.message : 'Could not download update.'
      return { success: false, error }
    }
  },

  installUpdate: async () => {
    const [editorSaved, mapsSaved] = await Promise.all([flushEditorSaves(), flushMapSaves()])
    if (!editorSaved || !mapsSaved) {
      return {
        success: false,
        error: 'Could not finish saving your latest changes. Please save manually before installing the update.',
      }
    }
    try {
      return await window.api.updater.quitAndInstall()
    } catch (err) {
      const error = err instanceof Error ? err.message : 'Could not start installer.'
      return { success: false, error }
    }
  },

  openReleases: async (url?: string) => {
    try {
      return await window.api.updater.openReleases(url)
    } catch (err) {
      const error = err instanceof Error ? err.message : 'Could not open GitHub Releases.'
      return { success: false, error }
    }
  },

  dismissBanner: () => {
    const currentVersion = get().state.availableVersion
    if (currentVersion) set({ dismissedVersion: currentVersion })
  },
}))
