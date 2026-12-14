import type { StampAsset } from './mapStampAssets'
import { stampBlendTier, stampFilterKind } from './MapStamp'
import type { StampBlendTier, StampSurface } from './MapStamp'

/** Relative padding added on each side of a baked stamp sprite so shadows & edge glow never clip. */
export const STAMP_SPRITE_PAD_RATIO = 0.08
export type StampDetailTier = 'low' | 'high'

const MAX_ART_DIM_BY_TIER: Record<StampDetailTier, number> = {
  low: 160,
  high: 480,
}
const MAX_CACHED_SPRITES = 240

const surfacePalette: Record<StampSurface, { wrap: string; shadow: string }> = {
  water: { wrap: '#2d6e92', shadow: '#081c2e' },
  dirt: { wrap: '#8a864b', shadow: '#423b22' },
  forest_trail: { wrap: '#556838', shadow: '#28341c' },
  gravel: { wrap: '#a69666', shadow: '#50452b' },
  stone: { wrap: '#7c7970', shadow: '#383630' },
  sand: { wrap: '#c7a46a', shadow: '#72542c' },
  snow: { wrap: '#d6e3e8', shadow: '#445c70' },
  mud: { wrap: '#5d5d3b', shadow: '#2c2e1e' },
}

const tierMetrics: Record<Exclude<StampBlendTier, 0>, {
  blend: number
  shadowBlur: number
  shadowOpacity: number
  wrapBlur: number
  wrapOpacity: number
  glowBlur: number
  glowOpacity: number
}> = {
  1: { blend: 0.15, shadowBlur: 2.2, shadowOpacity: 0.18, wrapBlur: 2.4, wrapOpacity: 0.16, glowBlur: 2.5, glowOpacity: 0.12 },
  2: { blend: 0.35, shadowBlur: 3.0, shadowOpacity: 0.26, wrapBlur: 3.2, wrapOpacity: 0.24, glowBlur: 3.4, glowOpacity: 0.18 },
  3: { blend: 0.55, shadowBlur: 3.8, shadowOpacity: 0.34, wrapBlur: 4.0, wrapOpacity: 0.34, glowBlur: 4.2, glowOpacity: 0.24 },
  4: { blend: 0.75, shadowBlur: 4.6, shadowOpacity: 0.42, wrapBlur: 4.8, wrapOpacity: 0.44, glowBlur: 5.0, glowOpacity: 0.3 },
  5: { blend: 0.95, shadowBlur: 5.4, shadowOpacity: 0.48, wrapBlur: 5.6, wrapOpacity: 0.52, glowBlur: 5.8, glowOpacity: 0.36 },
}

const sourceImageCache = new Map<string, Promise<HTMLImageElement | null>>()
const bakedUrlCache = new Map<string, string>()
const pendingBakes = new Map<string, Promise<string | null>>()
const listeners = new Map<string, Set<() => void>>()

function loadSourceImage(url: string): Promise<HTMLImageElement | null> {
  const existing = sourceImageCache.get(url)
  if (existing) return existing
  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = url
  })
  sourceImageCache.set(url, promise)
  return promise
}

