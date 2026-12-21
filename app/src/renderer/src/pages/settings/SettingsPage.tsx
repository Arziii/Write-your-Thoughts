import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useUserStore } from '../../stores/userStore'
import { useToastStore } from '../../stores/toastStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useAIPreferencesStore } from '../../stores/aiPreferencesStore'
import { useGrammarStore, type HarperDialect } from '../../stores/grammarStore'
import { useUpdaterStore } from '../../stores/updaterStore'
import {
  Archive, Settings, Key, Palette, Bot, Loader2, ArrowLeft, Download,
  Puzzle, Cloud, UploadCloud, DownloadCloud, User, ChevronDown, Volume2,
  Package, ShieldAlert, Terminal, HardDrive, SpellCheck2, Camera,
  Image as ImageIcon, Trash2, Upload, RotateCcw, BookOpen, RefreshCw,
  ExternalLink, CheckCircle2
} from 'lucide-react'
import { LOCAL_GUEST_EMAIL, LOCAL_GUEST_USER_ID } from '../../../../shared/localMode'
import ExportModal from '../../components/export/ExportModal'
import Modal from '../../components/ui/Modal'
import { authService } from '../../services/authService'
import { syncNow } from '../../services/syncService'
import { deleteImage, uploadImage } from '../../services/storageService'
import { getDashboardCover, saveLocalDashboardCover } from '../../services/dashboardBackground'
import { ProviderSettings, AIProvider, DeletedBook } from '../../types'
import { ProviderFactory } from '../../services/ai/ProviderFactory'
import { isLocalAIProvider, normalizeProviderSettingsMap, resolveAISettings } from '../../services/ai/configuration'
import ReadAloudSettings from './ReadAloudSettings'
import OptionalToolsSettings, { CopyCommand } from './OptionalToolsSettings'
import AppearanceSettings from './AppearanceSettings'
import { Button, ConfirmModal, Input, SectionCard, Select, Switch, Textarea } from '../../components/ui/primitives'
import { ThemeFrameOverlay } from '../../components/ui/ThemeFrameOverlay'
import { cn } from '../../utils'

export interface PluginInfo {
  id: string
  name: string
  description: string
  version: string
  code: string
  enabled: boolean
}

type SettingsCategory = 'profile' | 'appearance' | 'ai' | 'optional-tools' | 'read-aloud' | 'backups' | 'cloud' | 'export' | 'recycle-bin' | 'updates' | 'plugins'

const categories: ReadonlyArray<{ id: SettingsCategory; label: string; Icon: typeof User; badge?: string }> = [
  { id: 'profile', label: 'Profile', Icon: User },
  { id: 'appearance', label: 'Appearance', Icon: Palette },
  { id: 'ai', label: 'AI & Models', Icon: Bot },
  { id: 'optional-tools', label: 'Optional Tools', Icon: Package, badge: 'Optional' },
  { id: 'read-aloud', label: 'Read Aloud', Icon: Volume2 },
  { id: 'backups', label: 'Local Backups', Icon: Archive },
  { id: 'cloud', label: 'Cloud Sync', Icon: Cloud, badge: 'Optional' },
  { id: 'export', label: 'Export Book', Icon: Download },
  { id: 'recycle-bin', label: 'Recycle Bin', Icon: Trash2 },
  { id: 'updates', label: 'Updates', Icon: RefreshCw },
  { id: 'plugins', label: 'Plugins', Icon: Puzzle, badge: 'Experimental' },
]

const getDraft = () => {
  const draftStr = sessionStorage.getItem('settings_draft')
  if (draftStr) {
    try { return JSON.parse(draftStr) } catch {}
  }
  return null
}

