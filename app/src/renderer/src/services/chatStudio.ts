import type { Book, Chapter, Character, Location, Settings } from '../types'
import { ProviderFactory } from './ai/ProviderFactory'
import { isLocalAIProvider, resolveAISettings } from './ai/configuration'

export interface ChatBookContext {
  book: Pick<Book, 'id' | 'title' | 'genre' | 'description'>
  chapters: Array<Pick<Chapter, 'id' | 'title' | 'content' | 'word_count' | 'chapter_order'>>
  characters?: Array<Pick<Character, 'id' | 'name' | 'nickname' | 'age' | 'personality' | 'goals' | 'appearance' | 'relationships' | 'notes'>>
  locations?: Array<Pick<Location, 'id' | 'name' | 'description'>>
  focusChapterId?: string | null
}

export interface ChatMentionItem {
  kind: 'chapter' | 'character' | 'location' | 'book'
  id: string
  label: string
  subtitle?: string
}

function normalizeMentionSearch(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '')
}

export function extractActiveAtMention(
  text: string,
  cursorPos: number
): { start: number; end: number; query: string } | null {
  const safeCursor = Math.max(0, Math.min(cursorPos, text.length))
  const before = text.slice(0, safeCursor)
  const match = before.match(/(?:^|\s)@([^\n@]*)$/)
  if (!match) return null
  const query = match[1]
  // Stop suggesting if the user already typed more than 40 chars or 5 words after @
  if (query.length > 40 || query.split(/\s+/).length > 5) return null
  const start = safeCursor - query.length - 1
  return { start, end: safeCursor, query }
}

export function filterChatMentionCandidates(
  candidates: ChatMentionItem[],
  query: string
): ChatMentionItem[] {
  const trimmed = query.trim().toLowerCase()
  if (!trimmed) return candidates.slice(0, 10)
  const compactQuery = normalizeMentionSearch(trimmed)
  const scored: Array<{ item: ChatMentionItem; score: number }> = []
  for (const item of candidates) {
    const labelLower = item.label.toLowerCase()
    const compactLabel = normalizeMentionSearch(item.label)
    const kindLower = item.kind.toLowerCase()
    let score = 0
    if (labelLower.startsWith(trimmed) || (compactQuery && compactLabel.startsWith(compactQuery))) {
      score = 3
    } else if (labelLower.includes(trimmed) || (compactQuery && compactLabel.includes(compactQuery))) {
      score = 2
    } else if (kindLower.startsWith(trimmed) || (item.subtitle && item.subtitle.toLowerCase().includes(trimmed))) {
      score = 1
    }
    if (score > 0) scored.push({ item, score })
  }
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 10)
    .map(entry => entry.item)
}