function tintFilterFor(surface: StampSurface, b: number, isWaterSurface: boolean, deepAqua: boolean): string {
  if (surface === 'water') {
    if (isWaterSurface) {
      return `hue-rotate(${(18 * b).toFixed(1)}deg) saturate(${(1 + 0.12 * b).toFixed(3)})`
    }
    return [
      `saturate(${(1 - 0.14 * b).toFixed(3)})`,
      `brightness(${(1 - (deepAqua ? 0.08 : 0.04) * b).toFixed(3)})`,
      `contrast(${(1 - 0.04 * b).toFixed(3)})`,
      deepAqua ? `hue-rotate(${(-4 * b).toFixed(2)}deg)` : '',
    ].filter(Boolean).join(' ')
  }
  switch (surface) {
    case 'snow':
      return `saturate(${(1 - 0.22 * b).toFixed(3)}) brightness(${(1 + 0.05 * b).toFixed(3)}) hue-rotate(${(-5 * b).toFixed(2)}deg)`
    case 'sand':
      return `sepia(${(0.18 * b).toFixed(3)}) saturate(${(1 - 0.08 * b).toFixed(3)}) brightness(${(1 + 0.03 * b).toFixed(3)})`
    case 'forest_trail':
      return `sepia(${(0.08 * b).toFixed(3)}) saturate(${(1 - 0.1 * b).toFixed(3)}) brightness(${(1 - 0.03 * b).toFixed(3)})`
    case 'stone':
      return `saturate(${(1 - 0.18 * b).toFixed(3)}) contrast(${(1 - 0.04 * b).toFixed(3)})`
    case 'mud':
      return `sepia(${(0.12 * b).toFixed(3)}) saturate(${(1 - 0.16 * b).toFixed(3)}) brightness(${(1 - 0.05 * b).toFixed(3)})`
    case 'gravel':
      return `sepia(${(0.12 * b).toFixed(3)}) saturate(${(1 - 0.1 * b).toFixed(3)})`
    default:
      return `sepia(${(0.1 * b).toFixed(3)}) saturate(${(1 - 0.1 * b).toFixed(3)}) contrast(${(1 - 0.03 * b).toFixed(3)})`
  }
}

export function stampSpriteCacheKey(
  assetId: string,
  category: string,
  surface: StampSurface,
  blend: number,
  stampOrder?: 'auto' | 'front' | 'back',
  detailTier: StampDetailTier = 'low'
): string | null {
  const kind = stampFilterKind(assetId, category, surface)
  if (!kind) return null
  const tier = stampBlendTier(blend)
  if (tier === 0) return null
  const deepAqua = surface === 'water' && kind === 'solid' && stampOrder === 'back'
  return `${assetId}|${surface}|${tier}|${deepAqua ? 'b' : 's'}|${detailTier}`
}

export function getCachedStampSpriteUrl(key: string | null): string | null {
  if (!key) return null
  const hit = bakedUrlCache.get(key)
  if (!hit) return null
  // Refresh LRU recency
  bakedUrlCache.delete(key)
  bakedUrlCache.set(key, hit)
  return hit
}

function storeCachedUrl(key: string, url: string) {
  bakedUrlCache.set(key, url)
  while (bakedUrlCache.size > MAX_CACHED_SPRITES) {
    const oldestKey = bakedUrlCache.keys().next().value
    if (!oldestKey) break
    const oldestUrl = bakedUrlCache.get(oldestKey)
    bakedUrlCache.delete(oldestKey)
    if (oldestUrl) URL.revokeObjectURL(oldestUrl)
  }
}

function notifyKey(key: string) {
  const set = listeners.get(key)
  if (!set) return
  for (const cb of set) cb()
}

export function subscribeStampSprite(key: string, onReady: () => void): () => void {
  let set = listeners.get(key)
  if (!set) {
    set = new Set()
    listeners.set(key, set)
  }
  set.add(onReady)
  return () => {
    set?.delete(onReady)
    if (set && set.size === 0) listeners.delete(key)
  }
}

