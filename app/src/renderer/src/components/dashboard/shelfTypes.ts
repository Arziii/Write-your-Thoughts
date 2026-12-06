import type { Book } from '../../types'

export type ShelfThemeId = 'global' | 'oak' | 'walnut' | 'studio' | 'slate'
export type ShelfViewMode = 'covers' | 'spines'
export type BookCoverStyleId =
  | 'forest'
  | 'burgundy'
  | 'navy'
  | 'ochre'
  | 'plum'
  | 'slate'
  | 'terracotta'
  | 'ivory'

export interface CustomShelf {
  id: string
  name: string
  bookIds: string[]
  isDefault?: boolean
}

export interface DashboardShelfState {
  theme: ShelfThemeId
  viewMode: ShelfViewMode
  shelves: CustomShelf[]
  bookStyles: Record<string, BookCoverStyleId>
}

export interface ShelfThemeConfig {
  id: ShelfThemeId
  label: string
  swatch: string
  swatchBorder: string
  frameStyle: {
    background: string
    borderColor: string
    boxShadow: string
  }
  backwallStyle: {
    background: string
    boxShadow: string
  }
  plankTopStyle: {
    background: string
    borderColor: string
    boxShadow: string
  }
  plankEdgeStyle: {
    background: string
    borderColor: string
    boxShadow: string
  }
  plankShadowStyle: {
    background: string
  }
  headerTextClass: string
  headerMutedClass: string
  badgeClass: string
  dividerClass: string
  dropHighlightClass: string
  isDarkSurface: boolean
}

export interface BookCoverStyleConfig {
  id: BookCoverStyleId
  label: string
  swatch: string
  coverBackground: string
  spineBackground: string
  foilColor: string
  textColor: string
  mutedTextColor: string
  borderColor: string
  isLight: boolean
}

export const SHELF_THEME_ORDER: ShelfThemeId[] = ['global', 'oak', 'walnut', 'studio', 'slate']

