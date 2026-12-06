import { atlasHeight, atlasWidth, clamp, isAtlasPath, lerp, pathSettings, smoothStep, spline } from './atlasPaths'
import type { AtlasPathFeature, AtlasPathSettings, AtlasPathTool, AtlasTerrain, PathSample, RoadTexture, WorldPoint } from './atlasPaths'

const urls = import.meta.glob('../../../../../../../assets/maps/paths/{roads,rivers}/*.png', {
  eager: true, import: 'default', query: '?url',
}) as Record<string, string>
export const roadTextureUrls: Partial<Record<RoadTexture, string>> = Object.fromEntries(
  Object.entries(urls).flatMap(([path, url]) => {
    const match = path.match(/[\\/]paths[\\/]roads[\\/]([^\\/]+)\.png$/)
    return match ? [[match[1] as RoadTexture, url]] : []
  })
) as Partial<Record<RoadTexture, string>>
type RoadMip = {
  premul: Uint8ClampedArray
  width: number
  height: number
}
type PreparedRoadStrip = {
  mips: RoadMip[]
  aspect: number
}
type Texture = {
  image?: ImageData
  road?: PreparedRoadStrip
}
export type Textures = Record<string, Texture>
type TerrainAt = (point: WorldPoint) => AtlasTerrain
type Color = readonly [number, number, number]
type Style = { body: Color; edge: Color; width: number }
const styles: Record<Exclude<AtlasTerrain, 'water'> | 'trade_route', Style> = {
  dirt: { body: [194, 146, 88], edge: [112, 111, 55], width: 1 },
  forest_trail: { body: [134, 100, 63], edge: [74, 88, 48], width: 1.12 },
  gravel: { body: [158, 140, 113], edge: [105, 96, 72], width: 1 },
  stone: { body: [150, 147, 139], edge: [94, 91, 84], width: 1.18 },
  sand: { body: [205, 168, 107], edge: [185, 151, 94], width: .95 },
  snow: { body: [202, 216, 220], edge: [153, 173, 180], width: .95 },
  mud: { body: [112, 83, 58], edge: [83, 82, 50], width: 1.14 },
  cobblestone: { body: [159, 144, 121], edge: [97, 83, 66], width: 1 },
  trade_route: { body: [132, 86, 46], edge: [88, 56, 30], width: 1.05 },
}
const coastalShallow: Color = [122, 209, 223]
const bankShadowColor: Color = [69, 58, 39]

function oceanColorAt(x: number, y: number): [number, number, number] {
  const d = clamp(Math.hypot((x / atlasWidth - 0.5) * 2, (y / atlasHeight - 0.5) * 2), 0, 1)
  if (d <= 0.55) {
    const t = d / 0.55
    return [lerp(53, 34, t), lerp(123, 91, t), lerp(158, 128, t)]
  }
  const t = (d - 0.55) / 0.45
  return [lerp(34, 22, t), lerp(91, 63, t), lerp(128, 94, t)]
}
type PreparedPath = { tool: AtlasPathTool; samples: PathSample[]; settings: AtlasPathSettings }
type Segment = { a: PathSample; b: PathSample; dx: number; dy: number; length: number; x: number; y: number; right: number; bottom: number }
const wrap = (n: number, size: number) => ((n % size) + size) % size

