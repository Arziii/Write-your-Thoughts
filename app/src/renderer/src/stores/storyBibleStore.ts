import { create } from 'zustand'
import type {
  StoryBible,
  CharacterVoiceProfile,
  SpeechPattern,
  DialogueSample,
  ContinuityEvent,
  ContinuityWarning,
  VerseTimelineEvent,
} from '../types'

interface StoryBibleStore {
  // Global Story Bible Context
  storyBible: StoryBible | null
  setStoryBible: (bible: StoryBible | null) => void

  // Character Voice Profiles
  voiceProfiles: Record<string, CharacterVoiceProfile> // Key is character_id
  updateVoiceProfile: (profile: CharacterVoiceProfile) => void

  // Speech Patterns
  speechPatterns: Record<string, SpeechPattern[]> // Key is character_id
  setSpeechPatterns: (characterId: string, patterns: SpeechPattern[]) => void
  addSpeechPattern: (pattern: SpeechPattern) => void
  removeSpeechPattern: (characterId: string, id: string) => void

  // Dialogue Samples
  dialogueSamples: Record<string, DialogueSample[]> // Key is character_id
  setDialogueSamples: (characterId: string, samples: DialogueSample[]) => void
  addDialogueSample: (sample: DialogueSample) => void
  removeDialogueSample: (characterId: string, id: string) => void

  // Continuity Engine
  continuityEvents: Record<string, ContinuityEvent[]> // Key is chapter_id
  setContinuityEvents: (chapterId: string, events: ContinuityEvent[]) => void
  addContinuityEvent: (event: ContinuityEvent) => void
  removeContinuityEvent: (chapterId: string, id: string) => void

  continuityWarnings: Record<string, ContinuityWarning[]> // Key is chapter_id
  setContinuityWarnings: (chapterId: string, warnings: ContinuityWarning[]) => void
  addContinuityWarning: (warning: ContinuityWarning) => void
  resolveContinuityWarning: (chapterId: string, id: string) => void
  removeContinuityWarning: (chapterId: string, id: string) => void

  // World History (Verse Timeline)
  verseTimelineEvents: VerseTimelineEvent[]
  setVerseTimelineEvents: (events: VerseTimelineEvent[]) => void
  addVerseTimelineEvent: (event: VerseTimelineEvent) => void
  updateVerseTimelineEvent: (event: VerseTimelineEvent) => void
  removeVerseTimelineEvent: (id: string) => void
}

export const useStoryBibleStore = create<StoryBibleStore>((set) => ({
  storyBible: null,
  setStoryBible: (storyBible) => set({ storyBible }),

  voiceProfiles: {},
  updateVoiceProfile: (profile) =>
    set((s) => ({
      voiceProfiles: { ...s.voiceProfiles, [profile.character_id]: profile },
    })),

  speechPatterns: {},
  setSpeechPatterns: (characterId, patterns) =>
    set((s) => ({
      speechPatterns: { ...s.speechPatterns, [characterId]: patterns },
    })),
  addSpeechPattern: (pattern) =>
    set((s) => ({
      speechPatterns: {
        ...s.speechPatterns,
        [pattern.character_id]: [pattern, ...(s.speechPatterns[pattern.character_id] || [])],
      },
    })),
  removeSpeechPattern: (characterId, id) =>
    set((s) => ({
      speechPatterns: {
        ...s.speechPatterns,
        [characterId]: (s.speechPatterns[characterId] || []).filter((p) => p.id !== id),
      },
    })),

  dialogueSamples: {},
  setDialogueSamples: (characterId, samples) =>
    set((s) => ({
      dialogueSamples: { ...s.dialogueSamples, [characterId]: samples },
    })),
  addDialogueSample: (sample) =>
    set((s) => ({
      dialogueSamples: {
        ...s.dialogueSamples,
        [sample.character_id]: [sample, ...(s.dialogueSamples[sample.character_id] || [])],
      },
    })),
  removeDialogueSample: (characterId, id) =>
    set((s) => ({
      dialogueSamples: {
        ...s.dialogueSamples,
        [characterId]: (s.dialogueSamples[characterId] || []).filter((item) => item.id !== id),
      },
    })),

  continuityEvents: {},
  setContinuityEvents: (chapterId, events) =>
    set((s) => ({
      continuityEvents: { ...s.continuityEvents, [chapterId]: events },
    })),
  addContinuityEvent: (event) =>
    set((s) => ({
      continuityEvents: {
        ...s.continuityEvents,
        [event.chapter_id]: [...(s.continuityEvents[event.chapter_id] || []), event],
      },
    })),
  removeContinuityEvent: (chapterId, id) =>
    set((s) => ({
      continuityEvents: {
        ...s.continuityEvents,
        [chapterId]: (s.continuityEvents[chapterId] || []).filter((e) => e.id !== id),
      },
    })),

  continuityWarnings: {},
  setContinuityWarnings: (chapterId, warnings) =>
    set((s) => ({
      continuityWarnings: { ...s.continuityWarnings, [chapterId]: warnings },
    })),
  addContinuityWarning: (warning) =>
    set((s) => ({
      continuityWarnings: {
        ...s.continuityWarnings,
        [warning.chapter_id]: [...(s.continuityWarnings[warning.chapter_id] || []), warning],
      },
    })),
  resolveContinuityWarning: (chapterId, id) =>
    set((s) => ({
      continuityWarnings: {
        ...s.continuityWarnings,
        [chapterId]: (s.continuityWarnings[chapterId] || []).map((w) =>
          w.id === id ? { ...w, resolved: true } : w
        ),
      },
    })),
  removeContinuityWarning: (chapterId, id) =>
    set((s) => ({
      continuityWarnings: {
        ...s.continuityWarnings,
        [chapterId]: (s.continuityWarnings[chapterId] || []).filter((w) => w.id !== id),
      },
    })),

  verseTimelineEvents: [],
  setVerseTimelineEvents: (events) => set({ verseTimelineEvents: events }),
  addVerseTimelineEvent: (event) =>
    set((state) => ({ verseTimelineEvents: [...state.verseTimelineEvents, event] })),
  updateVerseTimelineEvent: (event) =>
    set((state) => ({
      verseTimelineEvents: state.verseTimelineEvents.map((e) => (e.id === event.id ? event : e)),
    })),
  removeVerseTimelineEvent: (id) =>
    set((state) => ({
      verseTimelineEvents: state.verseTimelineEvents.filter((e) => e.id !== id),
    })),
}))
