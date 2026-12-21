import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUp, BookOpen, Bot, Check, ChevronDown, Download, FileText, ImagePlus, Loader2, MapPin, MessageSquare, Plus, RefreshCw, Settings2, Square, Users, X } from 'lucide-react'
import MessageActions from '../../components/ai/MessageActions'
import { DEFAULT_IMAGE_SERVER, MAX_IMAGE_PROMPT_LENGTH, SDXL_BASE_CHECKPOINT, type ImageShape } from '../../../../shared/chatStudio'
import { getAIConfigurationError, isLocalAIProvider, normalizeProviderSettingsMap, resolveAISettings } from '../../services/ai/configuration'
import { ProviderFactory } from '../../services/ai/ProviderFactory'
import type { AIProvider, Chapter, Character, Location, ProviderSettings } from '../../types'
import {
  extractActiveAtMention, filterChatMentionCandidates,
  getStudioMessages, getStudioThreads, replyInStudio, saveStudioMessages,
  type ChatBookContext, type ChatMentionItem, type StudioMessage, type StudioThread,
} from '../../services/chatStudio'
import { useUserStore } from '../../stores/userStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { useAIPreferencesStore } from '../../stores/aiPreferencesStore'
import { ThemeFrameOverlay, ThemeMiniFlourish } from '../../components/ui/ThemeFrameOverlay'
import { cn } from '../../utils'

const textLimit = 6400
const field = 'rounded-lg border border-surface-700 bg-surface-950 px-3 py-2 text-sm text-surface-100 focus:outline-none focus:ring-2 focus:ring-accent-500'
const subtleButton = 'inline-flex items-center justify-center gap-2 rounded-lg border border-surface-700 px-3 py-2 text-sm font-medium hover:bg-surface-800 disabled:opacity-50'
const messageButton = 'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-surface-400 hover:bg-surface-850 hover:text-surface-100 focus-visible:outline-accent-700 disabled:opacity-50'
const imageExamples = ['A misty library at dawn, warm lantern light, illustrated book cover', 'An ink-and-watercolor map of a fictional coastal town']
const chatExamples = ['Give me three prompts for a mystery opening', 'Help me plan a 20-minute writing session']

const AI_PROVIDER_OPTIONS: ReadonlyArray<{ id: AIProvider; label: string; shortLabel: string; local?: boolean }> = [
  { id: 'ollama', label: 'Ollama (Local)', shortLabel: 'Ollama', local: true },
  { id: 'lmstudio', label: 'LM Studio (Local)', shortLabel: 'LM Studio', local: true },
  { id: 'openai', label: 'OpenAI', shortLabel: 'OpenAI' },
  { id: 'gemini', label: 'Google Gemini', shortLabel: 'Gemini' },
  { id: 'claude', label: 'Anthropic Claude', shortLabel: 'Claude' },
  { id: 'groq', label: 'Groq', shortLabel: 'Groq' },
  { id: 'openrouter', label: 'OpenRouter', shortLabel: 'OpenRouter' },
  { id: 'mistral', label: 'Mistral AI', shortLabel: 'Mistral' },
  { id: 'together', label: 'Together AI', shortLabel: 'Together' },
  { id: 'xai', label: 'xAI (Grok)', shortLabel: 'xAI' },
  { id: 'custom', label: 'Custom OpenAI-Compatible', shortLabel: 'Custom' },
]

function readImageSetup(key: string) {
  try {
    const data = JSON.parse(localStorage.getItem(key) || '{}')
    return {
      server: typeof data?.server === 'string' ? data.server : DEFAULT_IMAGE_SERVER,
      checkpoint: typeof data?.checkpoint === 'string' ? data.checkpoint : '',
    }
  } catch {
    return { server: DEFAULT_IMAGE_SERVER, checkpoint: '' }
  }
}

function errorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  return message.replace(/^Error invoking remote method .*?: Error: /, '')
}

export default function ChatStudioPage() {
  const userId = useUserStore(state => state.user?.id)
  const aiEnabled = useAIPreferencesStore(state => state.aiEnabled)
  if (!aiEnabled) {
    return (
      <div className="theme-stage relative flex flex-1 items-center justify-center bg-[hsl(var(--studio-desk))] p-8">
        <ThemeFrameOverlay variant="viewport" className="theme-frame-soft" />
        <div className="relative z-10 max-w-md rounded-2xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-6 text-center shadow-sm">
          <ThemeFrameOverlay variant="card" />
          <MessageSquare className="mx-auto mb-3 h-8 w-8 text-surface-400" />
          <h1 className="font-serif text-xl font-bold text-surface-50">AI Features Are Off</h1>
          <ThemeMiniFlourish className="theme-mini-flourish-center my-2" />
          <p className="mt-2 text-xs leading-relaxed text-surface-400">
            Write Your Thoughts starts in 100% AI-Free Mode so your manuscripts stay completely yours. Drafting, worldbuilding, timelines, maps, Read Aloud, and exports work without AI.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <Link
              to="/"
              className="inline-flex items-center justify-center rounded-lg border border-[hsl(var(--studio-edge))] bg-surface-900 px-3.5 py-2 text-xs font-semibold text-surface-200 transition-colors hover:bg-surface-850"
            >
              Back to Library Shelves
            </Link>
            <Link
              to="/settings"
              state={{ category: 'ai' }}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[hsl(var(--brand-green))] px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:text-surface-950"
            >
              <Settings2 className="h-3.5 w-3.5" />
              Settings → AI & Models
            </Link>
          </div>
        </div>
      </div>
    )
  }
  return userId ? <ChatStudio key={userId} userId={userId} /> : null
}

