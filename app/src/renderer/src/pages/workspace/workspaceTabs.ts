import type { Chapter, EditorTab, WorkspaceState } from '../../types'

export interface ResolveInitialBookTabsInput {
  chapters: Chapter[]
  availableTabs: EditorTab[]
  legacyWikiIds: Set<string>
  wikiHubTab: EditorTab
  cached?: { tabs: EditorTab[]; activeTabId: string | null }
  matchingSession: WorkspaceState | null
  routeChapterId?: string
}

export interface ResolveInitialBookTabsResult {
  tabs: EditorTab[]
  activeTabId: string | null
}

/**
 * Resolve which tabs to display when entering a book workspace:
 * - Preserves cached or persisted session tabs (including an explicit empty tab strip).
 * - Always honors an explicit route tab (e.g. `/book/:bookId/chapter/:chapterId`).
 * - When opening a book with chapters for the first time (no cached or saved session),
 *   opens the first chapter automatically so writers land directly in prose.
 */
export function resolveInitialBookTabs({
  chapters,
  availableTabs,
  legacyWikiIds,
  wikiHubTab,
  cached,
  matchingSession,
  routeChapterId,
}: ResolveInitialBookTabsInput): ResolveInitialBookTabsResult {
  let savedIds: string[] = []
  if (matchingSession && !cached) {
    try {
      const value: unknown = JSON.parse(matchingSession.open_tabs)
      if (Array.isArray(value)) {
        savedIds = value.filter((id): id is string => typeof id === 'string')
      }
    } catch {
      // Ignore malformed session tab payloads cleanly
    }
  }

  const byId = new Map(availableTabs.map((tab) => [tab.id, tab]))
  const seenRestored = new Set<string>()
  const restoredTabs = (cached?.tabs.map((tab) => tab.id) ?? savedIds).flatMap((rawId) => {
    const id = legacyWikiIds.has(rawId) ? wikiHubTab.id : rawId
    if (seenRestored.has(id)) return []
    const tab = byId.get(id)
    if (!tab) return []
    seenRestored.add(id)
    return [{ ...tab, isDirty: cached?.tabs.find((source) => source.id === rawId)?.isDirty ?? false }]
  })

  const rawSavedActiveId = cached ? cached.activeTabId : matchingSession?.current_chapter_id
  const savedActiveId = rawSavedActiveId && legacyWikiIds.has(rawSavedActiveId) ? wikiHubTab.id : rawSavedActiveId
  const routeTab = routeChapterId ? byId.get(routeChapterId) : undefined

  if (routeTab && !restoredTabs.some((tab) => tab.id === routeTab.id)) {
    restoredTabs.push({ ...routeTab, isDirty: false })
  }

  // First-time open of a book that already has chapters (e.g. Sample World or freshly imported manuscript)
  if (restoredTabs.length === 0 && !cached && !matchingSession && chapters.length > 0) {
    const firstChapterTab = byId.get(chapters[0].id)
    if (firstChapterTab) {
      restoredTabs.push({ ...firstChapterTab, isDirty: false })
    }
  }

  const activeTabId =
    routeTab?.id ??
    restoredTabs.find((tab) => tab.id === savedActiveId)?.id ??
    restoredTabs.at(-1)?.id ??
    null

  return { tabs: restoredTabs, activeTabId }
}