export function buildMentionContextText(
  mentions: ChatMentionItem[],
  bookContext: ChatBookContext | null | undefined,
  maxChars: number
): { text: string; truncated: boolean } {
  if (!mentions.length || !bookContext) return { text: '', truncated: false }
  const blocks: string[] = []
  let truncated = false

  const seen = new Set<string>()
  const uniqueMentions = mentions.filter(m => {
    const key = `${m.kind}:${m.id}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })

  // First add concise metadata for characters, locations, and books
  const chapterMentions: ChatMentionItem[] = []
  for (const m of uniqueMentions) {
    if (m.kind === 'chapter') {
      chapterMentions.push(m)
    } else if (m.kind === 'character') {
      const ch = (bookContext.characters || []).find(c => c.id === m.id)
      if (ch) {
        const details = [
          ch.nickname ? `Nickname: ${ch.nickname}` : '',
          ch.age ? `Age: ${ch.age}` : '',
          ch.appearance ? `Appearance: ${ch.appearance.slice(0, 200)}` : '',
          ch.personality ? `Personality: ${ch.personality.slice(0, 250)}` : '',
          ch.goals ? `Goals: ${ch.goals.slice(0, 200)}` : '',
          ch.relationships ? `Relationships: ${ch.relationships.slice(0, 200)}` : '',
          ch.notes ? `Notes: ${ch.notes.slice(0, 350)}` : '',
        ].filter(Boolean)
        blocks.push(`[CHARACTER: ${ch.name}]\n${details.length ? details.join('\n') : '(No additional profile details yet.)'}`)
      }
    } else if (m.kind === 'location') {
      const loc = (bookContext.locations || []).find(l => l.id === m.id)
      if (loc) {
        blocks.push(`[LOCATION: ${loc.name}]\n${loc.description?.trim().slice(0, 400) || '(No description yet.)'}`)
      }
    } else if (m.kind === 'book' && bookContext.book.id === m.id) {
      const meta = [
        `Title: ${bookContext.book.title}`,
        bookContext.book.genre ? `Genre: ${bookContext.book.genre}` : '',
        bookContext.book.description ? `Synopsis: ${bookContext.book.description.slice(0, 400)}` : '',
      ].filter(Boolean)
      blocks.push(`[BOOK: ${bookContext.book.title}]\n${meta.join('\n')}`)
    }
  }

  const header = 'REFERENCED STORY ITEMS (EXACT CONTEXT FROM @-MENTIONS):'
  const prefixLen = header.length + 2 + blocks.join('\n\n').length
  const remainingForChapters = Math.max(0, maxChars - prefixLen - 40)

  if (chapterMentions.length > 0 && remainingForChapters > 120) {
    const perChapterBudget = Math.max(300, Math.floor(remainingForChapters / chapterMentions.length) - 48)
    let used = 0
    for (const m of chapterMentions) {
      const ch = (bookContext.chapters || []).find(c => c.id === m.id)
      if (!ch) continue
      const heading = `[CHAPTER: ${ch.title || 'Untitled Chapter'} (${ch.word_count || 0} words)]`
      const plain = stripHtmlToPlainText(ch.content || '')
      if (!plain) {
        blocks.push(`${heading}\n[Empty chapter]`)
        continue
      }
      const allowed = Math.min(perChapterBudget, Math.max(0, remainingForChapters - used - heading.length - 20))
      if (allowed < 80) {
        truncated = true
        break
      }
      if (plain.length > allowed) {
        truncated = true
        blocks.push(`${heading}\n${plain.slice(0, allowed).trimEnd()}… [truncated]`)
        used += heading.length + allowed + 20
      } else {
        blocks.push(`${heading}\n${plain}`)
        used += heading.length + plain.length + 4
      }
    }
  }

  if (blocks.length === 0) return { text: '', truncated: false }
  let combined = `${header}\n\n${blocks.join('\n\n')}`
  if (combined.length > maxChars) {
    truncated = true
    combined = combined.slice(0, Math.max(0, maxChars - 16)).trimEnd() + '\n… [truncated]'
  }
  return { text: combined, truncated }
}

function stripHtmlToPlainText(html: string): string {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function buildBookContextText(
  bookContext: ChatBookContext,
  maxChars: number
): { text: string; truncated: boolean } {
  const sections: string[] = []
  let truncated = false

  const headerLines = [`BOOK: ${bookContext.book.title}`]
  if (bookContext.book.genre?.trim()) headerLines.push(`Genre: ${bookContext.book.genre.trim()}`)
  if (bookContext.book.description?.trim()) {
    headerLines.push(`Synopsis: ${bookContext.book.description.trim().slice(0, 400)}`)
  }
  sections.push(headerLines.join('\n'))

  const characters = (bookContext.characters || []).slice(0, 12)
  if (characters.length > 0) {
    const charLines = characters.map((c) => {
      const details = [c.nickname ? `aka ${c.nickname}` : '', c.personality, c.goals]
        .filter((part) => part && part.trim())
        .join('; ')
        .slice(0, 140)
      return details ? `- ${c.name}: ${details}` : `- ${c.name}`
    })
    sections.push(`CHARACTERS:\n${charLines.join('\n')}`)
  }

  const locations = (bookContext.locations || []).slice(0, 10)
  if (locations.length > 0) {
    const locLines = locations.map((l) => {
      const desc = l.description?.trim().slice(0, 120)
      return desc ? `- ${l.name}: ${desc}` : `- ${l.name}`
    })
    sections.push(`LOCATIONS:\n${locLines.join('\n')}`)
  }

  const orderedChapters = [...(bookContext.chapters || [])].sort(
    (a, b) => (a.chapter_order ?? 0) - (b.chapter_order ?? 0)
  )
  const targetChapters = bookContext.focusChapterId
    ? orderedChapters.filter((ch) => ch.id === bookContext.focusChapterId)
    : orderedChapters

  const prefixText = sections.join('\n\n')
  const remainingForChapters = Math.max(0, maxChars - prefixText.length - 64)

  if (targetChapters.length > 0 && remainingForChapters > 120) {
    const perChapterBudget = Math.max(
      200,
      Math.floor(remainingForChapters / targetChapters.length) - 48
    )
    const chapterBlocks: string[] = []
    let used = 0
    for (const ch of targetChapters) {
      const plain = stripHtmlToPlainText(ch.content || '')
      const heading = `### ${ch.title || 'Untitled Chapter'} (${ch.word_count || 0} words)`
      if (!plain) {
        chapterBlocks.push(`${heading}\n[Empty chapter]`)
        continue
      }
      const allowed = Math.min(perChapterBudget, Math.max(0, remainingForChapters - used - heading.length - 20))
      if (allowed < 60) {
        truncated = true
        break
      }
      if (plain.length > allowed) {
        truncated = true
        chapterBlocks.push(`${heading}\n${plain.slice(0, allowed).trimEnd()}… [truncated]`)
        used += heading.length + allowed + 20
      } else {
        chapterBlocks.push(`${heading}\n${plain}`)
        used += heading.length + plain.length + 4
      }
    }
    if (chapterBlocks.length > 0) {
      sections.push(`MANUSCRIPT CONTENT:\n${chapterBlocks.join('\n\n')}`)
    }
  } else if (orderedChapters.length === 0) {
    sections.push('MANUSCRIPT CONTENT:\n[This book has no chapters yet.]')
  }

  let combined = sections.join('\n\n')
  if (combined.length > maxChars) {
    truncated = true
    combined = combined.slice(0, Math.max(0, maxChars - 16)).trimEnd() + '\n… [truncated]'
  }
  return { text: combined, truncated }
}

