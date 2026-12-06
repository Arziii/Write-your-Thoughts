import { create } from 'zustand'

export type EditorParagraphStyle = 'spaced' | 'indented'
export type EditorPageWidth = 'narrow' | 'comfortable' | 'wide'

export interface EditorPrefsSnapshot {
  paragraphStyle: EditorParagraphStyle
  pageWidth: EditorPageWidth
  smartTypography: boolean
  typewriterMode: boolean
}

const STORAGE_KEY = 'wyt_editor_prefs_v1'

const VALID_PARAGRAPH_STYLES: ReadonlySet<string> = new Set(['spaced', 'indented'])
const VALID_PAGE_WIDTHS: ReadonlySet<string> = new Set(['narrow', 'comfortable', 'wide'])

const DEFAULT_PREFS: EditorPrefsSnapshot = {
  paragraphStyle: 'spaced',
  pageWidth: 'comfortable',
  smartTypography: true,
  typewriterMode: false,
}

export function parseEditorPrefs(raw: string | null): EditorPrefsSnapshot {
  if (!raw) return { ...DEFAULT_PREFS }
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...DEFAULT_PREFS }
    }
    const paragraphStyle: EditorParagraphStyle =
      typeof parsed.paragraphStyle === 'string' && VALID_PARAGRAPH_STYLES.has(parsed.paragraphStyle)
        ? (parsed.paragraphStyle as EditorParagraphStyle)
        : DEFAULT_PREFS.paragraphStyle
    const pageWidth: EditorPageWidth =
      typeof parsed.pageWidth === 'string' && VALID_PAGE_WIDTHS.has(parsed.pageWidth)
        ? (parsed.pageWidth as EditorPageWidth)
        : DEFAULT_PREFS.pageWidth
    const smartTypography =
      typeof parsed.smartTypography === 'boolean' ? parsed.smartTypography : DEFAULT_PREFS.smartTypography
    const typewriterMode =
      typeof parsed.typewriterMode === 'boolean' ? parsed.typewriterMode : DEFAULT_PREFS.typewriterMode
    return { paragraphStyle, pageWidth, smartTypography, typewriterMode }
  } catch {
    return { ...DEFAULT_PREFS }
  }
}

function readStoredPrefs(): EditorPrefsSnapshot {
  try {
    return parseEditorPrefs(localStorage.getItem(STORAGE_KEY))
  } catch {
    return { ...DEFAULT_PREFS }
  }
}

function persistPrefs(snapshot: EditorPrefsSnapshot): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot))
  } catch {
    // Ignore storage restrictions in headless or test environments.
  }
}

interface EditorPrefsStore extends EditorPrefsSnapshot {
  setParagraphStyle: (style: EditorParagraphStyle) => void
  setPageWidth: (width: EditorPageWidth) => void
  setSmartTypography: (enabled: boolean) => void
  setTypewriterMode: (enabled: boolean) => void
}

const initialPrefs = readStoredPrefs()

export const useEditorPrefsStore = create<EditorPrefsStore>((set, get) => ({
  ...initialPrefs,
  setParagraphStyle: (paragraphStyle) => {
    const next: EditorPrefsSnapshot = {
      paragraphStyle,
      pageWidth: get().pageWidth,
      smartTypography: get().smartTypography,
      typewriterMode: get().typewriterMode,
    }
    persistPrefs(next)
    set({ paragraphStyle })
  },
  setPageWidth: (pageWidth) => {
    const next: EditorPrefsSnapshot = {
      paragraphStyle: get().paragraphStyle,
      pageWidth,
      smartTypography: get().smartTypography,
      typewriterMode: get().typewriterMode,
    }
    persistPrefs(next)
    set({ pageWidth })
  },
  setSmartTypography: (smartTypography) => {
    const next: EditorPrefsSnapshot = {
      paragraphStyle: get().paragraphStyle,
      pageWidth: get().pageWidth,
      smartTypography,
      typewriterMode: get().typewriterMode,
    }
    persistPrefs(next)
    set({ smartTypography })
  },
  setTypewriterMode: (typewriterMode) => {
    const next: EditorPrefsSnapshot = {
      paragraphStyle: get().paragraphStyle,
      pageWidth: get().pageWidth,
      smartTypography: get().smartTypography,
      typewriterMode,
    }
    persistPrefs(next)
    set({ typewriterMode })
  },
}))