function prepareRoadStrip(img: HTMLImageElement): PreparedRoadStrip | undefined {
  if (!img.naturalWidth || !img.naturalHeight) return
  const scale = Math.min(1, 1086 / img.naturalWidth)
  const scanW = Math.max(1, Math.round(img.naturalWidth * scale))
  const scanH = Math.max(1, Math.round(img.naturalHeight * scale))
  const scanCanvas = makeCanvas(scanW, scanH)
  const scanCtx = scanCanvas.getContext('2d')!
  scanCtx.drawImage(img, 0, 0, scanW, scanH)
  const scan = scanCtx.getImageData(0, 0, scanW, scanH).data

  let minX = scanW
  let maxX = -1
  for (let y = 0; y < scanH; y++) {
    for (let x = 0; x < scanW; x++) {
      if (scan[(y * scanW + x) * 4 + 3] > 20) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
      }
    }
  }
  if (maxX <= minX) return

  const trim = Math.floor((maxX - minX) * 0.05)
  const cropLeft = minX + trim
  const cropRight = maxX - trim
  if (cropRight <= cropLeft) return

  let minY = scanH
  let maxY = -1
  for (let y = 0; y < scanH; y++) {
    for (let x = cropLeft; x <= cropRight; x++) {
      if (scan[(y * scanW + x) * 4 + 3] > 12) {
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  if (maxY < minY) return

  minY = Math.max(0, minY - 2)
  maxY = Math.min(scanH - 1, maxY + 2)

  const natX = Math.max(0, Math.floor(cropLeft / scale))
  const natY = Math.max(0, Math.floor(minY / scale))
  const natRight = Math.min(img.naturalWidth, Math.ceil((cropRight + 1) / scale))
  const natBottom = Math.min(img.naturalHeight, Math.ceil((maxY + 1) / scale))
  const natCropW = Math.max(1, natRight - natX)
  const natCropH = Math.max(1, natBottom - natY)

  const mips = [128, 64, 32].map(maxH => buildSeamlessMip(img, natX, natY, natCropW, natCropH, maxH))
  return { mips, aspect: mips[0].width / mips[0].height }
}

function buildSeamlessMip(
  img: HTMLImageElement,
  natX: number,
  natY: number,
  natCropW: number,
  natCropH: number,
  maxH: number
): RoadMip {
  const targetH = Math.min(maxH, Math.max(24, natCropH))
  const targetW = Math.max(64, Math.round(natCropW * (targetH / natCropH)))
  const targetCanvas = makeCanvas(targetW, targetH)
  const targetCtx = targetCanvas.getContext('2d')!
  targetCtx.drawImage(img, natX, natY, natCropW, natCropH, 0, 0, targetW, targetH)
  const rgba = targetCtx.getImageData(0, 0, targetW, targetH).data

  const blendW = Math.max(8, Math.min(Math.floor(targetW / 3), Math.round(targetW * 0.12)))
  const seamlessW = targetW - blendW
  const premul = new Uint8ClampedArray(seamlessW * targetH * 4)
  for (let y = 0; y < targetH; y++) {
    for (let x = 0; x < seamlessW; x++) {
      const dst = (y * seamlessW + x) * 4
      const head = (y * targetW + x) * 4
      const ha = rgba[head + 3]
      const hScale = ha / 255
      if (x < blendW) {
        const tail = (y * targetW + (targetW - blendW + x)) * 4
        const ta = rgba[tail + 3]
        const tScale = ta / 255
        const t = smoothStep(x / blendW)
        premul[dst] = Math.round(lerp(rgba[tail] * tScale, rgba[head] * hScale, t))
        premul[dst + 1] = Math.round(lerp(rgba[tail + 1] * tScale, rgba[head + 1] * hScale, t))
        premul[dst + 2] = Math.round(lerp(rgba[tail + 2] * tScale, rgba[head + 2] * hScale, t))
        premul[dst + 3] = Math.round(lerp(ta, ha, t))
      } else {
        premul[dst] = Math.round(rgba[head] * hScale)
        premul[dst + 1] = Math.round(rgba[head + 1] * hScale)
        premul[dst + 2] = Math.round(rgba[head + 2] * hScale)
        premul[dst + 3] = ha
      }
    }
  }
  return { premul, width: seamlessW, height: targetH }
}

let texturePromise: Promise<Textures> | undefined
export function loadPathTextures() {
  texturePromise ??= Promise.all(Object.entries(urls).map(async ([path, url]) => {
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      const isRoad = /[\\/]paths[\\/]roads[\\/]/.test(path)
      let image: ImageData | undefined
      if (!isRoad) {
        const canvas = document.createElement('canvas')
        canvas.width = img.naturalWidth
        canvas.height = img.naturalHeight
        const context = canvas.getContext('2d')!
        context.drawImage(img, 0, 0)
        image = context.getImageData(0, 0, canvas.width, canvas.height)
      }
      const road = isRoad ? prepareRoadStrip(img) : undefined
      return [path.split(/[\\/]/).pop()!.replace('.png', ''), { image, road }] as const
    } catch (error) {
      console.warn('Could not load a bundled map path texture', path, error)
      return null
    }
  })).then(entries => Object.fromEntries(entries.filter(entry => entry !== null)))
  return texturePromise
}

function makeCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

function segments(samples: PathSample[], padding = 0): Segment[] {
  return samples.slice(1).flatMap((b, i) => {
    const a = samples[i]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const length = Math.hypot(dx, dy)
    return length < .001 ? [] : [{
      a, b, dx, dy, length,
      x: Math.floor(Math.min(a.x, b.x) - padding), y: Math.floor(Math.min(a.y, b.y) - padding),
      right: Math.ceil(Math.max(a.x, b.x) + padding), bottom: Math.ceil(Math.max(a.y, b.y) + padding),
    }]
  })
}

function trace(context: CanvasRenderingContext2D, samples: WorldPoint[], close = false) {
  context.beginPath()
  context.moveTo(samples[0].x, samples[0].y)
  for (const { x, y } of samples.slice(1)) context.lineTo(x, y)
  if (close) context.closePath()
}

function drawBorder(context: CanvasRenderingContext2D, { samples, settings }: PreparedPath) {
  const { color, width, opacity, spacing, border, fill, closed } = settings
  context.save()
  trace(context, samples, closed || fill)
  if (fill) {
    context.fillStyle = color
    context.globalAlpha = opacity * .17
    context.fill()
  }
  context.globalAlpha = opacity
  context.strokeStyle = color
  context.fillStyle = color
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.lineWidth = width
  switch (border) {
    case 'double':
      for (const sign of [-1, 1]) {
        const lastIndex = samples.length - 1
        const offset = samples.map((point, i) => {
          const before = samples[i === 0 && (closed || fill) ? lastIndex - 1 : Math.max(i - 1, 0)]
          const after = samples[i === lastIndex && (closed || fill) ? 1 : Math.min(i + 1, lastIndex)]
          const dx = after.x - before.x
          const dy = after.y - before.y
          const length = Math.hypot(dx, dy) || 1
          return { x: point.x - dy / length * width * sign, y: point.y + dx / length * width * sign }
        })
        trace(context, offset, closed || fill)
        context.stroke()
      }
      break
    case 'dashed':
    case 'dotted':
      context.setLineDash(border === 'dotted' ? [.1, spacing + width] : [spacing * 1.2, spacing])
      context.stroke()
      break
    case 'decorative': {
      context.stroke()
      let next = spacing * 2
      for (let i = 1; i < samples.length; i++) {
        const a = samples[i - 1]
        const b = samples[i]
        while (next <= b.at && b.at > a.at) {
          const t = (next - a.at) / (b.at - a.at)
          const x = lerp(a.x, b.x, t)
          const y = lerp(a.y, b.y, t)
          const r = width * 1.5
          context.save()
          context.translate(x, y)
          context.rotate(Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 4)
          context.fillRect(-r, -r, 2 * r, 2 * r)
          context.fillStyle = '#ddbf87'
          context.fillRect(-r * .42, -r * .42, r * .84, r * .84)
          context.restore()
          next += Math.max(width * 4, spacing * 2)
        }
      }
      break
    }
    default:
      context.stroke()
  }
  context.restore()
}

function ribbonField(samples: PathSample[], radius: number) {
  const parts = segments(samples, radius)
  const left = clamp(Math.min(...parts.map(part => part.x)), 0, atlasWidth)
  const top = clamp(Math.min(...parts.map(part => part.y)), 0, atlasHeight)
  const width = clamp(Math.max(...parts.map(part => part.right)), 0, atlasWidth) - left
  const height = clamp(Math.max(...parts.map(part => part.bottom)), 0, atlasHeight) - top
  if (!width || !height) return
  const offset = new Float32Array(width * height).fill(Infinity)
  const arc = new Float32Array(width * height)
  const side = new Int8Array(width * height)
  for (const { a, b, dx, dy, length, x, y, right, bottom } of parts) {
    const inverse = 1 / (length * length)
    const lastX = Math.min(left + width, right)
    const lastY = Math.min(top + height, bottom)
    for (let row = Math.max(top, y); row < lastY; row++) {
      let index = (row - top) * width + Math.max(0, x - left)
      for (let column = Math.max(left, x); column < lastX; column++, index++) {
        const px = column + .5 - a.x
        const py = row + .5 - a.y
        const t = clamp((px * dx + py * dy) * inverse)
        const xx = px - dx * t
        const yy = py - dy * t
        const squared = xx * xx + yy * yy
        if (squared >= offset[index] || squared >= radius * radius) continue
        offset[index] = squared
        arc[index] = lerp(a.at, b.at, t)
        side[index] = dx * yy - dy * xx < 0 ? -1 : 1
      }
    }
  }
  return { left, top, width, height, offset, arc, side }
}

// The supplied artwork has a painted core and a wider margin. Sample the core
// in arc-length coordinates and color the outer edge from the underlying terrain.
function textureColor(texture: Texture | undefined, distance: number, side: number, repeat: number, channel: number) {
  const image = texture?.image
  if (!image) return 125
  const x = wrap(distance, repeat) * image.width / repeat
  const column = Math.floor(x)
  const line = Math.round(clamp(.5 + side * .235) * (image.height - 1))
  const pixel = (line * image.width + column) * 4 + channel
  const next = (line * image.width + (column + 1) % image.width) * 4 + channel
  return lerp(image.data[pixel], image.data[next], x - column)
}

// Keep river sampling inside the inner water band so river.png's green rim never bleeds into terrain shores.
function riverTextureColor(texture: Texture | undefined, distance: number, side: number, repeat: number, channel: number) {
  const image = texture?.image
  if (!image) return 125
  const x = wrap(distance, repeat) * image.width / repeat
  const column = Math.floor(x)
  const line = Math.round(clamp(.5 + side * .14) * (image.height - 1))
  const pixel = (line * image.width + column) * 4 + channel
  const next = (line * image.width + (column + 1) % image.width) * 4 + channel
  return lerp(image.data[pixel], image.data[next], x - column)
}

function sampleMip(mip: RoadMip, distance: number, v: number, repeat: number): [number, number, number, number] {
  const fx = wrap(distance, repeat) * mip.width / repeat
  const x0 = Math.floor(fx) % mip.width
  const x1 = (x0 + 1) % mip.width
  const tx = fx - Math.floor(fx)
  const fy = v * (mip.height - 1)
  const y0 = Math.floor(fy)
  const y1 = Math.min(mip.height - 1, y0 + 1)
  const ty = fy - y0
  const i00 = (y0 * mip.width + x0) * 4
  const i10 = (y0 * mip.width + x1) * 4
  const i01 = (y1 * mip.width + x0) * 4
  const i11 = (y1 * mip.width + x1) * 4
  const d = mip.premul
  return [
    lerp(lerp(d[i00], d[i10], tx), lerp(d[i01], d[i11], tx), ty),
    lerp(lerp(d[i00 + 1], d[i10 + 1], tx), lerp(d[i01 + 1], d[i11 + 1], tx), ty),
    lerp(lerp(d[i00 + 2], d[i10 + 2], tx), lerp(d[i01 + 2], d[i11 + 2], tx), ty),
    lerp(lerp(d[i00 + 3], d[i10 + 3], tx), lerp(d[i01 + 3], d[i11 + 3], tx), ty),
  ]
}

function sampleRoadStrip(
  strip: PreparedRoadStrip,
  distance: number,
  v: number,
  repeat: number,
  targetPxHeight: number
): [number, number, number, number] {
  if (v < 0 || v > 1) return [0, 0, 0, 0]
  const { mips } = strip
  if (targetPxHeight >= mips[0].height || mips.length === 1) {
    return sampleMip(mips[0], distance, v, repeat)
  }
  for (let i = 0; i < mips.length - 1; i++) {
    const upper = mips[i]
    const lower = mips[i + 1]
    if (targetPxHeight >= lower.height) {
      const t = clamp((targetPxHeight - lower.height) / Math.max(1, upper.height - lower.height))
      const lo = sampleMip(lower, distance, v, repeat)
      const hi = sampleMip(upper, distance, v, repeat)
      return [
        lerp(lo[0], hi[0], t),
        lerp(lo[1], hi[1], t),
        lerp(lo[2], hi[2], t),
        lerp(lo[3], hi[3], t),
      ]
    }
  }
  return sampleMip(mips[mips.length - 1], distance, v, repeat)
}

function terrainSamples(samples: PathSample[], terrainAt: TerrainAt, step: number) {
  const result: AtlasTerrain[] = []
  const length = samples[samples.length - 1].at
  let index = 1
  for (let at = 0; at < length + step; at += step) {
    while (index < samples.length - 1 && samples[index].at < at) index++
    const a = samples[index - 1]
    const b = samples[index]
    const t = clamp((at - a.at) / (b.at - a.at || 1))
    result.push(terrainAt({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) }))
  }
  return result
}