export const SHELF_THEMES: Record<ShelfThemeId, ShelfThemeConfig> = {
  global: {
    id: 'global',
    label: 'Global Theme',
    swatch: 'linear-gradient(135deg, hsl(var(--studio-paper)) 0% 50%, hsl(var(--brand-green)) 50% 100%)',
    swatchBorder: 'hsl(var(--studio-edge))',
    frameStyle: {
      background:
        'linear-gradient(180deg, hsl(var(--studio-header) / 0.96) 0%, hsl(var(--studio-desk) / 0.98) 100%)',
      borderColor: 'hsl(var(--studio-edge))',
      boxShadow:
        '0 22px 48px -18px hsl(var(--studio-shadow) / 0.45), inset 0 1px 0 hsl(var(--brand-green) / 0.22)',
    },
    backwallStyle: {
      background:
        'radial-gradient(ellipse at 50% 0%, hsl(var(--brand-green) / 0.09) 0%, transparent 64%), linear-gradient(180deg, hsl(var(--studio-paper) / 0.96) 0%, hsl(var(--studio-desk) / 0.94) 100%)',
      boxShadow: 'inset 0 10px 24px -14px hsl(var(--studio-shadow) / 0.34)',
    },
    plankTopStyle: {
      background:
        'linear-gradient(180deg, hsl(var(--studio-header)) 0%, hsl(var(--studio-toolbar)) 100%)',
      borderColor: 'hsl(var(--studio-edge))',
      boxShadow: 'inset 0 1px 0 hsl(var(--brand-green) / 0.24)',
    },
    plankEdgeStyle: {
      background:
        'linear-gradient(180deg, hsl(var(--studio-edge)) 0%, hsl(var(--studio-toolbar)) 58%, hsl(var(--studio-shadow) / 0.36) 100%)',
      borderColor: 'hsl(var(--brand-green) / 0.32)',
      boxShadow: '0 3px 6px hsl(var(--studio-shadow) / 0.26)',
    },
    plankShadowStyle: {
      background: 'linear-gradient(180deg, hsl(var(--studio-shadow) / 0.24) 0%, transparent 100%)',
    },
    headerTextClass: 'text-surface-50',
    headerMutedClass: 'text-surface-400',
    badgeClass:
      'bg-[hsl(var(--brand-green-bg)/0.75)] text-[hsl(var(--brand-green))] border-[hsl(var(--brand-green)/0.3)]',
    dividerClass: 'border-[hsl(var(--studio-edge))]',
    dropHighlightClass: 'ring-2 ring-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg)/0.35)]',
    isDarkSurface: false,
  },
  oak: {
    id: 'oak',
    label: 'Warm Oak',
    swatch: '#b8834f',
    swatchBorder: '#8c5c2e',
    frameStyle: {
      background:
        'linear-gradient(180deg, rgba(169, 118, 69, 0.96) 0%, rgba(139, 92, 49, 0.98) 100%)',
      borderColor: 'rgba(104, 65, 31, 0.72)',
      boxShadow: '0 20px 44px -18px rgba(32, 18, 6, 0.45), inset 0 1px 0 rgba(255, 232, 198, 0.35)',
    },
    backwallStyle: {
      background:
        'radial-gradient(ellipse at 50% 0%, rgba(255, 245, 224, 0.22) 0%, transparent 62%), linear-gradient(180deg, rgba(246, 237, 220, 0.96) 0%, rgba(235, 221, 197, 0.95) 100%)',
      boxShadow: 'inset 0 8px 22px -12px rgba(72, 42, 16, 0.35)',
    },
    plankTopStyle: {
      background:
        'repeating-linear-gradient(90deg, rgba(120, 74, 34, 0.05) 0px, rgba(120, 74, 34, 0.05) 18px, transparent 18px, transparent 42px), linear-gradient(180deg, #deb482 0%, #c79359 100%)',
      borderColor: 'rgba(130, 82, 38, 0.45)',
      boxShadow: 'inset 0 1px 0 rgba(255, 240, 212, 0.55)',
    },
    plankEdgeStyle: {
      background:
        'linear-gradient(180deg, #b88249 0%, #9b6633 65%, #7e4f23 100%)',
      borderColor: 'rgba(84, 52, 22, 0.65)',
      boxShadow: '0 2px 4px rgba(58, 34, 12, 0.28)',
    },
    plankShadowStyle: {
      background: 'linear-gradient(180deg, rgba(64, 38, 14, 0.26) 0%, transparent 100%)',
    },
    headerTextClass: 'text-[#3c2410]',
    headerMutedClass: 'text-[#704b2a]',
    badgeClass: 'bg-[#e7d4b8]/90 text-[#4a2e16] border-[#c4a174]/60',
    dividerClass: 'border-[#c8aa80]/55',
    dropHighlightClass: 'ring-2 ring-[#9b6633] bg-[#e9d4b4]/45',
    isDarkSurface: false,
  },
  walnut: {
    id: 'walnut',
    label: 'Dark Walnut',
    swatch: '#573724',
    swatchBorder: '#341e12',
    frameStyle: {
      background:
        'linear-gradient(180deg, rgba(72, 44, 28, 0.98) 0%, rgba(44, 26, 16, 0.99) 100%)',
      borderColor: 'rgba(28, 15, 9, 0.9)',
      boxShadow: '0 24px 50px -18px rgba(10, 5, 2, 0.7), inset 0 1px 0 rgba(214, 173, 124, 0.2)',
    },
    backwallStyle: {
      background:
        'radial-gradient(ellipse at 50% 0%, rgba(255, 214, 153, 0.1) 0%, transparent 65%), linear-gradient(180deg, rgba(39, 25, 18, 0.97) 0%, rgba(28, 17, 12, 0.98) 100%)',
      boxShadow: 'inset 0 12px 26px -12px rgba(0, 0, 0, 0.72)',
    },
    plankTopStyle: {
      background:
        'repeating-linear-gradient(90deg, rgba(0, 0, 0, 0.08) 0px, rgba(0, 0, 0, 0.08) 22px, transparent 22px, transparent 52px), linear-gradient(180deg, #6e472f 0%, #53321f 100%)',
      borderColor: 'rgba(30, 17, 10, 0.85)',
      boxShadow: 'inset 0 1px 0 rgba(212, 169, 114, 0.28)',
    },
    plankEdgeStyle: {
      background:
        'linear-gradient(180deg, #5d3b26 0%, #432717 65%, #2d180d 100%)',
      borderColor: 'rgba(204, 164, 102, 0.35)',
      boxShadow: '0 3px 6px rgba(0, 0, 0, 0.5)',
    },
    plankShadowStyle: {
      background: 'linear-gradient(180deg, rgba(0, 0, 0, 0.45) 0%, transparent 100%)',
    },
    headerTextClass: 'text-[#f4e7d3]',
    headerMutedClass: 'text-[#c9b08e]',
    badgeClass: 'bg-[#3d261a]/90 text-[#edd9bb] border-[#8b6343]/50',
    dividerClass: 'border-[#6b462e]/45',
    dropHighlightClass: 'ring-2 ring-[#d4a972] bg-[#5c3b28]/40',
    isDarkSurface: true,
  },
  studio: {
    id: 'studio',
    label: 'Studio Minimal',
    swatch: '#f1ece1',
    swatchBorder: '#bfb7a5',
    frameStyle: {
      background: 'hsl(var(--studio-paper) / 0.94)',
      borderColor: 'hsl(var(--studio-edge))',
      boxShadow: '0 18px 38px -18px hsl(var(--studio-shadow) / 0.25)',
    },
    backwallStyle: {
      background: 'hsl(var(--studio-paper) / 0.96)',
      boxShadow: 'none',
    },
    plankTopStyle: {
      background:
        'linear-gradient(180deg, hsl(var(--studio-header)) 0%, hsl(var(--studio-toolbar)) 100%)',
      borderColor: 'hsl(var(--studio-edge))',
      boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.35)',
    },
    plankEdgeStyle: {
      background:
        'linear-gradient(180deg, hsl(var(--studio-edge)) 0%, hsl(var(--studio-shadow) / 0.22) 100%)',
      borderColor: 'hsl(var(--studio-edge))',
      boxShadow: '0 2px 4px hsl(var(--studio-shadow) / 0.14)',
    },
    plankShadowStyle: {
      background: 'linear-gradient(180deg, hsl(var(--studio-shadow) / 0.12) 0%, transparent 100%)',
    },
    headerTextClass: 'text-surface-100',
    headerMutedClass: 'text-surface-400',
    badgeClass: 'bg-surface-850/80 text-surface-300 border-[hsl(var(--studio-edge))]',
    dividerClass: 'border-[hsl(var(--studio-edge))]',
    dropHighlightClass: 'ring-2 ring-[hsl(var(--brand-green))] bg-[hsl(var(--brand-green-bg)/0.4)]',
    isDarkSurface: false,
  },
  slate: {
    id: 'slate',
    label: 'Slate & Glass',
    swatch: '#465465',
    swatchBorder: '#7c90a6',
    frameStyle: {
      background:
        'linear-gradient(180deg, rgba(28, 35, 45, 0.84) 0%, rgba(19, 24, 32, 0.9) 100%)',
      borderColor: 'rgba(148, 163, 184, 0.28)',
      boxShadow: '0 22px 48px -16px rgba(2, 6, 15, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.12)',
    },
    backwallStyle: {
      background:
        'radial-gradient(ellipse at 50% 0%, rgba(148, 197, 255, 0.08) 0%, transparent 65%), linear-gradient(180deg, rgba(22, 28, 37, 0.72) 0%, rgba(15, 20, 28, 0.78) 100%)',
      boxShadow: 'inset 0 8px 24px -14px rgba(0, 0, 0, 0.55)',
    },
    plankTopStyle: {
      background:
        'linear-gradient(180deg, rgba(226, 238, 252, 0.22) 0%, rgba(148, 175, 205, 0.12) 100%)',
      borderColor: 'rgba(203, 224, 245, 0.3)',
      boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.38)',
    },
    plankEdgeStyle: {
      background:
        'linear-gradient(180deg, rgba(186, 220, 245, 0.42) 0%, rgba(125, 168, 198, 0.26) 65%, rgba(71, 103, 130, 0.34) 100%)',
      borderColor: 'rgba(203, 232, 250, 0.42)',
      boxShadow: '0 4px 10px rgba(0, 0, 0, 0.35)',
    },
    plankShadowStyle: {
      background: 'linear-gradient(180deg, rgba(2, 6, 14, 0.32) 0%, transparent 100%)',
    },
    headerTextClass: 'text-slate-100',
    headerMutedClass: 'text-slate-300',
    badgeClass: 'bg-slate-800/75 text-slate-200 border-slate-500/40',
    dividerClass: 'border-slate-500/30',
    dropHighlightClass: 'ring-2 ring-sky-300/70 bg-sky-400/10',
    isDarkSurface: true,
  },
}

