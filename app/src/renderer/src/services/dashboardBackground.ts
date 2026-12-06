export const DASHBOARD_COVER_EVENT = 'wyt-dashboard-cover-changed'

export function dashboardCoverStorageKey(userId: string): string {
  return `dashboardCover_${userId}`
}

/**
 * Resolves the effective Dashboard background image URL.
 * An explicit empty string (`''`) stored locally overrides any stale cloud metadata
 * so resetting to default stays honored offline.
 */
export function resolveDashboardCover(
  storedLocalValue: string | null,
  cloudCoverUrl?: string | null
): string {
  if (storedLocalValue === '') return ''
  if (storedLocalValue && storedLocalValue.trim().length > 0) return storedLocalValue
  return cloudCoverUrl?.trim() || ''
}

export function getDashboardCover(
  userId?: string | null,
  cloudCoverUrl?: string | null
): string {
  if (!userId) return resolveDashboardCover(null, cloudCoverUrl)
  try {
    const localVal = localStorage.getItem(dashboardCoverStorageKey(userId))
    return resolveDashboardCover(localVal, cloudCoverUrl)
  } catch {
    return resolveDashboardCover(null, cloudCoverUrl)
  }
}

export function saveLocalDashboardCover(userId: string, url: string): boolean {
  try {
    localStorage.setItem(dashboardCoverStorageKey(userId), url)
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(DASHBOARD_COVER_EVENT))
    }
    return true
  } catch {
    return false
  }
}
