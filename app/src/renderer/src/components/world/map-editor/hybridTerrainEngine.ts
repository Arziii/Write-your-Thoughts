import { atlasHeight, atlasWidth } from './atlasPaths'
import { TerrainCompositor } from './terrainBlend'
import type { TerrainFeature, TerrainTextures } from './terrainBlend'
import { WebGL2TerrainRenderer, type GpuDiagnostics } from './terrainGpuRenderer'

export type TerrainEngineMode = 'auto' | 'gpu' | 'cpu'
export type ActiveTerrainBackend = 'webgl2' | 'cpu'

export type TerrainRenderArgs = {
  scene: TerrainFeature[]
  draft: TerrainFeature | null
  textures: TerrainTextures
  surfaces: TerrainTextures
}

export type TerrainEngineDiagnostics = {
  mode: TerrainEngineMode
  activeBackend: ActiveTerrainBackend
  fallbackReason: string | null
  gpu: GpuDiagnostics | null
  hasDisplayCanvas: boolean
  pendingFrame: boolean
  lastFrameMs: number
  lastBlitMs: number
  frameCount: number
  cpuFallbackRenders: number
}

export type GpuVsCpuParityReport = {
  comparedPixels: number
  meanAbsChannelDiff: number
  p99AbsChannelDiff: number
  maxAbsChannelDiff: number
  pctWithin6: number
  gpuMs: number
  cpuMs: number
}

type HybridTerrainEngineOptions = {
  mode?: TerrainEngineMode
  allowSoftwareGpuForTest?: boolean
  gpuFactory?: (hooks: {
    onContextLost: () => void
    onContextRestored: () => void
  }) => WebGL2TerrainRenderer | null
  cpuFactory?: (canvas: HTMLCanvasElement) => TerrainCompositor
  cpuCanvasFactory?: () => HTMLCanvasElement | null
}

function defaultCpuCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = atlasWidth
  canvas.height = atlasHeight
  return canvas
}

export class HybridTerrainEngine {
  private mode: TerrainEngineMode
  private activeBackend: ActiveTerrainBackend
  private fallbackReason: string | null = null
  private readonly allowSoftwareGpuForTest: boolean
  private readonly gpuFactory: NonNullable<HybridTerrainEngineOptions['gpuFactory']>
  private readonly cpuFactory: NonNullable<HybridTerrainEngineOptions['cpuFactory']>
  private readonly cpuCanvasFactory: NonNullable<HybridTerrainEngineOptions['cpuCanvasFactory']>

  private gpu: WebGL2TerrainRenderer | null = null
  private gpuAttempted = false
  private cpu: TerrainCompositor | null = null
  private cpuBackingCanvas: HTMLCanvasElement | null = null

  private displayCanvas: HTMLCanvasElement | null = null
  private displayCtx: CanvasRenderingContext2D | null = null

  private latestArgs: TerrainRenderArgs | null = null
  private dirtyPending = false
  private needsFullBlit = true
  private rafId: number | null = null
  private idleResolvers: Array<() => void> = []

  private lastFrameMs = 0
  private lastBlitMs = 0
  private frameCount = 0
  private cpuFallbackRenders = 0
  private disposed = false

  constructor(options?: HybridTerrainEngineOptions) {
    this.mode = options?.mode ?? 'auto'
    this.allowSoftwareGpuForTest = Boolean(options?.allowSoftwareGpuForTest)
    this.activeBackend = this.mode === 'cpu' ? 'cpu' : 'webgl2'
    this.gpuFactory =
      options?.gpuFactory ??
      (hooks =>
        WebGL2TerrainRenderer.create({
          allowSoftwareForTest: this.allowSoftwareGpuForTest,
          onContextLost: hooks.onContextLost,
          onContextRestored: hooks.onContextRestored,
        }))
    this.cpuFactory = options?.cpuFactory ?? (canvas => new TerrainCompositor(canvas))
    this.cpuCanvasFactory = options?.cpuCanvasFactory ?? defaultCpuCanvas
  }

