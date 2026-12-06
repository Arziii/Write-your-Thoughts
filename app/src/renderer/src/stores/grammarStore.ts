import { create } from 'zustand'

export type HarperDialect = 'American' | 'British' | 'Canadian' | 'Australian'

const STORAGE_ENABLED_KEY = 'wyt_grammar_enabled'
const STORAGE_DIALECT_KEY = 'wyt_grammar_dialect'
const STORAGE_IGNORED_RULES_KEY = 'wyt_grammar_ignored_rules'
const STORAGE_CUSTOM_WORDS_KEY = 'wyt_grammar_custom_words'

const VALID_DIALECTS: ReadonlySet<string> = new Set([
  'American',
  'British',
  'Canadian',
  'Australian',
])

export interface GrammarPreferencesSnapshot {
  enabled: boolean
  dialect: HarperDialect
  ignoredRules: string[]
  customWordsByBook: Record<string, string[]>
}

export function parseGrammarPreferences(
  rawEnabled: string | null,
  rawDialect: string | null,
  rawIgnored: string | null,
  rawCustomWords: string | null
): GrammarPreferencesSnapshot {
  const enabled = rawEnabled === null ? true : rawEnabled === 'true'
  const dialect: HarperDialect =
    rawDialect && VALID_DIALECTS.has(rawDialect) ? (rawDialect as HarperDialect) : 'American'

  let ignoredRules: string[] = []
  try {
    const parsed = rawIgnored ? JSON.parse(rawIgnored) : []
    if (Array.isArray(parsed)) {
      ignoredRules = parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    }
  } catch {
    ignoredRules = []
  }

  let customWordsByBook: Record<string, string[]> = {}
  try {
    const parsed = rawCustomWords ? JSON.parse(rawCustomWords) : {}
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      for (const [bookId, words] of Object.entries(parsed)) {
        if (Array.isArray(words)) {
          customWordsByBook[bookId] = words.filter(
            (w): w is string => typeof w === 'string' && w.trim().length > 0
          )
        }
      }
    }
  } catch {
    customWordsByBook = {}
  }

  return { enabled, dialect, ignoredRules, customWordsByBook }
}

function readStoredGrammarPreferences(): GrammarPreferencesSnapshot {
  try {
    return parseGrammarPreferences(
      localStorage.getItem(STORAGE_ENABLED_KEY),
      localStorage.getItem(STORAGE_DIALECT_KEY),
      localStorage.getItem(STORAGE_IGNORED_RULES_KEY),
      localStorage.getItem(STORAGE_CUSTOM_WORDS_KEY)
    )
  } catch {
    return parseGrammarPreferences(null, null, null, null)
  }
}

function persistValue(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Ignore storage restrictions in headless/test environments.
  }
}

export function extractDictionaryTokens(rawName?: string | null): string[] {
  if (!rawName) return []
  return rawName
    .split(/[\s/()[\]{},;:"“”‘’]+/)
    .map((token) => token.replace(/^[^a-zA-Z0-9'-]+|[^a-zA-Z0-9'-]+$/g, ''))
    .filter((token) => token.length >= 2 && /[a-zA-Z]/.test(token))
}

export function collectBookLoreWords(input: {
  characters?: Array<{ name?: string; nickname?: string }>
  locations?: Array<{ name?: string }>
  organizations?: Array<{ title?: string }>
  worldRules?: Array<{ title?: string }>
  codex?: Array<{ title?: string }>
  wiki?: Array<{ title?: string }>
}): string[] {
  const words = new Set<string>()
  const addTokens = (text?: string | null) => {
    for (const token of extractDictionaryTokens(text)) {
      words.add(token)
    }
  }

  for (const item of input.characters ?? []) {
    addTokens(item.name)
    addTokens(item.nickname)
  }
  for (const item of input.locations ?? []) {
    addTokens(item.name)
  }
  for (const item of input.organizations ?? []) {
    addTokens(item.title)
  }
  for (const item of input.worldRules ?? []) {
    addTokens(item.title)
  }
  for (const item of input.codex ?? []) {
    addTokens(item.title)
  }
  for (const item of input.wiki ?? []) {
    addTokens(item.title)
  }

  return [...words].sort((a, b) => a.localeCompare(b))
}

interface GrammarStoreState extends GrammarPreferencesSnapshot {
  setEnabled: (enabled: boolean) => void
  setDialect: (dialect: HarperDialect) => void
  addCustomWord: (bookId: string, word: string) => void
  removeCustomWord: (bookId: string, word: string) => void
  ignoreRule: (rule: string) => void
  clearIgnoredRules: () => void
}

const initial = readStoredGrammarPreferences()

export const useGrammarStore = create<GrammarStoreState>((set, get) => ({
  ...initial,
  setEnabled: (enabled) => {
    persistValue(STORAGE_ENABLED_KEY, String(enabled))
    set({ enabled })
  },
  setDialect: (dialect) => {
    persistValue(STORAGE_DIALECT_KEY, dialect)
    set({ dialect })
  },
  addCustomWord: (bookId, word) => {
    const cleaned = extractDictionaryTokens(word)[0] || word.trim()
    if (!bookId || !cleaned) return
    const prev = get().customWordsByBook
    const existing = prev[bookId] ?? []
    if (existing.some((w) => w.toLowerCase() === cleaned.toLowerCase())) return
    const next = {
      ...prev,
      [bookId]: [...existing, cleaned].sort((a, b) => a.localeCompare(b)),
    }
    persistValue(STORAGE_CUSTOM_WORDS_KEY, JSON.stringify(next))
    set({ customWordsByBook: next })
  },
  removeCustomWord: (bookId, word) => {
    const prev = get().customWordsByBook
    const existing = prev[bookId]
    if (!existing) return
    const next = {
      ...prev,
      [bookId]: existing.filter((w) => w.toLowerCase() !== word.toLowerCase()),
    }
    persistValue(STORAGE_CUSTOM_WORDS_KEY, JSON.stringify(next))
    set({ customWordsByBook: next })
  },
  ignoreRule: (rule) => {
    const trimmed = rule.trim()
    if (!trimmed) return
    const prev = get().ignoredRules
    if (prev.includes(trimmed)) return
    const next = [...prev, trimmed]
    persistValue(STORAGE_IGNORED_RULES_KEY, JSON.stringify(next))
    set({ ignoredRules: next })
  },
  clearIgnoredRules: () => {
    persistValue(STORAGE_IGNORED_RULES_KEY, JSON.stringify([]))
    set({ ignoredRules: [] })
  },
}))