async function bakeStampSprite(
  asset: StampAsset,
  surface: StampSurface,
  tier: Exclude<StampBlendTier, 0>,
  deepAqua: boolean,
  detailTier: StampDetailTier
): Promise<string | null> {
  if (typeof document === 'undefined') return null
  const img = await loadSourceImage(asset.url)
  if (!img) return null

  const natW = img.naturalWidth || asset.width || 128
  const natH = img.naturalHeight || asset.height || 128
  const maxDim = MAX_ART_DIM_BY_TIER[detailTier]
  const downscale = Math.min(1, maxDim / Math.max(natW, natH))
  const w = Math.max(8, Math.round(natW * downscale))
  const h = Math.max(8, Math.round(natH * downscale))
  const padX = Math.max(4, Math.round(w * STAMP_SPRITE_PAD_RATIO))
  const padY = Math.max(4, Math.round(h * STAMP_SPRITE_PAD_RATIO))
  const cw = w + padX * 2
  const ch = h + padY * 2

  const kind = stampFilterKind(asset.id, asset.category, surface)
  const isWaterSurface = kind === 'water_surface'
  const isWeather = kind === 'weather'
  const isGrounded = !isWeather && !isWaterSurface && asset.category !== 'decorations'
  const isWaterSolid = surface === 'water' && kind === 'solid'
  const metrics = tierMetrics[tier]
  const palette = surfacePalette[surface] ?? surfacePalette.dirt
  const b = metrics.blend
  const resScale = Math.max(0.6, Math.min(2.2, Math.max(w, h) / 220))

  // 1. Render tinted + feathered artwork onto an offscreen canvas
  const artCanvas = document.createElement('canvas')
  artCanvas.width = cw
  artCanvas.height = ch
  const artCtx = artCanvas.getContext('2d')
  if (!artCtx) return null

  artCtx.save()
  artCtx.filter = tintFilterFor(surface, b, isWaterSurface, deepAqua)
  artCtx.drawImage(img, padX, padY, w, h)
  artCtx.restore()

  // Apply subtle ambient perimeter tint along the edges without live SVG blur passes
  if (metrics.wrapOpacity > 0.02) {
    const rimCanvas = document.createElement('canvas')
    rimCanvas.width = cw
    rimCanvas.height = ch
    const rimCtx = rimCanvas.getContext('2d')
    if (rimCtx) {
      rimCtx.drawImage(img, padX, padY, w, h)
      rimCtx.globalCompositeOperation = 'source-out'
      rimCtx.fillStyle = palette.wrap
      rimCtx.fillRect(0, 0, cw, ch)

      artCtx.save()
      artCtx.globalCompositeOperation = 'source-atop'
      artCtx.globalAlpha = metrics.wrapOpacity * 0.55
      artCtx.filter = `blur(${(metrics.wrapBlur * resScale).toFixed(2)}px)`
      artCtx.drawImage(rimCanvas, 0, 0)
      artCtx.restore()
    }
  }

  // Soft edge feathering (bottom edge fade for grounded stamps; radial fade for ocean surface stamps)
  if (isWaterSurface) {
    artCtx.save()
    artCtx.globalCompositeOperation = 'destination-in'
    const rx = cw / 2
    const ry = ch / 2
    const maxR = Math.max(w, h) * 0.5
    const grad = artCtx.createRadialGradient(rx, ry, maxR * (0.58 - 0.14 * b), rx, ry, maxR * 0.99)
    grad.addColorStop(0, 'rgba(0,0,0,1)')
    grad.addColorStop(0.68, 'rgba(0,0,0,0.72)')
    grad.addColorStop(1, 'rgba(0,0,0,0)')
    artCtx.fillStyle = grad
    artCtx.fillRect(0, 0, cw, ch)
    artCtx.restore()
  } else if (isGrounded) {
    artCtx.save()
    artCtx.globalCompositeOperation = 'destination-in'
    const fadeStartRatio = Math.max(0, Math.min(0.98, (padY + h * (0.88 - 0.1 * b)) / ch))
    const fadeEndRatio = Math.max(fadeStartRatio + 0.01, Math.min(1, (padY + h) / ch))
    const bottomAlpha = (1 - 0.68 * b).toFixed(3)
    const grad = artCtx.createLinearGradient(0, 0, 0, ch)
    grad.addColorStop(0, 'rgba(0,0,0,1)')
    grad.addColorStop(fadeStartRatio, 'rgba(0,0,0,1)')
    grad.addColorStop(fadeEndRatio, `rgba(0,0,0,${bottomAlpha})`)
    grad.addColorStop(1, `rgba(0,0,0,${bottomAlpha})`)
    artCtx.fillStyle = grad
    artCtx.fillRect(0, 0, cw, ch)
    artCtx.restore()
  }

  // 2. Compose shadow / water glow + feathered artwork onto final sprite canvas
  const outCanvas = document.createElement('canvas')
  outCanvas.width = cw
  outCanvas.height = ch
  const outCtx = outCanvas.getContext('2d')
  if (!outCtx) return null

  if (!isWaterSurface) {
    const silCanvas = document.createElement('canvas')
    silCanvas.width = cw
    silCanvas.height = ch
    const silCtx = silCanvas.getContext('2d')
    if (silCtx) {
      if (isWaterSolid) {
        silCtx.drawImage(artCanvas, 0, 0)
        silCtx.globalCompositeOperation = 'source-in'
        silCtx.fillStyle = '#7ad1df'
        silCtx.fillRect(0, 0, cw, ch)
        outCtx.save()
        outCtx.globalAlpha = metrics.glowOpacity
        outCtx.filter = `blur(${(metrics.glowBlur * resScale).toFixed(2)}px)`
        outCtx.drawImage(silCanvas, 0, 0)
        outCtx.restore()
        silCtx.globalCompositeOperation = 'source-over'
        silCtx.clearRect(0, 0, cw, ch)
      }

      silCtx.drawImage(artCanvas, 0, 0)
      silCtx.globalCompositeOperation = 'source-in'
      silCtx.fillStyle = palette.shadow
      silCtx.fillRect(0, 0, cw, ch)

      const dx = (isWeather ? 4.5 : 2.2) * resScale
      const dy = (isWeather ? 5.5 : 2.8) * resScale
      outCtx.save()
      outCtx.globalAlpha = isWeather ? metrics.shadowOpacity * 0.55 : metrics.shadowOpacity
      outCtx.filter = `blur(${(metrics.shadowBlur * resScale).toFixed(2)}px)`
      outCtx.drawImage(silCanvas, dx, dy)
      outCtx.restore()
    }
  }

  outCtx.drawImage(artCanvas, 0, 0)

  const blob = await new Promise<Blob | null>((resolve) => {
    outCanvas.toBlob((result) => resolve(result), 'image/png')
  })
  if (!blob) return null
  return URL.createObjectURL(blob)
}