  private readonly handleContextLost = () => {
    if (this.disposed) return
    this.activeBackend = 'cpu'
    this.fallbackReason = 'webglcontextlost'
    this.needsFullBlit = true
    if (this.latestArgs) {
      this.dirtyPending = true
      this.scheduleRaf()
    }
  }

  private readonly handleContextRestored = () => {
    if (this.disposed || this.mode === 'cpu') return
    this.activeBackend = 'webgl2'
    this.fallbackReason = null
    if (!this.gpu) this.gpuAttempted = false
    this.needsFullBlit = true
    if (this.latestArgs) {
      this.dirtyPending = true
      this.scheduleRaf()
    }
  }

  private ensureGpu(): WebGL2TerrainRenderer | null {
    if (this.mode === 'cpu' || this.activeBackend === 'cpu') return null
    if (this.gpu) return this.gpu
    if (this.gpuAttempted) {
      this.activeBackend = 'cpu'
      return null
    }
    this.gpuAttempted = true
    try {
      const instance = this.gpuFactory({
        onContextLost: this.handleContextLost,
        onContextRestored: this.handleContextRestored,
      })
      if (!instance) {
        this.activeBackend = 'cpu'
        this.fallbackReason = 'webgl2-unavailable-or-software'
        return null
      }
      this.gpu = instance
      this.activeBackend = 'webgl2'
      return instance
    } catch (err) {
      this.activeBackend = 'cpu'
      this.fallbackReason = err instanceof Error ? err.message : 'webgl2-init-failed'
      return null
    }
  }

  private ensureCpu(): { compositor: TerrainCompositor; canvas: HTMLCanvasElement } | null {
    if (!this.cpuBackingCanvas) {
      this.cpuBackingCanvas = this.cpuCanvasFactory()
    }
    if (!this.cpuBackingCanvas) return null
    if (!this.cpu) {
      this.cpu = this.cpuFactory(this.cpuBackingCanvas)
    }
    return { compositor: this.cpu, canvas: this.cpuBackingCanvas }
  }

  private blitSourceToDisplay(
    source: HTMLCanvasElement,
    rect: { x: number; y: number; width: number; height: number } | null
  ) {
    if (!this.displayCtx || !this.displayCanvas) return
    const start = performance.now()
    const target = this.needsFullBlit || !rect
      ? { x: 0, y: 0, width: atlasWidth, height: atlasHeight }
      : rect
    if (target.width <= 0 || target.height <= 0) return
    this.displayCtx.clearRect(target.x, target.y, target.width, target.height)
    this.displayCtx.drawImage(
      source,
      target.x,
      target.y,
      target.width,
      target.height,
      target.x,
      target.y,
      target.width,
      target.height
    )
    this.needsFullBlit = false
    this.lastBlitMs = performance.now() - start
  }

  private executeFrame() {
    if (this.disposed || !this.latestArgs) return
    this.dirtyPending = false
    const { scene, draft, textures, surfaces } = this.latestArgs
    const start = performance.now()

    if (this.mode !== 'cpu' && this.activeBackend === 'webgl2') {
      const gpu = this.ensureGpu()
      if (gpu) {
        try {
          const result = gpu.render(scene, draft, textures, surfaces)
          if (result.dirtyTileCount > 0 || this.needsFullBlit) {
            this.blitSourceToDisplay(gpu.getCanvas(), result.dirtyRect)
          }
          this.lastFrameMs = performance.now() - start
          this.frameCount += 1
          return
        } catch (err) {
          this.activeBackend = 'cpu'
          this.fallbackReason = err instanceof Error ? err.message : 'webgl2-render-error'
          this.needsFullBlit = true
          try {
            gpu.dispose()
          } catch {
            // ignore
          }
          this.gpu = null
        }
      }
    }

    const cpuEntry = this.ensureCpu()
    if (cpuEntry) {
      this.cpuFallbackRenders += 1
      cpuEntry.compositor.render(scene, draft, textures, surfaces)
      this.blitSourceToDisplay(cpuEntry.canvas, null)
    }
    this.lastFrameMs = performance.now() - start
    this.frameCount += 1
  }

