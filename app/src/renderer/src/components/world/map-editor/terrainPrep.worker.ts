import { computeProceduralBiomePixels, computeTerrainSurfaceBuffers } from './terrainSurface'
import type { TerrainSurface } from './terrainSurface'

export type TerrainPrepRequest =
  | { id: number; kind: 'biome'; terrain: string }
  | { id: number; kind: 'surface'; surface: TerrainSurface }

export type TerrainPrepResponse =
  | {
      id: number
      ok: true
      kind: 'biome'
      canonicalName: string
      width: number
      height: number
      seed: number
      pixelsBuffer: ArrayBuffer
    }
  | {
      id: number
      ok: true
      kind: 'surface'
      width: number
      height: number
      pixelsBuffer: ArrayBuffer
      elevationBuffer: ArrayBuffer
    }
  | {
      id: number
      ok: false
      error: string
    }

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<TerrainPrepRequest>) => void) | null
  postMessage: (message: TerrainPrepResponse, transfer?: Transferable[]) => void
}

workerScope.onmessage = (event) => {
  const req = event.data
  try {
    if (req.kind === 'biome') {
      const result = computeProceduralBiomePixels(req.terrain)
      const pixelsBuffer = result.pixels.buffer as ArrayBuffer
      workerScope.postMessage(
        {
          id: req.id,
          ok: true,
          kind: 'biome',
          canonicalName: result.canonicalName,
          width: result.width,
          height: result.height,
          seed: result.seed,
          pixelsBuffer,
        },
        [pixelsBuffer]
      )
      return
    }
    const result = computeTerrainSurfaceBuffers(req.surface)
    const pixelsBuffer = result.pixels.buffer as ArrayBuffer
    const elevationBuffer = result.elevation.buffer as ArrayBuffer
    workerScope.postMessage(
      {
        id: req.id,
        ok: true,
        kind: 'surface',
        width: result.width,
        height: result.height,
        pixelsBuffer,
        elevationBuffer,
      },
      [pixelsBuffer, elevationBuffer]
    )
  } catch (err) {
    workerScope.postMessage({
      id: req.id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    })
  }
}
