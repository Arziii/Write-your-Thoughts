export type TutorialAction = 'library' | 'writing' | 'wiki' | 'maps' | 'history' | 'calendar' | 'export' | 'backups'
export interface TutorialStep {
  id: string
  title: string
  summary: string
  instructions: string[]
  tip: string
  actions: { label: string; action: TutorialAction; needsBook?: boolean }[]
}

export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  { id: 'library', title: 'Start with your library', summary: 'Your books and their worlds live together on this device.',
    instructions: ['Choose New Story to start your own book. Sample World gives you a story to explore.', 'Use Import for existing documents. Review the detected chapters and lore before importing them.'],
    tip: 'Local Mode works without an account. AI is optional and off by default.', actions: [{ label: 'Open library', action: 'library' }] },
  { id: 'writing', title: 'Write your first scene', summary: 'Open a chapter and write on the manuscript page.',
    instructions: ['Click the chapter heading to rename it. Long titles wrap to fit the page. Enter saves the title; Escape cancels the edit.', 'Draft in the page below. Use New Chapter in the sidebar when you are ready for the next scene.'],
    tip: 'Ctrl+Shift+F toggles Focus Mode. Ctrl+K searches and jumps between your work.', actions: [{ label: 'Open writing workspace', action: 'writing', needsBook: true }] },
  { id: 'wiki', title: 'Keep your lore within reach', summary: 'Story Wiki gathers the people, places and rules of your book.',
    instructions: ['Add Characters, Locations, Organizations, World Rules, Codex entries or Wiki articles from the sidebar.', 'Open Wiki to search and filter those records. Open an article to read it, or choose Edit Article to update it.'],
    tip: 'Build only the details your story needs. You can return to the chapter tab at any time.', actions: [{ label: 'Open Story Wiki', action: 'wiki', needsBook: true }] },
  { id: 'maps', title: 'Build an atlas for your story', summary: 'Use Maps for geography and links to your locations.',
    instructions: ['Create a map from a starter preset or import your own artwork, then choose Edit Map.', 'Choose a tool to paint terrain or add paths, labels and stamps. Link location pins to your Story Bible.'],
    tip: 'Wait for Saved locally after a change. Back to Maps finishes pending layer saves before leaving the editor.', actions: [{ label: 'Open Maps', action: 'maps', needsBook: true }] },
  { id: 'time', title: 'Separate history from plot dates', summary: 'Two planning tools answer different questions.',
    instructions: ['World History uses date cards and branches for the background history of your world.', 'The Calendar / Book Chronology plans story days, durations and chapter-linked events. Events in one tool do not automatically appear in the other.'],
    tip: 'Choose the view that fits the event you are planning.', actions: [{ label: 'Open World History', action: 'history', needsBook: true }, { label: 'Open Book Chronology', action: 'calendar', needsBook: true }] },
  { id: 'saving', title: 'Understand saving and recovery', summary: 'Local saving is separate from optional cloud sync.',
    instructions: ['Chapter text saves after a pause; press Ctrl+S to save explicitly. Check the footer for local save status.', 'Version History keeps chapter snapshots. If a newer recovery draft is found after reopening, review the Restore / Discard choice. Deleted books appear in the Recycle Bin.'],
    tip: 'A failed save needs attention. Keep the app open, retain your text and retry before leaving.', actions: [{ label: 'Return to writing', action: 'writing', needsBook: true }] },
  { id: 'export', title: 'Take your manuscript with you', summary: 'Publishing Studio exports documents for your next writing step.',
    instructions: ['Use Export in the editor or Settings → Export Book, then choose DOCX, PDF, EPUB or Markdown.', 'Review the selected chapters and preview before saving the output. WAV export needs the optional Kokoro runtime and voice pack.'],
    tip: 'A manuscript export contains the selected writing. Use a workspace backup to preserve maps and other project data too.', actions: [{ label: 'Open Export Book', action: 'export', needsBook: true }] },
  { id: 'backups', title: 'Make a portable local backup', summary: 'A .wyt archive helps you preserve or move the workspace.',
    instructions: ['Open Local Backups and choose Export Full Backup. Pick a destination you can find again.', 'The archive includes the database, painted maps, map images and themes. Provider keys, AI Chat history and installed models are excluded.'],
    tip: 'Restore replaces local workspace data after confirmation. Keep a recent backup and check what you are restoring.', actions: [{ label: 'Open Local Backups', action: 'backups' }] },
]

export interface TutorialProgress { status: 'unseen' | 'in-progress' | 'dismissed' | 'completed'; step: number }
export const EMPTY_TUTORIAL_PROGRESS: TutorialProgress = { status: 'unseen', step: 0 }
const KEY_PREFIX = 'wyt-tutorial-v1:'
interface TutorialStorage {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

export function readTutorialProgress(storage: TutorialStorage | null, owner: string): TutorialProgress {
  try {
    const value = JSON.parse(storage?.getItem(KEY_PREFIX + owner) ?? 'null')
    if (value?.version === 1 && ['unseen', 'in-progress', 'dismissed', 'completed'].includes(value.status) &&
      Number.isInteger(value.step) && value.step >= 0 && value.step < TUTORIAL_STEPS.length) return { status: value.status, step: value.step }
  } catch { /* Storage can be unavailable; the tutorial still works for this session. */ }
  return { ...EMPTY_TUTORIAL_PROGRESS }
}

export function writeTutorialProgress(storage: TutorialStorage | null, owner: string, progress: TutorialProgress): void {
  try { storage?.setItem(KEY_PREFIX + owner, JSON.stringify({ version: 1, ...progress })) } catch { /* Session-only fallback. */ }
}
