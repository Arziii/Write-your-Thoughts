export const MAX_SEARCH_LENGTH = 200

export type SearchResultType = 'chapter' | 'character' | 'location' | 'note' | 'timeline'
  | 'codex' | 'wiki' | 'organization' | 'world_rule'

export interface SearchRequest {
  bookId: string
  query: string
}

export interface SearchResult {
  id: string
  type: SearchResultType
  title: string
  matchCount: number
  hasPassage: boolean
  snippet: {
    before: string
    match: string
    after: string
  }
}

export type SearchTarget =
  | { type: 'chapter'; chapterId: string; query: string }
  | { type: 'timeline'; eventId: string }

function escapeRegexLiteral(text: string): string {
  return text.replace(/[$.*+?^{}()|[\]\\]/g, '\\$&')
}

export function createSearchPattern(query: string): RegExp {
  const words = query.trim().split(/\s+/)
  const escapedWords = words.map(escapeRegexLiteral)
  return new RegExp(escapedWords.join('[^\\S\\r\\n]+'), 'giu')
}

/**
 * Builds a safe regex pattern source for `@sereneinserenade/tiptap-search-and-replace`
 * (which compiles it with `'gu'` / `'gui'` flags).
 */
export function buildEditorFindPattern(
  query: string,
  options?: { wholeWord?: boolean; multiSpace?: boolean }
): string {
  if (!query) return ''
  const body = options?.multiSpace
    ? query
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map(escapeRegexLiteral)
        .join('[^\\S\\r\\n]+')
    : escapeRegexLiteral(query)

  if (!body) return ''
  if (options?.wholeWord) {
    return `(?<![\\p{L}\\p{N}_])(?:${body})(?![\\p{L}\\p{N}_])`
  }
  return body
}