function createWaterField(terrainAt: TerrainAt) {
  const cells = new Map<number, number>()
  const stride = Math.ceil(atlasWidth / 4) + 8
  const cell = (gx: number, gy: number) => {
    const key = gy * stride + gx
    const cached = cells.get(key)
    if (cached !== undefined) return cached
    const value = terrainAt({ x: gx * 4, y: gy * 4 }) === 'water' ? 1 : 0
    cells.set(key, value)
    return value
  }
  const bilinear = (wx: number, wy: number) => {
    const x = wx / 4
    const y = wy / 4
    const gx = Math.floor(x)
    const gy = Math.floor(y)
    const tx = x - gx
    const ty = y - gy
    return lerp(
      lerp(cell(gx, gy), cell(gx + 1, gy), tx),
      lerp(cell(gx, gy + 1), cell(gx + 1, gy + 1), tx),
      ty
    )
  }
  return (wx: number, wy: number) =>
    bilinear(wx, wy) * 0.4 +
    (bilinear(wx - 10, wy) + bilinear(wx + 10, wy) + bilinear(wx, wy - 10) + bilinear(wx, wy + 10)) * 0.15
}

function paintRibbon(path: PreparedPath, textures: Textures, terrainAt: TerrainAt, carvedRiver = false) {
  const { tool, settings, samples } = path
  const river = tool === 'River'
  const trade = !river && settings.terrainMode === 'manual' && settings.texture === 'trade_route'
  const terrainBlend = clamp(settings.terrainBlend ?? (river ? .55 : .28), 0, 1)
  const edgeSoftness = clamp(settings.edgeSoftness ?? (river ? .45 : .22), 0, 1)
  const texScale = clamp(settings.textureScale ?? 1, .4, 2.5)
  const maxWidth = river ? Math.max(settings.width, settings.mouthWidth) : settings.width
  const fieldRadius = river ? maxWidth * 1.05 + 8 : maxWidth * 1.15 + 4
  const field = ribbonField(samples, fieldRadius)
  if (!field) return
  const { left, top, width, height, offset, arc, side } = field
  const layers = makeCanvas(width, height)
  const context = layers.getContext('2d')!
  const body = context.createImageData(width, height)
  const bank = context.createImageData(width, height)
  const cutout = river && carvedRiver ? context.createImageData(width, height) : null
  const step = river ? Math.round(clamp(maxWidth * .35, 5, 12)) : Math.round(clamp(maxWidth * .7, 9, 25))
  const terrain = river || settings.terrainMode === 'auto' || terrainBlend > 0 ? terrainSamples(samples, terrainAt, step) : []
  const waterField = river ? createWaterField(terrainAt) : null
  const fromWater = terrain[0] === 'water'
  const toWater = terrain[terrain.length - 1] === 'water'
  const length = samples[samples.length - 1].at
  const repeat = river ? 128 : 112
  const dashPeriod = Math.max(15, settings.width * 2.6)
  const tint = settings.texture === 'trade_route' ? [102, 55, 32] : null
  for (let i = 0; i < offset.length; i++) {
    if (!Number.isFinite(offset[i])) continue
    const at = arc[i]
    const sample = Math.floor(at / step)
    const blend = smoothStep(at / step - sample)
    const a = terrain[sample] ?? 'dirt'
    const b = terrain[sample + 1] ?? a
    const roadKeyA: RoadTexture = settings.terrainMode === 'auto' ? (a === 'water' ? 'dirt' : a) : settings.texture
    const roadKeyB: RoadTexture = settings.terrainMode === 'auto' ? (b === 'water' ? 'dirt' : b) : roadKeyA
    const leftMaterial = river ? (a === 'water' ? 'dirt' : a) : roadKeyA
    const rightMaterial = river ? (b === 'water' ? 'dirt' : b) : roadKeyB
    const styleA = styles[leftMaterial]
    const styleB = styles[rightMaterial]
    const signedDistance = Math.sqrt(offset[i]) * side[i]
    const pixel = i * 4
    const texA = textures[river ? settings.river : roadKeyA]
    const texB = textures[river ? settings.river : roadKeyB]

    if (!river && texA?.road) {
      const halfStrip = settings.width * (roadKeyA === 'trade_route' && roadKeyB === 'trade_route' ? .95 : .85 * lerp(styleA.width, styleB.width, blend))
      const stripHeight = Math.max(4, 2 * halfStrip)
      const v = .5 + signedDistance / Math.max(2, stripHeight)
      const distFromCenter = Math.abs(v - .5) * 2
      if (distFromCenter > 1.08) continue
      const endTaper = Math.min(halfStrip * .65, 10, length * .25)
      const endFade = endTaper > .5 ? Math.min(smoothStep(at / endTaper), smoothStep((length - at) / endTaper)) : 1
      const repeatA = Math.max(20, stripHeight * texA.road.aspect * texScale)
      const repeatB = texB?.road ? Math.max(20, stripHeight * texB.road.aspect * texScale) : repeatA
      const sA = sampleRoadStrip(texA.road, at, v, repeatA, stripHeight)
      const sB = texB?.road && texB !== texA ? sampleRoadStrip(texB.road, at, v, repeatB, stripHeight) : sA
      let pr = lerp(sA[0], sB[0], blend)
      let pg = lerp(sA[1], sB[1], blend)
      let pb = lerp(sA[2], sB[2], blend)
      let pa = lerp(sA[3], sB[3], blend)
      const mixKey = settings.mixTexture && settings.mixTexture !== roadKeyA ? settings.mixTexture : undefined
      const mixTex = mixKey ? textures[mixKey] : undefined
      const mixAmt = mixTex?.road ? clamp(settings.mixAmount ?? .45, 0, 1) : 0
      if (mixTex?.road && mixAmt > 0) {
        const n1 = Math.sin(at * .045 + v * 3.1) * Math.cos(at * .019 - v * 2.3)
        const n2 = Math.sin(at * .13 - v * 5.7) * .5
        const patch = smoothStep(.5 + (n1 * .65 + n2 * .35) * .85)
        const mixWeight = clamp(lerp(mixAmt * .5, patch, .65) * mixAmt * 1.45, 0, 1)
        const repeatM = Math.max(20, stripHeight * mixTex.road.aspect * texScale)
        const sM = sampleRoadStrip(mixTex.road, at * 1.07 + 31, v, repeatM, stripHeight)
        pr = lerp(pr, sM[0], mixWeight)
        pg = lerp(pg, sM[1], mixWeight)
        pb = lerp(pb, sM[2], mixWeight)
        pa = lerp(pa, sM[3], mixWeight)
      }
      const groundA = a === 'water' ? 'dirt' : a
      const groundB = b === 'water' ? 'dirt' : b
      const gr = lerp(styles[groundA].edge[0], styles[groundB].edge[0], blend)
      const gg = lerp(styles[groundA].edge[1], styles[groundB].edge[1], blend)
      const gb = lerp(styles[groundA].edge[2], styles[groundB].edge[2], blend)
      if (terrainBlend > 0) {
        const contactMask = Math.max(pa / 255, smoothStep((1.08 - distFromCenter) / .45) * .45)
        const tradeShadowScale = roadKeyA === 'trade_route' && !mixTex ? .35 : 1
        const shadowA = contactMask * terrainBlend * .34 * tradeShadowScale * endFade * settings.opacity
        if (shadowA > 0) {
          bank.data[pixel] = Math.round(gr * .52)
          bank.data[pixel + 1] = Math.round(gg * .52)
          bank.data[pixel + 2] = Math.round(gb * .52)
          bank.data[pixel + 3] = Math.round(255 * clamp(shadowA, 0, 1))
        }
      }
      if (pa <= .5) continue
      const edgeFactor = smoothStep((distFromCenter - .35) / .65)
      const tintScale = roadKeyA === 'trade_route' && !mixTex ? .25 : 1
      const tintWeight = terrainBlend * tintScale * (.12 + .48 * edgeFactor)
      const shadeRim = 1 - terrainBlend * tintScale * .1 * edgeFactor
      const r = lerp(Math.min(255, pr * 255 / pa), gr, tintWeight) * shadeRim
      const g = lerp(Math.min(255, pg * 255 / pa), gg, tintWeight) * shadeRim
      const blue = lerp(Math.min(255, pb * 255 / pa), gb, tintWeight) * shadeRim
      const edgeFade = edgeSoftness > 0 ? 1 - edgeSoftness * .72 * smoothStep((distFromCenter - .58) / .42) : 1
      body.data[pixel] = Math.min(255, Math.round(r))
      body.data[pixel + 1] = Math.min(255, Math.round(g))
      body.data[pixel + 2] = Math.min(255, Math.round(blue))
      body.data[pixel + 3] = Math.round(pa * edgeFade * endFade * settings.opacity)
      continue
    }

    if (river) {
      let radius = .5 * lerp(settings.width, settings.mouthWidth, at / length)
      const sourceTaper = Math.min(length * .16, Math.max(settings.width * 1.6, 18))
      if (!fromWater && sourceTaper > 1) {
        radius *= lerp(.38, 1, smoothStep(at / sourceTaper))
      }
      const sourceTipFade = fromWater
        ? smoothStep(at / Math.max(radius * 3.2, 26))
        : smoothStep(at / Math.max(3, sourceTaper * .28))
      const endTipFade = toWater
        ? smoothStep((length - at) / Math.max(radius * 3.2, 26))
        : smoothStep((length - at) / Math.min(length * .08, Math.max(4, radius * .5)))
      const outlet = Math.min(sourceTipFade, endTipFade)

      const x = left + i % width
      const y = top + Math.floor(i / width)
      const pixelWater = waterField!(x, y)
      const centerWater = lerp(a === 'water' ? 1 : 0, b === 'water' ? 1 : 0, blend)
      const waterFactor = clamp(Math.max(pixelWater, centerWater * .85), 0, 1)
      const oceanDissolve = 1 - smoothStep((waterFactor - .18) / .78)
      const waterMask = outlet * oceanDissolve
      const landBankFade = carvedRiver
        ? (1 - smoothStep(waterFactor * 2.1)) * outlet
        : (1 - smoothStep(waterFactor * 1.35)) * outlet

      const grain = Math.sin(x * 1.3 + y * 2.1) * Math.cos(y * 1.7 - x * .53)
      const bankNoise = (
        Math.sin(at * .075 + side[i] * 1.7) * .65 +
        Math.sin(at * .21 + side[i] * 2.4) * .45 +
        Math.sin(at * .53) * .25
      ) * Math.min(radius * .16, 2.6) + grain * .45
      const absDist = Math.abs(signedDistance)
      const effectiveDist = absDist - bankNoise
      const baseFeather = leftMaterial === 'sand' || rightMaterial === 'sand' ? 2.6 : 1.8
      const riverFeather = Math.max(baseFeather, radius * (.16 + edgeSoftness * .36))
      const core = smoothStep((radius - effectiveDist + riverFeather) / (2 * riverFeather))
      const bodyAlpha = core * waterMask
      const inlandWaterFade = (1 - smoothStep(waterFactor * 1.65)) * outlet
      const visibleBodyAlpha = carvedRiver ? core * inlandWaterFade * .24 : bodyAlpha

      const recessSpan = Math.max(2.5, radius * (.28 + edgeSoftness * .24))
      const shoreSpan = Math.max(4, radius * (.45 + edgeSoftness * .42))
      const recessBand = smoothStep((radius + recessSpan - effectiveDist) / Math.max(2, recessSpan * 1.35))
      const outerShore = smoothStep((radius + shoreSpan - effectiveDist) / Math.max(2.5, shoreSpan * 1.25))
      const bankAlpha = carvedRiver
        ? Math.max(recessBand * .22, outerShore * .16) * terrainBlend * landBankFade
        : Math.max(
            recessBand * (.22 + .30 * terrainBlend),
            outerShore * (.08 + .18 * terrainBlend)
          ) * landBankFade

      if (cutout && bodyAlpha > 0) {
        cutout.data[pixel + 3] = Math.round(255 * clamp(bodyAlpha, 0, 1) * settings.opacity)
      }

      if (visibleBodyAlpha <= 0 && bankAlpha <= 0) continue

      const ground: Color = [
        lerp(styleA.edge[0], styleB.edge[0], blend),
        lerp(styleA.edge[1], styleB.edge[1], blend),
        lerp(styleA.edge[2], styleB.edge[2], blend),
      ]

      if (bankAlpha > 0) {
        const recessWeight = clamp(recessBand / Math.max(.001, outerShore), 0, 1)
        for (let channel = 0; channel < 3; channel++) {
          const recessed = lerp(ground[channel] * .58, bankShadowColor[channel], .42)
          const shore = ground[channel] * .86 + grain * 6
          bank.data[pixel + channel] = clamp(Math.round(lerp(shore, recessed, recessWeight)), 0, 255)
        }
        bank.data[pixel + 3] = Math.round(255 * clamp(bankAlpha, 0, 1) * settings.opacity)
      }

      if (visibleBodyAlpha > 0) {
        const ocean = oceanColorAt(x, y)
        const absRatio = clamp(absDist / Math.max(1, radius), 0, 1.3)
        const ratio = signedDistance / Math.max(1, radius)
        const shallowT = smoothStep(clamp((absRatio - .28) / .72, 0, 1)) * (1 - waterFactor)
        const edgeRim = smoothStep(clamp((absRatio - .55) / .45, 0, 1)) * (1 - waterFactor)
        const flowFreq = 1 / texScale
        const flow = Math.sin(at * .055 * flowFreq + Math.sin(at * .017 * flowFreq) * 1.4 + ratio * 2.2)
          * Math.cos(at * .031 * flowFreq - ratio * 1.8) * (1 - shallowT) * (1 - waterFactor) * 5.5
        const riverRepeat = Math.max(48, repeat * texScale)
        const deepScale = [0.92, 0.96, 0.99]
        for (let channel = 0; channel < 3; channel++) {
          const deepTone = ocean[channel] * deepScale[channel]
          const shallowTone = lerp(ocean[channel], coastalShallow[channel], .28)
          const riverBase = lerp(deepTone, shallowTone, shallowT)
          const shoreHarmonized = lerp(riverBase, ground[channel], edgeRim * terrainBlend * .34)
          const oceanHarmonized = lerp(shoreHarmonized, ocean[channel], waterFactor)
          const texSample = riverTextureColor(texA, at, ratio, riverRepeat, channel)
          const tinted = lerp(oceanHarmonized, texSample, .14 * (1 - waterFactor)) + flow + grain * 2.5 * (1 - waterFactor)
          body.data[pixel + channel] = clamp(Math.round(tinted), 0, 255)
        }
        body.data[pixel + 3] = Math.round(255 * clamp(visibleBodyAlpha, 0, 1) * settings.opacity)
      }
      continue
    }

    const radius = .5 * settings.width * lerp(styleA.width, styleB.width, blend)
    const x = left + i % width
    const y = top + Math.floor(i / width)
    const grain = Math.sin(x * 1.3 + y * 2.1) * Math.cos(y * 1.7 - x * .53)
    const edge = (Math.sin(at * .19 + side[i] * 2) + Math.sin(at * .61) * .5) * Math.min(radius * .12, 1.5) + grain * .32
    const ratio = signedDistance / Math.max(1, radius)
    const feather = leftMaterial === 'sand' || rightMaterial === 'sand' ? 2.4 : 1.2
    const core = smoothStep((radius + edge - Math.abs(signedDistance) + feather) / (2 * feather))
    const margin = smoothStep((radius * 1.27 + edge - Math.abs(signedDistance) + 1.6) / 3.2)
    const dashEnd = trade ? Math.max(0, Math.abs(wrap(at + dashPeriod / 2, dashPeriod) - dashPeriod / 2) - dashPeriod * .18) : 0
    const dash = trade ? smoothStep((Math.max(1, radius * .64) - Math.hypot(dashEnd, signedDistance) + 1) / 2) : 1
    const repeatA = leftMaterial === 'cobblestone' ? 72 : repeat
    const repeatB = rightMaterial === 'cobblestone' ? 72 : repeat
    const bodyAlpha = core * dash
    const bankAlpha = margin * (trade ? .16 : .57)
    if (bodyAlpha <= 0 && bankAlpha <= 0) continue
    const current = 10 - Math.abs(ratio) * 21
    for (let channel = 0; channel < 3; channel++) {
      const base = tint?.[channel] ?? lerp(styleA.body[channel], styleB.body[channel], blend)
      const textureA = textureColor(texA, at, ratio, repeatA, channel)
      const textureB = texA === texB ? textureA : textureColor(texB, at, ratio, repeatB, channel)
      const color = lerp(textureA, textureB, blend)
      body.data[pixel + channel] = trade ? base + grain * 8 : lerp(base, color, .42) + grain * 7 + current
      bank.data[pixel + channel] = lerp(styleA.edge[channel], styleB.edge[channel], blend) + 10 + grain * 18
    }
    body.data[pixel + 3] = 255 * bodyAlpha * settings.opacity
    bank.data[pixel + 3] = 255 * bankAlpha * settings.opacity
  }
  const banks = makeCanvas(width, height)
  banks.getContext('2d')!.putImageData(bank, 0, 0)
  let cutoutCanvas: HTMLCanvasElement | undefined
  if (cutout) {
    cutoutCanvas = makeCanvas(width, height)
    cutoutCanvas.getContext('2d')!.putImageData(cutout, 0, 0)
  }
  context.putImageData(body, 0, 0)
  return { body: layers, banks, cutout: cutoutCanvas, left, top }
}

