import { lazy, Suspense, useEffect, useRef } from 'react'
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom'
import { authService } from './services/authService'
import { isSupabaseConfigured } from './services/supabase'
import { useUserStore } from './stores/userStore'
import { useWorkspaceStore } from './stores/workspaceStore'
import { useToastStore } from './stores/toastStore'
import WorkspacePage from './pages/workspace/WorkspacePage'
import AppLayout from './layouts/AppLayout'
import AuthLayout from './components/ui/AuthWindowBar'
const LoginPage = lazy(() => import('./pages/auth/LoginPage'))
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage'))
const VerifyEmailPage = lazy(() => import('./pages/auth/VerifyEmailPage'))
const ForgotPasswordPage = lazy(() => import('./pages/auth/ForgotPasswordPage'))
const ResetPasswordPage = lazy(() => import('./pages/auth/ResetPasswordPage'))
const SettingsPage = lazy(() => import('./pages/settings/SettingsPage'))
const ChatStudioPage = lazy(() => import('./pages/workspace/ChatStudioPage'))
import ToastContainer from './components/ui/ToastContainer'
import { flushEditorSaves } from './hooks/useEditorSave'
import { flushMapSaves } from './components/world/map-editor/mapSaveQueue'
import { activeAudiobookExports } from './services/audiobookExport'
import { startCloudSyncScheduler, syncNow, syncService } from './services/syncService'
import { isLocalAIProvider } from './services/ai/configuration'
import { isLocalGuestUser } from '../../shared/localMode'
import { useThemeStore } from './stores/themeStore'
import { useUpdaterStore } from './stores/updaterStore'
import type { User } from '@supabase/supabase-js'
import type { Book } from './types'