export function requestStampSprite(
  asset: StampAsset,
  surface: StampSurface,
  blend: number,
  stampOrder?: 'auto' | 'front' | 'back',
  detailTier: StampDetailTier = 'low'
): string | null {
  const key = stampSpriteCacheKey(asset.id, asset.category, surface, blend, stampOrder, detailTier)
  if (!key) return null
  const cached = getCachedStampSpriteUrl(key)
  if (cached) return cached
  if (pendingBakes.has(key)) return null

  const tier = stampBlendTier(blend)
  if (tier === 0) return null
  const kind = stampFilterKind(asset.id, asset.category, surface)
  const deepAqua = surface === 'water' && kind === 'solid' && stampOrder === 'back'

  const task = bakeStampSprite(asset, surface, tier, deepAqua, detailTier)
    .then((url) => {
      pendingBakes.delete(key)
      if (url) {
        storeCachedUrl(key, url)
        notifyKey(key)
      }
      return url
    })
    .catch(() => {
      pendingBakes.delete(key)
      return null
    })

  pendingBakes.set(key, task)
  return null
}

const inlineDataUrlCache = new Map<string, Promise<string | null>>()

function getInlinedDataUrl(src: string): Promise<string | null> {
  if (!src) return Promise.resolve(null)
  if (src.startsWith('data:')) return Promise.resolve(src)
  const cached = inlineDataUrlCache.get(src)
  if (cached) return cached
  const task = loadSourceImage(src).then((img) => {
    if (!img) return null
    const w = img.naturalWidth || img.width || 1
    const h = img.naturalHeight || img.height || 1
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const ctx = c.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(img, 0, 0, w, h)
    try {
      return c.toDataURL('image/png')
    } catch {
      return null
    }
  })
  inlineDataUrlCache.set(src, task)
  return task
}

async function prepareSvgClone(clone: SVGSVGElement, outW: number, outH: number): Promise<void> {
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink')
  clone.setAttribute('width', String(outW))
  clone.setAttribute('height', String(outH))
  if (!clone.getAttribute('viewBox')) {
    clone.setAttribute('viewBox', `0 0 ${outW} ${outH}`)
  }
  const svgImages = Array.from(clone.querySelectorAll('image'))
  await Promise.all(
    svgImages.map(async (node) => {
      const href = node.getAttribute('href') || node.getAttributeNS('http://www.w3.org/1999/xlink', 'href')
      if (!href || href.startsWith('data:')) return
      const dataUrl = await getInlinedDataUrl(href)
      if (dataUrl) node.setAttribute('href', dataUrl)
    })
  )
}

