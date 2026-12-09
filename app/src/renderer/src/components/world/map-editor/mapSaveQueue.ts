export type MapSaveStatus = 'saved' | 'saving' | 'unsaved'

export interface MapSaveQueue {
  enqueue: (payload: string) => void
  flush: () => Promise<boolean>
  hasPending: () => boolean
}

/**
 * Serialized map-layer persistence queue that retains the newest dirty payload
 * when a disk write fails so edits are never silently discarded and can be retried
 * or awaited on application close.
 */
export function createMapSaveQueue(
  writer: (payload: string) => Promise<void>,
  onStatusChange?: (status: MapSaveStatus) => void,
): MapSaveQueue {
  let pendingPayload: string | null = null
  let activeFlight: Promise<boolean> | null = null
  let status: MapSaveStatus = 'saved'

  function updateStatus(next: MapSaveStatus) {
    if (next === status) return
    status = next
    onStatusChange?.(next)
  }

  const runLoop = async (): Promise<boolean> => {
    while (pendingPayload !== null) {
      const payload = pendingPayload
      pendingPayload = null
      try {
        await writer(payload)
      } catch {
        // Restore failed payload only if no newer edit superseded it during the write
        if (pendingPayload === null) {
          pendingPayload = payload
        }
        return false
      }
    }
    return true
  }

  const flush = async (): Promise<boolean> => {
    if (activeFlight) {
      const prevOk = await activeFlight
      if (!prevOk) return false
      if (pendingPayload === null) return true
    }
    if (pendingPayload === null) return true
    updateStatus('saving')
    const flight = runLoop().then(ok => {
      if (!ok) updateStatus('unsaved')
      return ok
    }).finally(() => {
      if (activeFlight === flight) {
        activeFlight = null
        if (pendingPayload === null) updateStatus('saved')
      }
    })
    activeFlight = flight
    return flight
  }

  return {
    enqueue(payload: string) {
      pendingPayload = payload
      updateStatus('saving')
    },
    flush,
    hasPending() {
      return pendingPayload !== null || activeFlight !== null
    },
  }
}

const mapSaveFlushers = new Map<string, () => Promise<boolean>>()

export function registerMapSaveFlusher(id: string, flusher: () => Promise<boolean>): () => void {
  mapSaveFlushers.set(id, flusher)
  return () => {
    if (mapSaveFlushers.get(id) === flusher) {
      mapSaveFlushers.delete(id)
    }
  }
}

/** Await all registered map editors to persist dirty layers (used on window close). */
export async function flushMapSaves(): Promise<boolean> {
  if (mapSaveFlushers.size === 0) return true
  const results = await Promise.allSettled(Array.from(mapSaveFlushers.values()).map((fn) => fn()))
  return results.every((res) => res.status === 'fulfilled' && res.value === true)
}
