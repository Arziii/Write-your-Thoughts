export interface SmartTypographyMatch {
  replaceCharsBefore: number
  replacement: string
}

const OPENING_CONTEXT_RE = /[\s(\[{—–-]$/

/**
 * Resolves single-character drafting inputs into typographic replacements
 * (em-dashes, ellipses, and curly quotes) while preserving Markdown `---` rules.
 */
export function resolveSmartTypographyInput(
  textBefore: string,
  inserted: string
): SmartTypographyMatch | null {
  if (inserted.length !== 1) return null

  if (inserted === '-') {
    // Preserve line-start `--` so typing a third `-` still triggers Markdown horizontal rule.
    if (textBefore.endsWith('-') && textBefore !== '-' && !textBefore.endsWith('—')) {
      return { replaceCharsBefore: 1, replacement: '—' }
    }
    return null
  }

  if (inserted === '.') {
    if (textBefore.endsWith('..') && !textBefore.endsWith('...')) {
      return { replaceCharsBefore: 2, replacement: '…' }
    }
    return null
  }

  if (inserted === '"') {
    const isOpening = textBefore === '' || OPENING_CONTEXT_RE.test(textBefore)
    return { replaceCharsBefore: 0, replacement: isOpening ? '“' : '”' }
  }

  if (inserted === "'") {
    const isOpening = textBefore === '' || OPENING_CONTEXT_RE.test(textBefore)
    return { replaceCharsBefore: 0, replacement: isOpening ? '‘' : '’' }
  }

  return null
}
