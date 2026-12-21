import type { Dialect as HarperDialectEnum, Linter } from 'harper.js'
import type { HarperDialect } from '../stores/grammarStore'

export interface HarperSuggestion {
  kind: 'replace' | 'remove' | 'insert_after'
  replacement: string
  label: string
}

export interface HarperIssue {
  id: string
  from: number
  to: number
  message: string
  lintKind: string
  lintKindPretty: string
  problemText: string
  suggestions: HarperSuggestion[]
}

export interface LintBlockInput {
  text: string
  from: number
}

let activeLinter: Linter | null = null
let activeDialect: HarperDialect | null = null
let syncedWordsSignature = ''
let setupPromise: Promise<Linter> | null = null

function resolveDialect(
  dialectEnum: typeof HarperDialectEnum,
  dialect: HarperDialect
): HarperDialectEnum {
  switch (dialect) {
    case 'British':
      return dialectEnum.British
    case 'Canadian':
      return dialectEnum.Canadian
    case 'Australian':
      return dialectEnum.Australian
    default:
      return dialectEnum.American
  }
}

interface CachedBlockLint {
  start: number
  end: number
  message: string
  lintKind: string
  lintKindPretty: string
  problemText: string
  suggestions: HarperSuggestion[]
}

const MAX_BLOCK_CACHE_ENTRIES = 400
const blockLintCache = new Map<string, CachedBlockLint[]>()
let blockLintCacheKey = ''
let setupGeneration = 0

function ensureBlockCacheKey(dialect: HarperDialect, wordsSig: string): void {
  const key = `${dialect}\u0001${wordsSig}`
  if (key !== blockLintCacheKey) {
    blockLintCache.clear()
    blockLintCacheKey = key
  }
}

async function getLinter(dialect: HarperDialect, customWords: string[]): Promise<Linter> {
  const uniqueWords = [...new Set(customWords.map((w) => w.trim()).filter(Boolean))].sort()
  const nextSignature = uniqueWords.join('\u0000')
  ensureBlockCacheKey(dialect, nextSignature)

  if (activeLinter && activeDialect === dialect) {
    if (nextSignature !== syncedWordsSignature) {
      await activeLinter.clearWords().catch(() => {})
      if (uniqueWords.length > 0) {
        await activeLinter.importWords(uniqueWords)
      }
      syncedWordsSignature = nextSignature
    }
    return activeLinter
  }

  if (setupPromise) {
    await setupPromise.catch(() => {})
    if (activeLinter && activeDialect === dialect) {
      return getLinter(dialect, uniqueWords)
    }
  }

  if (activeLinter) {
    const previous = activeLinter
    activeLinter = null
    await previous.dispose().catch(() => {})
  }

  const myGeneration = ++setupGeneration
  setupPromise = (async () => {
    const [{ Dialect, LocalLinter, WorkerLinter }, { binaryInlined }] = await Promise.all([
      import('harper.js'),
      import('harper.js/binaryInlined'),
    ])
    const resolvedDialect = resolveDialect(Dialect, dialect)

    let linter: Linter
    try {
      linter = new WorkerLinter({
        binary: binaryInlined,
        dialect: resolvedDialect,
      })
      await linter.setup()
    } catch {
      linter = new LocalLinter({
        binary: binaryInlined,
        dialect: resolvedDialect,
      })
      await linter.setup()
    }

    if (uniqueWords.length > 0) {
      await linter.importWords(uniqueWords)
    }
    if (myGeneration !== setupGeneration) {
      await linter.dispose().catch(() => {})
      return activeLinter ?? linter
    }
    activeLinter = linter
    activeDialect = dialect
    syncedWordsSignature = nextSignature
    return linter
  })()

  try {
    return await setupPromise
  } finally {
    setupPromise = null
  }
}

export async function lintDocumentBlocks(
  blocks: LintBlockInput[],
  options: {
    dialect: HarperDialect
    customWords: string[]
    ignoredRules: string[]
  }
): Promise<HarperIssue[]> {
  const nonEmptyBlocks = blocks.filter((b) => b.text.trim().length > 0)
  if (nonEmptyBlocks.length === 0) return []

  const linter = await getLinter(options.dialect, options.customWords)
  const ignoredSet = new Set(options.ignoredRules.map((r) => r.trim().toLowerCase()))
  const issues: HarperIssue[] = []
  let index = 0

  for (const block of nonEmptyBlocks) {
    let cachedLints = blockLintCache.get(block.text)
    if (!cachedLints) {
      const lints = await linter.lint(block.text)
      cachedLints = []
      for (const lint of lints) {
        try {
          const lintKind = lint.lint_kind()
          const lintKindPretty = lint.lint_kind_pretty() || lintKind
          const span = lint.span()
          const suggestions: HarperSuggestion[] = []
          for (const suggestion of lint.suggestions()) {
            try {
              const rawKind = suggestion.kind()
              const replacement = suggestion.get_replacement_text()
              if (rawKind === 1) {
                suggestions.push({ kind: 'remove', replacement: '', label: 'Remove' })
              } else if (rawKind === 2) {
                suggestions.push({
                  kind: 'insert_after',
                  replacement,
                  label: replacement.trim() ? `Insert "${replacement}"` : 'Insert space',
                })
              } else {
                suggestions.push({
                  kind: 'replace',
                  replacement,
                  label: replacement || '(replace)',
                })
              }
            } finally {
              if (typeof suggestion.free === 'function') suggestion.free()
            }
          }

          cachedLints.push({
            start: span.start,
            end: span.end,
            message: lint.message(),
            lintKind,
            lintKindPretty,
            problemText: lint.get_problem_text(),
            suggestions,
          })
        } finally {
          if (typeof lint.free === 'function') lint.free()
        }
      }
      if (blockLintCache.size >= MAX_BLOCK_CACHE_ENTRIES) {
        const oldestKey = blockLintCache.keys().next().value
        if (oldestKey !== undefined) blockLintCache.delete(oldestKey)
      }
      blockLintCache.set(block.text, cachedLints)
    }

    for (const entry of cachedLints) {
      if (
        ignoredSet.has(entry.lintKind.toLowerCase()) ||
        ignoredSet.has(entry.lintKindPretty.toLowerCase())
      ) {
        continue
      }
      const from = block.from + entry.start
      const to = block.from + entry.end
      if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) continue
      issues.push({
        id: `harper-${index++}-${from}-${to}`,
        from,
        to,
        message: entry.message,
        lintKind: entry.lintKind,
        lintKindPretty: entry.lintKindPretty,
        problemText: entry.problemText,
        suggestions: entry.suggestions,
      })
    }
  }

  return issues.sort((a, b) => a.from - b.from || a.to - b.to)
}