function ChatStudio({ userId }: { userId: string }) {
  const settings = useUserStore(state => state.settings)
  const setSettings = useUserStore(state => state.setSettings)
  const isGuest = useUserStore(state => state.isGuest)
  const books = useWorkspaceStore(state => state.books)
  const currentBook = useWorkspaceStore(state => state.currentBook)
  const imageSetupKey = 'wyt-studio-image-' + userId
  const [threads, setThreads] = useState<StudioThread[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [messages, setMessages] = useState<StudioMessage[]>([])
  const [mode, setMode] = useState<'text' | 'image'>('text')
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const [notice, setNotice] = useState('')
  const [loadingHistory, setLoadingHistory] = useState(true)
  const [error, setError] = useState('')
  const [imageSetup, setImageSetup] = useState(() => readImageSetup(imageSetupKey))
  const [setupOpen, setSetupOpen] = useState(false)
  const [models, setModels] = useState<string[]>([])
  const [checking, setChecking] = useState(false)
  const [setupStatus, setSetupStatus] = useState('')
  const [shape, setShape] = useState<ImageShape>('square')
  const [aiPickerOpen, setAiPickerOpen] = useState(false)
  const [aiModels, setAiModels] = useState<string[]>([])
  const [loadingAiModels, setLoadingAiModels] = useState(false)
  const [aiPickerError, setAiPickerError] = useState('')
  const [savingAiChoice, setSavingAiChoice] = useState(false)
  const aiPickerRef = useRef<HTMLDivElement>(null)
  const [bookPickerOpen, setBookPickerOpen] = useState(false)
  const [attachedBookId, setAttachedBookId] = useState<string | null>(() => currentBook?.id ?? null)
  const [focusChapterId, setFocusChapterId] = useState<string | null>(null)
  const [attachedBookContext, setAttachedBookContext] = useState<ChatBookContext | null>(null)
  const [loadingBookContext, setLoadingBookContext] = useState(false)
  const bookPickerRef = useRef<HTMLDivElement>(null)
  const [pinnedMentions, setPinnedMentions] = useState<ChatMentionItem[]>([])
  const [mentionQuery, setMentionQuery] = useState<{ start: number; end: number; query: string } | null>(null)
  const [mentionIndex, setMentionIndex] = useState(0)
  const checkpointOptions = models.length ? models : imageSetup.checkpoint ? [imageSetup.checkpoint] : []
  const endOfChat = useRef<HTMLDivElement>(null)
  const composer = useRef<HTMLTextAreaElement>(null)
  const generation = useRef<{ controller: AbortController; imageId?: string; restore: () => void } | null>(null)

  useEffect(() => {
    let current = true
    getStudioThreads(userId).then(history => {
      if (current) setThreads(history)
    }).catch(() => {
      if (current) setError('Could not load saved chats.')
    }).finally(() => {
      if (current) setLoadingHistory(false)
    })
    return () => { current = false }
  }, [userId])

  useEffect(() => {
    endOfChat.current?.scrollIntoView({ block: 'end' })
  }, [messages, busy])

  const activeProvider = (settings?.ai_provider as AIProvider) || 'openai'
  const activeSettingsMap = normalizeProviderSettingsMap(settings?.ai_settings)
  const activeProviderConfig = activeSettingsMap[activeProvider] || {}
  const activeModel = activeProviderConfig.model?.trim() || ''
  const activeProviderMeta = AI_PROVIDER_OPTIONS.find((item) => item.id === activeProvider)

  const mentionCandidates = useMemo<ChatMentionItem[]>(() => {
    const items: ChatMentionItem[] = []
    if (attachedBookContext) {
      for (const ch of attachedBookContext.chapters) {
        items.push({
          kind: 'chapter',
          id: ch.id,
          label: ch.title || 'Untitled Chapter',
          subtitle: `${ch.word_count || 0} words · Chapter`,
        })
      }
      for (const c of attachedBookContext.characters || []) {
        items.push({
          kind: 'character',
          id: c.id,
          label: c.name,
          subtitle: c.nickname ? `Character · "${c.nickname}"` : 'Character',
        })
      }
      for (const l of attachedBookContext.locations || []) {
        items.push({
          kind: 'location',
          id: l.id,
          label: l.name,
          subtitle: 'Location',
        })
      }
    }
    for (const b of books) {
      items.push({
        kind: 'book',
        id: b.id,
        label: b.title,
        subtitle: attachedBookId === b.id ? 'Book · Attached' : 'Book',
      })
    }
    return items
  }, [attachedBookContext, books, attachedBookId])

  const filteredMentions = useMemo(
    () => (mentionQuery && mode === 'text' ? filterChatMentionCandidates(mentionCandidates, mentionQuery.query) : []),
    [mentionCandidates, mentionQuery, mode]
  )

  function handleComposerInputChange(nextValue: string, cursorPos: number) {
    setInput(nextValue)
    if (mode !== 'text') {
      setMentionQuery(null)
      return
    }
    const active = extractActiveAtMention(nextValue, cursorPos)
    setMentionQuery(active)
    setMentionIndex(0)
  }

  function insertMention(item: ChatMentionItem) {
    if (!mentionQuery) return
    const before = input.slice(0, mentionQuery.start)
    const after = input.slice(mentionQuery.end)
    const inserted = `@${item.label} `
    const nextValue = `${before}${inserted}${after}`
    const nextCursor = before.length + inserted.length
    setInput(nextValue)
    setMentionQuery(null)
    setMentionIndex(0)
    if (item.kind === 'book' && attachedBookId !== item.id) {
      setAttachedBookId(item.id)
      setFocusChapterId(null)
    }
    setPinnedMentions(prev => {
      const exists = prev.some(p => p.kind === item.kind && p.id === item.id)
      return exists ? prev : [...prev, item]
    })
    requestAnimationFrame(() => {
      const el = composer.current
      if (el) {
        el.focus()
        el.setSelectionRange(nextCursor, nextCursor)
      }
    })
  }

  async function loadModelsForProvider(targetProvider: AIProvider, targetSettingsMap: Record<string, ProviderSettings>) {
    setLoadingAiModels(true)
    setAiPickerError('')
    try {
      const resolved = resolveAISettings(targetProvider, settings?.ai_api_key, targetSettingsMap)
      const local = isLocalAIProvider(targetProvider, resolved.baseUrl)
      if (!local && !resolved.apiKey) {
        setAiModels([])
        setAiPickerError('Add an API key in AI settings to use this provider.')
        return
      }
      if (targetProvider === 'custom' && !resolved.baseUrl) {
        setAiModels([])
        setAiPickerError('Set a Base URL in AI settings to use Custom provider.')
        return
      }
      const instance = ProviderFactory.create(targetProvider, resolved)
      const list = await instance.getAvailableModels()
      setAiModels(list)
      if (list.length === 0) {
        setAiPickerError(local ? 'No installed models found. Pull or load a model first.' : 'No models returned by this provider.')
      }
    } catch (err) {
      setAiModels([])
      setAiPickerError(errorMessage(err))
    } finally {
      setLoadingAiModels(false)
    }
  }

  async function persistAiSelection(nextProvider: AIProvider, nextModel?: string) {
    setSavingAiChoice(true)
    setError('')
    try {
      const currentMap = normalizeProviderSettingsMap(settings?.ai_settings)
      const nextMap: Record<string, ProviderSettings> = {
        ...currentMap,
        [nextProvider]: {
          ...currentMap[nextProvider],
          ...(nextModel !== undefined ? { model: nextModel } : {}),
        },
      }
      const updated = await window.api.settings.update({
        userId,
        aiProvider: nextProvider,
        aiSettings: JSON.stringify(nextMap),
      })
      if (updated) {
        setSettings(updated as never)
        if (!isGuest) {
          import('../../services/syncService').then(({ syncService }) => {
            syncService.syncSettingsToCloud(updated as any).catch((e) => console.error('Cloud sync failed', e))
          })
        }
      }
      return nextMap
    } catch (err) {
      setError(errorMessage(err))
      return null
    } finally {
      setSavingAiChoice(false)
    }
  }

  useEffect(() => {
    setPinnedMentions(prev => prev.filter(m => m.kind === 'book' && m.id === attachedBookId))
    if (!attachedBookId) {
      setAttachedBookContext(null)
      setFocusChapterId(null)
      return
    }
    const book = books.find((b) => b.id === attachedBookId)
    if (!book) {
      setAttachedBookContext(null)
      return
    }
    let cancelled = false
    setLoadingBookContext(true)
    Promise.all([
      window.api.chapters.getByBook(book.id).catch(() => []),
      window.api.characters.getByBook(book.id).catch(() => []),
      window.api.locations.getByBook(book.id).catch(() => []),
    ])
      .then(([rawChapters, rawCharacters, rawLocations]) => {
        if (cancelled) return
        const chapters = Array.isArray(rawChapters) ? (rawChapters as Chapter[]) : []
        const characters = Array.isArray(rawCharacters) ? (rawCharacters as Character[]) : []
        const locations = Array.isArray(rawLocations) ? (rawLocations as Location[]) : []
        setAttachedBookContext({
          book,
          chapters,
          characters,
          locations,
          focusChapterId,
        })
      })
      .finally(() => {
        if (!cancelled) setLoadingBookContext(false)
      })
    return () => {
      cancelled = true
    }
  }, [attachedBookId, books, focusChapterId])

  useEffect(() => {
    if (!bookPickerOpen) return
    const onPointerDown = (event: MouseEvent) => {
      if (bookPickerRef.current && !bookPickerRef.current.contains(event.target as Node)) {
        setBookPickerOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setBookPickerOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [bookPickerOpen])

  useEffect(() => {
    if (!aiPickerOpen) return
    void loadModelsForProvider(activeProvider, normalizeProviderSettingsMap(settings?.ai_settings))
    const onPointerDown = (event: MouseEvent) => {
      if (aiPickerRef.current && !aiPickerRef.current.contains(event.target as Node)) {
        setAiPickerOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAiPickerOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [aiPickerOpen, activeProvider])

  function newChat() {
    setActiveId(null)
    setMessages([])
    setInput('')
    setError('')
    setEditingId(null)
    setNotice('')
    composer.current?.focus()
  }

  async function openThread(thread: StudioThread) {
    setLoadingHistory(true)
    setError('')
    setEditingId(null)
    setNotice('')
    try {
      const history = await getStudioMessages(thread.id)
      setActiveId(thread.id)
      setMessages(history)
      setInput('')
    } catch {
      setError('Could not open this chat.')
    } finally {
      setLoadingHistory(false)
    }
  }

  function saveImageSetup(next: typeof imageSetup) {
    setImageSetup(next)
    try {
      localStorage.setItem(imageSetupKey, JSON.stringify(next))
    } catch {
      setSetupStatus('Image settings can be used this session. They could not be saved.')
    }
  }

  async function checkImageServer() {
    setChecking(true)
    setSetupStatus('')
    setModels([])
    try {
      if (window.api.isMock) throw new Error('Open the desktop app to use local image generation.')
      const server = imageSetup.server.trim()
      const available: string[] = await window.api.studioImages.models(server)
      setModels(available)
      const checkpoint = available.includes(imageSetup.checkpoint) ? imageSetup.checkpoint
        : available.find(name => name === SDXL_BASE_CHECKPOINT) ?? ''
      setSetupStatus(checkpoint ? 'Connected. Image generation is ready.'
        : available.length ? 'Connected. Choose a compatible checkpoint below.'
          : 'Connected. Install an SDXL or Stable Diffusion 1.5 checkpoint in ComfyUI.')
      saveImageSetup({ server, checkpoint })
    } catch (failure) {
      setSetupStatus(errorMessage(failure))
    } finally {
      setChecking(false)
    }
  }

  async function send(event?: FormEvent) {
    event?.preventDefault()
    await generate(input, mode)
  }

  async function generate(text: string, kind: StudioMessage['kind'], editedMessage?: StudioMessage) {
    const prompt = text.trim()
    if (!prompt || busy || loadingHistory || generation.current) return
    if (prompt.length > (kind === 'image' ? MAX_IMAGE_PROMPT_LENGTH : textLimit)) return
    setError('')
    setNotice('')
    if (kind === 'text') {
      const configurationError = getAIConfigurationError(settings)
      if (configurationError || !settings) {
        setError(configurationError || 'Set up a text provider in Settings.')
        return
      }
    } else if (window.api.isMock || (!imageSetup.checkpoint && imageSetup.server.trim() !== DEFAULT_IMAGE_SERVER)) {
      setSetupOpen(true)
      setError(window.api.isMock ? 'Open the desktop app to create images.' : 'Connect to ComfyUI and choose a checkpoint in Image setup.')
      return
    }

    const requestedAt = Date.now()
    const previous = messages
    const threadId = editedMessage ? crypto.randomUUID() : activeId ?? crypto.randomUUID()
    // Keep the original exchange and resend from the edited point in a separate chat.
    const earlier = editedMessage ? previous.slice(0, previous.findIndex(item => item.id === editedMessage.id))
      .map(item => ({ ...item, threadId, id: crypto.randomUUID() })) : []
    const question: StudioMessage = {
      id: crypto.randomUUID(), threadId, role: 'user', kind, content: prompt, createdAt: requestedAt,
    }
    const pending = [...(editedMessage ? earlier : previous), question]
    const controller = new AbortController()
    const imageId = kind === 'image' ? question.id : undefined
    const restore = () => {
      setMessages(previous)
      if (editedMessage) setEditingId(editedMessage.id)
      else setInput(prompt)
    }
    generation.current = { controller, imageId, restore }
    const mentionsForSend = pinnedMentions
    setMode(kind)
    setEditingId(null)
    setMentionQuery(null)
    setMessages(pending)
    if (!editedMessage) {
      setInput('')
      setPinnedMentions([])
    }
    setBusy(true)
    try {
      const image = imageId
        ? await window.api.studioImages.generate({ ...imageSetup, prompt, shape }, imageId)
        : undefined
      const content =
        kind === 'text' && settings
          ? await replyInStudio(
              settings,
              pending,
              controller.signal,
              attachedBookContext ? { ...attachedBookContext, focusChapterId } : null,
              mentionsForSend
            )
          : ''
      controller.signal.throwIfAborted()
      generation.current = null
      const reply: StudioMessage = {
        id: crypto.randomUUID(), threadId, role: 'assistant', kind, content,
        createdAt: Math.max(Date.now(), requestedAt + 1), image,
      }
      const thread = {
        id: threadId, userId, updatedAt: reply.createdAt,
        title: threads.find(item => item.id === threadId)?.title || prompt.replace(/\s+/g, ' ').slice(0, 64),
      }
      setActiveId(threadId)
      setMessages([...pending, reply])
      setThreads(current => [thread, ...current.filter(item => item.id !== threadId)])
      try {
        await saveStudioMessages(thread, ...earlier, question, reply)
      } catch {
        setError('The reply is available here, but the conversation could not be saved on this device.')
      }
    } catch (failure) {
      if (!controller.signal.aborted) {
        restore()
        setError(errorMessage(failure))
        if (kind === 'image' && !imageSetup.checkpoint) setSetupOpen(true)
      }
    } finally {
      if (!controller.signal.aborted) {
        generation.current = null
        setBusy(false)
      }
    }
  }

  async function stop() {
    const current = generation.current
    if (!current || current.controller.signal.aborted) return
    setStopping(true)
    current.controller.abort()
    // The image IPC may spend a moment waiting for ComfyUI to acknowledge the stop.
    try {
      if (current.imageId) await window.api.studioImages.cancel(current.imageId)
      setNotice(current.imageId ? 'Image generation stopped.' : 'Reply stopped.')
    } catch {
      setNotice('Stopped waiting. ComfyUI may still finish the image.')
    } finally {
      current.restore()
      generation.current = null
      setBusy(false)
      setStopping(false)
    }
  }

  async function saveEdit(message: StudioMessage) {
    const content = editText.trim()
    if (!content || busy || loadingHistory) return
    if (message.role === 'user') {
      await generate(content, message.kind, message)
      return
    }
    const thread = threads.find(item => item.id === message.threadId)
    if (!thread) return
    const updated = { ...message, content }
    setLoadingHistory(true)
    setError('')
    try {
      await saveStudioMessages(thread, updated)
      setMessages(current => current.map(item => item.id === updated.id ? updated : item))
      setEditingId(null)
      setNotice('Edit saved.')
    } catch {
      setError('Could not save the edited reply.')
    } finally {
      setLoadingHistory(false)
    }
  }

  function changeMode(next: typeof mode) {
    setMode(next)
    setError('')
  }

  const maxLength = mode === 'image' ? MAX_IMAGE_PROMPT_LENGTH : textLimit
  const activeTitle = threads.find(thread => thread.id === activeId)?.title

  return (
    <div className="theme-stage relative flex h-full min-h-0 flex-col bg-surface-950 text-surface-100">
      <ThemeFrameOverlay variant="viewport" className="theme-frame-soft" />
      <header className="theme-page-header relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-surface-800 bg-surface-900 px-5 py-3">
        <div className="min-w-0">
          <h1 className="font-serif text-xl font-semibold">AI Chat</h1>
          {activeTitle && <p className="max-w-sm truncate text-xs text-surface-400">{activeTitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={subtleButton} disabled={busy || checking} onClick={() => setSetupOpen(!setupOpen)} aria-expanded={setupOpen}>
            <Settings2 className="h-4 w-4" /> Image setup
          </button>
          <Link to="/settings" state={{ category: 'ai' }} className={subtleButton}>AI settings</Link>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside aria-label="Conversation history" className="flex shrink-0 flex-col gap-2 overflow-hidden border-b border-surface-800 bg-surface-900 p-3 md:w-52 md:border-b-0 md:border-r">
          <button type="button" onClick={newChat} disabled={busy || loadingHistory} className={subtleButton}><Plus className="h-4 w-4" /> New chat</button>
          <div className="flex max-h-20 gap-1 overflow-auto md:max-h-none md:flex-col">
            {threads.map(thread => (
              <button
                key={thread.id} type="button" onClick={() => void openThread(thread)}
                disabled={busy || loadingHistory} aria-current={activeId === thread.id ? 'true' : undefined}
                title={thread.title}
                className={cn('max-w-52 shrink-0 truncate rounded-lg px-3 py-2 text-left text-sm disabled:opacity-50 md:max-w-none',
                  activeId === thread.id ? 'bg-surface-800 font-medium' : 'text-surface-400 hover:bg-surface-800')}
              >
                {thread.title}
              </button>
            ))}
          </div>
        </aside>
        <section aria-label="AI conversation" className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-4 py-6 sm:px-7">
              {setupOpen && (
                <section aria-label="Image setup" className="mb-5 rounded-xl border border-surface-700 bg-surface-900 p-4">
                  <h2 className="text-sm font-semibold">ComfyUI connection</h2>
                  <p className="mb-3 mt-1 text-sm text-surface-400">The local setup starts ComfyUI and selects SDXL Base automatically. You can also connect an existing ComfyUI setup.</p>
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="flex min-w-44 flex-1 flex-col gap-1 text-xs font-medium">
                      Server address
                      <input aria-label="ComfyUI server address" className={field} value={imageSetup.server} disabled={checking || busy} onChange={event => {
                        setModels([])
                        setSetupStatus('')
                        setImageSetup({ server: event.target.value, checkpoint: '' })
                      }} />
                    </label>
                    <button type="button" className={subtleButton} disabled={checking || busy || !imageSetup.server.trim()} onClick={() => void checkImageServer()}>
                      {checking ? 'Connecting…' : 'Find checkpoints'}
                    </button>
                  </div>
                  {!!checkpointOptions.length && (
                    <label className="mt-3 flex flex-col gap-1 text-xs font-medium">
                      Checkpoint
                      <select className={field} value={imageSetup.checkpoint} disabled={busy} onChange={event => saveImageSetup({ ...imageSetup, checkpoint: event.target.value })}>
                        <option value="">Choose a compatible checkpoint</option>
                        {checkpointOptions.map(name => <option value={name} key={name}>{name}</option>)}
                      </select>
                    </label>
                  )}
                  {!!setupStatus && <p role="status" className="mt-2 text-xs text-surface-400">{setupStatus}</p>}
                </section>
              )}
              {messages.length === 0 && !busy && (
                <div className="mx-auto my-auto max-w-lg py-8 text-center">
                  {mode === 'text'
                    ? <MessageSquare className="mx-auto mb-4 h-8 w-8 text-accent-600" aria-hidden />
                    : <ImagePlus className="mx-auto mb-4 h-8 w-8 text-accent-600" aria-hidden />}
                  <h2 className="font-serif text-3xl font-semibold">{mode === 'text' ? 'What are you working on?' : 'What would you like to create?'}</h2>
                  <p className="mt-2 text-sm text-surface-400">{mode === 'text' ? 'Start a conversation about anything you’re writing or exploring.' : 'Describe a cover, location, or other reference image.'}</p>
                  <div className="mt-5 grid gap-2 sm:grid-cols-2">
                    {(mode === 'text' ? chatExamples : imageExamples).map(example => (
                      <button type="button" key={example} onClick={() => { setInput(example); composer.current?.focus() }}
                        className="rounded-xl border border-surface-700 bg-surface-900 px-3 py-3 text-left text-sm hover:bg-surface-800">
                        {example}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="space-y-5">
                {messages.map(message => (
                  <article key={message.id} aria-label={message.role === 'user' ? 'Your message' : 'AI reply'}
                    className={cn('min-w-0 text-sm leading-relaxed', message.role === 'user' ? 'ml-auto w-fit max-w-[85%]' : 'mr-auto w-full')}>
                    <div className={cn(message.role === 'user' && 'rounded-xl bg-surface-800 px-4 py-3')}>
                      {message.kind === 'image' && message.role === 'user' && <p className="mb-1 text-xs font-medium text-surface-400">Image prompt</p>}
                      {editingId === message.id ? (
                        <div className="min-w-[min(15rem,60vw)] space-y-2">
                          <textarea autoFocus aria-label="Edit message" className={cn(field, 'min-h-24 w-full resize-y')}
                            value={editText} onChange={event => setEditText(event.target.value)} disabled={busy || loadingHistory}
                          />
                          <div className="flex flex-wrap justify-end gap-1">
                            <button type="button" className={messageButton} onClick={() => setEditingId(null)} disabled={loadingHistory}>Cancel</button>
                            <button type="button" className={subtleButton} onClick={() => void saveEdit(message)}
                              disabled={busy || loadingHistory || !editText.trim() || editText.trim() === message.content ||
                                (message.role === 'user' && editText.trim().length > (message.kind === 'image' ? MAX_IMAGE_PROMPT_LENGTH : textLimit))}>
                              {message.role === 'user' ? 'Send in new chat' : 'Save edit'}
                            </button>
                          </div>
                        </div>
                      ) : message.content && <p className="select-text whitespace-pre-wrap break-words">{message.content}</p>}
                    </div>
                    {message.content && editingId !== message.id && (
                      <MessageActions
                        content={message.content}
                        createdAt={message.createdAt}
                        alignRight={message.role === 'user'}
                        disabled={busy || loadingHistory}
                        onEdit={() => {
                          setEditingId(message.id)
                          setEditText(message.content)
                          setNotice('')
                        }}
                        onCopyError={() => setNotice('Could not copy. Select the text to copy it manually.')}
                      />
                    )}
                    {message.image && (
                      <figure className="w-fit max-w-full overflow-hidden rounded-xl border border-surface-700 bg-surface-900">
                        <img src={message.image} alt="Image generated from your prompt" className="max-h-[54vh] max-w-full object-contain" />
                        <figcaption className="p-2">
                          <a href={message.image} download={'write-your-thoughts-' + message.id.slice(0, 8) + '.png'} className={subtleButton}>
                            <Download className="h-4 w-4" /> Save PNG
                          </a>
                        </figcaption>
                      </figure>
                    )}
                  </article>
                ))}
                {busy && <p role="status" className="flex items-center gap-2 text-sm text-surface-400"><Loader2 className="h-4 w-4 animate-spin" />{stopping ? 'Stopping…' : mode === 'image' ? 'Creating your image… Keep the app open while it renders.' : 'Writing a reply…'}</p>}
              </div>
              <div ref={endOfChat} />
            </div>
          </div>
          <form onSubmit={send} className="shrink-0 border-t border-surface-800 bg-surface-950 px-4 py-3">
            <div className="mx-auto max-w-3xl">
              {error && <p role="alert" className="mb-2 rounded-lg bg-error-500/10 p-2 text-sm text-error-400">{error}</p>}
              {notice && <p role="status" className="mb-2 text-xs text-surface-400">{notice}</p>}
              <div className="relative rounded-xl border border-surface-700 bg-surface-900 p-2">
                {mode === 'text' && mentionQuery && (
                  <div
                    id="chat-mention-menu"
                    role="listbox"
                    aria-label="Reference a chapter, character, location, or book"
                    className="absolute bottom-full left-0 right-0 z-40 mb-2 max-h-60 overflow-y-auto rounded-xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-1.5 shadow-xl"
                  >
                    <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-surface-400">
                      Reference story item {mentionQuery.query ? `matching "@${mentionQuery.query}"` : '(chapters, characters, locations, books)'}
                    </div>
                    {filteredMentions.length === 0 ? (
                      <p className="px-2.5 py-2 text-xs text-surface-400">
                        No matching chapters or lore found.{!attachedBookId && books.length > 0 ? ' Pick a book first to reference its chapters.' : ''}
                      </p>
                    ) : (
                      filteredMentions.map((item, idx) => {
                        const active = idx === mentionIndex
                        const Icon =
                          item.kind === 'chapter'
                            ? FileText
                            : item.kind === 'character'
                              ? Users
                              : item.kind === 'location'
                                ? MapPin
                                : BookOpen
                        return (
                          <button
                            key={`${item.kind}:${item.id}`}
                            type="button"
                            role="option"
                            aria-selected={active}
                            onMouseDown={(e) => {
                              e.preventDefault()
                              insertMention(item)
                            }}
                            onMouseEnter={() => setMentionIndex(idx)}
                            className={cn(
                              'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors',
                              active
                                ? 'bg-[hsl(var(--brand-green-bg))] font-semibold text-[hsl(var(--brand-green))]'
                                : 'text-surface-200 hover:bg-surface-850'
                            )}
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <Icon className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden />
                              <span className="truncate">{item.label}</span>
                            </span>
                            {item.subtitle && (
                              <span className="shrink-0 text-[10px] font-normal text-surface-400">{item.subtitle}</span>
                            )}
                          </button>
                        )
                      })
                    )}
                  </div>
                )}

                {mode === 'text' && pinnedMentions.length > 0 && (
                  <div id="chat-mention-pills" className="mb-1.5 flex flex-wrap items-center gap-1.5 px-2 pt-1">
                    {pinnedMentions.map((item) => (
                      <span
                        key={`${item.kind}:${item.id}`}
                        className="inline-flex items-center gap-1 rounded-md border border-[hsl(var(--brand-green)/0.4)] bg-[hsl(var(--brand-green-bg))] px-2 py-0.5 text-[11px] font-medium text-[hsl(var(--brand-green))]"
                      >
                        <span>@{item.label}</span>
                        <button
                          type="button"
                          aria-label={`Remove @${item.label}`}
                          onClick={() => setPinnedMentions(prev => prev.filter(p => !(p.kind === item.kind && p.id === item.id)))}
                          className="rounded p-0.5 hover:bg-black/10"
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <textarea ref={composer} value={input}
                  onChange={event => handleComposerInputChange(event.target.value, event.target.selectionStart ?? event.target.value.length)}
                  onClick={event => {
                    if (mode === 'text') {
                      const el = event.currentTarget
                      setMentionQuery(extractActiveAtMention(el.value, el.selectionStart ?? el.value.length))
                    }
                  }}
                  maxLength={maxLength}
                  aria-label={mode === 'text' ? 'Chat message' : 'Image prompt'}
                  placeholder={mode === 'text' ? 'Write a message… Type @ to reference a chapter or character' : 'Describe the image…'}
                  disabled={busy}
                  className="block w-full resize-none rounded-lg bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500"
                  rows={2}
                  onKeyDown={event => {
                    if (mode === 'text' && mentionQuery && filteredMentions.length > 0) {
                      if (event.key === 'ArrowDown') {
                        event.preventDefault()
                        setMentionIndex(i => (i + 1) % filteredMentions.length)
                        return
                      }
                      if (event.key === 'ArrowUp') {
                        event.preventDefault()
                        setMentionIndex(i => (i - 1 + filteredMentions.length) % filteredMentions.length)
                        return
                      }
                      if ((event.key === 'Enter' || event.key === 'Tab') && !event.nativeEvent.isComposing) {
                        event.preventDefault()
                        insertMention(filteredMentions[mentionIndex] || filteredMentions[0])
                        return
                      }
                      if (event.key === 'Escape') {
                        event.preventDefault()
                        setMentionQuery(null)
                        return
                      }
                    }
                    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                      event.preventDefault()
                      void send()
                    }
                  }}
                />
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  <div role="group" aria-label="Compose mode" className="flex gap-1">
                    {(['text', 'image'] as const).map(option => (
                      <button key={option} type="button" aria-pressed={mode === option} disabled={busy}
                        className={cn('rounded-md px-2 py-1.5 text-xs font-medium', mode === option ? 'bg-surface-800' : 'text-surface-400 hover:bg-surface-800')}
                        onClick={() => changeMode(option)}>
                        {option === 'text' ? 'Chat' : 'Create image'}
                      </button>
                    ))}
                  </div>
                  {mode === 'text' && (
                    <div ref={bookPickerRef} className="relative">
                      <button
                        id="chat-book-context-picker"
                        type="button"
                        disabled={busy}
                        aria-haspopup="dialog"
                        aria-expanded={bookPickerOpen}
                        title={attachedBookContext ? `AI can read "${attachedBookContext.book.title}"` : 'Attach a book so AI can read and critique it'}
                        onClick={() => setBookPickerOpen((open) => !open)}
                        className={cn(
                          'inline-flex max-w-[200px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50',
                          attachedBookContext
                            ? 'border-[hsl(var(--brand-green)/0.45)] bg-[hsl(var(--brand-green-bg))] text-[hsl(var(--brand-green))]'
                            : 'border-surface-700 bg-surface-950/75 text-surface-300 hover:bg-surface-800'
                        )}
                      >
                        {loadingBookContext ? (
                          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden />
                        ) : (
                          <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        )}
                        <span className="truncate">
                          {attachedBookContext ? attachedBookContext.book.title : 'Attach book'}
                        </span>
                        <ChevronDown className={cn('h-3.5 w-3.5 shrink-0 transition-transform', bookPickerOpen && 'rotate-180')} aria-hidden />
                      </button>

                      {bookPickerOpen && (
                        <div
                          role="dialog"
                          aria-label="Share a book with AI Chat"
                          className="absolute bottom-full left-0 z-40 mb-2 w-72 rounded-xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-3 shadow-xl"
                        >
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-surface-100">Book Context</span>
                            {attachedBookId && (
                              <button
                                type="button"
                                onClick={() => {
                                  setAttachedBookId(null)
                                  setFocusChapterId(null)
                                  setBookPickerOpen(false)
                                }}
                                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-surface-400 hover:bg-surface-850 hover:text-surface-100"
                              >
                                <X className="h-3 w-3" /> Detach
                              </button>
                            )}
                          </div>
                          <p className="mb-2.5 text-[11px] leading-relaxed text-surface-400">
                            Share a book&apos;s chapters, characters, and locations with AI Chat so it can give specific feedback.
                          </p>
                          {books.length === 0 ? (
                            <p className="rounded-lg border border-surface-800 bg-surface-950/60 px-2.5 py-2 text-xs text-surface-400">
                              No books in your library yet.
                            </p>
                          ) : (
                            <div className="max-h-40 space-y-1 overflow-y-auto pr-0.5">
                              {books.map((book) => {
                                const selected = attachedBookId === book.id
                                return (
                                  <button
                                    key={book.id}
                                    type="button"
                                    onClick={() => {
                                      setAttachedBookId(book.id)
                                      setFocusChapterId(null)
                                      setNotice(`AI Chat can now read "${book.title}".`)
                                      setBookPickerOpen(false)
                                    }}
                                    className={cn(
                                      'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors',
                                      selected
                                        ? 'bg-[hsl(var(--brand-green-bg))] font-semibold text-[hsl(var(--brand-green))]'
                                        : 'text-surface-200 hover:bg-surface-850'
                                    )}
                                  >
                                    <span className="truncate">{book.title}</span>
                                    {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                                  </button>
                                )
                              })}
                            </div>
                          )}

                          {attachedBookContext && attachedBookContext.chapters.length > 0 && (
                            <label className="mt-3 block border-t border-surface-800 pt-2.5 text-[11px] font-medium text-surface-400">
                              Chapter Scope
                              <select
                                id="chat-book-chapter-scope"
                                value={focusChapterId || ''}
                                onChange={(event) => {
                                  const nextId = event.target.value || null
                                  setFocusChapterId(nextId)
                                }}
                                className="mt-1 w-full rounded-lg border border-surface-700 bg-surface-950 px-2.5 py-1.5 text-xs text-surface-100 focus:outline-none focus:ring-2 focus:ring-accent-500"
                              >
                                <option value="">Whole book ({attachedBookContext.chapters.length} chapters)</option>
                                {attachedBookContext.chapters.map((ch) => (
                                  <option key={ch.id} value={ch.id}>
                                    {ch.title} ({ch.word_count || 0}w)
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                  {mode === 'image' && <select aria-label="Image shape" value={shape} disabled={busy} onChange={event => setShape(event.target.value as ImageShape)}
                    className="rounded-md border border-surface-700 bg-surface-950 px-2 py-1 text-xs">
                    <option value="square">Square</option><option value="landscape">Landscape</option><option value="portrait">Portrait</option>
                  </select>}
                  <div className="ml-auto flex items-center gap-1.5">
                    {mode === 'text' && (
                      <div ref={aiPickerRef} className="relative">
                        <button
                          id="chat-ai-model-picker"
                          type="button"
                          disabled={busy || savingAiChoice}
                          aria-haspopup="dialog"
                          aria-expanded={aiPickerOpen}
                          title={`Active AI: ${activeProviderMeta?.label || activeProvider}${activeModel ? ` (${activeModel})` : ''}`}
                          onClick={() => setAiPickerOpen((open) => !open)}
                          className="inline-flex max-w-[230px] items-center gap-1.5 rounded-lg border border-surface-700 bg-surface-950/75 px-2.5 py-1.5 text-xs font-medium text-surface-200 transition-colors hover:bg-surface-800 disabled:opacity-50"
                        >
                          <Bot className="h-3.5 w-3.5 shrink-0 text-[hsl(var(--brand-green))]" aria-hidden />
                          <span className="truncate">
                            {activeProviderMeta?.shortLabel || activeProvider}
                            {activeModel ? ` · ${activeModel}` : ''}
                          </span>
                          <ChevronDown className={cn('h-3.5 w-3.5 shrink-0 text-surface-400 transition-transform', aiPickerOpen && 'rotate-180')} aria-hidden />
                        </button>

                        {aiPickerOpen && (
                          <div
                            role="dialog"
                            aria-label="Choose AI provider and model"
                            className="absolute bottom-full right-0 z-40 mb-2 w-72 rounded-xl border border-[hsl(var(--studio-edge))] bg-[hsl(var(--studio-paper))] p-3 shadow-xl"
                          >
                            <div className="mb-2.5 flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-surface-100">Choose AI &amp; Model</span>
                              <button
                                type="button"
                                disabled={loadingAiModels}
                                onClick={() => void loadModelsForProvider(activeProvider, normalizeProviderSettingsMap(settings?.ai_settings))}
                                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-surface-400 hover:bg-surface-850 hover:text-surface-100 disabled:opacity-50"
                                title="Refresh available models"
                              >
                                <RefreshCw className={cn('h-3 w-3', loadingAiModels && 'animate-spin')} />
                                Refresh
                              </button>
                            </div>

                            <label className="block text-[11px] font-medium text-surface-400">
                              Provider
                              <select
                                id="chat-ai-provider-select"
                                value={activeProvider}
                                disabled={savingAiChoice}
                                onChange={(event) => {
                                  const nextProvider = event.target.value as AIProvider
                                  void persistAiSelection(nextProvider).then((nextMap) => {
                                    if (nextMap) void loadModelsForProvider(nextProvider, nextMap)
                                  })
                                }}
                                className="mt-1 w-full rounded-lg border border-surface-700 bg-surface-950 px-2.5 py-1.5 text-xs text-surface-100 focus:outline-none focus:ring-2 focus:ring-accent-500"
                              >
                                {AI_PROVIDER_OPTIONS.map((opt) => (
                                  <option key={opt.id} value={opt.id}>{opt.label}</option>
                                ))}
                              </select>
                            </label>

                            <div className="mt-3">
                              <p className="mb-1.5 text-[11px] font-medium text-surface-400">Model</p>
                              {loadingAiModels ? (
                                <div className="flex items-center gap-2 rounded-lg border border-surface-800 bg-surface-950/60 px-2.5 py-2 text-xs text-surface-400">
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  Loading models…
                                </div>
                              ) : aiModels.length > 0 ? (
                                <div className="max-h-44 space-y-1 overflow-y-auto pr-0.5">
                                  {aiModels.map((modelName) => {
                                    const selected = activeModel === modelName
                                    return (
                                      <button
                                        key={modelName}
                                        type="button"
                                        disabled={savingAiChoice}
                                        onClick={() => {
                                          void persistAiSelection(activeProvider, modelName).then((ok) => {
                                            if (ok) {
                                              setNotice(`Switched AI to ${activeProviderMeta?.shortLabel || activeProvider} (${modelName}).`)
                                              setAiPickerOpen(false)
                                            }
                                          })
                                        }}
                                        className={cn(
                                          'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors',
                                          selected
                                            ? 'bg-[hsl(var(--brand-green-bg))] font-semibold text-[hsl(var(--brand-green))]'
                                            : 'text-surface-200 hover:bg-surface-850'
                                        )}
                                      >
                                        <span className="truncate font-mono text-[11px]">{modelName}</span>
                                        {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                                      </button>
                                    )
                                  })}
                                </div>
                              ) : (
                                <p className="rounded-lg border border-surface-800 bg-surface-950/60 px-2.5 py-2 text-xs leading-relaxed text-surface-400">
                                  {aiPickerError || 'No models available.'}
                                </p>
                              )}
                            </div>

                            <div className="mt-2.5 border-t border-surface-800 pt-2 text-right">
                              <Link
                                to="/settings"
                                state={{ category: 'ai' }}
                                onClick={() => setAiPickerOpen(false)}
                                className="text-[11px] font-medium text-[hsl(var(--brand-green))] hover:underline"
                              >
                                Manage keys &amp; local models →
                              </Link>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                    {busy ? (
                      <button type="button" className={subtleButton} disabled={stopping || !generation.current} onClick={() => void stop()}>
                        <Square className="h-3.5 w-3.5" fill="currentColor" aria-hidden /> Stop
                      </button>
                    ) : (
                      <button type="submit" disabled={loadingHistory || !input.trim() || input.trim().length > maxLength}
                        className="inline-flex items-center gap-1 rounded-lg bg-accent-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-accent-600 disabled:opacity-50">
                        {mode === 'text' ? 'Send' : 'Generate'} <ArrowUp className="h-4 w-4" aria-hidden />
                      </button>
                    )}
                  </div>
                </div>
                {input.trim().length > maxLength && <p className="px-2 text-xs text-surface-400">Shorten this prompt to {maxLength.toLocaleString()} characters.</p>}
              </div>
            </div>
          </form>
        </section>
      </div>
    </div>
  )
}
