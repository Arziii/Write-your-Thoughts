export const GITHUB_REPO_OWNER = 'Arziii'
export const GITHUB_REPO_NAME = 'Write-your-Thoughts'
export const GITHUB_RELEASES_URL = `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases`
export const GITHUB_LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases/latest`

const MAX_RELEASE_NOTES_LENGTH = 4000

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error'
  | 'unsupported'

export interface UpdateProgress {
  percent: number
  transferred: number
  total: number
  bytesPerSecond: number
}

export interface UpdateState {
  status: UpdateStatus
  currentVersion: string
  availableVersion: string | null
  releaseName: string | null
  releaseDate: string | null
  releaseNotes: string | null
  releaseUrl: string
  downloadUrl: string | null
  canAutoInstall: boolean
  checkedAt: string | null
  progress: UpdateProgress | null
  message: string | null
}

export function createInitialUpdateState(currentVersion: string): UpdateState {
  return {
    status: 'idle',
    currentVersion: normalizeVersion(currentVersion) || '0.0.0',
    availableVersion: null,
    releaseName: null,
    releaseDate: null,
    releaseNotes: null,
    releaseUrl: GITHUB_RELEASES_URL,
    downloadUrl: null,
    canAutoInstall: false,
    checkedAt: null,
    progress: null,
    message: null,
  }
}

export function normalizeVersion(raw: string): string {
  return String(raw || '').trim().replace(/^[vV]+/, '')
}

interface ParsedSemver {
  core: [number, number, number]
  prerelease: string[]
}

function parseSemver(raw: string): ParsedSemver | null {
  const cleaned = normalizeVersion(raw).split('+')[0]
  const match = cleaned.match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?$/)
  if (!match) return null
  return {
    core: [Number(match[1]), Number(match[2] ?? 0), Number(match[3] ?? 0)],
    prerelease: match[4] ? match[4].split('.').filter(Boolean) : [],
  }
}

export function compareSemver(a: string, b: string): number {
  const parsedA = parseSemver(a)
  const parsedB = parseSemver(b)
  if (!parsedA || !parsedB) {
    const normA = normalizeVersion(a)
    const normB = normalizeVersion(b)
    if (normA === normB) return 0
    return normA.localeCompare(normB, undefined, { numeric: true }) > 0 ? 1 : -1
  }

  for (let i = 0; i < 3; i++) {
    if (parsedA.core[i] !== parsedB.core[i]) {
      return parsedA.core[i] > parsedB.core[i] ? 1 : -1
    }
  }

  const preA = parsedA.prerelease
  const preB = parsedB.prerelease
  if (preA.length === 0 && preB.length === 0) return 0
  if (preA.length === 0) return 1
  if (preB.length === 0) return -1

  const len = Math.max(preA.length, preB.length)
  for (let i = 0; i < len; i++) {
    if (i >= preA.length) return -1
    if (i >= preB.length) return 1
    const partA = preA[i]
    const partB = preB[i]
    if (partA === partB) continue
    const numA = /^\d+$/.test(partA)
    const numB = /^\d+$/.test(partB)
    if (numA && numB) return Number(partA) > Number(partB) ? 1 : -1
    if (numA !== numB) return numA ? -1 : 1
    return partA > partB ? 1 : -1
  }
  return 0
}

function stripHtmlTags(text: string): string {
  return text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
}

export function formatReleaseNotes(raw: unknown): string | null {
  let combined = ''
  if (typeof raw === 'string') {
    combined = raw
  } else if (Array.isArray(raw)) {
    combined = raw
      .map((entry) => {
        if (typeof entry === 'string') return entry
        if (entry && typeof entry === 'object') {
          const item = entry as { version?: unknown; note?: unknown }
          const note = typeof item.note === 'string' ? item.note : ''
          const version = typeof item.version === 'string' && item.version.trim() ? `v${normalizeVersion(item.version)}\n` : ''
          return note ? `${version}${note}` : ''
        }
        return ''
      })
      .filter(Boolean)
      .join('\n\n')
  }
  if (!combined.trim()) return null

  const cleaned = stripHtmlTags(combined)
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (!cleaned) return null
  if (cleaned.length <= MAX_RELEASE_NOTES_LENGTH) return cleaned
  return cleaned.slice(0, MAX_RELEASE_NOTES_LENGTH - 1).trimEnd() + '…'
}

export function isAllowedGitHubReleaseUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string') return false
  const trimmed = rawUrl.trim()
  if (!trimmed) return false
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:') return false
    if (parsed.hostname.toLowerCase() !== 'github.com') return false
    if (parsed.username || parsed.password) return false
    const expectedPrefix = `/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/`.toLowerCase()
    return parsed.pathname.toLowerCase().startsWith(expectedPrefix)
  } catch {
    return false
  }
}