function bridgeCrossings(roads: PreparedPath[], rivers: PreparedPath[], terrainAt: TerrainAt) {
  const cell = 48
  const buckets = new Map<string, { segment: Segment; river: PreparedPath }[]>()
  for (const river of rivers) {
    for (const segment of segments(river.samples)) {
      for (let y = Math.floor(segment.y / cell); y <= Math.floor(segment.bottom / cell); y++) {
        for (let x = Math.floor(segment.x / cell); x <= Math.floor(segment.right / cell); x++) {
          const key = x + ':' + y
          const bucket = buckets.get(key) ?? []
          bucket.push({ segment, river })
          buckets.set(key, bucket)
        }
      }
    }
  }
  const bridges: { point: WorldPoint; angle: number; length: number; width: number; opacity: number }[] = []
  for (const road of roads) for (const part of segments(road.samples)) {
    for (let y = Math.floor(part.y / cell); y <= Math.floor(part.bottom / cell); y++) {
      for (let x = Math.floor(part.x / cell); x <= Math.floor(part.right / cell); x++) {
        for (const { segment, river } of buckets.get(x + ':' + y) ?? []) {
          const determinant = part.dx * segment.dy - part.dy * segment.dx
          const crossingAngle = Math.abs(determinant) / (part.length * segment.length)
          if (crossingAngle < .3) continue
          const qx = segment.a.x - part.a.x
          const qy = segment.a.y - part.a.y
          const t = (qx * segment.dy - qy * segment.dx) / determinant
          const u = (qx * part.dy - qy * part.dx) / determinant
          if (t < 0 || t > 1 || u < 0 || u > 1) continue
          const point = { x: part.a.x + t * part.dx, y: part.a.y + t * part.dy }
          if (terrainAt(point) === 'water') continue
          const width = road.settings.width * 1.13
          if (bridges.some(bridge => Math.hypot(bridge.point.x - point.x, bridge.point.y - point.y) < Math.max(6, width))) continue
          const riverProgress = lerp(segment.a.at, segment.b.at, u) / river.samples[river.samples.length - 1].at
          const length = lerp(river.settings.width, river.settings.mouthWidth, riverProgress) / crossingAngle + 8
          bridges.push({ point, angle: Math.atan2(part.dy, part.dx), length, width, opacity: Math.min(road.settings.opacity, river.settings.opacity) })
        }
      }
    }
  }
  return bridges
}

