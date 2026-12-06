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

async function getLinter(dialect: HarperDialect, customWords: string[]): Promise<Linter> {
  const uniqueWords = [...new Set(customWords.map((w) => w.trim()).filter(Boolean))].sort()
  const nextSignature = uniqueWords.join('\u0000')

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
    const existing = await setupPromise
    if (activeDialect === dialect) {
      return getLinter(dialect, uniqueWords)
    }
    await existing.dispose().catch(() => {})
    activeLinter = null
    setupPromise = null
  }

  if (activeLinter) {
    await activeLinter.dispose().catch(() => {})
    activeLinter = null
  }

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
    const lints = await linter.lint(block.text)
    for (const lint of lints) {
      try {
        const lintKind = lint.lint_kind()
        const lintKindPretty = lint.lint_kind_pretty() || lintKind
        if (
          ignoredSet.has(lintKind.toLowerCase()) ||
          ignoredSet.has(lintKindPretty.toLowerCase())
        ) {
          continue
        }

        const span = lint.span()
        const from = block.from + span.start
        const to = block.from + span.end
        if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) continue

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

        const problemText = lint.get_problem_text()
        const message = lint.message()
        issues.push({
          id: `harper-${index++}-${from}-${to}`,
          from,
          to,
          message,
          lintKind,
          lintKindPretty,
          problemText,
          suggestions,
        })
      } finally {
        if (typeof lint.free === 'function') lint.free()
      }
    }
  }

  return issues.sort((a, b) => a.from - b.from || a.to - b.to)
}