export default function SettingsPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { user, localUser, isGuest, guestBookCount, settings, setSettings, setUser, setLocalUser, setGuestBookCount } = useUserStore()
  const { books } = useWorkspaceStore()
  const { addToast } = useToastStore()
  const updateState = useUpdaterStore(state => state.state)
  const checkForAppUpdates = useUpdaterStore(state => state.checkForUpdates)
  const downloadAppUpdate = useUpdaterStore(state => state.downloadUpdate)
  const installAppUpdate = useUpdaterStore(state => state.installUpdate)
  const openAppReleases = useUpdaterStore(state => state.openReleases)
  const avatarInputRef = useRef<HTMLInputElement>(null)
  const backgroundInputRef = useRef<HTMLInputElement>(null)
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false)
  const [isUploadingBackground, setIsUploadingBackground] = useState(false)
  const [dashboardCover, setDashboardCover] = useState<string>(() =>
    getDashboardCover(user?.id, user?.user_metadata?.dashboard_cover)
  )
  const {
    enabled: grammarEnabled,
    dialect: grammarDialect,
    ignoredRules: grammarIgnoredRules,
    setEnabled: setGrammarEnabled,
    setDialect: setGrammarDialect,
    clearIgnoredRules: clearGrammarIgnoredRules,
  } = useGrammarStore()
  const {
    aiEnabled,
    warningAcknowledged,
    setAiEnabled,
    acknowledgeWarningAndEnable,
  } = useAIPreferencesStore()

  const requestedCategory = (location.state as { category?: SettingsCategory } | null)?.category
  const [activeCategory, setActiveCategory] = useState<SettingsCategory>(() =>
    requestedCategory && categories.some((c) => c.id === requestedCategory) ? requestedCategory : 'profile'
  )
  const [showAiWarningModal, setShowAiWarningModal] = useState(false)

  useEffect(() => {
    if (requestedCategory && categories.some((c) => c.id === requestedCategory)) {
      setActiveCategory(requestedCategory)
    }
  }, [requestedCategory])
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false)
  const [isModelDropdownOpen, setIsModelDropdownOpen] = useState(false)
  const [connectionStatus, setConnectionStatus] = useState<{ type: 'idle' | 'success' | 'error'; message: string }>({ type: 'idle', message: '' })
  const [availableModels, setAvailableModels] = useState<string[]>([])

  const draft = getDraft()
  const [theme, setTheme] = useState<'light' | 'dark'>(settings?.theme ?? 'light')
  const [displayName, setDisplayName] = useState(draft?.displayName ?? user?.user_metadata?.display_name ?? '')
  const [aiProvider, setAiProvider] = useState<AIProvider>(draft?.aiProvider ?? (settings?.ai_provider as AIProvider) ?? 'openai')
  const [aiApiKey, setAiApiKey] = useState(settings?.ai_api_key ?? '')
  const [aiSettingsObj, setAiSettingsObj] = useState<Record<string, ProviderSettings>>(() =>
    normalizeProviderSettingsMap(settings?.ai_settings)
  )
  const [aiStylePrompt, setAiStylePrompt] = useState(draft?.aiStylePrompt ?? settings?.ai_style_prompt ?? '')
  const [preserveFormatting, setPreserveFormatting] = useState(draft?.preserveFormatting ?? settings?.preserve_formatting ?? true)

  const updateProviderSetting = (key: keyof ProviderSettings, value: string | number | undefined | Record<string, string>) => {
    setAiSettingsObj(prev => ({
      ...prev,
      [aiProvider]: {
        ...prev[aiProvider],
        [key]: value
      }
    }))
  }

  const currentProviderSettings = aiSettingsObj[aiProvider] || {}
  const localAI = isLocalAIProvider(aiProvider, currentProviderSettings.baseUrl)

  useEffect(() => {
    const d = getDraft()
    if (settings) {
      setTheme(settings.theme ?? 'light')
      setAiProvider(d?.aiProvider ?? (settings.ai_provider as AIProvider) ?? 'openai')
      setAiApiKey(settings.ai_api_key ?? '')
      setAiSettingsObj(normalizeProviderSettingsMap(settings.ai_settings))
      setAiStylePrompt(d?.aiStylePrompt ?? settings.ai_style_prompt ?? '')
      setPreserveFormatting(d?.preserveFormatting ?? settings.preserve_formatting ?? true)
    }
    if (user) {
      setDisplayName(d?.displayName ?? user.user_metadata?.display_name ?? '')
      setDashboardCover(getDashboardCover(user.id, user.user_metadata?.dashboard_cover))
    }
  }, [settings, user])

  useEffect(() => {
    const draftObj = { aiProvider, aiStylePrompt, preserveFormatting, displayName }
    sessionStorage.setItem('settings_draft', JSON.stringify(draftObj))
  }, [aiProvider, aiStylePrompt, preserveFormatting, displayName])

  const [isSaving, setIsSaving] = useState(false)
  const [isExportOpen, setIsExportOpen] = useState(false)
  const [isBackingUp, setIsBackingUp] = useState(false)
  const [isRestoring, setIsRestoring] = useState(false)
  const [isExportingArchive, setIsExportingArchive] = useState(false)
  const [isImportingArchive, setIsImportingArchive] = useState(false)
  const [isMigratingGuest, setIsMigratingGuest] = useState(false)
  const [isTestingConnection, setIsTestingConnection] = useState(false)
  const [selectedBookId, setSelectedBookId] = useState(books.length > 0 ? books[0].id : '')
  const [plugins, setPlugins] = useState<PluginInfo[]>([])
  const [deletedBooks, setDeletedBooks] = useState<DeletedBook[]>([])
  const [isLoadingTrash, setIsLoadingTrash] = useState(false)
  const [restoringBookId, setRestoringBookId] = useState<string | null>(null)
  const [deletingForeverId, setDeletingForeverId] = useState<string | null>(null)
  const [confirmPermanentDeleteBook, setConfirmPermanentDeleteBook] = useState<DeletedBook | null>(null)
  const [permanentDeleteConfirmText, setPermanentDeleteConfirmText] = useState('')
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false)
  const [emptyTrashConfirmText, setEmptyTrashConfirmText] = useState('')
  const [isEmptyingTrash, setIsEmptyingTrash] = useState(false)
  const [confirmRestoreArchive, setConfirmRestoreArchive] = useState(false)
  const [confirmRestoreCloud, setConfirmRestoreCloud] = useState(false)
  const [confirmDeletePlugin, setConfirmDeletePlugin] = useState<PluginInfo | null>(null)
  const [isDeletingPlugin, setIsDeletingPlugin] = useState(false)

  useEffect(() => {
    window.api.plugins.getAll().then(setPlugins)
  }, [])

  useEffect(() => {
    const activeUserId = user?.id
    if (!activeUserId) {
      setDeletedBooks([])
      return
    }
    let cancelled = false
    setIsLoadingTrash(true)
    window.api.books
      .getDeleted(activeUserId)
      .then((rows: DeletedBook[]) => {
        if (!cancelled) setDeletedBooks(Array.isArray(rows) ? rows : [])
      })
      .catch((err: unknown) => {
        console.error('Failed to load Recycle Bin:', err)
      })
      .finally(() => {
        if (!cancelled) setIsLoadingTrash(false)
      })
    return () => {
      cancelled = true
    }
  }, [user?.id, activeCategory === 'recycle-bin'])

  const handleRestoreDeletedBook = async (book: DeletedBook) => {
    if (!user?.id) return
    setRestoringBookId(book.id)
    try {
      const restored = await window.api.books.restore(book.id)
      if (!restored) {
        addToast(`Could not restore "${book.title}".`, 'error')
        return
      }
      const refreshedBooks = (await window.api.books.getAll(user.id)) as any[]
      useWorkspaceStore.getState().setBooks(refreshedBooks || [])
      setDeletedBooks((prev) => prev.filter((item) => item.id !== book.id))
      addToast(`Restored "${book.title}" to your library`, 'success')
      if (!isGuest && navigator.onLine) {
        import('../../services/syncService').then(({ syncService }) => {
          syncService.processSyncQueue().catch((e) => console.error('Cloud sync after restore failed', e))
        })
      }
    } catch (err: any) {
      addToast(err?.message || `Failed to restore "${book.title}".`, 'error')
    } finally {
      setRestoringBookId(null)
    }
  }

  const handlePermanentDeleteBook = async (book: DeletedBook) => {
    setDeletingForeverId(book.id)
    try {
      await window.api.books.permanentDelete(book.id)
      setDeletedBooks((prev) => prev.filter((item) => item.id !== book.id))
      setConfirmPermanentDeleteBook(null)
      setPermanentDeleteConfirmText('')
      addToast(`Permanently deleted "${book.title}"`, 'info')
    } catch (err: any) {
      addToast(err?.message || `Failed to permanently delete "${book.title}".`, 'error')
    } finally {
      setDeletingForeverId(null)
    }
  }

  const handleEmptyRecycleBin = async () => {
    if (!user?.id) return
    setIsEmptyingTrash(true)
    try {
      const res = await window.api.books.emptyTrash(user.id)
      setDeletedBooks([])
      setConfirmEmptyTrash(false)
      setEmptyTrashConfirmText('')
      addToast(
        res?.deletedCount
          ? `Emptied Recycle Bin (${res.deletedCount} ${res.deletedCount === 1 ? 'book' : 'books'} permanently deleted)`
          : 'Recycle Bin emptied',
        'info'
      )
    } catch (err: any) {
      addToast(err?.message || 'Failed to empty Recycle Bin.', 'error')
    } finally {
      setIsEmptyingTrash(false)
    }
  }

  const isDirty = Boolean(
    displayName !== (user?.user_metadata?.display_name ?? '') ||
    aiProvider !== ((settings?.ai_provider as AIProvider) ?? 'openai') ||
    aiApiKey !== (settings?.ai_api_key ?? '') ||
    aiStylePrompt !== (settings?.ai_style_prompt ?? '') ||
    Boolean(preserveFormatting) !== Boolean(settings?.preserve_formatting ?? true) ||
    JSON.stringify(aiSettingsObj) !== JSON.stringify(normalizeProviderSettingsMap(settings?.ai_settings))
  )

  const handleSave = async () => {
    if (!user) return
    setIsSaving(true)
    try {
      const updated = await window.api.settings.update({
        userId: user.id,
        theme,
        aiProvider,
        aiApiKey: localAI ? undefined : currentProviderSettings.apiKey || aiApiKey,
        aiSettings: JSON.stringify(aiSettingsObj),
        aiStylePrompt,
        preserveFormatting,
        editorFont: settings?.editor_font || 'Georgia',
        fontSize: settings?.font_size || 16,
        lineSpacing: settings?.line_spacing || 1.8,
      })

      sessionStorage.removeItem('settings_draft')
      setSettings(updated as never)

      if (!isGuest) {
        import('../../services/syncService').then(({ syncService }) => {
          syncService.syncSettingsToCloud(updated as any).catch(e => console.error('Cloud sync failed', e))
        })
      }

      addToast(!isGuest && navigator.onLine ? 'Settings saved' : 'Settings saved on this device', 'success')
      if (displayName !== (user.user_metadata?.display_name || '')) {
        if (!isGuest && !navigator.onLine) {
          addToast('Connect to the internet to update your account name.', 'info')
        } else {
          try {
            await authService.updateProfile(displayName)
            useUserStore.getState().setLocalUser(await window.api.auth.getStoredUser(user.id))
          } catch {
            addToast('Could not update your account name.', 'warning')
          }
        }
      }
    } catch {
      addToast('Failed to save settings', 'error')
    } finally {
      setIsSaving(false)
    }
  }

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !user) return
    if (file.size > 5 * 1024 * 1024) {
      addToast('Profile picture must be under 5 MB', 'error')
      return
    }
    setIsUploadingAvatar(true)
    try {
      const url = await uploadImage(file, 'books', `${user.id}-avatar`, { maxLocalDim: 512 })
      const updatedUser = await window.api.auth.storeUser({
        id: user.id,
        email: user.email!,
        displayName: displayName || user.user_metadata?.display_name,
        avatarUrl: url,
      })
      await authService.updateAvatar(url)
      setLocalUser(updatedUser as never)
      addToast('Profile picture updated', 'success')
    } catch (err: any) {
      addToast(err?.message || 'Failed to update profile picture', 'error')
    } finally {
      setIsUploadingAvatar(false)
    }
  }

  const handleAvatarRemove = async () => {
    if (!user) return
    setIsUploadingAvatar(true)
    try {
      await deleteImage('books', `${user.id}-avatar`, 'unknown').catch(() => {})
      const updatedUser = await window.api.auth.storeUser({
        id: user.id,
        email: user.email!,
        displayName: displayName || user.user_metadata?.display_name,
        avatarUrl: '',
      })
      await authService.updateAvatar('')
      setLocalUser(updatedUser as never)
      addToast('Profile picture removed', 'success')
    } catch (err: any) {
      addToast(err?.message || 'Failed to remove profile picture', 'error')
    } finally {
      setIsUploadingAvatar(false)
    }
  }

  const handleBackgroundChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !user) return
    if (file.size > 5 * 1024 * 1024) {
      addToast('Background picture must be under 5 MB', 'error')
      return
    }
    setIsUploadingBackground(true)
    try {
      let url = await uploadImage(file, 'books', `${user.id}-dashboard-cover`, {
        maxLocalDim: 1600,
        jpegQuality: 0.82,
      })
      let saved = saveLocalDashboardCover(user.id, url)
      if (!saved) {
        url = await uploadImage(file, 'books', `${user.id}-dashboard-cover`, {
          maxLocalDim: 1024,
          jpegQuality: 0.72,
        })
        saved = saveLocalDashboardCover(user.id, url)
      }
      if (!saved) {
        addToast('Background image is too large to save locally. Try a smaller file.', 'error')
        return
      }
      await authService.updateDashboardCover(url)
      setDashboardCover(url)
      addToast('Dashboard background updated', 'success')
    } catch (err: any) {
      addToast(err?.message || 'Failed to update dashboard background', 'error')
    } finally {
      setIsUploadingBackground(false)
    }
  }

  const handleBackgroundRemove = async () => {
    if (!user) return
    setIsUploadingBackground(true)
    try {
      await deleteImage('books', `${user.id}-dashboard-cover`, 'unknown').catch(() => {})
      saveLocalDashboardCover(user.id, '')
      await authService.updateDashboardCover(null)
      setDashboardCover('')
      addToast('Dashboard background reset to default', 'info')
    } catch (err: any) {
      addToast(err?.message || 'Failed to reset dashboard background', 'error')
    } finally {
      setIsUploadingBackground(false)
    }
  }

  const toggleThemeInstant = async (nextChecked: boolean) => {
    const newTheme = nextChecked ? 'dark' : 'light'
    setTheme(newTheme)

    if (user) {
      const currentSettings = settings || {
        theme: 'light',
        ai_provider: 'openai',
        ai_api_key: '',
        ai_style_prompt: '',
        preserve_formatting: true,
        editor_font: 'Georgia',
        font_size: 16,
        line_spacing: 1.8,
      }
      setSettings({ ...currentSettings, theme: newTheme } as never)
      try {
        const updated = await window.api.settings.update({ userId: user.id, theme: newTheme })
        setSettings(updated as never)
        import('../../services/syncService').then(({ syncService }) => {
          syncService.syncSettingsToCloud(updated as any).catch(e => console.error('Cloud sync failed', e))
        })
      } catch (e) {
        console.error('Failed to save theme instantly', e)
      }
    }
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden bg-[hsl(var(--studio-desk))]" style={{ fontFamily: 'var(--theme-font-ui)' }}>
      {/* Top header */}
      <header className="theme-page-header flex shrink-0 items-center justify-between border-b border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-header))] px-6 py-4">
        <div className="flex items-center gap-3">
          <Button variant="secondary" size="sm" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>
          <div>
            <h1 className="flex items-center gap-2 font-serif text-xl font-bold text-surface-50">
              <Settings className="h-5 w-5 text-[hsl(var(--brand-green))]" />
              Settings
            </h1>
            <p className="text-xs text-surface-400">Configure your writing environment, AI providers, audio, and backups.</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {isDirty && (
            <span className="text-xs font-medium text-warning-400">Unsaved changes</span>
          )}
          <Button id="settings-save" variant="primary" size="md" onClick={handleSave} disabled={isSaving}>
            {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
            {isSaving ? 'Saving…' : 'Save Settings'}
          </Button>
        </div>
      </header>

      {/* Split Category Navigation + Content */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <nav aria-label="Settings categories" className="theme-sidebar w-56 shrink-0 overflow-y-auto border-r border-[hsl(var(--studio-edge))] bg-surface-900 p-3 space-y-1">
          {categories.map(({ id, label, Icon, badge }) => {
            const active = activeCategory === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveCategory(id)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors',
                  active
                    ? 'bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))] font-semibold'
                    : 'text-surface-400 hover:bg-surface-850 hover:text-surface-100'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{label}</span>
                {id === 'recycle-bin' && deletedBooks.length > 0 && (
                  <span className="shrink-0 rounded-full border border-danger-500/30 bg-danger-500/10 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-danger-400">
                    {deletedBooks.length}
                  </span>
                )}
                {id === 'updates' && (updateState.status === 'available' || updateState.status === 'downloaded') && (
                  <span className="shrink-0 rounded-full border border-[hsl(var(--brand-green)/0.35)] bg-[hsl(var(--brand-green-bg))] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[hsl(var(--brand-green))]">
                    Update
                  </span>
                )}
                {badge && (
                  <span
                    className={cn(
                      'shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide',
                      badge === 'Optional'
                        ? 'border-[hsl(var(--studio-edge))] bg-surface-850 text-surface-400'
                        : 'border-warning-400/30 bg-warning-500/10 text-warning-400'
                    )}
                  >
                    {badge}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        <div className="theme-stage relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[hsl(var(--studio-desk))]">
          <ThemeFrameOverlay variant="viewport" className="theme-frame-soft" />
          <div className="theme-settings-scroll relative z-10 flex-1 overflow-y-auto px-6 py-8">
            <div className={cn('mx-auto space-y-6', activeCategory === 'appearance' ? 'max-w-4xl' : 'max-w-2xl')}>
            {activeCategory === 'profile' && (
              <>
                <input
                  ref={avatarInputRef}
                  type="file"
                  className="hidden"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleAvatarChange}
                />
                <input
                  ref={backgroundInputRef}
                  type="file"
                  className="hidden"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleBackgroundChange}
                />

                <SectionCard title="Account Profile" description="Used on your dashboard, studio rail, and across your books." icon={User}>
                  <div className="space-y-5">
                    {/* Profile Picture */}
                    <div className="flex flex-wrap items-center gap-4 border-b border-[hsl(var(--studio-edge)/0.75)] pb-5">
                      <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full border-2 border-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg))] shadow-sm">
                        {isUploadingAvatar ? (
                          <div className="flex h-full w-full items-center justify-center bg-surface-950/80">
                            <Loader2 className="h-5 w-5 animate-spin text-[hsl(var(--brand-green))]" />
                          </div>
                        ) : localUser?.avatar_url ? (
                          <img src={localUser.avatar_url} alt="Profile" className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <User className="h-8 w-8 text-[hsl(var(--brand-green))]" />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-2">
                        <div>
                          <p className="text-sm font-medium text-surface-100">Profile Picture</p>
                          <p className="text-xs text-surface-400">JPG, PNG, or WebP up to 5 MB. Saves immediately.</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            id="settings-upload-avatar"
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={isUploadingAvatar}
                            onClick={() => avatarInputRef.current?.click()}
                          >
                            <Camera className="h-3.5 w-3.5" />
                            {localUser?.avatar_url ? 'Change Photo' : 'Upload Photo'}
                          </Button>
                          {localUser?.avatar_url && (
                            <Button
                              id="settings-remove-avatar"
                              type="button"
                              variant="danger"
                              size="sm"
                              disabled={isUploadingAvatar}
                              onClick={handleAvatarRemove}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Remove
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Display Name */}
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-surface-200">Display Name</label>
                      <Input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Enter your pen name"
                      />
                    </div>
                    {isGuest ? (
                      <p className="text-xs text-surface-400">
                        <span className="font-medium text-surface-200">Local-Only Mode</span> · Profile and stories are stored privately on this device.
                      </p>
                    ) : user?.email ? (
                      <p className="text-xs text-surface-400">Signed in as <span className="font-medium text-surface-200">{user.email}</span></p>
                    ) : null}
                  </div>
                </SectionCard>

                <SectionCard
                  title="Dashboard Background Picture"
                  description="Displayed behind your Bookshelf Library on the Dashboard. Works offline in Local-Only Mode."
                  icon={ImageIcon}
                >
                  <div className="space-y-4">
                    <div className="relative h-36 w-full overflow-hidden rounded-xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-desk))]">
                      {dashboardCover ? (
                        <img
                          src={dashboardCover}
                          alt="Dashboard background preview"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div
                          className="flex h-full w-full items-center justify-center"
                          style={{
                            backgroundImage:
                              'radial-gradient(ellipse at 50% 0%, hsl(var(--studio-paper) / 0.7) 0%, transparent 62%), radial-gradient(hsl(var(--studio-edge) / 0.45) 1px, transparent 1px)',
                            backgroundSize: '100% 100%, 20px 20px',
                          }}
                        >
                          <span className="rounded-full border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper)/0.9)] px-3 py-1 text-xs font-medium text-surface-300 shadow-sm">
                            Default Studio Desk
                          </span>
                        </div>
                      )}
                      {isUploadingBackground && (
                        <div className="absolute inset-0 flex items-center justify-center bg-surface-950/60 backdrop-blur-[1px]">
                          <Loader2 className="h-5 w-5 animate-spin text-[hsl(var(--brand-green))]" />
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-surface-400">JPG, PNG, or WebP up to 5 MB. Wide landscape photos look best.</p>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          id="settings-upload-background"
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={isUploadingBackground}
                          onClick={() => backgroundInputRef.current?.click()}
                        >
                          <Upload className="h-3.5 w-3.5" />
                          {dashboardCover ? 'Change Background' : 'Upload Background'}
                        </Button>
                        {dashboardCover && (
                          <Button
                            id="settings-remove-background"
                            type="button"
                            variant="danger"
                            size="sm"
                            disabled={isUploadingBackground}
                            onClick={handleBackgroundRemove}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Reset to Default
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                </SectionCard>
              </>
            )}

            {activeCategory === 'appearance' && (
              <>
                <AppearanceSettings
                  onModeChanged={(nextMode) => {
                    void toggleThemeInstant(nextMode === 'dark')
                  }}
                  onSyncPreferencesChanged={() => {
                    if (user && settings && !isGuest) {
                      import('../../services/syncService').then(({ syncService }) => {
                        syncService.syncSettingsToCloud(settings as any).catch((e) => console.error('Cloud sync failed', e))
                      })
                    }
                  }}
                />

                <SectionCard title="Dashboard Background" description="Set a personal background photo behind your Bookshelf Library." icon={ImageIcon}>
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="h-9 w-14 shrink-0 overflow-hidden rounded-md border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-desk))]">
                        {dashboardCover ? (
                          <img src={dashboardCover} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <div
                            className="h-full w-full"
                            style={{
                              backgroundImage: 'radial-gradient(hsl(var(--studio-edge) / 0.55) 1px, transparent 1px)',
                              backgroundSize: '8px 8px',
                            }}
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-surface-100">Library Background Photo</p>
                        <p className="truncate text-xs text-surface-400">
                          {dashboardCover ? 'Custom photo active' : 'Following active workspace theme'}
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setActiveCategory('profile')}
                    >
                      Customize in Profile
                    </Button>
                  </div>
                </SectionCard>

                <SectionCard
                  title="Offline Grammar & Spell Check (Harper · Zero AI)"
                  description="Pro-human, deterministic rule engine by Automattic Harper running 100% locally in WebAssembly."
                  icon={SpellCheck2}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-surface-100">Check Grammar &amp; Spelling Offline</p>
                        <p className="mt-0.5 text-xs text-surface-400">
                          Highlights issues as you draft and automatically whitelists your book&apos;s Characters, Locations, Organizations, Codex, Wiki, and World Rules.
                        </p>
                      </div>
                      <Switch
                        checked={grammarEnabled}
                        onCheckedChange={(next) => {
                          setGrammarEnabled(next)
                          addToast(
                            next ? 'Offline Grammar Checker enabled' : 'Offline Grammar Checker paused',
                            'info'
                          )
                        }}
                        aria-label="Enable Offline Grammar Checker"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 items-end">
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-surface-300">
                          English Dialect
                        </label>
                        <Select
                          value={grammarDialect}
                          onChange={(e) => setGrammarDialect(e.target.value as HarperDialect)}
                        >
                          <option value="American">American English</option>
                          <option value="British">British English</option>
                          <option value="Canadian">Canadian English</option>
                          <option value="Australian">Australian English</option>
                        </Select>
                      </div>

                      <div className="flex justify-start sm:justify-end">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={grammarIgnoredRules.length === 0}
                          onClick={() => {
                            clearGrammarIgnoredRules()
                            addToast('Cleared ignored grammar rules', 'info')
                          }}
                        >
                          Reset Ignored Rules ({grammarIgnoredRules.length})
                        </Button>
                      </div>
                    </div>
                  </div>
                </SectionCard>
              </>
            )}

            {activeCategory === 'read-aloud' && <ReadAloudSettings />}

            {activeCategory === 'optional-tools' && <OptionalToolsSettings />}

            {activeCategory === 'ai' && (
              <div className="space-y-5">
                {/* Writer's Originality & Authorship Notice */}
                <div className="rounded-xl border border-warning-400/35 bg-warning-500/10 p-5">
                  <div className="flex items-start gap-3">
                    <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-warning-500" />
                    <div className="space-y-2 text-xs leading-relaxed text-surface-200">
                      <p className="font-serif text-sm font-bold text-surface-50">
                        Writer&apos;s Originality &amp; Authorship Notice
                      </p>
                      <p>
                        <strong>Write Your Thoughts never requires AI.</strong> All drafting, worldbuilding, timelines, relationship graphs, Fantasy Map Studio, Read Aloud (system voices), and document exports work 100% without enabling AI.
                      </p>
                      <ul className="list-disc space-y-1 pl-4 text-surface-300">
                        <li>
                          <strong>Protect your voice &amp; originality:</strong> Generated text can flatten your unique style or echo common tropes. Treat any optional AI output as rough brainstorming—never a replacement for your own prose.
                        </li>
                        <li>
                          <strong>Publishing &amp; contest rules:</strong> Many literary magazines, writing competitions, and publishers forbid AI-generated text or require disclosure. Keep manuscripts AI-free if submitting under strict human-authorship guidelines.
                        </li>
                        <li>
                          <strong>Local vs. cloud privacy:</strong> Local AI requests go to your configured local service; initial model downloads need internet access. Hosted AI requests send the selected text, story context or images and your API key to the chosen provider. Keys are stored on this device and excluded from Write Your Thoughts cloud sync and portable backups. OS keychain encryption is used where available.
                        </li>
                      </ul>
                    </div>
                  </div>
                </div>

                {/* Master AI-Free / Optional AI Toggle */}
                <SectionCard
                  title="Optional AI Features"
                  description="Starts disabled by default so you can write completely AI-free."
                  icon={Bot}
                  action={
                    <span
                      className={cn(
                        'rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                        aiEnabled
                          ? 'border-[hsl(var(--brand-green)/0.35)] bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                          : 'border-[hsl(var(--studio-edge))] bg-surface-850 text-surface-300'
                      )}
                    >
                      {aiEnabled ? 'AI Enabled' : 'AI-Free Mode'}
                    </span>
                  }
                >
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-surface-100">Enable Optional AI Tools</p>
                      <p className="mt-0.5 text-xs text-surface-400">
                        When off, AI Chat, AI Assistant, Story Intelligence, AI Polish, and chapter analysis panels stay hidden.
                      </p>
                    </div>
                    <Switch
                      id="settings-enable-ai"
                      checked={aiEnabled}
                      onCheckedChange={(next) => {
                        if (next) {
                          if (!warningAcknowledged) {
                            setShowAiWarningModal(true)
                          } else {
                            setAiEnabled(true)
                            addToast('Optional AI tools enabled', 'info')
                          }
                        } else {
                          setAiEnabled(false)
                          addToast('AI-Free Mode active — AI tools hidden', 'info')
                        }
                      }}
                      aria-label="Enable Optional AI Features"
                    />
                  </div>
                </SectionCard>

                {!aiEnabled ? (
                  <SectionCard
                    title="Writing Without AI"
                    description="Everything needed to draft, organize, illustrate maps, and publish a book stays active."
                  >
                    <div className="space-y-3 text-xs leading-relaxed text-surface-300">
                      <p>
                        While <strong>AI-Free Mode</strong> is on, no prompts are sent anywhere and AI sidebars, selection polish buttons, and Story Intelligence tabs remain cleanly out of your way.
                      </p>
                      <div className="pt-1">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setActiveCategory('optional-tools')}
                        >
                          <Package className="h-3.5 w-3.5" />
                          View Optional Offline Tools (Kokoro Voices &amp; More)
                        </Button>
                      </div>
                    </div>
                  </SectionCard>
                ) : (
                  <SectionCard title="AI & Models" description="Choose a hosted or local AI provider for optional polishing, brainstorming, and analysis." icon={Bot}>
                    <div className="space-y-4">
                      <div>
                        <label className="mb-1.5 block text-sm font-medium text-surface-200">AI Provider</label>
                        <Select
                          id="settings-ai-provider"
                          value={aiProvider}
                          onChange={(e) => {
                            setAiProvider(e.target.value as AIProvider)
                            setConnectionStatus({ type: 'idle', message: '' })
                            setAvailableModels([])
                          }}
                        >
                          <option value="openai">OpenAI</option>
                          <option value="gemini">Google Gemini</option>
                          <option value="claude">Anthropic Claude</option>
                          <option value="groq">Groq</option>
                          <option value="openrouter">OpenRouter</option>
                          <option value="mistral">Mistral AI</option>
                          <option value="together">Together AI</option>
                          <option value="xai">xAI (Grok)</option>
                          <option value="ollama">Ollama (Local)</option>
                          <option value="lmstudio">LM Studio (Local)</option>
                          <option value="custom">Custom OpenAI-Compatible</option>
                        </Select>
                        {aiProvider !== ((settings?.ai_provider as AIProvider) ?? 'openai') && (
                          <p className="mt-1.5 text-xs text-warning-400">
                            Not active yet — click Test Connection or Save Settings to activate this provider.
                          </p>
                        )}
                      </div>

                      {/* Inline How to Run Local AI Guide when Ollama or LM Studio is selected */}
                      {(aiProvider === 'ollama' || aiProvider === 'lmstudio') && (
                        <div className="space-y-3 rounded-xl border border-[hsl(var(--brand-green)/0.3)] bg-[hsl(var(--brand-green-bg)/0.45)] p-4">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[hsl(var(--brand-green))]">
                              <Terminal className="h-3.5 w-3.5" />
                              How to Run {aiProvider === 'ollama' ? 'Ollama' : 'LM Studio'} Locally (Offline)
                            </span>
                            <button
                              type="button"
                              onClick={() => setActiveCategory('optional-tools')}
                              className="text-[11px] font-semibold text-[hsl(var(--brand-green))] hover:underline"
                            >
                              Optional Tools &amp; Status Check →
                            </button>
                          </div>

                          {aiProvider === 'ollama' ? (
                            <>
                              <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed text-surface-200">
                                <li>Download Ollama from <code className="font-mono text-[11px]">ollama.com/download</code> and install it.</li>
                                <li>Pull a model once in your terminal (starts cleanly on port <code className="font-mono text-[11px]">11434</code>):</li>
                              </ol>
                              <div className="space-y-1.5">
                                <CopyCommand label="8B Model" command="ollama pull llama3.1:8b" />
                                <CopyCommand label="Server URL" command="http://localhost:11434/v1" />
                              </div>
                              <p className="text-[11px] text-surface-400">
                                Leave API Key blank below and click <strong>Test Connection</strong> once Ollama is running.
                              </p>
                            </>
                          ) : (
                            <>
                              <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed text-surface-200">
                                <li>Download LM Studio from <code className="font-mono text-[11px]">lmstudio.ai</code> and download any GGUF chat model.</li>
                                <li>Open the <strong>Developer / Local Server</strong> tab, load your model, and click <strong>Start Server</strong>.</li>
                                <li>Confirm the default address matches below, leave API Key blank, and click <strong>Test Connection</strong>.</li>
                              </ol>
                              <CopyCommand label="Server URL" command="http://localhost:1234/v1" />
                            </>
                          )}
                        </div>
                      )}

                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-surface-200">
                      <Key className="h-3.5 w-3.5" />
                      API Key {localAI && '(Optional)'}
                    </label>
                    <Input
                      id="settings-api-key"
                      type="password"
                      className="font-mono"
                      value={currentProviderSettings.apiKey || ''}
                      onChange={(e) => updateProviderSetting('apiKey', e.target.value)}
                      placeholder={localAI ? 'Leave blank for a default local server' : (!currentProviderSettings.apiKey && aiApiKey) ? '••••••••••••••••••••••••••••••••••••••••••••••••' : `Your ${aiProvider} API key...`}
                    />
                    {localAI && <p className="mt-1 text-xs text-surface-400">Start the local server and download a model. It can then run while you’re offline.</p>}
                  </div>

                  <Button
                    variant="secondary"
                    size="md"
                    className="w-full"
                    disabled={isTestingConnection}
                    onClick={async () => {
                      setIsTestingConnection(true)
                      setConnectionStatus({ type: 'idle', message: '' })
                      try {
                        const settingsToUse = resolveAISettings(aiProvider, aiApiKey, aiSettingsObj)
                        const providerInstance = ProviderFactory.create(aiProvider, settingsToUse)
                        if (!localAI && !await providerInstance.testConnection()) throw new Error('Failed to connect.')

                        const fetchedModels = await providerInstance.getAvailableModels()
                        setAvailableModels(fetchedModels)
                        if (localAI && fetchedModels.length === 0) throw new Error('The local server is running. Download or load a model first.')
                        if (localAI && settingsToUse.model && !fetchedModels.includes(settingsToUse.model)) {
                          setIsAdvancedOpen(true)
                          throw new Error('The selected model is unavailable. Choose an installed model under Advanced Settings.')
                        }

                        let modelToUse = settingsToUse.model
                        if (!modelToUse) {
                          modelToUse = providerInstance.getRecommendedModel(fetchedModels)
                        }
                        if (!modelToUse) {
                          if (fetchedModels.length === 0) {
                            setConnectionStatus({ type: 'error', message: 'No models found. Please enter a Model in Advanced Settings.' })
                            return
                          }
                          modelToUse = fetchedModels[0]
                        }
                        const nextAiSettingsObj: Record<string, ProviderSettings> = {
                          ...aiSettingsObj,
                          [aiProvider]: {
                            ...aiSettingsObj[aiProvider],
                            model: modelToUse,
                          },
                        }
                        setAiSettingsObj(nextAiSettingsObj)
                        const nextApiKey = !localAI && settingsToUse.apiKey && !aiApiKey ? settingsToUse.apiKey : aiApiKey
                        if (!localAI && settingsToUse.apiKey && !aiApiKey) setAiApiKey(settingsToUse.apiKey)

                        if (user) {
                          try {
                            const updated = await window.api.settings.update({
                              userId: user.id,
                              aiProvider,
                              aiApiKey: localAI ? undefined : (settingsToUse.apiKey || nextApiKey || undefined),
                              aiSettings: JSON.stringify(nextAiSettingsObj),
                            })
                            setSettings(updated as never)
                            try {
                              const rawDraft = sessionStorage.getItem('settings_draft')
                              if (rawDraft) {
                                const parsedDraft = JSON.parse(rawDraft) as Record<string, unknown>
                                delete parsedDraft.aiProvider
                                if (Object.keys(parsedDraft).length > 0) {
                                  sessionStorage.setItem('settings_draft', JSON.stringify(parsedDraft))
                                } else {
                                  sessionStorage.removeItem('settings_draft')
                                }
                              }
                            } catch {
                              sessionStorage.removeItem('settings_draft')
                            }
                            if (!isGuest) {
                              import('../../services/syncService').then(({ syncService }) => {
                                syncService.syncSettingsToCloud(updated as any).catch(e => console.error('Cloud sync failed', e))
                              })
                            }
                            setConnectionStatus({ type: 'success', message: `Connected & saved\nUsing: ${modelToUse}\nReady to use.` })
                            addToast('Connected and saved!', 'success')
                          } catch {
                            setConnectionStatus({ type: 'success', message: `Connected (${modelToUse}) — click Save Settings to activate.` })
                            addToast('Connected! Click Save Settings to activate this provider.', 'warning')
                          }
                        } else {
                          setConnectionStatus({ type: 'success', message: `Connected (${modelToUse}) — click Save Settings to activate.` })
                          addToast('Connection successful! Click Save Settings to activate.', 'success')
                        }
                      } catch (e: any) {
                        setConnectionStatus({ type: 'error', message: e.message || 'Connection failed' })
                        addToast(e.message || 'Connection failed', 'error')
                      } finally {
                        setIsTestingConnection(false)
                      }
                    }}
                  >
                    {isTestingConnection ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bot className="h-4 w-4" />}
                    {isTestingConnection ? 'Testing…' : 'Test Connection'}
                  </Button>

                  {connectionStatus.type !== 'idle' && (
                    <div className={cn(
                      'rounded-lg border p-3.5 text-sm whitespace-pre-wrap selectable',
                      connectionStatus.type === 'success'
                        ? 'border-[hsl(var(--brand-green)/0.3)] bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                        : 'border-danger-500/25 bg-danger-500/10 text-danger-500'
                    )}>
                      {connectionStatus.message}
                    </div>
                  )}

                  <div>
                    <button
                      type="button"
                      onClick={() => setIsAdvancedOpen(!isAdvancedOpen)}
                      className="text-xs font-semibold uppercase tracking-wider text-surface-400 hover:text-surface-100"
                    >
                      {isAdvancedOpen ? '▼ Hide Advanced Settings' : '▶ Show Advanced Settings'}
                    </button>

                    {isAdvancedOpen && (
                      <div className="mt-3 space-y-4 rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950 p-4">
                        <div>
                          <label className="mb-1.5 block text-xs font-medium text-surface-300">Model Override</label>
                          <div className="relative">
                            <Input
                              type="text"
                              value={currentProviderSettings.model || ''}
                              onChange={(e) => {
                                updateProviderSetting('model', e.target.value)
                                if (!isModelDropdownOpen) setIsModelDropdownOpen(true)
                              }}
                              onFocus={() => setIsModelDropdownOpen(true)}
                              onBlur={() => setTimeout(() => setIsModelDropdownOpen(false), 200)}
                              placeholder="Leave blank for automatic detection"
                              className="pr-8"
                            />
                            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-2.5">
                              <ChevronDown className="h-4 w-4 text-surface-400" />
                            </div>
                            {isModelDropdownOpen && availableModels.length > 0 && (
                              <ul className="absolute z-50 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] shadow-xl">
                                {availableModels
                                  .filter(m => m.toLowerCase().includes((currentProviderSettings.model || '').toLowerCase()))
                                  .map(model => (
                                    <li
                                      key={model}
                                      className="cursor-pointer px-3 py-2 text-sm text-surface-100 hover:bg-[hsl(var(--brand-green-bg))] hover:text-[hsl(var(--brand-green))]"
                                      onClick={() => {
                                        updateProviderSetting('model', model)
                                        setIsModelDropdownOpen(false)
                                      }}
                                    >
                                      {model}
                                    </li>
                                  ))}
                              </ul>
                            )}
                          </div>
                        </div>

                        {['ollama', 'lmstudio', 'custom'].includes(aiProvider) && (
                          <div>
                            <label className="mb-1.5 block text-xs font-medium text-surface-300">Base URL</label>
                            <Input
                              type="text"
                              value={currentProviderSettings.baseUrl || ''}
                              onChange={(e) => updateProviderSetting('baseUrl', e.target.value)}
                              placeholder={
                                aiProvider === 'ollama' ? 'http://localhost:11434/v1' :
                                aiProvider === 'lmstudio' ? 'http://localhost:1234/v1' :
                                'https://api.yourprovider.com/v1'
                              }
                            />
                          </div>
                        )}

                        {aiProvider === 'openrouter' && (
                          <>
                            <div>
                              <label className="mb-1.5 block text-xs font-medium text-surface-300">HTTP Referer (Optional)</label>
                              <Input
                                type="text"
                                value={currentProviderSettings.customHeaders?.referer || ''}
                                onChange={(e) => updateProviderSetting('customHeaders', { ...currentProviderSettings.customHeaders, referer: e.target.value })}
                                placeholder="https://yourwebsite.com"
                              />
                            </div>
                            <div>
                              <label className="mb-1.5 block text-xs font-medium text-surface-300">App Name (Optional)</label>
                              <Input
                                type="text"
                                value={currentProviderSettings.customHeaders?.appName || ''}
                                onChange={(e) => updateProviderSetting('customHeaders', { ...currentProviderSettings.customHeaders, appName: e.target.value })}
                                placeholder="Write Your Thoughts"
                              />
                            </div>
                          </>
                        )}

                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="mb-1.5 block text-xs font-medium text-surface-300">Temperature</label>
                            <Input type="number" min="0" max="2" step="0.1"
                              value={currentProviderSettings.temperature ?? ''}
                              onChange={(e) => updateProviderSetting('temperature', e.target.value === '' ? undefined : parseFloat(e.target.value))}
                              placeholder="0.7" />
                          </div>
                          <div>
                            <label className="mb-1.5 block text-xs font-medium text-surface-300">Top P</label>
                            <Input type="number" min="0" max="1" step="0.05"
                              value={currentProviderSettings.topP ?? ''}
                              onChange={(e) => updateProviderSetting('topP', e.target.value === '' ? undefined : parseFloat(e.target.value))}
                              placeholder="1.0" />
                          </div>
                          <div>
                            <label className="mb-1.5 block text-xs font-medium text-surface-300">Max Tokens</label>
                            <Input type="number" min="1" step="1"
                              value={currentProviderSettings.maxTokens ?? ''}
                              onChange={(e) => updateProviderSetting('maxTokens', e.target.value === '' ? undefined : parseInt(e.target.value))}
                              placeholder="Auto" />
                          </div>
                          <div>
                            <label className="mb-1.5 block text-xs font-medium text-surface-300">Timeout (ms)</label>
                            <Input type="number" min="1000" step="1000"
                              value={currentProviderSettings.timeout ?? ''}
                              onChange={(e) => updateProviderSetting('timeout', e.target.value === '' ? undefined : parseInt(e.target.value))}
                              placeholder="Auto" />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="border-t border-[hsl(var(--studio-edge))] pt-4">
                    <label className="mb-1.5 block text-sm font-medium text-surface-200">AI Style Profile</label>
                    <Textarea
                      value={aiStylePrompt}
                      onChange={(e) => setAiStylePrompt(e.target.value)}
                      placeholder="e.g. Write in a fast-paced, gritty tone. Use short sentences. Focus on sensory details."
                      rows={6}
                      className="min-h-[130px] resize-y"
                    />
                    <p className="mt-1 text-xs text-surface-400">Custom instructions for how the AI should rewrite your text.</p>
                  </div>

                  <div className="flex items-center justify-between border-t border-[hsl(var(--studio-edge))] pt-4">
                    <div>
                      <p className="text-sm font-medium text-surface-200">Preserve Formatting</p>
                      <p className="mt-0.5 text-xs text-surface-400">Retain bold, italics, and headers during AI rewrites.</p>
                    </div>
                    <Switch
                      checked={Boolean(preserveFormatting)}
                      onCheckedChange={setPreserveFormatting}
                      aria-label="Preserve Formatting"
                    />
                  </div>
                </div>
              </SectionCard>
                )}
              </div>
            )}

            {activeCategory === 'backups' && (
              <>
                <SectionCard
                  title="Portable Workspace Archive (.wyt)"
                  description="Export or restore a complete offline backup of your entire Write Your Thoughts workspace — no cloud account required."
                  icon={Archive}
                >
                  <div className="mb-4 rounded-xl border border-[hsl(var(--studio-edge))] bg-surface-950/60 p-3.5 text-xs leading-relaxed text-surface-300 space-y-1.5">
                    <p>
                      <strong className="text-surface-100">Included in .wyt backup:</strong> Local SQLite database (all books, chapters, version history, Story Bible, timelines, and Recycle Bin), painted Fantasy Maps, imported map artwork, and custom workspace themes.
                    </p>
                    <p>
                      <strong className="text-surface-100">Excluded:</strong> Device-only AI API keys (scrubbed and compacted before export) and local AI Chat history.
                    </p>
                    <p className="text-surface-400">
                      Restoring validates the archive first and automatically saves a pre-restore SQLite safety copy before replacing local files.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <Button
                      variant="primary"
                      size="md"
                      className="flex-1"
                      disabled={isExportingArchive || isImportingArchive}
                      onClick={async () => {
                        setIsExportingArchive(true)
                        try {
                          const res = await window.api.archive.exportWorkspace({
                            exportedByUserId: user?.id,
                          })
                          if (res.canceled) return
                          if (res.success) {
                            addToast(
                              `Exported .wyt backup (${res.mapDataCount ?? 0} maps, ${res.mapImageCount ?? 0} map images).`,
                              'success'
                            )
                          } else {
                            addToast('Archive export failed.', 'error')
                          }
                        } catch (err: any) {
                          addToast(err?.message || 'Archive export failed.', 'error')
                        } finally {
                          setIsExportingArchive(false)
                        }
                      }}
                    >
                      {isExportingArchive ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                      {isExportingArchive ? 'Exporting Archive…' : 'Export Full Backup (.wyt)'}
                    </Button>

                    <Button
                      variant="danger"
                      size="md"
                      className="flex-1"
                      disabled={isExportingArchive || isImportingArchive}
                      onClick={() => setConfirmRestoreArchive(true)}
                    >
                      {isImportingArchive ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
                      {isImportingArchive ? 'Restoring Archive…' : 'Restore from Archive (.wyt)'}
                    </Button>
                  </div>
                </SectionCard>

                <SectionCard
                  title="Automatic Daily Local Backups"
                  description="Your SQLite database is saved atomically on disk and automatically rotated into a 5-day local backup history under your app data folder."
                  icon={HardDrive}
                >
                  <p className="text-xs leading-relaxed text-surface-400">
                    Automatic daily copies protect your manuscripts and Story Bible on this machine. Use <strong className="text-surface-200">Export Full Backup (.wyt)</strong> above whenever you want a single portable file to copy to an external drive or move to another computer (including painted maps and custom themes).
                  </p>
                </SectionCard>
              </>
            )}

            {activeCategory === 'cloud' && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[hsl(var(--studio-edge))] bg-surface-950/60 px-4 py-3 text-xs text-surface-300">
                  <p className="min-w-0 flex-1 leading-relaxed">
                    <strong className="text-surface-100">Looking for complete offline backups?</strong> Cloud sync &amp; cloud snapshots cover SQLite text records only — painted maps, map images, and custom themes stay on this device and are included in <strong className="text-surface-100">Local Backups (.wyt)</strong>.
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setActiveCategory('backups')}
                  >
                    <Archive className="h-3.5 w-3.5" />
                    Open Local Backups
                  </Button>
                </div>

                {!isGuest && guestBookCount > 0 && (
                  <SectionCard
                    title={`Move ${guestBookCount} Local ${guestBookCount === 1 ? 'Book' : 'Books'} into This Account`}
                    description="You created stories while using Local-Only Mode on this device. Move them into your current cloud account so they sync across devices."
                    icon={HardDrive}
                  >
                    <Button
                      variant="primary"
                      size="md"
                      disabled={isMigratingGuest}
                      onClick={async () => {
                        if (!user) return
                        setIsMigratingGuest(true)
                        try {
                          const res = await window.api.auth.migrateGuestBooks(user.id)
                          const guestShelfKey = `wyt_dashboard_shelves_${LOCAL_GUEST_USER_ID}`
                          const targetShelfKey = `wyt_dashboard_shelves_${user.id}`
                          if (!localStorage.getItem(targetShelfKey)) {
                            const guestShelves = localStorage.getItem(guestShelfKey)
                            if (guestShelves) localStorage.setItem(targetShelfKey, guestShelves)
                          }
                          const refreshedBooks = (await window.api.books.getAll(user.id)) as any[]
                          useWorkspaceStore.getState().setBooks(refreshedBooks || [])
                          setGuestBookCount(0)
                          void syncNow()
                          addToast(`Moved ${res.migratedBooks} local book(s) into your account.`, 'success')
                        } catch (err: any) {
                          addToast(err?.message || 'Could not move local books.', 'error')
                        } finally {
                          setIsMigratingGuest(false)
                        }
                      }}
                    >
                      {isMigratingGuest ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
                      {isMigratingGuest ? 'Moving Books…' : `Move ${guestBookCount} Local ${guestBookCount === 1 ? 'Book' : 'Books'} Now`}
                    </Button>
                  </SectionCard>
                )}

                {isGuest ? (
                  <SectionCard
                    title="Optional Cloud Sync"
                    description="You are currently using Local-Only Mode. Your stories stay completely on this computer unless you choose to connect an optional cloud account."
                    icon={Cloud}
                  >
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={() => {
                        authService.exitGuestMode()
                        setUser(null)
                        setLocalUser(null)
                        setSettings(null)
                        navigate('/login')
                      }}
                    >
                      <Cloud className="h-4 w-4" />
                      Connect Optional Cloud Account
                    </Button>
                  </SectionCard>
                ) : (
                <SectionCard
                  title="Cloud Database Snapshot (DB Only)"
                  description="Upload or restore an emergency SQLite snapshot in your connected cloud account. Painted maps, map images, custom themes, and AI API keys remain local."
                  icon={Cloud}
                >
                <div className="flex flex-wrap gap-3">
                  <Button
                    variant="secondary"
                    size="md"
                    className="flex-1"
                    disabled={isBackingUp || isRestoring}
                    onClick={async () => {
                      setIsBackingUp(true)
                      try {
                        const { syncService } = await import('../../services/syncService')
                        const result = await syncService.backupDatabaseToCloud()
                        if (result.success) addToast('Database backed up to cloud', 'success')
                        else addToast(result.error || 'Backup failed', 'error')
                      } finally {
                        setIsBackingUp(false)
                      }
                    }}
                  >
                    {isBackingUp ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
                    {isBackingUp ? 'Backing Up…' : 'Emergency Snapshot'}
                  </Button>

                  <Button
                    variant="danger"
                    size="md"
                    className="flex-1"
                    disabled={isBackingUp || isRestoring}
                    onClick={() => setConfirmRestoreCloud(true)}
                  >
                    {isRestoring ? <Loader2 className="h-4 w-4 animate-spin" /> : <DownloadCloud className="h-4 w-4" />}
                    {isRestoring ? 'Restoring…' : 'Restore from Cloud'}
                  </Button>
                </div>
              </SectionCard>
                )}
              </>
            )}

            {activeCategory === 'export' && (
              <SectionCard
                title="Export Manuscript"
                description="Generate publication-ready PDF, DOCX, EPUB, Markdown, or Kokoro Audiobook files."
                icon={Download}
              >
                {books.length === 0 ? (
                  <p className="text-sm text-surface-400">No books available to export. Create a book first.</p>
                ) : (
                  <div className="flex gap-3">
                    <Select value={selectedBookId} onChange={(e) => setSelectedBookId(e.target.value)} className="flex-1">
                      {books.map(b => (
                        <option key={b.id} value={b.id}>{b.title}</option>
                      ))}
                    </Select>
                    <Button variant="primary" size="md" onClick={() => setIsExportOpen(true)} disabled={!selectedBookId}>
                      <Download className="h-4 w-4" />
                      Export
                    </Button>
                  </div>
                )}
              </SectionCard>
            )}

            {activeCategory === 'recycle-bin' && (
              <SectionCard
                title="Recycle Bin"
                description="Books you delete are kept here instead of being erased right away. Restore any book with all its chapters, maps, timelines, and Story Bible records intact, or permanently delete it to free up disk space."
                icon={Trash2}
              >
                {isLoadingTrash ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-sm text-surface-400">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading Recycle Bin…
                  </div>
                ) : deletedBooks.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[hsl(var(--studio-edge))] bg-surface-950/40 px-4 py-10 text-center">
                    <Trash2 className="mb-2.5 h-8 w-8 text-surface-500/70" />
                    <p className="text-sm font-medium text-surface-200">Recycle Bin is empty</p>
                    <p className="mt-1 max-w-sm text-xs text-surface-400">
                      Deleted books appear here so you can recover accidental deletions at any time.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[hsl(var(--studio-edge)/0.75)] pb-3">
                      <p className="text-xs text-surface-400">
                        {deletedBooks.length} deleted {deletedBooks.length === 1 ? 'book' : 'books'} waiting in the Recycle Bin
                      </p>
                      <Button
                        variant="danger"
                        size="xs"
                        disabled={isEmptyingTrash || Boolean(restoringBookId) || Boolean(deletingForeverId)}
                        onClick={() => {
                          setEmptyTrashConfirmText('')
                          setConfirmEmptyTrash(true)
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Empty Recycle Bin
                      </Button>
                    </div>

                    <ul className="space-y-2.5">
                      {deletedBooks.map((book) => {
                        const chapterCount = Number(book.chapter_count ?? 0)
                        const wordCount = Number(book.word_count ?? 0)
                        const deletedLabel = book.deleted_at
                          ? new Date(book.deleted_at).toLocaleString(undefined, {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })
                          : 'Recently'
                        const isBusy = restoringBookId === book.id || deletingForeverId === book.id

                        return (
                          <li
                            key={book.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[hsl(var(--studio-edge))] bg-surface-950/60 p-3.5"
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-3">
                              {book.cover_image ? (
                                <img
                                  src={book.cover_image}
                                  alt=""
                                  className="h-12 w-9 shrink-0 rounded-md border border-[hsl(var(--studio-edge))] object-cover"
                                />
                              ) : (
                                <div className="flex h-12 w-9 shrink-0 items-center justify-center rounded-md border border-[hsl(var(--studio-edge))] bg-surface-900 text-surface-400">
                                  <BookOpen className="h-4 w-4" />
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h3 className="truncate text-sm font-semibold text-surface-100">{book.title}</h3>
                                  {book.genre && (
                                    <span className="rounded-full border border-[hsl(var(--studio-edge))] bg-surface-900 px-2 py-0.5 text-[10px] font-medium text-surface-400">
                                      {book.genre}
                                    </span>
                                  )}
                                </div>
                                <p className="mt-0.5 text-xs text-surface-400">
                                  {chapterCount} {chapterCount === 1 ? 'chapter' : 'chapters'} · {wordCount.toLocaleString()} {wordCount === 1 ? 'word' : 'words'} · Deleted {deletedLabel}
                                </p>
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              <Button
                                variant="secondary"
                                size="xs"
                                disabled={isBusy || isEmptyingTrash}
                                onClick={() => handleRestoreDeletedBook(book)}
                              >
                                {restoringBookId === book.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <RotateCcw className="h-3.5 w-3.5" />
                                )}
                                {restoringBookId === book.id ? 'Restoring…' : 'Restore'}
                              </Button>
                              <Button
                                variant="danger"
                                size="xs"
                                disabled={isBusy || isEmptyingTrash}
                                onClick={() => {
                                  setPermanentDeleteConfirmText('')
                                  setConfirmPermanentDeleteBook(book)
                                }}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete Forever
                              </Button>
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                )}
              </SectionCard>
            )}

            {activeCategory === 'updates' && (
              <SectionCard
                title="App Updates (GitHub Releases)"
                description="Check for new versions of Write Your Thoughts directly from GitHub Releases and install updates safely."
                icon={RefreshCw}
              >
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 rounded-xl border border-[hsl(var(--studio-edge))] bg-surface-950/60 p-4 text-xs sm:grid-cols-3">
                    <div>
                      <p className="text-surface-400">Current Version</p>
                      <p className="mt-1 font-mono text-sm font-semibold text-surface-100">v{updateState.currentVersion}</p>
                    </div>
                    <div>
                      <p className="text-surface-400">Source Repository</p>
                      <p className="mt-1 truncate font-mono text-xs font-medium text-surface-200">Arziii/Write-your-Thoughts</p>
                    </div>
                    <div>
                      <p className="text-surface-400">Last Checked</p>
                      <p className="mt-1 text-xs font-medium text-surface-200">
                        {updateState.checkedAt
                          ? new Date(updateState.checkedAt).toLocaleString()
                          : 'Not checked yet'}
                      </p>
                    </div>
                  </div>

                  <div
                    className={cn(
                      'rounded-xl border p-4 text-sm',
                      updateState.status === 'available' || updateState.status === 'downloaded'
                        ? 'border-[hsl(var(--brand-green)/0.35)] bg-[hsl(var(--brand-green-bg)/0.6)] text-surface-100'
                        : updateState.status === 'error'
                          ? 'border-danger-500/30 bg-danger-500/10 text-danger-400'
                          : 'border-[hsl(var(--studio-edge))] bg-surface-950/40 text-surface-200'
                    )}
                  >
                    {updateState.status === 'checking' && (
                      <div className="flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin text-[hsl(var(--brand-green))]" />
                        <span>Checking GitHub Releases…</span>
                      </div>
                    )}
                    {updateState.status === 'not-available' && (
                      <div className="flex items-center gap-2 text-[hsl(var(--brand-green))]">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>{updateState.message || `You’re up to date (v${updateState.currentVersion}).`}</span>
                      </div>
                    )}
                    {updateState.status === 'idle' && (
                      <p className="text-surface-300">
                        Click <strong>Check for Updates</strong> to check GitHub Releases for a newer installer.
                      </p>
                    )}
                    {updateState.status === 'unsupported' && (
                      <p className="text-surface-300">
                        {updateState.message || 'App updates are only available in the desktop application.'}
                      </p>
                    )}
                    {updateState.status === 'available' && (
                      <div className="space-y-1">
                        <p className="font-semibold text-[hsl(var(--brand-green))]">
                          Version {updateState.availableVersion || 'latest'} is available
                          {updateState.releaseDate ? ` · ${new Date(updateState.releaseDate).toLocaleDateString()}` : ''}
                        </p>
                        {updateState.message && (
                          <p className="text-xs leading-relaxed text-surface-300">{updateState.message}</p>
                        )}
                      </div>
                    )}
                    {updateState.status === 'downloading' && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs font-medium text-surface-200">
                          <span className="inline-flex items-center gap-1.5">
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[hsl(var(--brand-green))]" />
                            Downloading v{updateState.availableVersion || 'update'}…
                          </span>
                          <span className="tabular-nums">
                            {Math.round(updateState.progress?.percent ?? 0)}%
                            {updateState.progress?.total
                              ? ` (${((updateState.progress.transferred || 0) / (1024 * 1024)).toFixed(1)} / ${(updateState.progress.total / (1024 * 1024)).toFixed(1)} MB)`
                              : ''}
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-surface-850">
                          <div
                            className="h-full rounded-full bg-[hsl(var(--brand-green))] transition-all duration-200"
                            style={{ width: `${Math.max(0, Math.min(100, updateState.progress?.percent ?? 0))}%` }}
                          />
                        </div>
                      </div>
                    )}
                    {updateState.status === 'downloaded' && (
                      <div className="flex items-center gap-2 text-[hsl(var(--brand-green))]">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>
                          Ready to install <strong>v{updateState.availableVersion}</strong>. Restart to apply the update.
                        </span>
                      </div>
                    )}
                    {updateState.status === 'error' && (
                      <p className="text-xs leading-relaxed">{updateState.message || 'Update check failed.'}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    <Button
                      id="settings-check-updates"
                      variant={updateState.status === 'available' || updateState.status === 'downloaded' ? 'secondary' : 'primary'}
                      size="md"
                      disabled={updateState.status === 'checking' || updateState.status === 'downloading'}
                      onClick={() => {
                        void checkForAppUpdates().then((next) => {
                          if (next.status === 'error') {
                            addToast(next.message || 'Update check failed.', 'error')
                          } else if (next.status === 'available') {
                            addToast(`Version ${next.availableVersion} is available!`, 'info')
                          } else if (next.status === 'not-available') {
                            addToast(next.message || 'You are on the latest version.', 'success')
                          }
                        })
                      }}
                    >
                      {updateState.status === 'checking' ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                      {updateState.status === 'checking' ? 'Checking…' : 'Check for Updates'}
                    </Button>

                    {updateState.status === 'available' && updateState.canAutoInstall && (
                      <Button
                        id="settings-download-update"
                        variant="primary"
                        size="md"
                        onClick={() => {
                          void downloadAppUpdate().then((res) => {
                            if (!res.success && res.error) addToast(res.error, 'error')
                          })
                        }}
                      >
                        <Download className="h-4 w-4" />
                        Download Update
                      </Button>
                    )}

                    {updateState.status === 'available' && !updateState.canAutoInstall && (
                      <Button
                        id="settings-download-update-manual"
                        variant="primary"
                        size="md"
                        onClick={() => {
                          void openAppReleases(updateState.downloadUrl || updateState.releaseUrl).then((res) => {
                            if (!res.success && res.error) addToast(res.error, 'error')
                          })
                        }}
                      >
                        <Download className="h-4 w-4" />
                        Download from GitHub
                      </Button>
                    )}

                    {updateState.status === 'downloaded' && (
                      <Button
                        id="settings-install-update"
                        variant="primary"
                        size="md"
                        onClick={() => {
                          void installAppUpdate().then((res) => {
                            if (!res.success && res.error) addToast(res.error, 'error')
                          })
                        }}
                      >
                        <RefreshCw className="h-4 w-4" />
                        Restart &amp; Install Update
                      </Button>
                    )}

                    <Button
                      variant="secondary"
                      size="md"
                      onClick={() => {
                        void openAppReleases(updateState.releaseUrl).then((res) => {
                          if (!res.success && res.error) addToast(res.error, 'error')
                        })
                      }}
                    >
                      <ExternalLink className="h-4 w-4" />
                      View GitHub Releases
                    </Button>
                  </div>

                  {updateState.releaseNotes && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-surface-400">Release Notes</p>
                      <div className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[hsl(var(--studio-edge))] bg-surface-950/60 p-3.5 text-xs leading-relaxed text-surface-300 selectable">
                        {updateState.releaseNotes}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[hsl(var(--studio-edge))] bg-surface-950/40 px-4 py-3 text-xs text-surface-400">
                    <p className="min-w-0 flex-1 leading-relaxed">
                      Your local SQLite database, painted maps, and custom themes stay untouched when upgrading Write Your Thoughts.
                    </p>
                    <Button variant="secondary" size="sm" onClick={() => setActiveCategory('backups')}>
                      <Archive className="h-3.5 w-3.5" />
                      Local Backups (.wyt)
                    </Button>
                  </div>
                </div>
              </SectionCard>
            )}

            {activeCategory === 'plugins' && (
              <SectionCard title="Plugins (Experimental)" description="Experimental preview: load custom local .js plugins from your plugins directory. Plugin sandboxing is not yet enforced—only add trusted scripts." icon={Puzzle}>
                {plugins.length === 0 ? (
                  <p className="text-sm italic text-surface-400">No plugins found. Add .js files to your plugins folder.</p>
                ) : (
                  <ul className="space-y-2">
                    {plugins.map(p => (
                      <li key={p.id} className="flex items-center justify-between rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-950 p-3">
                        <div>
                          <h3 className="text-sm font-medium text-surface-100">{p.name}</h3>
                          <p className="text-xs text-surface-400">{p.description} (v{p.version})</p>
                        </div>
                        <Button
                          variant="danger"
                          size="xs"
                          onClick={() => setConfirmDeletePlugin(p)}
                        >
                          Delete
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>
            )}
            </div>
          </div>
        </div>
      </div>

      {selectedBookId && (
        <ExportModal
          isOpen={isExportOpen}
          onClose={() => setIsExportOpen(false)}
          book={books.find(b => b.id === selectedBookId)!}
        />
      )}

      {/* Confirm Permanent Delete (Single Book — Type-to-Confirm) */}
      <Modal
        isOpen={Boolean(confirmPermanentDeleteBook)}
        onClose={() => {
          if (deletingForeverId) return
          setConfirmPermanentDeleteBook(null)
          setPermanentDeleteConfirmText('')
        }}
        title="Delete Book Forever"
        size="sm"
      >
        {confirmPermanentDeleteBook && (
          <div className="space-y-4">
            <p className="text-sm text-surface-300">
              Permanently delete <strong className="text-surface-100">&ldquo;{confirmPermanentDeleteBook.title}&rdquo;</strong> and all of its chapters, maps, timelines, and Story Bible records? This cannot be undone.
            </p>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-surface-400">
                Type <span className="font-semibold text-surface-100">{confirmPermanentDeleteBook.title}</span> to confirm:
              </label>
              <Input
                type="text"
                value={permanentDeleteConfirmText}
                onChange={(e) => setPermanentDeleteConfirmText(e.target.value)}
                placeholder={confirmPermanentDeleteBook.title}
                autoFocus
                onKeyDown={(e) => {
                  if (
                    e.key === 'Enter' &&
                    permanentDeleteConfirmText.trim() === confirmPermanentDeleteBook.title.trim() &&
                    !deletingForeverId
                  ) {
                    void handlePermanentDeleteBook(confirmPermanentDeleteBook)
                  }
                }}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                size="md"
                disabled={Boolean(deletingForeverId)}
                onClick={() => {
                  setConfirmPermanentDeleteBook(null)
                  setPermanentDeleteConfirmText('')
                }}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                size="md"
                disabled={
                  Boolean(deletingForeverId) ||
                  permanentDeleteConfirmText.trim() !== confirmPermanentDeleteBook.title.trim()
                }
                onClick={() => handlePermanentDeleteBook(confirmPermanentDeleteBook)}
              >
                {deletingForeverId === confirmPermanentDeleteBook.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                {deletingForeverId === confirmPermanentDeleteBook.id ? 'Deleting…' : 'Delete Forever'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Confirm Empty Recycle Bin (Type-to-Confirm) */}
      <Modal
        isOpen={confirmEmptyTrash}
        onClose={() => {
          if (isEmptyingTrash) return
          setConfirmEmptyTrash(false)
          setEmptyTrashConfirmText('')
        }}
        title="Empty Recycle Bin"
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-surface-300">
            Permanently delete all {deletedBooks.length} {deletedBooks.length === 1 ? 'book' : 'books'} in the Recycle Bin along with their chapters, maps, timelines, and Story Bible records? This cannot be undone.
          </p>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-surface-400">
              Type <span className="font-semibold text-surface-100">EMPTY</span> to confirm:
            </label>
            <Input
              type="text"
              value={emptyTrashConfirmText}
              onChange={(e) => setEmptyTrashConfirmText(e.target.value)}
              placeholder="EMPTY"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter' && emptyTrashConfirmText.trim().toUpperCase() === 'EMPTY' && !isEmptyingTrash) {
                  void handleEmptyRecycleBin()
                }
              }}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="md"
              disabled={isEmptyingTrash}
              onClick={() => {
                setConfirmEmptyTrash(false)
                setEmptyTrashConfirmText('')
              }}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="md"
              disabled={isEmptyingTrash || emptyTrashConfirmText.trim().toUpperCase() !== 'EMPTY'}
              onClick={handleEmptyRecycleBin}
            >
              {isEmptyingTrash ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              {isEmptyingTrash ? 'Emptying…' : 'Empty Recycle Bin'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Confirm Restore from .wyt Archive */}
      <ConfirmModal
        isOpen={confirmRestoreArchive}
        onClose={() => !isImportingArchive && setConfirmRestoreArchive(false)}
        title="Restore from Archive (.wyt)"
        message="This will replace your current local database and restore packaged map files and custom themes from the archive you choose. AI API keys and local AI Chat history are not stored in .wyt archives. A pre-restore SQLite safety copy will be saved automatically."
        confirmLabel="Choose Archive & Restore"
        busy={isImportingArchive}
        onConfirm={async () => {
          setIsImportingArchive(true)
          try {
            const targetUser = user?.id
              ? {
                  id: user.id,
                  email: user.email ?? localUser?.email ?? (isGuest ? LOCAL_GUEST_EMAIL : null),
                  username: localUser?.username ?? null,
                  displayName:
                    localUser?.display_name ??
                    (typeof user.user_metadata?.display_name === 'string'
                      ? user.user_metadata.display_name
                      : null),
                  avatarUrl:
                    localUser?.avatar_url ??
                    (typeof user.user_metadata?.avatar_url === 'string'
                      ? user.user_metadata.avatar_url
                      : null),
                }
              : undefined
            const res = await window.api.archive.importWorkspace({ targetUser })
            setConfirmRestoreArchive(false)
            if (res.canceled) return
            if (res.success) {
              const bookCount = res.restoredBooks ?? 0
              const mapCount = res.restoredMapData ?? 0
              const imgCount = res.restoredMapImages ?? 0
              addToast(
                `Workspace restored (${bookCount} ${bookCount === 1 ? 'book' : 'books'}, ${mapCount} maps, ${imgCount} map images). Reloading…`,
                'success'
              )
              setTimeout(() => {
                window.location.hash = '#/'
                window.location.reload()
              }, 1200)
            } else {
              addToast('Archive restore failed.', 'error')
            }
          } catch (err: any) {
            setConfirmRestoreArchive(false)
            addToast(err?.message || 'Archive restore failed.', 'error')
          } finally {
            setIsImportingArchive(false)
          }
        }}
      />

      {/* Confirm Restore from Cloud Snapshot */}
      <ConfirmModal
        isOpen={confirmRestoreCloud}
        onClose={() => !isRestoring && setConfirmRestoreCloud(false)}
        title="Restore from Cloud Backup"
        message="This will overwrite your current local database with the cloud snapshot. Any unsynced local changes on this device will be lost."
        confirmLabel="Overwrite Local Database"
        busy={isRestoring}
        onConfirm={async () => {
          setIsRestoring(true)
          try {
            const { syncService } = await import('../../services/syncService')
            const result = await syncService.restoreDatabaseFromCloud()
            setConfirmRestoreCloud(false)
            if (result.success) {
              addToast('Database restored! Reloading…', 'success')
              setTimeout(() => window.location.reload(), 1500)
            } else {
              addToast(result.error || 'Restore failed', 'error')
            }
          } finally {
            setIsRestoring(false)
          }
        }}
      />

      {/* Confirm Delete Plugin */}
      <ConfirmModal
        isOpen={Boolean(confirmDeletePlugin)}
        onClose={() => !isDeletingPlugin && setConfirmDeletePlugin(null)}
        title="Delete Plugin"
        message={
          confirmDeletePlugin
            ? `Permanently delete plugin "${confirmDeletePlugin.name}" from your local plugins folder? This cannot be undone.`
            : ''
        }
        confirmLabel="Delete Plugin"
        busy={isDeletingPlugin}
        onConfirm={async () => {
          if (!confirmDeletePlugin) return
          setIsDeletingPlugin(true)
          try {
            await window.api.plugins.delete(confirmDeletePlugin.id)
            setPlugins(await window.api.plugins.getAll())
            addToast(`Deleted plugin "${confirmDeletePlugin.name}"`, 'info')
            setConfirmDeletePlugin(null)
          } finally {
            setIsDeletingPlugin(false)
          }
        }}
      />

      {/* One-time AI Authorship & Originality Confirmation Modal */}
      <Modal
        isOpen={showAiWarningModal}
        onClose={() => setShowAiWarningModal(false)}
        title="Before Enabling Optional AI Features"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-warning-400/30 bg-warning-500/10 p-3.5">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-warning-500" />
            <div className="space-y-1.5 text-xs leading-relaxed text-surface-200">
              <p className="font-semibold text-surface-50">
                Write Your Thoughts never requires AI to write or publish your book.
              </p>
              <p>
                Using AI tools can affect your prose&apos;s originality and may violate contest, magazine, or publisher rules regarding AI-assisted manuscripts. Only enable these optional tools if they fit your creative and publishing goals.
              </p>
            </div>
          </div>
          <div className="flex gap-3 pt-1">
            <Button
              variant="secondary"
              size="md"
              className="flex-1"
              onClick={() => setShowAiWarningModal(false)}
            >
              Stay AI-Free
            </Button>
            <Button
              id="confirm-enable-ai"
              variant="primary"
              size="md"
              className="flex-1"
              onClick={() => {
                acknowledgeWarningAndEnable()
                setShowAiWarningModal(false)
                addToast('Optional AI tools enabled', 'info')
              }}
            >
              I Understand — Enable AI
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