  private scheduleRaf() {
    if (this.disposed || this.rafId !== null) return
    if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      this.flushSync()
      return
    }
    this.rafId = window.requestAnimationFrame(() => {
      this.rafId = null
      if (!this.disposed && this.dirtyPending) {
        this.executeFrame()
      }
      this.resolveWaiters()
    })
  }

  private resolveWaiters() {
    if (!this.idleResolvers.length) return
    const waiters = this.idleResolvers
    this.idleResolvers = []
    for (const resolve of waiters) resolve()
  }

  attachCanvas(canvas: HTMLCanvasElement | null) {
    if (this.disposed || canvas === this.displayCanvas) return
    this.displayCanvas = canvas
    this.displayCtx = canvas ? canvas.getContext('2d', { willReadFrequently: false }) : null
    if (!canvas || !this.displayCtx) return
    this.needsFullBlit = true
    if (!this.latestArgs) return
    if (this.activeBackend === 'webgl2' && this.gpu && !this.dirtyPending) {
      this.blitSourceToDisplay(this.gpu.getCanvas(), null)
    } else if (this.activeBackend === 'cpu' && this.cpuBackingCanvas && !this.dirtyPending) {
      this.blitSourceToDisplay(this.cpuBackingCanvas, null)
    } else {
      this.dirtyPending = true
      this.flushSync()
    }
  }

  scheduleRender(
    scene: TerrainFeature[],
    draft: TerrainFeature | null,
    textures: TerrainTextures,
    surfaces: TerrainTextures,
    immediate = false
  ) {
    if (this.disposed) return
    this.latestArgs = { scene, draft, textures, surfaces }
    this.dirtyPending = true
    if (immediate) {
      this.flushSync()
      return
    }
    this.scheduleRaf()
  }

  flushSync() {
    if (this.disposed) return
    if (this.rafId !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
    if (this.dirtyPending && this.latestArgs) {
      this.executeFrame()
    }
    this.resolveWaiters()
  }

  waitForIdle(): Promise<void> {
    if (this.disposed) return Promise.resolve()
    if (this.dirtyPending || this.rafId !== null) {
      this.flushSync()
    }
    return Promise.resolve()
  }

  forceBackend(mode: TerrainEngineMode) {
    if (this.disposed) return
    this.mode = mode
    this.needsFullBlit = true
    if (mode === 'cpu') {
      this.activeBackend = 'cpu'
      this.fallbackReason = 'forced-cpu'
      this.cpu?.dispose()
      this.cpu = null
    } else {
      this.activeBackend = 'webgl2'
      this.fallbackReason = null
      if (mode === 'gpu') this.gpuAttempted = false
      this.gpu?.invalidateAll()
    }
    if (this.latestArgs) {
      this.dirtyPending = true
      this.flushSync()
    }
  }

  simulateContextLoss() {
    return this.gpu?.simulateContextLoss() ?? null
  }

  compareGpuVsCpu(): GpuVsCpuParityReport | null {
    if (!this.latestArgs || typeof document === 'undefined') return null
    const { scene, draft, textures, surfaces } = this.latestArgs
    const gpuStart = performance.now()
    const gpu = this.ensureGpu()
    if (!gpu) return null
    gpu.invalidateAll()
    gpu.render(scene, draft, textures, surfaces)
    const gpuMs = performance.now() - gpuStart

    const gpuReadCanvas = document.createElement('canvas')
    gpuReadCanvas.width = atlasWidth
    gpuReadCanvas.height = atlasHeight
    const gpuReadCtx = gpuReadCanvas.getContext('2d', { willReadFrequently: true })!
    gpuReadCtx.drawImage(gpu.getCanvas(), 0, 0)
    const gpuImg = gpuReadCtx.getImageData(0, 0, atlasWidth, atlasHeight).data

    const cpuCanvas = document.createElement('canvas')
    cpuCanvas.width = atlasWidth
    cpuCanvas.height = atlasHeight
    const cpuStart = performance.now()
    const cpuRef = this.cpuFactory(cpuCanvas)
    cpuRef.render(scene, draft, textures, surfaces)
    const cpuMs = performance.now() - cpuStart
    const cpuCtx = cpuCanvas.getContext('2d', { willReadFrequently: true })!
    const cpuImg = cpuCtx.getImageData(0, 0, atlasWidth, atlasHeight).data
    cpuRef.dispose()
    cpuCanvas.width = 1
    cpuCanvas.height = 1
    gpuReadCanvas.width = 1
    gpuReadCanvas.height = 1

    const histogram = new Uint32Array(256)
    let comparedPixels = 0
    let sumDiff = 0
    let maxDiff = 0
    let within6 = 0

    // Sample every 2nd pixel in X and Y for fast full-atlas coverage (~1.84M pixels)
    for (let y = 0; y < atlasHeight; y += 2) {
      for (let x = 0; x < atlasWidth; x += 2) {
        const idx = (y * atlasWidth + x) * 4
        const ga = gpuImg[idx + 3]
        const ca = cpuImg[idx + 3]
        if (ga === 0 && ca === 0) continue
        comparedPixels += 1
        const dr = Math.abs(gpuImg[idx] - cpuImg[idx])
        const dg = Math.abs(gpuImg[idx + 1] - cpuImg[idx + 1])
        const db = Math.abs(gpuImg[idx + 2] - cpuImg[idx + 2])
        const da = Math.abs(ga - ca)
        const pixelMax = Math.max(dr, dg, db, da)
        const avg = (dr + dg + db + da) / 4
        sumDiff += avg
        histogram[pixelMax] += 1
        if (pixelMax > maxDiff) maxDiff = pixelMax
        if (pixelMax <= 6) within6 += 1
      }
    }

    let p99 = 0
    if (comparedPixels > 0) {
      const targetRank = Math.ceil(comparedPixels * 0.99)
      let acc = 0
      for (let d = 0; d < 256; d++) {
        acc += histogram[d]
        if (acc >= targetRank) {
          p99 = d
          break
        }
      }
    }

    return {
      comparedPixels,
      meanAbsChannelDiff: comparedPixels ? Number((sumDiff / comparedPixels).toFixed(3)) : 0,
      p99AbsChannelDiff: p99,
      maxAbsChannelDiff: maxDiff,
      pctWithin6: comparedPixels ? Number(((within6 / comparedPixels) * 100).toFixed(2)) : 100,
      gpuMs: Number(gpuMs.toFixed(2)),
      cpuMs: Number(cpuMs.toFixed(2)),
    }
  }

  getDiagnostics(): TerrainEngineDiagnostics {
    return {
      mode: this.mode,
      activeBackend: this.activeBackend,
      fallbackReason: this.fallbackReason,
      gpu: this.gpu ? this.gpu.getDiagnostics() : null,
      hasDisplayCanvas: Boolean(this.displayCanvas),
      pendingFrame: this.dirtyPending,
      lastFrameMs: Number(this.lastFrameMs.toFixed(2)),
      lastBlitMs: Number(this.lastBlitMs.toFixed(2)),
      frameCount: this.frameCount,
      cpuFallbackRenders: this.cpuFallbackRenders,
    }
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    if (this.rafId !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
    this.resolveWaiters()
    this.gpu?.dispose()
    this.gpu = null
    this.cpu?.dispose()
    this.cpu = null
    if (this.cpuBackingCanvas) {
      this.cpuBackingCanvas.width = 1
      this.cpuBackingCanvas.height = 1
      this.cpuBackingCanvas = null
    }
    this.displayCanvas = null
    this.displayCtx = null
    this.latestArgs = null
  }
}
