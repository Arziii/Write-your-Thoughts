import type {
  Chapter,
  Character,
  Codex,
  Location,
  Note,
  Organization,
  Wiki,
  WorldRule,
} from '../../types'
import { referencePages } from '../../../../shared/referencePages'
import type { OrganizationMember, ReferenceDetails, ReferenceLinkKind } from '../../../../shared/referencePages'

export type WikiCategoryKind =
  | 'wiki'
  | 'character'
  | 'location'
  | 'organization'
  | 'world_rule'
  | 'codex'

export type WikiCategoryFilter = 'all' | WikiCategoryKind
export type WikiSortOrder = 'updated' | 'alpha'

export interface WikiFact {
  label: string
  value: string
}

export interface WikiResolvedLink {
  id: string
  type: ReferenceLinkKind
  role: string
  title: string
}

export interface WikiCardEntry {
  id: string
  kind: WikiCategoryKind
  kindLabel: string
  title: string
  subtitle: string
  excerpt: string
  thumbnail?: string
  tags: string[]
  facts: WikiFact[]
  members: OrganizationMember[]
  extraEntries: Array<{ id: string; title: string; details: string }>
  links: WikiResolvedLink[]
  bodyHtml: string
  sections: Array<{ label: string; text: string }>
  updatedAt: string
}

export const WIKI_CATEGORY_ORDER: ReadonlyArray<{ id: WikiCategoryFilter; label: string }> = [
  { id: 'all', label: 'All Lore' },
  { id: 'wiki', label: 'Wiki Articles' },
  { id: 'character', label: 'Characters' },
  { id: 'location', label: 'Locations' },
  { id: 'organization', label: 'Organizations' },
  { id: 'world_rule', label: 'World Rules' },
  { id: 'codex', label: 'Codex' },
]

export const WIKI_KIND_LABELS: Record<WikiCategoryKind, string> = {
  wiki: 'Wiki Article',
  character: 'Character',
  location: 'Location',
  organization: 'Organization',
  world_rule: 'World Rule',
  codex: 'Codex',
}

export function isWikiCategoryKind(value: string): value is WikiCategoryKind {
  return (
    value === 'wiki' ||
    value === 'character' ||
    value === 'location' ||
    value === 'organization' ||
    value === 'world_rule' ||
    value === 'codex'
  )
}

export function stripHtmlToText(input: string): string {
  if (!input) return ''
  return input
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|blockquote)>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

function truncateExcerpt(text: string, maxLen = 170): string {
  const cleaned = text.trim()
  if (!cleaned) return ''
  if (cleaned.length <= maxLen) return cleaned
  return `${cleaned.slice(0, maxLen).replace(/\s+\S*$/, '').trim()}…`
}

function parseTagList(raw?: string): string[] {
  if (!raw) return []
  return [...new Set(raw.split(',').map((t) => t.trim()).filter(Boolean))]
}

export interface BuildStoryWikiInput {
  bookId: string
  wiki: Wiki[]
  characters: Character[]
  locations: Location[]
  organizations: Organization[]
  worldRules: WorldRule[]
  codex: Codex[]
  chapters: Chapter[]
  notes: Note[]
  referenceDetailsByKey: Record<string, ReferenceDetails>
}