function drawBridges(context: CanvasRenderingContext2D, roads: PreparedPath[], rivers: PreparedPath[], terrainAt: TerrainAt) {
  for (const { point, angle, length, width, opacity } of bridgeCrossings(roads, rivers, terrainAt)) {
    context.save()
    context.translate(point.x, point.y)
    context.rotate(angle)
    context.globalAlpha = opacity
    context.fillStyle = '#473529'
    context.fillRect(-length / 2 - 1, -width / 2 - 2, length + 2, width + 4)
    context.fillStyle = '#b18c62'
    context.fillRect(-length / 2, -width / 2, length, width)
    context.strokeStyle = '#6c5037'
    context.lineWidth = 1
    context.beginPath()
    for (let x = -length / 2 + 3; x < length / 2; x += 3) {
      context.moveTo(x, -width / 2)
      context.lineTo(x, width / 2)
    }
    context.stroke()
    context.restore()
  }
}

const scratchCanvases = new Map<string, HTMLCanvasElement>()

function getScratchCanvas(key: string, width: number, height: number): HTMLCanvasElement {
  let canvas = scratchCanvases.get(key)
  if (!canvas) {
    canvas = makeCanvas(width, height)
    scratchCanvases.set(key, canvas)
  } else {
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.globalCompositeOperation = 'source-over'
      ctx.clearRect(0, 0, width, height)
    }
  }
  return canvas
}