function App() {
  const user = useUserStore(state => state.user)
  const isLoading = useUserStore(state => state.isLoading)
  const setUser = useUserStore(state => state.setUser)
  const setLocalUser = useUserStore(state => state.setLocalUser)
  const setLoading = useUserStore(state => state.setLoading)
  const setSettings = useUserStore(state => state.setSettings)
  const theme = useUserStore(state => state.settings?.theme)
  const refreshFromDb = useWorkspaceStore(state => state.refreshFromDb)
  const addToast = useToastStore(state => state.addToast)
  const navigate = useNavigate()
  const booksLoadedForUserRef = useRef<string | null>(null)

  useEffect(() => {
    const stopSync = startCloudSyncScheduler()
    const stopUpdater = useUpdaterStore.getState().init()
    const stopClose = window.api.window.onPrepareClose?.(async () => {
      if (activeAudiobookExports.size) {
        useToastStore.getState().addToast('Audiobook export is running. Wait for it to finish or cancel it first.', 'info')
        return false
      }
      const [editorSaved, mapsSaved] = await Promise.all([flushEditorSaves(), flushMapSaves()])
      if (!mapsSaved) {
        useToastStore.getState().addToast('Could not save map layers before closing. Please retry saving your map.', 'error')
      }
      return editorSaved && mapsSaved
    })
    return () => {
      stopSync?.()
      stopUpdater?.()
      stopClose?.()
    }
  }, [])

  useEffect(() => {
    // Deep Link Listener (restricted to explicit wyt://auth/* callback routes)
    const handleDeepLink = async (url: string) => {
      try {
        const isAllowedAuthRoute =
          url.startsWith('wyt://auth/callback') || url.startsWith('wyt://auth/reset-password')
        if (!isAllowedAuthRoute) return

        const hashFragment = url.includes('#') ? url.split('#')[1] : ''
        const hashParams = new URLSearchParams(hashFragment)
        const accessToken = hashParams.get('access_token')
        const refreshToken = hashParams.get('refresh_token')
        const type = hashParams.get('type')

        if (accessToken && refreshToken) {
          const { error } = await authService.setSession(accessToken, refreshToken)
          if (error) throw error
          addToast('Successfully authenticated!', 'success')

          if (type === 'recovery') {
            navigate('/reset-password')
          } else {
            navigate('/')
          }
        } else if (url.startsWith('wyt://auth/reset-password')) {
          navigate('/reset-password' + (hashFragment ? '#' + hashFragment : ''))
        }
      } catch (err) {
        console.error('[DeepLink] Error handling deep link:', err)
        addToast('Failed to authenticate from link.', 'error')
      }
    }
    const stopDeepLinks = window.api.system?.onDeepLink((url: string) => {
      void handleDeepLink(url)
    })
    void window.api.system?.consumePendingDeepLink?.().then((pendingUrl: string | null) => {
      if (pendingUrl) void handleDeepLink(pendingUrl)
    })

    let active = true
    let sessionRevision = 0
    async function openSavedSession() {
      const revision = sessionRevision
      try {
        const cachedUser = await authService.getOfflineUser()
        if (!active || revision !== sessionRevision) return
        if (cachedUser) {
          await openWorkspace(cachedUser, revision)
          return
        }
        if (navigator.onLine && isSupabaseConfigured) {
          const session = await authService.getSession()
          if (active && session?.user) await openWorkspace(session.user, revision)
        }
      } catch (error) {
        console.error('Failed to open saved workspace:', error)
      } finally {
        if (active) setLoading(false)
      }
    }

    async function openWorkspace(nextUser: User, revision: number) {
      const [profile, localSettings, userBooks, guestCount] = await Promise.all([
        window.api.auth.getStoredUser(nextUser.id),
        window.api.settings.get(nextUser.id),
        window.api.books.getAll(nextUser.id).catch(() => []),
        isLocalGuestUser(nextUser) ? Promise.resolve(0) : window.api.auth.countGuestBooks().catch(() => 0),
      ])
      if (!active || revision !== sessionRevision) return
      booksLoadedForUserRef.current = nextUser.id
      useWorkspaceStore.getState().setBooks((userBooks as Book[]) ?? [])
      useUserStore.getState().setGuestBookCount(guestCount)
      setLocalUser(profile ?? null)
      setSettings(localSettings ?? null)
      setUser(nextUser)
    }

    void openSavedSession()

    const { data: { subscription } } = authService.onAuthStateChange((event, nextUser) => {
      if (event === 'SIGNED_OUT') {
        sessionRevision++
        booksLoadedForUserRef.current = null
        setUser(null)
        setLocalUser(null)
        setSettings(null)
        navigate('/login')
        return
      }
      if (event === 'USER_UPDATED' && nextUser?.id === useUserStore.getState().user?.id) {
        setUser(nextUser)
        return
      }
      if (event !== 'SIGNED_IN' || !nextUser || useUserStore.getState().isFreshLogin ||
          useUserStore.getState().user?.id === nextUser.id) return
      void openWorkspace(nextUser, ++sessionRevision).catch(error => console.error('Could not open workspace:', error))
    })

    // Track selection changes globally for TextAreas and Inputs to support AI Polish on any page
    let lastActiveTextArea: HTMLTextAreaElement | HTMLInputElement | null = null

    let selTimeout: ReturnType<typeof setTimeout> | null = null
    const handleSelectionChange = () => {
      if (selTimeout) clearTimeout(selTimeout)
      selTimeout = setTimeout(() => {
        const activeEl = document.activeElement
        if (activeEl && (activeEl.tagName === 'TEXTAREA' || (activeEl.tagName === 'INPUT' && (activeEl as HTMLInputElement).type === 'text'))) {
          const el = activeEl as HTMLTextAreaElement
          const text = el.value.substring(el.selectionStart || 0, el.selectionEnd || 0)
          if (text) {
            lastActiveTextArea = el
            useWorkspaceStore.getState().setSelectedText(text)
          }
        }
      }, 100)
    }
    document.addEventListener('selectionchange', handleSelectionChange)

    const handleReplaceSelection = (e: Event) => {
      const { text } = (e as CustomEvent<{ text: string }>).detail
      if (lastActiveTextArea && document.body.contains(lastActiveTextArea)) {
        lastActiveTextArea.focus()
        document.execCommand('insertText', false, text)
      }
    }
    window.addEventListener('replace-textarea-selection', handleReplaceSelection)

    return () => {
      active = false
      subscription.unsubscribe()
      stopDeepLinks?.()
      if (selTimeout) clearTimeout(selTimeout)
      document.removeEventListener('selectionchange', handleSelectionChange)
      window.removeEventListener('replace-textarea-selection', handleReplaceSelection)
    }
  }, [])

  useEffect(() => {
    if (!user?.id || window.api.isMock) return
    if (booksLoadedForUserRef.current === user.id) return
    let active = true
    booksLoadedForUserRef.current = user.id
    window.api.books
      .getAll(user.id)
      .then((userBooks: unknown) => {
        if (active) useWorkspaceStore.getState().setBooks((userBooks as Book[]) ?? [])
      })
      .catch((error: unknown) => console.error('Failed to load books:', error))
    return () => {
      active = false
    }
  }, [user?.id])

  useEffect(() => {
    if (!user || window.api.isMock || isLocalGuestUser(user)) return
    const userId = user.id
    let active = true
    let connecting = false
    let rerunOnConnect = false

    async function connectCloud() {
      if (!active || !navigator.onLine) return
      if (connecting) {
        rerunOnConnect = true
        return
      }
      connecting = true
      const localSettingsAtStart = useUserStore.getState().settings
      try {
        const session = await authService.getSession()
        if (!active || session?.user.id !== userId) return
        if (!await flushEditorSaves() || !active) return
        await syncNow()
        if (!active || !navigator.onLine) return

        const pull = await syncService.performInitialPull()
        if (!active || !navigator.onLine) return
        if (pull.recordsPulled > 0) await refreshFromDb(userId)
        if (!active) return
        for (const conflict of pull.conflicts) addToast(conflict, 'info')

        syncService.subscribeToRealtime(async (entityType, row, eventType) => {
          if (!active || !row) return
          try {
            if (eventType === 'DELETE') {
              const targetId = typeof row.id === 'string' ? row.id : ''
              if (targetId) {
                await window.api.database.deleteCloudRow({ entityType, entityId: targetId })
              }
            } else if (entityType === 'workspace_state') {
              if (row.user_id && row.user_id !== userId) return
              await window.api.database.upsertCloudRow({
                entityType: 'workspace_state',
                row: {
                  user_id: userId,
                  current_book_id: row.current_book_id ?? null,
                  current_chapter_id: row.current_chapter_id ?? null,
                  open_tabs: typeof row.open_tabs === 'string' ? row.open_tabs : JSON.stringify(row.open_tabs ?? []),
                  panel_state: typeof row.panel_state === 'string' ? row.panel_state : JSON.stringify(row.panel_state ?? {}),
                  updated_at: row.updated_at || new Date().toISOString(),
                },
              })
            } else {
              const ownerId = row.owner_id ?? row.user_id
              if (entityType === 'book' && ownerId && ownerId !== userId) return
              const normalizedRow =
                entityType === 'book' && row.owner_id && !row.user_id
                  ? { ...row, user_id: row.owner_id }
                  : row
              await window.api.database.upsertCloudRow({ entityType, row: normalizedRow })
            }
            if (active) await refreshFromDb(userId)
          } catch (error) {
            console.error('Failed to apply cloud update:', error)
          }
        })

        if (syncService.hasPendingSettings(userId)) {
          await syncService.flushPendingSettings(userId)
          return
        }
        const remote = await syncService.fetchCloudSettings()
        if (!active || !remote.success || !remote.settings || syncService.hasPendingSettings(userId) ||
            useUserStore.getState().settings !== localSettingsAtStart) return
        const localSettings = localSettingsAtStart
        const cloud = remote.settings
        const localProvider = localSettings?.ai_provider
        const keepLocalProvider = localProvider &&
          isLocalAIProvider(localProvider, localSettings?.ai_settings?.[localProvider]?.baseUrl)
        const updated = await window.api.settings.update({
          userId,
          theme: cloud.theme,
          accentColor: cloud.accent_color,
          editorFont: cloud.editor_font,
          fontSize: cloud.font_size,
          lineSpacing: cloud.line_spacing,
          aiProvider: keepLocalProvider ? localProvider : cloud.ai_provider,
          aiApiKey: localSettings?.ai_api_key,
          aiStylePrompt: cloud.ai_style_prompt || localSettings?.ai_style_prompt,
          preserveFormatting: cloud.preserve_formatting === 1 || cloud.preserve_formatting === true,
          autosaveInterval: cloud.autosave_interval,
        })
        if (active && updated && useUserStore.getState().settings === localSettingsAtStart) setSettings(updated)
        const remoteBundle = (cloud as unknown as { theme_bundle?: unknown }).theme_bundle
        if (active && remoteBundle) {
          useThemeStore.getState().mergeCloudThemeBundle(remoteBundle)
        }
      } catch (error) {
        console.error('Cloud sync could not connect:', error)
      } finally {
        connecting = false
        if (rerunOnConnect) {
          rerunOnConnect = false
          void connectCloud()
        }
      }
    }

    void connectCloud()
    window.addEventListener('online', connectCloud)
    return () => {
      active = false
      window.removeEventListener('online', connectCloud)
      syncService.unsubscribeFromRealtime()
    }
  }, [user?.id])

  // Hydrate & apply active workspace theme live whenever user/settings load
  useEffect(() => {
    const mode = theme === 'dark' ? 'dark' : theme === 'light' ? 'light' : undefined
    void useThemeStore.getState().hydrateForUser(user?.id ?? null, mode)
  }, [user?.id, theme])

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center bg-surface-950">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 rounded-full border-2 border-accent-500 border-t-transparent animate-spin" />
          <p className="text-surface-400 text-sm">Loading...</p>
        </div>
      </div>
    )
  }

  return (
    <>
      <Suspense fallback={<div className="flex h-full items-center justify-center bg-surface-950"><div className="h-6 w-6 rounded-full border-2 border-[hsl(var(--brand-green))] border-t-transparent animate-spin" /></div>}>
      <Routes>
        {/* Public routes */}
        <Route element={<AuthLayout />}>
          <Route path="/login" element={user ? <Navigate to="/" replace /> : <LoginPage />} />
          <Route path="/register" element={user ? <Navigate to="/" replace /> : <RegisterPage />} />
          <Route path="/verify-email" element={user ? <Navigate to="/" replace /> : <VerifyEmailPage />} />
          <Route path="/forgot-password" element={user ? <Navigate to="/" replace /> : <ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
        </Route>

        {/* Protected routes */}
        <Route element={user ? <AppLayout /> : <Navigate to="/login" replace />}>
          <Route path="/" element={<WorkspacePage />} />
          <Route path="/book/:bookId" element={<WorkspacePage />} />
          <Route path="/book/:bookId/chapter/:chapterId" element={<WorkspacePage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/ai-chat" element={<ChatStudioPage />} />
        </Route>

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
      <ToastContainer />
    </>
  )
}

export default App