export function buildStoryWikiEntries(input: BuildStoryWikiInput): WikiCardEntry[] {
  const {
    bookId,
    wiki,
    characters,
    locations,
    organizations,
    worldRules,
    codex,
    chapters,
    notes,
    referenceDetailsByKey,
  } = input

  const scopedWiki = wiki.filter((w) => w.book_id === bookId)
  const scopedCharacters = characters.filter((c) => c.book_id === bookId)
  const scopedLocations = locations.filter((l) => l.book_id === bookId)
  const scopedOrganizations = organizations.filter((o) => o.book_id === bookId)
  const scopedWorldRules = worldRules.filter((r) => r.book_id === bookId)
  const scopedCodex = codex.filter((c) => c.book_id === bookId)
  const scopedChapters = chapters.filter((c) => c.book_id === bookId)
  const scopedNotes = notes.filter((n) => n.book_id === bookId)

  const titleLookup = new Map<string, string>()
  for (const ch of scopedChapters) titleLookup.set(`chapter:${ch.id}`, ch.title)
  for (const c of scopedCharacters) titleLookup.set(`character:${c.id}`, c.name)
  for (const l of scopedLocations) titleLookup.set(`location:${l.id}`, l.name)
  for (const o of scopedOrganizations) titleLookup.set(`organization:${o.id}`, o.title)
  for (const r of scopedWorldRules) titleLookup.set(`world_rule:${r.id}`, r.title)
  for (const c of scopedCodex) titleLookup.set(`codex:${c.id}`, c.title)
  for (const w of scopedWiki) titleLookup.set(`wiki:${w.id}`, w.title)
  for (const n of scopedNotes) titleLookup.set(`note:${n.id}`, n.title)

  const resolveLinks = (details?: ReferenceDetails): WikiResolvedLink[] => {
    if (!details?.links?.length) return []
    const resolved: WikiResolvedLink[] = []
    for (const link of details.links) {
      const title = titleLookup.get(`${link.type}:${link.id}`)
      if (title) {
        resolved.push({ id: link.id, type: link.type, role: link.role, title })
      }
    }
    return resolved
  }

  const entries: WikiCardEntry[] = []

  // 1. Characters
  for (const char of scopedCharacters) {
    const facts: WikiFact[] = []
    if (char.nickname?.trim()) facts.push({ label: 'Nickname', value: char.nickname.trim() })
    if (char.age?.trim()) facts.push({ label: 'Age', value: char.age.trim() })
    if (char.gender?.trim()) facts.push({ label: 'Gender', value: char.gender.trim() })

    const sections = [
      { label: 'Appearance', text: char.appearance?.trim() || '' },
      { label: 'Personality', text: char.personality?.trim() || '' },
      { label: 'Goals & Motivations', text: char.goals?.trim() || '' },
      { label: 'Relationships', text: char.relationships?.trim() || '' },
      { label: 'Notes', text: char.notes?.trim() || '' },
    ].filter((s) => Boolean(s.text))

    const subtitleParts = [char.nickname, char.age, char.gender].map((v) => v?.trim()).filter(Boolean)
    const excerptSource = char.personality || char.appearance || char.goals || char.notes || ''

    entries.push({
      id: char.id,
      kind: 'character',
      kindLabel: WIKI_KIND_LABELS.character,
      title: char.name || 'Untitled Character',
      subtitle: subtitleParts.join(' · '),
      excerpt: truncateExcerpt(excerptSource),
      thumbnail: char.image_url || undefined,
      tags: [],
      facts,
      members: [],
      extraEntries: [],
      links: [],
      bodyHtml: '',
      sections,
      updatedAt: char.updated_at || char.created_at || '',
    })
  }

  // 2. Locations
  for (const loc of scopedLocations) {
    const sections = [
      { label: 'Description', text: loc.description?.trim() || '' },
      { label: 'Culture & Society', text: loc.culture?.trim() || '' },
      { label: 'History', text: loc.history?.trim() || '' },
      { label: 'Notes', text: loc.notes?.trim() || '' },
    ].filter((s) => Boolean(s.text))

    const excerptSource = loc.description || loc.culture || loc.history || loc.notes || ''

    entries.push({
      id: loc.id,
      kind: 'location',
      kindLabel: WIKI_KIND_LABELS.location,
      title: loc.name || 'Untitled Location',
      subtitle: truncateExcerpt(loc.culture || '', 60),
      excerpt: truncateExcerpt(excerptSource),
      thumbnail: loc.image_url || undefined,
      tags: [],
      facts: [],
      members: [],
      extraEntries: [],
      links: [],
      bodyHtml: '',
      sections,
      updatedAt: loc.updated_at || loc.created_at || '',
    })
  }

  // 3. Reference-backed Story Bible records (wiki, organization, world_rule, codex)
  const addReferenceRecords = (
    kind: 'wiki' | 'organization' | 'world_rule' | 'codex',
    items: Array<{ id: string; title: string; content: string; created_at: string; updated_at: string }>
  ) => {
    const config = referencePages[kind]
    for (const item of items) {
      const details = referenceDetailsByKey[`${kind}:${item.id}`]
      const fields = details?.fields ?? {}
      const facts: WikiFact[] = []
      for (const fieldName of config.fields) {
        if (fieldName === 'Tags') continue
        const val = fields[fieldName]?.trim()
        if (val) facts.push({ label: fieldName, value: val })
      }
      const tags = parseTagList(fields.Tags)
      if (kind === 'codex' && fields.Category?.trim() && !tags.includes(fields.Category.trim())) {
        tags.unshift(fields.Category.trim())
      }

      const plainBody = stripHtmlToText(item.content || '')
      const summary =
        fields.Summary?.trim() ||
        fields.Overview?.trim() ||
        fields['What it does']?.trim() ||
        ''
      const excerpt = truncateExcerpt(summary || plainBody)
      const subtitle =
        kind === 'codex'
          ? fields.Category?.trim() || ''
          : kind === 'organization'
            ? fields.Headquarters?.trim() || fields.Territory?.trim() || ''
            : ''

      entries.push({
        id: item.id,
        kind,
        kindLabel: WIKI_KIND_LABELS[kind],
        title: item.title || `Untitled ${WIKI_KIND_LABELS[kind]}`,
        subtitle,
        excerpt,
        thumbnail: details?.artwork || undefined,
        tags,
        facts,
        members: details?.members ?? [],
        extraEntries: details?.entries ?? [],
        links: resolveLinks(details),
        bodyHtml: item.content || '',
        sections: [],
        updatedAt: item.updated_at || item.created_at || '',
      })
    }
  }

  addReferenceRecords('wiki', scopedWiki)
  addReferenceRecords('organization', scopedOrganizations)
  addReferenceRecords('world_rule', scopedWorldRules)
  addReferenceRecords('codex', scopedCodex)

  return entries
}