export function resolveShelfTheme(
  themeId: ShelfThemeId,
  options?: { isDarkMode?: boolean }
): ShelfThemeConfig {
  const base = SHELF_THEMES[themeId] || SHELF_THEMES.oak
  if (base.id !== 'global') return base
  const isDark = Boolean(options?.isDarkMode)
  return {
    ...base,
    isDarkSurface: isDark,
    frameStyle: {
      ...base.frameStyle,
      boxShadow: isDark
        ? '0 24px 52px -18px rgba(0, 0, 0, 0.72), inset 0 1px 0 hsl(var(--brand-green) / 0.22)'
        : base.frameStyle.boxShadow,
    },
    plankShadowStyle: {
      background: isDark
        ? 'linear-gradient(180deg, rgba(0, 0, 0, 0.42) 0%, transparent 100%)'
        : base.plankShadowStyle.background,
    },
  }
}

export const BOOK_COVER_STYLE_ORDER: BookCoverStyleId[] = [
  'forest',
  'burgundy',
  'navy',
  'ochre',
  'plum',
  'slate',
  'terracotta',
  'ivory',
]

export const BOOK_COVER_STYLES: Record<BookCoverStyleId, BookCoverStyleConfig> = {
  forest: {
    id: 'forest',
    label: 'Forest Cloth',
    swatch: '#2f5336',
    coverBackground:
      'repeating-linear-gradient(45deg, rgba(255,255,255,0.025) 0px, rgba(255,255,255,0.025) 1px, transparent 1px, transparent 3px), linear-gradient(155deg, #3c6644 0%, #27482d 55%, #1b3320 100%)',
    spineBackground:
      'linear-gradient(90deg, #1b3320 0%, #3a6442 35%, #2a4c30 75%, #172b1b 100%)',
    foilColor: '#dfc07c',
    textColor: '#f6efde',
    mutedTextColor: '#cdd9c5',
    borderColor: 'rgba(223, 192, 124, 0.45)',
    isLight: false,
  },
  burgundy: {
    id: 'burgundy',
    label: 'Oxblood Leather',
    swatch: '#6b2732',
    coverBackground:
      'repeating-linear-gradient(45deg, rgba(255,255,255,0.02) 0px, rgba(255,255,255,0.02) 1px, transparent 1px, transparent 3px), linear-gradient(155deg, #833240 0%, #5c202a 58%, #3e141b 100%)',
    spineBackground:
      'linear-gradient(90deg, #3d141b 0%, #7d303d 35%, #5b1f29 75%, #2f0e14 100%)',
    foilColor: '#ebd090',
    textColor: '#fbf1e4',
    mutedTextColor: '#e4c7c9',
    borderColor: 'rgba(235, 208, 144, 0.45)',
    isLight: false,
  },
  navy: {
    id: 'navy',
    label: 'Midnight Linen',
    swatch: '#243a5a',
    coverBackground:
      'repeating-linear-gradient(45deg, rgba(255,255,255,0.025) 0px, rgba(255,255,255,0.025) 1px, transparent 1px, transparent 3px), linear-gradient(155deg, #304d76 0%, #203452 58%, #152338 100%)',
    spineBackground:
      'linear-gradient(90deg, #142236 0%, #314e78 35%, #1f3350 75%, #101b2b 100%)',
    foilColor: '#e5cb8f',
    textColor: '#f4f0e6',
    mutedTextColor: '#c3d0e3',
    borderColor: 'rgba(229, 203, 143, 0.42)',
    isLight: false,
  },
  ochre: {
    id: 'ochre',
    label: 'Amber Buckram',
    swatch: '#9c6a2b',
    coverBackground:
      'repeating-linear-gradient(45deg, rgba(255,255,255,0.025) 0px, rgba(255,255,255,0.025) 1px, transparent 1px, transparent 3px), linear-gradient(155deg, #b88138 0%, #8c5d22 58%, #634014 100%)',
    spineBackground:
      'linear-gradient(90deg, #5e3c13 0%, #b47e36 35%, #895b21 75%, #4b2f0e 100%)',
    foilColor: '#faebc2',
    textColor: '#fff9ed',
    mutedTextColor: '#f0dec0',
    borderColor: 'rgba(250, 235, 194, 0.48)',
    isLight: false,
  },
  plum: {
    id: 'plum',
    label: 'Dusk Violet',
    swatch: '#4c3258',
    coverBackground:
      'repeating-linear-gradient(45deg, rgba(255,255,255,0.025) 0px, rgba(255,255,255,0.025) 1px, transparent 1px, transparent 3px), linear-gradient(155deg, #624271 0%, #442b50 58%, #2e1c37 100%)',
    spineBackground:
      'linear-gradient(90deg, #2d1b36 0%, #5f406e 35%, #432a4e 75%, #221429 100%)',
    foilColor: '#e6ca95',
    textColor: '#f7f0f5',
    mutedTextColor: '#d7c6df',
    borderColor: 'rgba(230, 202, 149, 0.42)',
    isLight: false,
  },
  slate: {
    id: 'slate',
    label: 'Charcoal Slate',
    swatch: '#39414a',
    coverBackground:
      'repeating-linear-gradient(45deg, rgba(255,255,255,0.02) 0px, rgba(255,255,255,0.02) 1px, transparent 1px, transparent 3px), linear-gradient(155deg, #4b5561 0%, #333a43 58%, #22272e 100%)',
    spineBackground:
      'linear-gradient(90deg, #20252b 0%, #4a5460 35%, #323942 75%, #181c21 100%)',
    foilColor: '#d9ccb0',
    textColor: '#f3f4f6',
    mutedTextColor: '#c3cbd4',
    borderColor: 'rgba(217, 204, 176, 0.38)',
    isLight: false,
  },
  terracotta: {
    id: 'terracotta',
    label: 'Terracotta Linen',
    swatch: '#9b4a33',
    coverBackground:
      'repeating-linear-gradient(45deg, rgba(255,255,255,0.025) 0px, rgba(255,255,255,0.025) 1px, transparent 1px, transparent 3px), linear-gradient(155deg, #b5593f 0%, #8b402b 58%, #632b1c 100%)',
    spineBackground:
      'linear-gradient(90deg, #5e291b 0%, #b1563d 35%, #873e29 75%, #4a1f14 100%)',
    foilColor: '#f7dfba',
    textColor: '#fdf5ec',
    mutedTextColor: '#ecd2c7',
    borderColor: 'rgba(247, 223, 186, 0.45)',
    isLight: false,
  },
  ivory: {
    id: 'ivory',
    label: 'Parchment Ivory',
    swatch: '#e6dcc6',
    coverBackground:
      'repeating-linear-gradient(45deg, rgba(80,60,30,0.025) 0px, rgba(80,60,30,0.025) 1px, transparent 1px, transparent 3px), linear-gradient(155deg, #f5efe1 0%, #e5dac2 58%, #d4c6a9 100%)',
    spineBackground:
      'linear-gradient(90deg, #cbbba0 0%, #f1ead8 35%, #e1d5bc 75%, #bba98b 100%)',
    foilColor: '#7f5b2c',
    textColor: '#2c2216',
    mutedTextColor: '#66533c',
    borderColor: 'rgba(127, 91, 44, 0.36)',
    isLight: true,
  },
}

