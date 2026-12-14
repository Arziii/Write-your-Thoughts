import TerrainPrepWorker from './terrainPrep.worker?worker&inline'
import type { TerrainTile } from './seamlessTerrain'
import type { TerrainPrepRequest, TerrainPrepResponse } from './terrainPrep.worker'
import {
  computeProceduralBiomePixels,
  finalizeProceduralBiomeTile,
  finalizeTerrainSurfaceTile,
  getCachedProceduralBiomeTile,
  makeProceduralBiomeTile,
  makeTerrainSurface,
  resolveTerrainName,
  terrainSurfaceKey,
} from './terrainSurface'
import type { TerrainSurface } from './terrainSurface'

type PendingEntry = {
  resolve: (response: TerrainPrepResponse) => void
  reject: (reason?: unknown) => void
}

export type TerrainPrepStats = {
  workerActive: boolean
  workerRequests: number
  syncFallbacks: number
  inFlight: number
}

export type WorkerLike = {
  onmessage: ((event: MessageEvent<TerrainPrepResponse>) => void) | null
  onerror: ((event: ErrorEvent) => void) | null
  postMessage: (message: TerrainPrepRequest) => void
  terminate: () => void
}

export function createTerrainPrepClient(workerFactory?: () => WorkerLike) {
  let worker: WorkerLike | null = null
  let workerDisabled = false
  let nextId = 1
  let activeConsumers = 0
  let workerRequests = 0
  let syncFallbacks = 0
  const pending = new Map<number, PendingEntry>()
  const inFlightBiome = new Map<string, Promise<TerrainTile | null>>()
  const inFlightSurface = new Map<string, Promise<TerrainTile | null>>()

  function failAllPending(reason: Error) {
    for (const [id, entry] of pending) {
      pending.delete(id)
      entry.reject(reason)
    }
  }

  function ensureWorker(): WorkerLike | null {
    if (workerDisabled) return null
    if (worker) return worker
    if (!workerFactory && typeof Worker === 'undefined') {
      workerDisabled = true
      return null
    }
    try {
      const instance = workerFactory
        ? workerFactory()
        : (new TerrainPrepWorker() as unknown as WorkerLike)
      instance.onmessage = (event) => {
        const msg = event.data
        const entry = pending.get(msg.id)
        if (!entry) return
        pending.delete(msg.id)
        entry.resolve(msg)
      }
      instance.onerror = (err) => {
        workerDisabled = true
        if (worker === instance) worker = null
        try {
          instance.terminate()
        } catch {
          // ignore
        }
        failAllPending(new Error(err?.message || 'Terrain prep worker error'))
      }
      worker = instance
      return worker
    } catch {
      workerDisabled = true
      return null
    }
  }

  function sendRequest(request: TerrainPrepRequest): Promise<TerrainPrepResponse> | null {
    const active = ensureWorker()
    if (!active) return null
    workerRequests += 1
    return new Promise<TerrainPrepResponse>((resolve, reject) => {
      pending.set(request.id, { resolve, reject })
      try {
        active.postMessage(request)
      } catch (err) {
        pending.delete(request.id)
        workerDisabled = true
        reject(err)
      }
    })
  }

  async function requestBiomeTile(name: string, signal?: AbortSignal): Promise<TerrainTile | null> {
    if (signal?.aborted) return null
    const canonical = resolveTerrainName(name)
    const cached = getCachedProceduralBiomeTile(canonical)
    if (cached) return cached

    let shared = inFlightBiome.get(canonical)
    if (!shared) {
      shared = (async () => {
        try {
          const responsePromise = sendRequest({
            id: nextId++,
            kind: 'biome',
            terrain: canonical,
          })
          let response: TerrainPrepResponse | null = null
          try {
            response = responsePromise ? await responsePromise : null
          } catch {
            if (signal?.aborted) return null
            response = null
          }
          if (!response) {
            syncFallbacks += 1
            if (typeof document !== 'undefined') return makeProceduralBiomeTile(canonical)
            const computed = computeProceduralBiomePixels(canonical)
            return {
              url: '',
              pixels: {
                data: computed.pixels,
                width: computed.width,
                height: computed.height,
                colorSpace: 'srgb',
              } as ImageData,
            }
          }
          if (!response.ok || response.kind !== 'biome') {
            throw new Error(response.ok ? 'Unexpected worker response' : response.error)
          }
          const bytes = new Uint8ClampedArray(response.pixelsBuffer)
          if (typeof document === 'undefined') {
            return {
              url: '',
              pixels: {
                data: bytes,
                width: response.width,
                height: response.height,
                colorSpace: 'srgb',
              } as ImageData,
            }
          }
          return finalizeProceduralBiomeTile(
            response.canonicalName,
            response.width,
            response.height,
            response.seed,
            bytes
          )
        } finally {
          inFlightBiome.delete(canonical)
        }
      })()
      inFlightBiome.set(canonical, shared)
    }

    const tile = await shared
    return signal?.aborted ? null : tile
  }

  async function requestTerrainSurface(
    surface: TerrainSurface,
    signal?: AbortSignal
  ): Promise<TerrainTile | null> {
    if (signal?.aborted) return null
    const key = terrainSurfaceKey(surface)
    let shared = inFlightSurface.get(key)
    if (!shared) {
      shared = (async () => {
        try {
          const responsePromise = sendRequest({
            id: nextId++,
            kind: 'surface',
            surface,
          })
          let response: TerrainPrepResponse | null = null
          try {
            response = responsePromise ? await responsePromise : null
          } catch {
            if (signal?.aborted) return null
            response = null
          }
          if (!response) {
            syncFallbacks += 1
            const tile = await makeTerrainSurface(surface, () => Boolean(signal?.aborted))
            return tile ?? null
          }
          if (!response.ok || response.kind !== 'surface') {
            throw new Error(response.ok ? 'Unexpected worker response' : response.error)
          }
          const pixels = new Uint8ClampedArray(response.pixelsBuffer)
          const elevation = new Float32Array(response.elevationBuffer)
          if (typeof document === 'undefined') {
            return {
              url: '',
              pixels: {
                data: pixels,
                width: response.width,
                height: response.height,
                colorSpace: 'srgb',
              } as ImageData,
              elevation,
            }
          }
          return finalizeTerrainSurfaceTile(response.width, response.height, pixels, elevation)
        } finally {
          inFlightSurface.delete(key)
        }
      })()
      inFlightSurface.set(key, shared)
    }

    const tile = await shared
    return signal?.aborted ? null : tile
  }

  function dispose() {
    if (worker) {
      worker.onmessage = null
      worker.onerror = null
      try {
        worker.terminate()
      } catch {
        // ignore
      }
      worker = null
    }
    failAllPending(new Error('Terrain prep worker disposed'))
    inFlightBiome.clear()
    inFlightSurface.clear()
    workerDisabled = false
  }

  function acquire() {
    activeConsumers += 1
    return () => {
      activeConsumers = Math.max(0, activeConsumers - 1)
      if (activeConsumers === 0) dispose()
    }
  }

  function getStats(): TerrainPrepStats {
    return {
      workerActive: Boolean(worker),
      workerRequests,
      syncFallbacks,
      inFlight: pending.size,
    }
  }

  return {
    requestBiomeTile,
    requestTerrainSurface,
    dispose,
    acquire,
    getStats,
  }
}

const defaultClient = createTerrainPrepClient()

export function requestBiomeTileAsync(name: string, signal?: AbortSignal) {
  return defaultClient.requestBiomeTile(name, signal)
}

export function requestTerrainSurfaceAsync(surface: TerrainSurface, signal?: AbortSignal) {
  return defaultClient.requestTerrainSurface(surface, signal)
}

export function acquireTerrainPrepWorker() {
  return defaultClient.acquire()
}

export function disposeTerrainPrepWorker() {
  defaultClient.dispose()
}

export function getTerrainPrepStats() {
  return defaultClient.getStats()
}
