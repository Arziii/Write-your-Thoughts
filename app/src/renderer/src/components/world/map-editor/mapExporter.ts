import { atlasHeight, atlasWidth } from './atlasPaths'
import { stampsById } from './mapStampAssets'
import { computeScaleBar } from './mapScale'
import type { MapScaleConfig } from './mapScale'
import { stampWidthFraction, waterSurfaceStampIds } from './MapStamp'
import type { StampSurface } from './MapStamp'
import type { MapFeature } from './ParchmentMapTools'

const ink = '#392e1d'

function sanitizeFilename(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/\.+$/, '')
  return cleaned || 'world-map'
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`Failed to load image for export: ${src}`))
    img.src = src
  })
}

async function imageToDataUrl(src: string, cache: Map<string, string>): Promise<string | null> {
  if (!src) return null
  if (src.startsWith('data:')) return src
  const cached = cache.get(src)
  if (cached) return cached
  try {
    const img = await loadImage(src)
    const w = img.naturalWidth || img.width || 1
    const h = img.naturalHeight || img.height || 1
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(img, 0, 0, w, h)
    const dataUrl = canvas.toDataURL('image/png')
    cache.set(src, dataUrl)
    return dataUrl
  } catch {
    return null
  }
}

async function serializeBaseSvg(svgEl: SVGSVGElement, outW: number, outH: number): Promise<HTMLImageElement | null> {
  const clone = svgEl.cloneNode(true) as SVGSVGElement
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink')
  clone.setAttribute('width', String(outW))
  clone.setAttribute('height', String(outH))
  if (!clone.getAttribute('viewBox')) clone.setAttribute('viewBox', `0 0 ${outW} ${outH}`)

  // Replace live <foreignObject><canvas data-terrain-blend /></foreignObject> with an SVG <image>
  const liveCanvases = Array.from(svgEl.querySelectorAll('canvas'))
  const cloneForeignObjects = Array.from(clone.querySelectorAll('foreignObject'))
  liveCanvases.forEach((canvasEl, index) => {
    const fo = cloneForeignObjects[index]
    if (!fo || !fo.parentNode) return
    try {
      const dataUrl = canvasEl.toDataURL('image/png')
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

  // Inline external image hrefs inside defs/patterns so standalone SVG blob renders completely
  const dataUrlCache = new Map<string, string>()
  const svgImages = Array.from(clone.querySelectorAll('image'))
  await Promise.all(
    svgImages.map(async (node) => {
      const href = node.getAttribute('href') || node.getAttributeNS('http://www.w3.org/1999/xlink', 'href')
      if (!href || href.startsWith('data:')) return
      const dataUrl = await imageToDataUrl(href, dataUrlCache)
      if (dataUrl) {
        node.setAttribute('href', dataUrl)
      }
    })
  )

  const xml = new XMLSerializer().serializeToString(clone)
  const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  try {
    return await loadImage(url)
  } finally {
    URL.revokeObjectURL(url)
  }
}

function drawLegacyStampVector(ctx: CanvasRenderingContext2D, tool: string) {
  ctx.lineWidth = 2
  ctx.lineJoin = 'round'
  ctx.strokeStyle = ink
  if (tool === 'Mountain') {
    ctx.fillStyle = '#b8a586'
    ctx.beginPath()
    ctx.moveTo(-27, 12); ctx.lineTo(-8, -17); ctx.lineTo(2, -5); ctx.lineTo(12, -24); ctx.lineTo(30, 12); ctx.closePath()
    ctx.fill()
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(-15, -6); ctx.lineTo(-8, -17); ctx.lineTo(-1, -7)
    ctx.moveTo(4, -9); ctx.lineTo(12, -24); ctx.lineTo(21, -8); ctx.lineTo(14, -12); ctx.lineTo(10, -8)
    ctx.stroke()
  } else if (tool === 'Forest') {
    ctx.fillStyle = '#71805b'
    ctx.beginPath()
    ctx.moveTo(-25, 13); ctx.lineTo(-17, 0); ctx.lineTo(-21, 0); ctx.lineTo(-12, -16); ctx.lineTo(-3, 0); ctx.lineTo(-7, 0); ctx.lineTo(0, 13); ctx.closePath()
    ctx.fill(); ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(-3, 13); ctx.lineTo(6, -2); ctx.lineTo(1, -2); ctx.lineTo(12, -23); ctx.lineTo(23, -2); ctx.lineTo(18, -2); ctx.lineTo(27, 13); ctx.closePath()
    ctx.fill(); ctx.stroke()
  } else if (tool === 'Town') {
    ctx.fillStyle = '#c29662'
    ctx.beginPath()
    ctx.moveTo(-16, 11); ctx.lineTo(-16, -4); ctx.lineTo(-8, -13); ctx.lineTo(0, -4); ctx.lineTo(0, 11)
    ctx.moveTo(0, 11); ctx.lineTo(0, -10); ctx.lineTo(8, -18); ctx.lineTo(16, -10); ctx.lineTo(16, 11)
    ctx.moveTo(-5, 11); ctx.lineTo(-5, 4); ctx.lineTo(4, 4); ctx.lineTo(4, 11)
    ctx.fill(); ctx.stroke()
  }
}

function drawScaleBar(ctx: CanvasRenderingContext2D, outW: number, outH: number, mapScale: MapScaleConfig) {
  if (!mapScale.showScaleBar) return
  const targetPx = Math.max(136, Math.min(360, Math.round(136 * (outW / 1280))))
  const { pixelWidth, label } = computeScaleBar(outW, mapScale.widthKm, mapScale.unit, targetPx)
  const barWidth = Math.max(80, Math.min(480, Math.round(pixelWidth)))
  const padX = 18
  const padY = 12
  const boxW = barWidth + padX * 2
  const boxH = 54
  const x = 36
  const y = outH - boxH - 36

  ctx.save()
  ctx.fillStyle = 'rgba(245, 236, 214, 0.92)'
  ctx.strokeStyle = 'rgba(57, 46, 29, 0.35)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.roundRect(x, y, boxW, boxH, 10)
  ctx.fill()
  ctx.stroke()

  const lineY = y + 36
  const lineX = x + padX
  ctx.fillStyle = ink
  ctx.font = '600 16px Georgia, serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText('0', lineX, y + 24)
  ctx.textAlign = 'right'
  ctx.fillText(label, lineX + barWidth, y + 24)

  ctx.fillStyle = ink
  ctx.fillRect(lineX, lineY, barWidth / 2, 6)
  ctx.fillStyle = '#c8b489'
  ctx.fillRect(lineX + barWidth / 2, lineY, barWidth / 2, 6)
  ctx.strokeStyle = ink
  ctx.lineWidth = 1.5
  ctx.strokeRect(lineX, lineY, barWidth, 6)
  ctx.restore()
}

export interface ExportMapPngOptions {
  containerEl: HTMLElement | null
  mapName: string
  shown: MapFeature[]
  hasImage: boolean
  hideImage: boolean
  mapScale: MapScaleConfig
  surfaceAt: (point: { x: number; y: number }) => StampSurface
  isSettlement: (feature: MapFeature) => boolean
}

export async function exportMapToPng({
  containerEl,
  mapName,
  shown,
  hasImage,
  hideImage,
  mapScale,
  surfaceAt,
  isSettlement,
}: ExportMapPngOptions): Promise<{ width: number; height: number; bytes: number }> {
  if (!containerEl) throw new Error('Map workspace is not ready to export.')

  const outW = atlasWidth
  const outH = atlasHeight
  const canvas = document.createElement('canvas')
  canvas.width = outW
  canvas.height = outH
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not initialize PNG export canvas.')

  const showWater = !hasImage || hideImage
  ctx.fillStyle = showWater ? '#163f5e' : '#ead8a9'
  ctx.fillRect(0, 0, outW, outH)

  const refImg = containerEl.querySelector<HTMLImageElement>('img[data-map-reference-img]')
  if (refImg && !hideImage && refImg.complete && refImg.naturalWidth > 0) {
    ctx.drawImage(refImg, 0, 0, outW, outH)
  }

  const baseSvg = containerEl.querySelector<SVGSVGElement>('svg[data-map-base-svg]')
  if (baseSvg) {
    const svgRaster = await serializeBaseSvg(baseSvg, outW, outH)
    if (svgRaster) ctx.drawImage(svgRaster, 0, 0, outW, outH)
  }

  const pathCanvas = containerEl.querySelector<HTMLCanvasElement>('canvas[data-atlas-paths]')
  if (pathCanvas && pathCanvas.width > 0 && pathCanvas.height > 0) {
    ctx.drawImage(pathCanvas, 0, 0, outW, outH)
  }

  const legacyStamps = shown.filter((feature) => ['Mountain', 'Forest', 'Town'].includes(feature.tool))
  const stampImageCache = new Map<string, HTMLImageElement | null>()

  async function getStampImg(url: string): Promise<HTMLImageElement | null> {
    if (stampImageCache.has(url)) return stampImageCache.get(url) ?? null
    try {
      const loaded = await loadImage(url)
      stampImageCache.set(url, loaded)
      return loaded
    } catch {
      stampImageCache.set(url, null)
      return null
    }
  }

  const aspectRatio = outW / outH
  for (const pass of ['back', 'auto-other', 'auto-settlement', 'front'] as const) {
    if (pass === 'auto-other' || pass === 'auto-settlement') {
      const targetSettlement = pass === 'auto-settlement'
      for (const feature of legacyStamps) {
        if (isSettlement(feature) !== targetSettlement || !feature.points.length) continue
        ctx.save()
        ctx.globalAlpha = feature.opacity ?? 1
        ctx.translate(feature.points[0].x * outW, feature.points[0].y * outH)
        ctx.rotate((feature.angle * Math.PI) / 180)
        ctx.scale(feature.size, feature.size)
        drawLegacyStampVector(ctx, feature.tool)
        ctx.restore()
      }
    }

    const stampsInPass = shown.flatMap((feature) => {
      const asset = feature.stampId ? stampsById.get(feature.stampId) : undefined
      if (!asset || !feature.points.length) return []
      const order = feature.stampOrder ?? 'auto'
      const settlement = isSettlement(feature)
      const matches = pass === 'back'
        ? order === 'back'
        : pass === 'front'
          ? order === 'front'
          : order === 'auto' && (pass === 'auto-settlement') === settlement
      if (!matches) return []
      const angle = (feature.angle * Math.PI) / 180
      const widthFrac = stampWidthFraction(asset, feature.size) * aspectRatio
      const bottom = feature.points[0].y + (widthFrac / 2) * (
        Math.abs(Math.sin(angle)) + (asset.height / asset.width) * Math.abs(Math.cos(angle))
      )
      return [{ feature, asset, bottom }]
    })

    if (pass === 'auto-other' || pass === 'auto-settlement') {
      stampsInPass.sort((a, b) => a.bottom - b.bottom)
    }

    for (const { feature, asset } of stampsInPass) {
      const img = await getStampImg(asset.url)
      if (!img) continue
      const cx = feature.points[0].x * outW
      const cy = feature.points[0].y * outH
      const drawW = stampWidthFraction(asset, feature.size) * outW
      const drawH = (drawW * asset.height) / asset.width
      const surface = surfaceAt(feature.points[0])
      const blend = Math.max(0, Math.min(1, feature.blend ?? 0.6))
      const opacity = (feature.opacity ?? 1) * (surface === 'water' && (feature.stampOrder ?? 'auto') === 'back' ? 1 - 0.14 * blend : 1)
      const isWaterSurface = surface === 'water' && waterSurfaceStampIds.has(asset.id)
      const isGrounded = asset.category !== 'weather' && asset.category !== 'decorations' && !isWaterSurface

      ctx.save()
      ctx.globalAlpha = opacity
      ctx.translate(cx, cy)
      ctx.rotate((feature.angle * Math.PI) / 180)

      // Subtle grounded contact shadow or water wake
      if (isGrounded && blend > 0.05) {
        const shadowY = drawH * 0.34
        const grad = ctx.createRadialGradient(0, shadowY, drawW * 0.04, 0, shadowY, drawW * 0.45)
        if (surface === 'water') {
          grad.addColorStop(0, `rgba(122, 209, 223, ${(0.22 * blend).toFixed(3)})`)
          grad.addColorStop(1, 'rgba(122, 209, 223, 0)')
        } else {
          grad.addColorStop(0, `rgba(38, 30, 18, ${(0.28 * blend).toFixed(3)})`)
          grad.addColorStop(1, 'rgba(38, 30, 18, 0)')
        }
        ctx.save()
        ctx.scale(1, 0.36)
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.arc(0, shadowY / 0.36, drawW * 0.45, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }

      if (feature.flipX) ctx.scale(-1, 1)
      if (isWaterSurface) {
        ctx.filter = `hue-rotate(${Math.round(18 * blend)}deg) saturate(${(1 - 0.08 * blend).toFixed(2)})`
      } else if (surface === 'water' && asset.category !== 'decorations') {
        ctx.filter = `saturate(${(1 - 0.08 * blend).toFixed(2)}) brightness(${(1 - 0.04 * blend).toFixed(2)})`
      }
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH)
      ctx.restore()
    }
  }

  // Labels & legacy stamp captions
  const labelFeatures = [...legacyStamps, ...shown.filter((feature) => feature.tool === 'Label')]
  for (const feature of labelFeatures) {
    if (!feature.name || !feature.points.length) continue
    ctx.save()
    ctx.translate(feature.points[0].x * outW, feature.points[0].y * outH)
    ctx.rotate((feature.angle * Math.PI) / 180)
    ctx.scale(feature.size, feature.size)
    ctx.font = '22px Georgia, serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 2.5
    ctx.strokeStyle = '#ede0b8'
    ctx.fillStyle = ink
    const yOffset = feature.tool === 'Label' ? 0 : 33
    ctx.strokeText(feature.name, 0, yOffset)
    ctx.fillText(feature.name, 0, yOffset)
    ctx.restore()
  }

  drawScaleBar(ctx, outW, outH, mapScale)

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) resolve(result)
      else reject(new Error('Failed to encode exported PNG image.'))
    }, 'image/png')
  })

  const downloadUrl = URL.createObjectURL(blob)
  try {
    const link = document.createElement('a')
    link.href = downloadUrl
    link.download = `${sanitizeFilename(mapName)}.png`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  } finally {
    setTimeout(() => URL.revokeObjectURL(downloadUrl), 1500)
  }

  return { width: outW, height: outH, bytes: blob.size }
}
