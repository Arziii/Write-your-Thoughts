import { contextBridge, ipcRenderer } from 'electron'
import type { SearchRequest, SearchResult } from '../shared/manuscriptSearch'
import type { BookMap, LocationChapterReference, MapImage, MapPin } from '../shared/maps'
import type { ReferenceDetails, SaveReferencePage } from '../shared/referencePages'
import type { LocalAIRequest, LocalAIResponse } from '../shared/localAI'
import type { KokoroSpeechRequest, KokoroStatus } from '../shared/kokoro'
import type {
  ComfyUIStatus,
  OllamaModelInfo,
  OptionalToolActionResult,
  OptionalToolDownloadProgress,
} from '../shared/optionalTools'
import type { AnalyzedTimelineEvent } from '../shared/timelineAnalysis'
import type { StudioImageRequest } from '../shared/chatStudio'
import type { ExportBookOptions, ExportBookResult } from '../shared/publishingExport'
import type { UpdateState } from '../shared/updater'

const api = {
  studioImages: {
    models: (server: string): Promise<string[]> => ipcRenderer.invoke('studioImages:models', server),
    generate: (request: StudioImageRequest, requestId: string): Promise<string> => ipcRenderer.invoke('studioImages:generate', request, requestId),
    cancel: (requestId: string): Promise<void> => ipcRenderer.invoke('studioImages:cancel', requestId),
  },
  localAI: {
    request: (request: LocalAIRequest): Promise<LocalAIResponse> => ipcRenderer.invoke('localAI:request', request),
    cancel: (requestId: string): Promise<void> => ipcRenderer.invoke('localAI:cancel', requestId),
  },
  kokoro: {
    status: (): Promise<KokoroStatus> => ipcRenderer.invoke('kokoro:status'),
    available: (): Promise<boolean> => ipcRenderer.invoke('kokoro:available'),
    speak: (request: KokoroSpeechRequest): Promise<ArrayBuffer> => ipcRenderer.invoke('kokoro:speak', request),
    cancel: (id: string): Promise<void> => ipcRenderer.invoke('kokoro:cancel', id),
  },
  optionalTools: {
    comfyuiStatus: (baseUrl?: string): Promise<ComfyUIStatus> =>
      ipcRenderer.invoke('optionalTools:comfyuiStatus', baseUrl),
    ollamaListModels: (baseUrl?: string): Promise<{ running: boolean; models: OllamaModelInfo[] }> =>
      ipcRenderer.invoke('optionalTools:ollamaListModels', baseUrl),
    ollamaPullModel: (data: { model: string; baseUrl?: string }): Promise<OptionalToolActionResult> =>
      ipcRenderer.invoke('optionalTools:ollamaPullModel', data),
    ollamaDeleteModel: (data: { model: string; baseUrl?: string }): Promise<OptionalToolActionResult> =>
      ipcRenderer.invoke('optionalTools:ollamaDeleteModel', data),
    downloadOllamaInstaller: (): Promise<OptionalToolActionResult> =>
      ipcRenderer.invoke('optionalTools:downloadOllamaInstaller'),
    downloadKokoro: (): Promise<OptionalToolActionResult> =>
      ipcRenderer.invoke('optionalTools:downloadKokoro'),
    removeKokoro: (): Promise<OptionalToolActionResult> =>
      ipcRenderer.invoke('optionalTools:removeKokoro'),
    cancel: (jobId: string): Promise<void> =>
      ipcRenderer.invoke('optionalTools:cancel', jobId),
    onProgress: (cb: (progress: OptionalToolDownloadProgress) => void) => {
      const handle = (_event: Electron.IpcRendererEvent, progress: OptionalToolDownloadProgress) => cb(progress)
      ipcRenderer.on('optionalTools:progress', handle)
      return () => {
        ipcRenderer.removeListener('optionalTools:progress', handle)
      }
    },
  },
  // Window controls
  window: {
    minimize: () => ipcRenderer.send('window:minimize'),
    maximize: () => ipcRenderer.send('window:maximize'),
    close: () => ipcRenderer.send('window:close'),
    onPrepareClose: (callback: () => Promise<boolean>) => {
      const handle = async (_event: Electron.IpcRendererEvent, requestId: number) => {
        const saved = await callback().catch(() => false)
        ipcRenderer.send('window:prepared-close', requestId, saved)
      }
      ipcRenderer.on('window:prepare-close', handle)
      ipcRenderer.send('window:save-handler-ready')
      return () => { ipcRenderer.removeListener('window:prepare-close', handle) }
    },
    onMaximized: (cb: () => void) => {
      const handle = () => cb()
      ipcRenderer.on('window:maximized', handle)
      return () => ipcRenderer.removeListener('window:maximized', handle)
    },
    onUnmaximized: (cb: () => void) => {
      const handle = () => cb()
      ipcRenderer.on('window:unmaximized', handle)
      return () => ipcRenderer.removeListener('window:unmaximized', handle)
    },
  },

  // System
  system: {
    getDiagnostics: (): Promise<{
      appVersion: string
      electronVersion: string
      platform: string
      arch: string
      osRelease: string
    }> => ipcRenderer.invoke('system:getDiagnostics'),
    consumePendingDeepLink: (): Promise<string | null> => ipcRenderer.invoke('system:consumePendingDeepLink'),
    onDeepLink: (cb: (url: string) => void) => {
      const handle = (_event: Electron.IpcRendererEvent, url: string) => cb(url)
      ipcRenderer.on('deep-link', handle)
      return () => ipcRenderer.removeListener('deep-link', handle)
    }
  },

  updater: {
    getState: (): Promise<UpdateState> => ipcRenderer.invoke('updater:getState'),
    checkForUpdates: (): Promise<UpdateState> => ipcRenderer.invoke('updater:checkForUpdates'),
    downloadUpdate: (): Promise<{ success: boolean; error?: string }> => ipcRenderer.invoke('updater:downloadUpdate'),
    quitAndInstall: (): Promise<{ success: boolean; error?: string }> => ipcRenderer.invoke('updater:quitAndInstall'),
    openReleases: (url?: string): Promise<{ success: boolean; error?: string }> => ipcRenderer.invoke('updater:openReleases', url),
    onStatus: (cb: (payload: UpdateState) => void) => {
      const handle = (_event: Electron.IpcRendererEvent, payload: UpdateState) => cb(payload)
      ipcRenderer.on('updater:status', handle)
      return () => ipcRenderer.removeListener('updater:status', handle)
    },
  },

  // Portable Workspace Archive
  archive: {
    exportWorkspace: (options?: { exportedByUserId?: string }): Promise<{
      success: boolean
      canceled?: boolean
      filePath?: string
      bytes?: number
      mapDataCount?: number
      mapImageCount?: number
    }> => ipcRenderer.invoke('archive:exportWorkspace', options),
    importWorkspace: (options?: {
      targetUser?: {
        id: string
        email?: string | null
        username?: string | null
        displayName?: string | null
        avatarUrl?: string | null
      }
    }): Promise<{
      success: boolean
      canceled?: boolean
      restoredBooks?: number
      reassignedBooks?: number
      restoredMapData?: number
      restoredMapImages?: number
    }> => ipcRenderer.invoke('archive:importWorkspace', options),
  },

  // Auth
  auth: {
    storeUser: (user: unknown) => ipcRenderer.invoke('auth:storeUser', user),
    getStoredUser: (userId: string) => ipcRenderer.invoke('auth:getStoredUser', userId),
    countGuestBooks: (): Promise<number> => ipcRenderer.invoke('auth:countGuestBooks'),
    migrateGuestBooks: (targetUserId: string): Promise<{ migratedBooks: number; migratedVersions: number }> =>
      ipcRenderer.invoke('auth:migrateGuestBooks', targetUserId),
  },

  // Database Backup/Restore & Sync
  database: {
    getBuffer: () => ipcRenderer.invoke('database:getBuffer'),
    canAutoBackup: (userId: string) => ipcRenderer.invoke('database:canAutoBackup', userId),
    restoreBuffer: (buffer: Uint8Array) => ipcRenderer.invoke('database:restoreBuffer', buffer),
    getPendingSync: () => ipcRenderer.invoke('database:getPendingSync'),
    getPendingSyncCount: (): Promise<number> => ipcRenderer.invoke('database:getPendingSyncCount'),
    markSyncComplete: (id: string) => ipcRenderer.invoke('database:markSyncComplete', id),
    markSyncBatchComplete: (ids: string[]) => ipcRenderer.invoke('database:markSyncBatchComplete', ids),
    getEntityRow: (data: { entityType: string, entityId: string }) => ipcRenderer.invoke('database:getEntityRow', data),
    upsertEntityRow: (data: { entityType: string, row: any }) => ipcRenderer.invoke('database:upsertEntityRow', data),
    upsertCloudRow: (data: { entityType: string, row: any }) => ipcRenderer.invoke('database:upsertCloudRow', data),
  },

  // Books
  books: {
    getAll: (userId: string) => ipcRenderer.invoke('books:getAll', userId),
    getDeleted: (userId: string) => ipcRenderer.invoke('books:getDeleted', userId),
    getById: (id: string) => ipcRenderer.invoke('books:getById', id),
    create: (data: unknown) => ipcRenderer.invoke('books:create', data),
    update: (data: unknown) => ipcRenderer.invoke('books:update', data),
    delete: (id: string) => ipcRenderer.invoke('books:delete', id),
    restore: (id: string) => ipcRenderer.invoke('books:restore', id),
    permanentDelete: (id: string) => ipcRenderer.invoke('books:permanentDelete', id),
    emptyTrash: (userId: string): Promise<{ success: boolean; deletedCount: number }> =>
      ipcRenderer.invoke('books:emptyTrash', userId),
  },

  // Chapters
  chapters: {
    getByBook: (bookId: string) => ipcRenderer.invoke('chapters:getByBook', bookId),
    getById: (chapterId: string) => ipcRenderer.invoke('chapters:getById', chapterId),
    create: (data: { bookId: string; title: string }) => ipcRenderer.invoke('chapters:create', data),
    save: (data: { id: string; content: string; wordCount: number }) => ipcRenderer.invoke('chapters:save', data),
    rename: (data: { id: string; title: string }) => ipcRenderer.invoke('chapters:rename', data),
    update: (data: { id: string; title?: string; content?: string; wordCount?: number; chapterOrder?: number; synced?: number; cloud_id?: string }) => ipcRenderer.invoke('chapters:update', data),
    delete: (chapterId: string) => ipcRenderer.invoke('chapters:delete', chapterId),
    reorder: (chapters: Array<{ id: string; order: number }>) => ipcRenderer.invoke('chapters:reorder', chapters),
    getVersions: (chapterId: string) => ipcRenderer.invoke('chapters:getVersions', chapterId),
    saveVersion: (data: { chapterId: string; userId: string; content: string; wordCount: number; snapshotType: 'auto' | 'milestone'; milestoneName?: string }) => ipcRenderer.invoke('chapters:saveVersion', data),
    restoreVersion: (data: { chapterId: string; versionId: string; userId: string }) => ipcRenderer.invoke('chapters:restoreVersion', data)
  },

  // Editor / Workspace
  editor: {
    getWorkspaceState: (userId: string) => ipcRenderer.invoke('editor:getWorkspaceState', userId),
    saveWorkspaceState: (data: unknown) => ipcRenderer.invoke('editor:saveWorkspaceState', data),
  },

  // Settings
  settings: {
    get: (userId: string) => ipcRenderer.invoke('settings:get', userId),
    update: (data: unknown) => ipcRenderer.invoke('settings:update', data),
  },

  // Worldbuilding
  characters: {
    getByBook: (bookId: string) => ipcRenderer.invoke('characters:getByBook', bookId),
    getById: (id: string) => ipcRenderer.invoke('characters:getById', id),
    create: (data: unknown) => ipcRenderer.invoke('characters:create', data),
    update: (data: unknown) => ipcRenderer.invoke('characters:update', data),
    delete: (id: string) => ipcRenderer.invoke('characters:delete', id),
  },

  referencePages: {
    load: (data: Pick<SaveReferencePage, 'id' | 'kind'>): Promise<ReferenceDetails> => ipcRenderer.invoke('referencePages:load', data),
    loadByBook: (bookId: string): Promise<Array<{ kind: SaveReferencePage['kind']; entity_id: string; details: ReferenceDetails }>> =>
      ipcRenderer.invoke('referencePages:loadByBook', bookId),
    save: (data: SaveReferencePage) => ipcRenderer.invoke('referencePages:save', data),
  },
  maps: {
    list: (bookId: string): Promise<BookMap[]> => ipcRenderer.invoke('maps:list', bookId),
    create: (data: { bookId: string; name: string }): Promise<BookMap> => ipcRenderer.invoke('maps:create', data),
    rename: (data: { mapId: string; name: string }): Promise<BookMap> => ipcRenderer.invoke('maps:rename', data),
    delete: (mapId: string): Promise<void> => ipcRenderer.invoke('maps:delete', mapId),
    load: (mapId: string): Promise<{ pins: MapPin[]; image: MapImage | null }> => ipcRenderer.invoke('maps:load', mapId),
    setImage: (data: { mapId: string; bytes: Uint8Array }): Promise<void> => ipcRenderer.invoke('maps:setImage', data),
    savePin: (data: MapPin & { mapId: string }): Promise<MapPin> => ipcRenderer.invoke('maps:savePin', data),
    removePin: (data: { mapId: string; locationId: string }): Promise<void> => ipcRenderer.invoke('maps:removePin', data),
    loadFeatures: (mapId: string): Promise<string | null> => ipcRenderer.invoke('maps:loadFeatures', mapId),
    saveFeatures: (data: { mapId: string; payload: string }): Promise<void> => ipcRenderer.invoke('maps:saveFeatures', data),
  },
  locations: {
    getByBook: (bookId: string) => ipcRenderer.invoke('locations:getByBook', bookId),
    getById: (id: string) => ipcRenderer.invoke('locations:getById', id),
    create: (data: unknown) => ipcRenderer.invoke('locations:create', data),
    update: (data: unknown) => ipcRenderer.invoke('locations:update', data),
    delete: (id: string) => ipcRenderer.invoke('locations:delete', id),
  },

  notes: {
    getByBook: (bookId: string) => ipcRenderer.invoke('notes:getByBook', bookId),
    getById: (id: string) => ipcRenderer.invoke('notes:getById', id),
    create: (data: unknown) => ipcRenderer.invoke('notes:create', data),
    update: (data: unknown) => ipcRenderer.invoke('notes:update', data),
    delete: (id: string) => ipcRenderer.invoke('notes:delete', id),
  },

  timeline: {
    getByBook: (bookId: string) => ipcRenderer.invoke('timeline:getByBook', bookId),
    getById: (id: string) => ipcRenderer.invoke('timeline:getById', id),
    create: (data: unknown) => ipcRenderer.invoke('timeline:create', data),
    update: (data: unknown) => ipcRenderer.invoke('timeline:update', data),
    delete: (id: string) => ipcRenderer.invoke('timeline:delete', id),
    reorder: (events: unknown) => ipcRenderer.invoke('timeline:reorder', events),
  },

  search: {
    global: (data: SearchRequest): Promise<SearchResult[]> => ipcRenderer.invoke('search:global', data),
    locationReferences: (locationId: string): Promise<LocationChapterReference[]> =>
      ipcRenderer.invoke('search:locationReferences', locationId),
  },

  export: {
    audiobookFolder: (): Promise<{ token: string; directory: string } | null> => ipcRenderer.invoke('export:audiobookFolder'),
    audiobookChapter: (token: string, title: string, clips: ArrayBuffer[]): Promise<string> => ipcRenderer.invoke('export:audiobookChapter', token, title, clips),
    book: (bookId: string, authorName: string | undefined, options: ExportBookOptions): Promise<ExportBookResult> =>
      ipcRenderer.invoke('export:book', { bookId, authorName, ...options }),
    openFile: (filePath: string): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke('export:openFile', filePath),
    showInFolder: (filePath: string): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke('export:showInFolder', filePath),
  },

  entities: {
    reorder: (data: { table: string, items: Array<{ id: string, sort_order: number }> }) => ipcRenderer.invoke('entities:reorder', data)
  },

  // Plugins
  plugins: {
    getAll: () => ipcRenderer.invoke('plugins:getAll'),
    save: (data: { name: string, code: string }) => ipcRenderer.invoke('plugins:save', data),
    delete: (id: string) => ipcRenderer.invoke('plugins:delete', id),
  },

  // Comments
  comments: {
    getByChapter: (chapterId: string) => ipcRenderer.invoke('comments:getByChapter', chapterId),
    create: (data: { chapterId: string, content: string, quote: string }) => ipcRenderer.invoke('comments:create', data),
    resolve: (id: string) => ipcRenderer.invoke('comments:resolve', id),
    delete: (id: string) => ipcRenderer.invoke('comments:delete', id),
  },

  // Codex
  codex: {
    getByBook: (bookId: string) => ipcRenderer.invoke('codex:getByBook', bookId),
    getById: (id: string) => ipcRenderer.invoke('codex:getById', id),
    create: (data: { bookId: string; title: string }) => ipcRenderer.invoke('codex:create', data),
    update: (data: any) => ipcRenderer.invoke('codex:update', data),
    delete: (id: string) => ipcRenderer.invoke('codex:delete', id),
  },

  // Wiki
  wiki: {
    getByBook: (bookId: string) => ipcRenderer.invoke('wiki:getByBook', bookId),
    getById: (id: string) => ipcRenderer.invoke('wiki:getById', id),
    create: (data: { bookId: string; title: string }) => ipcRenderer.invoke('wiki:create', data),
    update: (data: any) => ipcRenderer.invoke('wiki:update', data),
    delete: (id: string) => ipcRenderer.invoke('wiki:delete', id),
  },

  // Organizations
  organizations: {
    getByBook: (bookId: string) => ipcRenderer.invoke('organizations:getByBook', bookId),
    getById: (id: string) => ipcRenderer.invoke('organizations:getById', id),
    create: (data: { bookId: string; title: string }) => ipcRenderer.invoke('organizations:create', data),
    update: (data: any) => ipcRenderer.invoke('organizations:update', data),
    delete: (id: string) => ipcRenderer.invoke('organizations:delete', id),
  },

  // World Rules
  worldRules: {
    getByBook: (bookId: string) => ipcRenderer.invoke('worldRules:getByBook', bookId),
    getById: (id: string) => ipcRenderer.invoke('worldRules:getById', id),
    create: (data: { bookId: string; title: string }) => ipcRenderer.invoke('worldRules:create', data),
    update: (data: any) => ipcRenderer.invoke('worldRules:update', data),
    delete: (id: string) => ipcRenderer.invoke('worldRules:delete', id),
  },

  // Story Bible (AI Intelligence Layer)
  storyBible: {
    getByBook: (bookId: string) => ipcRenderer.invoke('storyBible:getByBook', bookId),
    upsert: (data: any) => ipcRenderer.invoke('storyBible:upsert', data),
  },

  characterProfiles: {
    getByCharacter: (characterId: string) => ipcRenderer.invoke('characterProfiles:getByCharacter', characterId),
    upsert: (data: any) => ipcRenderer.invoke('characterProfiles:upsert', data),
  },

  locationProfiles: {
    getByLocation: (locationId: string) => ipcRenderer.invoke('locationProfiles:getByLocation', locationId),
    upsert: (data: any) => ipcRenderer.invoke('locationProfiles:upsert', data),
  },

  organizationProfiles: {
    getByOrganization: (organizationId: string) => ipcRenderer.invoke('organizationProfiles:getByOrganization', organizationId),
    upsert: (data: any) => ipcRenderer.invoke('organizationProfiles:upsert', data),
  },

  loreEntries: {
    getByCodex: (codexId: string) => ipcRenderer.invoke('loreEntries:getByCodex', codexId),
    upsert: (data: any) => ipcRenderer.invoke('loreEntries:upsert', data),
  },

  // Phase 8: Character Voice Intelligence
  characterVoice: {
    getProfile: (characterId: string) => ipcRenderer.invoke('characterVoice:getProfile', characterId),
    upsertProfile: (data: any) => ipcRenderer.invoke('characterVoice:upsertProfile', data),
  },
  speechPatterns: {
    getByCharacter: (characterId: string) => ipcRenderer.invoke('speechPatterns:getByCharacter', characterId),
    create: (data: { character_id: string; pattern_description: string }) => ipcRenderer.invoke('speechPatterns:create', data),
    delete: (id: string) => ipcRenderer.invoke('speechPatterns:delete', id),
  },
  dialogueSamples: {
    getByCharacter: (characterId: string) => ipcRenderer.invoke('dialogueSamples:getByCharacter', characterId),
    create: (data: { character_id: string; sample_text: string; context: string }) => ipcRenderer.invoke('dialogueSamples:create', data),
    delete: (id: string) => ipcRenderer.invoke('dialogueSamples:delete', id),
  },

  // Phase 9: Emotional Intelligence
  chapterEmotions: {
    getByChapter: (chapterId: string) => ipcRenderer.invoke('chapterEmotions:getByChapter', chapterId),
    upsert: (data: any) => ipcRenderer.invoke('chapterEmotions:upsert', data),
  },
  sceneEmotions: {
    getByChapter: (chapterId: string) => ipcRenderer.invoke('sceneEmotions:getByChapter', chapterId),
    create: (data: { chapter_id: string; scene_description: string; primary_emotion: string; intensity: number }) => ipcRenderer.invoke('sceneEmotions:create', data),
    delete: (id: string) => ipcRenderer.invoke('sceneEmotions:delete', id),
  },

  // Phase 10: Continuity Engine
  continuityEvents: {
    getByChapter: (chapterId: string) => ipcRenderer.invoke('continuityEvents:getByChapter', chapterId),
    create: (data: { chapter_id: string; description: string; event_type?: string; entity_id?: string }) => ipcRenderer.invoke('continuityEvents:create', data),
    delete: (id: string) => ipcRenderer.invoke('continuityEvents:delete', id),
  },
  continuityWarnings: {
    getByChapter: (chapterId: string) => ipcRenderer.invoke('continuityWarnings:getByChapter', chapterId),
    create: (data: { chapter_id: string; warning_description: string; severity?: string }) => ipcRenderer.invoke('continuityWarnings:create', data),
    resolve: (id: string) => ipcRenderer.invoke('continuityWarnings:resolve', id),
    delete: (id: string) => ipcRenderer.invoke('continuityWarnings:delete', id),
  },

  // Phase 11: Style Intelligence
  styleProfiles: {
    getByBook: (bookId: string) => ipcRenderer.invoke('styleProfiles:getByBook', bookId),
    upsert: (data: any) => ipcRenderer.invoke('styleProfiles:upsert', data),
  },
  chapterMetrics: {
    getByChapter: (chapterId: string) => ipcRenderer.invoke('chapterMetrics:getByChapter', chapterId),
    upsert: (data: any) => ipcRenderer.invoke('chapterMetrics:upsert', data),
  },

  // Phase 12: Relationship Intelligence
  relationships: {
    getByBook: (bookId: string) => ipcRenderer.invoke('relationships:getByBook', bookId),
    upsert: (data: any) => ipcRenderer.invoke('relationships:upsert', data),
    delete: (id: string) => ipcRenderer.invoke('relationships:delete', id),
  },
  relationshipEvents: {
    getByRelationship: (relationshipId: string) => ipcRenderer.invoke('relationshipEvents:getByRelationship', relationshipId),
    create: (data: any) => ipcRenderer.invoke('relationshipEvents:create', data),
    delete: (id: string) => ipcRenderer.invoke('relationshipEvents:delete', id),
  },
  relationshipStates: {
    getByRelationship: (relationshipId: string) => ipcRenderer.invoke('relationshipStates:getByRelationship', relationshipId),
    upsert: (data: any) => ipcRenderer.invoke('relationshipStates:upsert', data),
  },

  // Phase 13: Timeline Intelligence
  timelineSettings: {
    get: (bookId: string) => ipcRenderer.invoke('timelineSettings:get', bookId),
    upsert: (data: any) => ipcRenderer.invoke('timelineSettings:upsert', data),
  },
  timelineEvents: {
    getByBook: (bookId: string) => ipcRenderer.invoke('timeline:getByBook', bookId),
    getAnalysis: (bookId: string, inputKey: string) => ipcRenderer.invoke('timeline:getAnalysis', bookId, inputKey),
    saveAnalysis: (bookId: string, inputKey: string, events: AnalyzedTimelineEvent[]) => ipcRenderer.invoke('timeline:saveAnalysis', bookId, inputKey, events),
    getById: (id: string) => ipcRenderer.invoke('timeline:getById', id),
    create: (data: any) => ipcRenderer.invoke('timeline:create', data),
    update: (data: any) => ipcRenderer.invoke('timeline:update', data),
    delete: (id: string) => ipcRenderer.invoke('timeline:delete', id),
  },

  // Phase 14: Story Intelligence
  storyAnalysis: {
    get: (bookId: string) => ipcRenderer.invoke('storyIntelligence:getStoryAnalysis', bookId),
    upsert: (data: any) => ipcRenderer.invoke('storyIntelligence:upsertStoryAnalysis', data),
  },
  arcAnalysis: {
    getByBook: (bookId: string) => ipcRenderer.invoke('storyIntelligence:getArcAnalysis', bookId),
    upsert: (data: any) => ipcRenderer.invoke('storyIntelligence:upsertArcAnalysis', data),
  },
  pacingAnalysis: {
    get: (bookId: string) => ipcRenderer.invoke('storyIntelligence:getPacingAnalysis', bookId),
    upsert: (data: any) => ipcRenderer.invoke('storyIntelligence:upsertPacingAnalysis', data),
  },
  emotionAnalysis: {
    get: (bookId: string) => ipcRenderer.invoke('storyIntelligence:getEmotionAnalysis', bookId),
    upsert: (data: any) => ipcRenderer.invoke('storyIntelligence:upsertEmotionAnalysis', data),
  },
  chapterStatistics: {
    getByBook: (bookId: string) => ipcRenderer.invoke('storyIntelligence:getChapterStatistics', bookId),
    upsert: (data: any) => ipcRenderer.invoke('storyIntelligence:upsertChapterStatistics', data),
  },

  // Timeline Record (Verse Timeline)
  verseTimeline: {
    getByBook: (bookId: string) => ipcRenderer.invoke('verseTimeline:getByBook', bookId),
    getById: (id: string) => ipcRenderer.invoke('verseTimeline:getById', id),
    create: (data: any) => ipcRenderer.invoke('verseTimeline:create', data),
    update: (data: any) => ipcRenderer.invoke('verseTimeline:update', data),
    delete: (id: string) => ipcRenderer.invoke('verseTimeline:delete', id),
  },

  // Workspace Themes & Disk Assets
  themes: {
    saveAsset: (bytes: Uint8Array): Promise<{ assetId: string; mime: string; dataUrl: string }> =>
      ipcRenderer.invoke('themes:saveAsset', bytes),
    loadAsset: (assetId: string): Promise<string | null> =>
      ipcRenderer.invoke('themes:loadAsset', assetId),
    deleteAsset: (assetId: string): Promise<void> =>
      ipcRenderer.invoke('themes:deleteAsset', assetId),
    loadCustom: (): Promise<string | null> =>
      ipcRenderer.invoke('themes:loadCustom'),
    saveCustom: (payload: string): Promise<void> =>
      ipcRenderer.invoke('themes:saveCustom', payload),
  }
}

contextBridge.exposeInMainWorld('api', api)

export type ElectronAPI = typeof api & { isMock?: true }