export function countStoryWikiByCategory(entries: WikiCardEntry[]): Record<WikiCategoryFilter, number> {
  const counts: Record<WikiCategoryFilter, number> = {
    all: entries.length,
    wiki: 0,
    character: 0,
    location: 0,
    organization: 0,
    world_rule: 0,
    codex: 0,
  }
  for (const entry of entries) {
    counts[entry.kind]++
  }
  return counts
}

export function filterStoryWikiEntries(
  entries: WikiCardEntry[],
  options: {
    query: string
    category: WikiCategoryFilter
    tag: string | null
    sort: WikiSortOrder
  }
): WikiCardEntry[] {
  const q = options.query.trim().toLowerCase()
  const activeTag = options.tag?.trim().toLowerCase() || null

  const filtered = entries.filter((entry) => {
    if (options.category !== 'all' && entry.kind !== options.category) return false
    if (activeTag && !entry.tags.some((t) => t.toLowerCase() === activeTag)) return false
    if (!q) return true

    if (entry.title.toLowerCase().includes(q)) return true
    if (entry.subtitle.toLowerCase().includes(q)) return true
    if (entry.excerpt.toLowerCase().includes(q)) return true
    if (entry.kindLabel.toLowerCase().includes(q)) return true
    if (entry.tags.some((t) => t.toLowerCase().includes(q))) return true
    if (entry.facts.some((f) => f.label.toLowerCase().includes(q) || f.value.toLowerCase().includes(q))) return true
    if (entry.sections.some((s) => s.text.toLowerCase().includes(q))) return true
    if (stripHtmlToText(entry.bodyHtml).toLowerCase().includes(q)) return true
    return false
  })

  const sorted = [...filtered]
  if (options.sort === 'alpha') {
    sorted.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }))
  } else {
    sorted.sort((a, b) => {
      const tb = Date.parse(b.updatedAt || '') || 0
      const ta = Date.parse(a.updatedAt || '') || 0
      if (tb !== ta) return tb - ta
      return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })
    })
  }
  return sorted
}