export interface StudioThread {
  id: string
  userId: string
  title: string
  updatedAt: number
}

export interface StudioMessage {
  id: string
  threadId: string
  role: 'user' | 'assistant'
  kind: 'text' | 'image'
  content: string
  createdAt: number
  image?: string
}

let database: Promise<IDBDatabase> | undefined

function openHistory() {
  if (!database) {
    database = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('wyt-chat-studio', 1)
      request.onupgradeneeded = () => {
        const db = request.result
        db.createObjectStore('threads', { keyPath: 'id' }).createIndex('userId', 'userId')
        db.createObjectStore('messages', { keyPath: 'id' }).createIndex('threadId', 'threadId')
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
      request.onblocked = () => reject(new Error('Close other app windows and reopen the chat.'))
    }).catch(error => {
      database = undefined
      throw error
    })
  }
  return database
}

async function readHistory<T>(store: string, index: string, key: string): Promise<T[]> {
  const db = await openHistory()
  return new Promise((resolve, reject) => {
    const request = db.transaction(store).objectStore(store).index(index).getAll(key)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function getStudioThreads(userId: string) {
  const threads = await readHistory<StudioThread>('threads', 'userId', userId)
  return threads.sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function getStudioMessages(threadId: string) {
  const messages = await readHistory<StudioMessage>('messages', 'threadId', threadId)
  return messages.sort((a, b) => a.createdAt - b.createdAt || b.role.localeCompare(a.role))
}

export async function saveStudioMessages(thread: StudioThread, ...messages: StudioMessage[]) {
  const db = await openHistory()
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(['threads', 'messages'], 'readwrite')
    const threads = transaction.objectStore('threads')
    const existing = threads.get(thread.id)
    existing.onsuccess = () => {
      if (!existing.result || existing.result.updatedAt <= thread.updatedAt) threads.put(thread)
    }
    const store = transaction.objectStore('messages')
    for (const message of messages) store.put(message)
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error ?? new Error('Could not save this chat.'))
  })
}

export async function replyInStudio(
  settings: Settings,
  messages: StudioMessage[],
  signal?: AbortSignal,
  bookContext?: ChatBookContext | null,
  mentions?: ChatMentionItem[]
) {
  const provider = settings.ai_provider || 'openai'
  const options = resolveAISettings(provider, settings.ai_api_key, settings.ai_settings)
  const local = isLocalAIProvider(provider, options.baseUrl)

  let systemPrompt =
    'You are the general chat assistant in Write Your Thoughts. Help with questions, creative writing, and planning. You receive only the messages written in this chat. Acknowledge missing information and make clear when a story detail is a suggestion. The app has a separate Create image mode; do not claim to have generated an image in a text reply.'

  let budget = local ? 8000 : 30_000
  const activeMentions = (mentions || []).filter(Boolean)
  if (bookContext) {
    const contextMaxChars = local ? 5800 : 20_000
    let contextBlock = ''
    let truncated = false

    if (activeMentions.length > 0) {
      const mentionBudget = Math.floor(contextMaxChars * 0.85)
      const builtMentions = buildMentionContextText(activeMentions, bookContext, mentionBudget)
      truncated = builtMentions.truncated
      const bookHeader = `ACTIVE BOOK: ${bookContext.book.title}${bookContext.book.genre ? ` (${bookContext.book.genre})` : ''}`
      contextBlock = builtMentions.text ? `${bookHeader}\n\n${builtMentions.text}` : bookHeader
    } else {
      const builtBook = buildBookContextText(bookContext, contextMaxChars)
      contextBlock = builtBook.text
      truncated = builtBook.truncated
    }

    const truncationNote = truncated
      ? ' Some long passages were shortened to fit the model context limit; mention if you need a specific chapter focused.'
      : ''
    systemPrompt =
      'You are the collaborative writing assistant in Write Your Thoughts. The author has explicitly shared their story context below so you can read, critique, brainstorm, and collaborate on it. Base your feedback directly on the attached manuscript and Story Bible—do not invent scenes that are not present, and clearly distinguish observations from suggestions.' +
      truncationNote +
      ' The app has a separate Create image mode; do not claim to have generated an image in a text reply.\n\n' +
      contextBlock
    budget = local ? Math.max(1500, 9400 - systemPrompt.length) : 16_000
  }

  const recent = messages.filter(message => message.kind === 'text').slice(-20)
  let start = recent.length
  while (start > 0 && recent[start - 1].content.length <= budget) {
    budget -= recent[--start].content.length
  }
  const context = recent.slice(start)
  if (context[0]?.role === 'assistant') context.shift()
  const ai = ProviderFactory.create(provider, options)
  const result = await ai.generateText(
    systemPrompt,
    context.map(({ role, content }) => ({ role, content })),
    signal,
  )
  if (!result.content?.trim()) throw new Error('The AI returned an empty reply.')
  return result.content.trim()
}