export function paintAtlasPaths(
  canvas: HTMLCanvasElement,
  features: AtlasPathFeature[],
  textures: Textures,
  terrainAt: TerrainAt,
  carvedRivers = false
) {
  const context = canvas.getContext('2d')
  if (!context) return
  context.clearRect(0, 0, atlasWidth, atlasHeight)
  const paths = features.flatMap((feature, index) => {
    if (!isAtlasPath(feature.tool)) return []
    const settings = pathSettings(feature, index)
    const samples = spline(feature.points, feature.tool === 'Border' && (settings.closed || settings.fill))
    return samples.length >= 2 && settings.opacity > 0 ? [{ tool: feature.tool, settings, samples }] : []
  }).sort((a, b) => a.settings.layerOrder - b.settings.layerOrder)
  // Let the wider channel cover the tip of a tributary while keeping layer
  // order for channels of equal width.
  const rivers = paths.filter(path => path.tool === 'River').sort((a, b) =>
    a.settings.width + a.settings.mouthWidth - b.settings.width - b.settings.mouthWidth)
  const roads = paths.filter(path => path.tool === 'Route')
  const composite = getScratchCanvas('river-composite', atlasWidth, atlasHeight)
  const bodies = composite.getContext('2d')!
  const riverCutouts = getScratchCanvas('river-cutouts', atlasWidth, atlasHeight)
  const cutoutBodies = riverCutouts.getContext('2d')!
  // Put every shoulder or bank behind all the bodies in its group so a
  // tributary or branch does not leave a rim across the continuing channel.
  for (const river of rivers) {
    const ribbon = paintRibbon(river, textures, terrainAt, carvedRivers)
    if (!ribbon) continue
    context.drawImage(ribbon.banks, ribbon.left, ribbon.top)
    bodies.drawImage(ribbon.body, ribbon.left, ribbon.top)
    cutoutBodies.drawImage(ribbon.cutout ?? ribbon.body, ribbon.left, ribbon.top)
  }
  context.drawImage(composite, 0, 0)
  const roadLayer = getScratchCanvas('road-layer', atlasWidth, atlasHeight)
  const shoulders = roadLayer.getContext('2d')!
  const roadBodies = getScratchCanvas('road-bodies', atlasWidth, atlasHeight)
  const roadInk = roadBodies.getContext('2d')!
  for (const road of roads) {
    const ribbon = paintRibbon(road, textures, terrainAt)
    if (!ribbon) continue
    shoulders.drawImage(ribbon.banks, ribbon.left, ribbon.top)
    roadInk.drawImage(ribbon.body, ribbon.left, ribbon.top)
  }
  shoulders.drawImage(roadBodies, 0, 0)
  shoulders.globalCompositeOperation = 'destination-out'
  shoulders.drawImage(riverCutouts, 0, 0)
  context.drawImage(roadLayer, 0, 0)
  drawBridges(context, roads, rivers, terrainAt)
  for (const path of paths) if (path.tool === 'Border') drawBorder(context, path)
}