async function rasterizePreparedSvg(clone: SVGSVGElement): Promise<HTMLImageElement | null> {
  const xml = new XMLSerializer().serializeToString(clone)
  const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' })
  const svgUrl = URL.createObjectURL(svgBlob)
  try {
    return await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => resolve(null)
      img.src = svgUrl
    })
  } finally {
    URL.revokeObjectURL(svgUrl)
  }
}

/**
 * Composite the base terrain SVG onto an offscreen canvas at `(outW, outH)` without blocking on
 * synchronous `3840x1920` `canvas.toDataURL('image/png')` PNG encoding/decoding when a live
 * `<canvas data-terrain-blend>` layer is present.
 */
export async function compositeBaseSvgToCanvas(
  svgEl: SVGSVGElement,
  outW: number,
  outH: number
): Promise<HTMLCanvasElement | null> {
  if (typeof document === 'undefined') return null
  const liveCanvas = svgEl.querySelector<HTMLCanvasElement>('canvas[data-terrain-blend]')
  const landGroup = svgEl.querySelector<SVGGElement>('[data-land-group]')
  const defsEl = svgEl.querySelector('defs')

  if (liveCanvas && landGroup && liveCanvas.width > 0 && liveCanvas.height > 0 && defsEl) {
    const outCanvas = document.createElement('canvas')
    outCanvas.width = outW
    outCanvas.height = outH
    const outCtx = outCanvas.getContext('2d')
    if (!outCtx) return null

    const preparedDefs = defsEl.cloneNode(true) as SVGDefsElement
    const defsImages = Array.from(preparedDefs.querySelectorAll('image'))
    await Promise.all(
      defsImages.map(async (node) => {
        const href = node.getAttribute('href') || node.getAttributeNS('http://www.w3.org/1999/xlink', 'href')
        if (!href || href.startsWith('data:')) return
        const dataUrl = await getInlinedDataUrl(href)
        if (dataUrl) node.setAttribute('href', dataUrl)
      })
    )

    const landMask = landGroup.getAttribute('mask')
    const landOpacityRaw = Number.parseFloat(landGroup.getAttribute('opacity') ?? '1')
    const landOpacity = Number.isFinite(landOpacityRaw) ? Math.max(0, Math.min(1, landOpacityRaw)) : 1

    const makeLayerSvg = () => {
      const root = svgEl.cloneNode(false) as SVGSVGElement
      root.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
      root.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink')
      root.setAttribute('width', String(outW))
      root.setAttribute('height', String(outH))
      if (!root.getAttribute('viewBox')) {
        root.setAttribute('viewBox', `0 0 ${liveCanvas.width} ${liveCanvas.height}`)
      }
      root.appendChild(preparedDefs.cloneNode(true))
      return root
    }

    // Pass 1: Ocean backdrop, carved rivers, and (when opacity === 1) base land/grain fills.
    const pass1Clone = svgEl.cloneNode(true) as SVGSVGElement
    const pass1Defs = pass1Clone.querySelector('defs')
    if (pass1Defs?.parentNode) {
      pass1Defs.parentNode.replaceChild(preparedDefs.cloneNode(true), pass1Defs)
    }
    pass1Clone.querySelectorAll('foreignObject').forEach((node) => node.parentNode?.removeChild(node))
    pass1Clone.querySelectorAll('[data-coastal-relief]').forEach((node) => node.parentNode?.removeChild(node))
    if (landOpacity < 0.999) {
      pass1Clone.querySelectorAll('[data-land-group]').forEach((node) => node.parentNode?.removeChild(node))
    }
    await prepareSvgClone(pass1Clone, outW, outH)
    const pass1Img = await rasterizePreparedSvg(pass1Clone)
    if (pass1Img) {
      outCtx.drawImage(pass1Img, 0, 0, outW, outH)
    }

    // Pass 2: Coastline mask clipping for the WebGL2/CPU terrain blend canvas (direct canvas draw, no toDataURL).
    const scratch = document.createElement('canvas')
    scratch.width = outW
    scratch.height = outH
    const sctx = scratch.getContext('2d')
    if (sctx) {
      if (landOpacity < 0.999) {
        const landSvg = makeLayerSvg()
        const landCopy = landGroup.cloneNode(true) as SVGGElement
        landCopy.removeAttribute('opacity')
        landCopy.querySelectorAll('foreignObject').forEach((node) => node.parentNode?.removeChild(node))
        landSvg.appendChild(landCopy)
        const landImg = await rasterizePreparedSvg(landSvg)
        if (landImg) sctx.drawImage(landImg, 0, 0, outW, outH)

        const maskCanvas = document.createElement('canvas')
        maskCanvas.width = outW
        maskCanvas.height = outH
        const mctx = maskCanvas.getContext('2d')
        if (mctx && landMask) {
          const maskSvg = makeLayerSvg()
          const maskWrapper = document.createElementNS('http://www.w3.org/2000/svg', 'g')
          maskWrapper.setAttribute('mask', landMask)
          const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
          rect.setAttribute('width', String(liveCanvas.width))
          rect.setAttribute('height', String(liveCanvas.height))
          rect.setAttribute('fill', 'white')
          maskWrapper.appendChild(rect)
          maskSvg.appendChild(maskWrapper)
          const maskImg = await rasterizePreparedSvg(maskSvg)
          if (maskImg) {
            mctx.drawImage(maskImg, 0, 0, outW, outH)
            mctx.globalCompositeOperation = 'source-in'
            mctx.drawImage(liveCanvas, 0, 0, outW, outH)
            sctx.drawImage(maskCanvas, 0, 0, outW, outH)
          }
        }
        outCtx.save()
        outCtx.globalAlpha = landOpacity
        outCtx.drawImage(scratch, 0, 0, outW, outH)
        outCtx.restore()
      } else if (landMask) {
        const maskSvg = makeLayerSvg()
        const maskWrapper = document.createElementNS('http://www.w3.org/2000/svg', 'g')
        maskWrapper.setAttribute('mask', landMask)
        const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
        rect.setAttribute('width', String(liveCanvas.width))
        rect.setAttribute('height', String(liveCanvas.height))
        rect.setAttribute('fill', 'white')
        maskWrapper.appendChild(rect)
        maskSvg.appendChild(maskWrapper)
        const maskImg = await rasterizePreparedSvg(maskSvg)
        if (maskImg) {
          sctx.drawImage(maskImg, 0, 0, outW, outH)
          sctx.globalCompositeOperation = 'source-in'
          sctx.drawImage(liveCanvas, 0, 0, outW, outH)
          sctx.globalCompositeOperation = 'source-over'
          outCtx.drawImage(scratch, 0, 0, outW, outH)
        }
      } else {
        outCtx.drawImage(liveCanvas, 0, 0, outW, outH)
      }
      scratch.width = 1
      scratch.height = 1
    }

    // Pass 3: Coastal relief highlight/shadow SVG filter overlay.
    const reliefGroup = svgEl.querySelector<SVGGElement>('[data-coastal-relief]')
    if (reliefGroup) {
      const reliefSvg = makeLayerSvg()
      reliefSvg.appendChild(reliefGroup.cloneNode(true))
      const reliefImg = await rasterizePreparedSvg(reliefSvg)
      if (reliefImg) outCtx.drawImage(reliefImg, 0, 0, outW, outH)
    }

    return outCanvas
  }

  // Fallback path for SVGs without smart-composited blend canvas markers.
  const clone = svgEl.cloneNode(true) as SVGSVGElement
  const liveCanvases = Array.from(svgEl.querySelectorAll('canvas'))
  const cloneForeignObjects = Array.from(clone.querySelectorAll('foreignObject'))
  liveCanvases.forEach((canvasEl, index) => {
    const fo = cloneForeignObjects[index]
    if (!fo || !fo.parentNode) return
    try {
      let dataUrl: string
      if (canvasEl.width > outW || canvasEl.height > outH) {
        const scaled = document.createElement('canvas')
        scaled.width = outW
        scaled.height = outH
        const sctx = scaled.getContext('2d')
        if (sctx) {
          sctx.drawImage(canvasEl, 0, 0, outW, outH)
          dataUrl = scaled.toDataURL('image/png')
        } else {
          dataUrl = canvasEl.toDataURL('image/png')
        }
      } else {
        dataUrl = canvasEl.toDataURL('image/png')
      }
      const svgImage = document.createElementNS('http://www.w3.org/2000/svg', 'image')
      svgImage.setAttribute('x', fo.getAttribute('x') ?? '0')
      svgImage.setAttribute('y', fo.getAttribute('y') ?? '0')
      svgImage.setAttribute('width', fo.getAttribute('width') ?? String(outW))
      svgImage.setAttribute('height', fo.getAttribute('height') ?? String(outH))
      svgImage.setAttribute('preserveAspectRatio', 'none')
      svgImage.setAttribute('href', dataUrl)
      fo.parentNode.replaceChild(svgImage, fo)
    } catch {
      fo.parentNode.removeChild(fo)
    }
  })
  await prepareSvgClone(clone, outW, outH)
  const rasterImg = await rasterizePreparedSvg(clone)
  if (!rasterImg) return null
  const outCanvas = document.createElement('canvas')
  outCanvas.width = outW
  outCanvas.height = outH
  const outCtx = outCanvas.getContext('2d')
  if (!outCtx) return null
  outCtx.drawImage(rasterImg, 0, 0, outW, outH)
  return outCanvas
}