export function getBookCoverStyle(
  bookId: string,
  customStyles: Record<string, BookCoverStyleId>
): BookCoverStyleConfig {
  const chosen = customStyles[bookId]
  if (chosen && BOOK_COVER_STYLES[chosen]) {
    return BOOK_COVER_STYLES[chosen]
  }
  let hash = 0
  for (let i = 0; i < bookId.length; i++) {
    hash = (hash * 31 + bookId.charCodeAt(i)) >>> 0
  }
  const styleId = BOOK_COVER_STYLE_ORDER[hash % BOOK_COVER_STYLE_ORDER.length]
  return BOOK_COVER_STYLES[styleId]
}

function sortByRecentDesc(books: Book[]): Book[] {
  return [...books].sort(
    (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
  )
}

export function createInitialShelfState(books: Book[]): DashboardShelfState {
  const sorted = sortByRecentDesc(books)
  const currentlyWritingIds = sorted.length > 0 ? [sorted[0].id] : []
  const libraryIds = sorted.slice(1).map((book) => book.id)

  return {
    theme: 'global',
    viewMode: 'covers',
    shelves: [
      {
        id: 'currently-writing',
        name: 'Currently Writing',
        bookIds: currentlyWritingIds,
      },
      {
        id: 'library',
        name: 'Library',
        bookIds: libraryIds,
        isDefault: true,
      },
    ],
    bookStyles: {},
  }
}

export function reconcileShelfState(
  state: DashboardShelfState,
  books: Book[]
): DashboardShelfState {
  const bookMap = new Map(books.map((book) => [book.id, book]))
  const seenBookIds = new Set<string>()

  const rawShelves = state.shelves.length > 0
    ? state.shelves
    : [{ id: 'library', name: 'Library', bookIds: [], isDefault: true }]

  const cleanedShelves: CustomShelf[] = rawShelves.map((shelf) => {
    const nextBookIds: string[] = []
    for (const id of shelf.bookIds) {
      if (!bookMap.has(id) || seenBookIds.has(id)) continue
      seenBookIds.add(id)
      nextBookIds.push(id)
    }
    return {
      id: shelf.id,
      name: shelf.name.trim() || 'Untitled Shelf',
      bookIds: nextBookIds,
      ...(shelf.isDefault ? { isDefault: true } : {}),
    }
  })

  if (!cleanedShelves.some((shelf) => shelf.isDefault) && cleanedShelves.length > 0) {
    const libraryIndex = cleanedShelves.findIndex((shelf) => shelf.id === 'library')
    const targetIdx = libraryIndex >= 0 ? libraryIndex : cleanedShelves.length - 1
    cleanedShelves[targetIdx] = { ...cleanedShelves[targetIdx], isDefault: true }
  }

  const unassigned = sortByRecentDesc(books.filter((book) => !seenBookIds.has(book.id))).map(
    (book) => book.id
  )

  if (unassigned.length > 0) {
    const currentlyWritingIdx = cleanedShelves.findIndex((s) => s.id === 'currently-writing')
    const defaultIdx = cleanedShelves.findIndex((s) => s.isDefault)
    const targetIdx = currentlyWritingIdx >= 0 ? currentlyWritingIdx : defaultIdx >= 0 ? defaultIdx : 0
    cleanedShelves[targetIdx] = {
      ...cleanedShelves[targetIdx],
      bookIds: [...unassigned, ...cleanedShelves[targetIdx].bookIds],
    }
  }

  const nextBookStyles: Record<string, BookCoverStyleId> = {}
  for (const [bookId, styleId] of Object.entries(state.bookStyles || {})) {
    if (bookMap.has(bookId) && BOOK_COVER_STYLES[styleId]) {
      nextBookStyles[bookId] = styleId
    }
  }

  const theme: ShelfThemeId = SHELF_THEMES[state.theme] ? state.theme : 'oak'
  const viewMode: ShelfViewMode = state.viewMode === 'spines' ? 'spines' : 'covers'

  return {
    theme,
    viewMode,
    shelves: cleanedShelves,
    bookStyles: nextBookStyles,
  }
}

export function moveBookBetweenShelves(
  state: DashboardShelfState,
  bookId: string,
  targetShelfId: string,
  targetIndex?: number
): DashboardShelfState {
  const targetExists = state.shelves.some((shelf) => shelf.id === targetShelfId)
  if (!targetExists) return state

  const sourceShelf = state.shelves.find((shelf) => shelf.bookIds.includes(bookId))
  const sourceIndex = sourceShelf ? sourceShelf.bookIds.indexOf(bookId) : -1

  const shelvesWithoutBook = state.shelves.map((shelf) => ({
    ...shelf,
    bookIds: shelf.bookIds.filter((id) => id !== bookId),
  }))

  const nextShelves = shelvesWithoutBook.map((shelf) => {
    if (shelf.id !== targetShelfId) return shelf
    const nextIds = [...shelf.bookIds]
    let insertAt = targetIndex === undefined ? nextIds.length : targetIndex
    if (sourceShelf && sourceShelf.id === targetShelfId && sourceIndex >= 0 && targetIndex !== undefined && sourceIndex < targetIndex) {
      insertAt = Math.max(0, targetIndex - 1)
    }
    const clampedIndex = Math.max(0, Math.min(insertAt, nextIds.length))
    nextIds.splice(clampedIndex, 0, bookId)
    return {
      ...shelf,
      bookIds: nextIds,
    }
  })

  return {
    ...state,
    shelves: nextShelves,
  }
}

export function addCustomShelf(
  state: DashboardShelfState,
  name: string
): DashboardShelfState {
  const trimmed = name.trim()
  if (!trimmed) return state
  const slug = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'shelf'
  const existingIds = new Set(state.shelves.map((shelf) => shelf.id))
  let nextId = slug
  let suffix = 2
  while (existingIds.has(nextId)) {
    nextId = `${slug}-${suffix++}`
  }
  return {
    ...state,
    shelves: [
      ...state.shelves,
      {
        id: nextId,
        name: trimmed,
        bookIds: [],
      },
    ],
  }
}

export function renameCustomShelf(
  state: DashboardShelfState,
  shelfId: string,
  name: string
): DashboardShelfState {
  const trimmed = name.trim()
  if (!trimmed) return state
  return {
    ...state,
    shelves: state.shelves.map((shelf) =>
      shelf.id === shelfId ? { ...shelf, name: trimmed } : shelf
    ),
  }
}

export function deleteCustomShelf(
  state: DashboardShelfState,
  shelfId: string
): DashboardShelfState {
  if (state.shelves.length <= 1) return state
  const shelfToDelete = state.shelves.find((shelf) => shelf.id === shelfId)
  if (!shelfToDelete) return state

  const remaining = state.shelves.filter((shelf) => shelf.id !== shelfId)
  const fallbackIndex = Math.max(
    0,
    remaining.findIndex((shelf) => shelf.isDefault)
  )

  const relocated = remaining.map((shelf, index) => {
    if (index !== fallbackIndex) return shelf
    const merged = [...shelf.bookIds]
    for (const bookId of shelfToDelete.bookIds) {
      if (!merged.includes(bookId)) merged.push(bookId)
    }
    return {
      ...shelf,
      bookIds: merged,
      isDefault: shelf.isDefault || Boolean(shelfToDelete.isDefault),
    }
  })

  return {
    ...state,
    shelves: relocated,
  }
}

export function shelfStorageKey(userId?: string): string {
  return `wyt_dashboard_shelves_${userId || 'local'}`
}

export function loadShelfState(
  userId: string | undefined,
  books: Book[]
): DashboardShelfState {
  if (typeof localStorage === 'undefined') {
    return createInitialShelfState(books)
  }
  try {
    const raw = localStorage.getItem(shelfStorageKey(userId))
    if (!raw) {
      return createInitialShelfState(books)
    }
    const parsed = JSON.parse(raw) as Partial<DashboardShelfState>
    const candidate: DashboardShelfState = {
      theme: parsed.theme && SHELF_THEMES[parsed.theme] ? parsed.theme : 'oak',
      viewMode: parsed.viewMode === 'spines' ? 'spines' : 'covers',
      shelves: Array.isArray(parsed.shelves) ? parsed.shelves : [],
      bookStyles:
        parsed.bookStyles && typeof parsed.bookStyles === 'object' ? parsed.bookStyles : {},
    }
    return reconcileShelfState(candidate, books)
  } catch {
    return createInitialShelfState(books)
  }
}

export function saveShelfState(
  userId: string | undefined,
  state: DashboardShelfState
): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(shelfStorageKey(userId), JSON.stringify(state))
  } catch {
    // Ignore storage quota errors cleanly
  }
}