/**
 * Flatten the live base terrain SVG (ocean, rough coastlines, terrain blend canvas, coastal relief)
 * into a single static raster blob URL at the requested LOD resolution so pan/zoom/stamping run
 * with zero live SVG filters or foreignObject overhead.
 */
export async function rasterizeBaseSvgToBlobUrl(
  svgEl: SVGSVGElement,
  outW: number,
  outH: number
): Promise<string | null> {
  if (typeof document === 'undefined') return null
  const outCanvas = await compositeBaseSvgToCanvas(svgEl, outW, outH)
  if (!outCanvas) return null
  const blob = await new Promise<Blob | null>((resolve) => {
    outCanvas.toBlob(
      (res) => {
        if (res) {
          resolve(res)
          return
        }
        outCanvas.toBlob((fallback) => resolve(fallback), 'image/png')
      },
      'image/webp',
      0.94
    )
  })
  outCanvas.width = 1
  outCanvas.height = 1
  return blob ? URL.createObjectURL(blob) : null
}

let cachedPaperGrainUrl: string | null = null

/** Pre-baked seamless 256×256 grayscale grain tile replacing expensive live 3840×1920 SVG feTurbulence filters. */
export function getPaperGrainTileUrl(): string {
  if (cachedPaperGrainUrl) return cachedPaperGrainUrl
  if (typeof document === 'undefined') return ''
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  const image = ctx.createImageData(size, size)
  const data = image.data
  // Deterministic 2-octave tileable value noise (matches subtle parchment grain at zero per-frame GPU cost)
  const hash = (x: number, y: number, seed: number) => {
    const h = Math.imul(((x & 255) * 374761393 + (y & 255) * 668265263 + seed) | 0, 1274126177)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
  }
  const sampleOctave = (x: number, y: number, period: number, seed: number) => {
    const fx = (x / size) * period
    const fy = (y / size) * period
    const x0 = Math.floor(fx) % period
    const y0 = Math.floor(fy) % period
    const x1 = (x0 + 1) % period
    const y1 = (y0 + 1) % period
    const tx = fx - Math.floor(fx)
    const ty = fy - Math.floor(fy)
    const sx = tx * tx * (3 - 2 * tx)
    const sy = ty * ty * (3 - 2 * ty)
    const n00 = hash(x0, y0, seed)
    const n10 = hash(x1, y0, seed)
    const n01 = hash(x0, y1, seed)
    const n11 = hash(x1, y1, seed)
    const nx0 = n00 + (n10 - n00) * sx
    const nx1 = n01 + (n11 - n01) * sx
    return nx0 + (nx1 - nx0) * sy
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = sampleOctave(x, y, 16, 17) * 0.55 + sampleOctave(x, y, 48, 73) * 0.3 + hash(x, y, 131) * 0.15
      const gray = Math.max(0, Math.min(255, Math.round(132 + (v - 0.5) * 140)))
      const idx = (y * size + x) * 4
      data[idx] = gray
      data[idx + 1] = gray
      data[idx + 2] = gray
      data[idx + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  cachedPaperGrainUrl = canvas.toDataURL('image/png')
  return cachedPaperGrainUrl
}
