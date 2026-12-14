import { atlasHeight as widthCheck, atlasHeight, atlasWidth, toWorld } from './atlasPaths'
import type { WorldPoint } from './atlasPaths'
import type { TerrainTile } from './seamlessTerrain'
import {
  coastDisplacementReach,
  featureBounds,
  getGroundHeightField,
  makeTerrainHeightField,
  shapePath,
  strokePadding,
  strokeSegments,
  terrainBrushPath,
  TERRAIN_RELIEF_COLUMNS,
  TERRAIN_RELIEF_ROWS,
  textureTransformFor,
} from './terrainBlend'
import type {
  TerrainBounds,
  TerrainFeature,
  TerrainSegment,
  TerrainTextureTransform,
  TerrainTextures,
} from './terrainBlend'
import { resolveTerrainName, terrainSurfaceKey } from './terrainSurface'

void widthCheck

export const GPU_TILE_SIZE = 256
export const GPU_HALO = 1
export const GPU_MAX_CACHED_TILES = 48
const GPU_TILE_STRIDE = GPU_TILE_SIZE + 2 * GPU_HALO
const SEG_TEX_COLS = 1024

type TileRect = { x: number; y: number; width: number; height: number }

type CachedTile = {
  textures: [WebGLTexture, WebGLTexture, WebGLTexture]
  byteSize: number
}

type GpuMaterial = {
  id: number
  key: string
  tex: WebGLTexture
  texWidth: number
  texHeight: number
  heightTex: WebGLTexture
  transform: TerrainTextureTransform
}

type PreparedGpu = {
  feature: TerrainFeature
  bounds: TerrainBounds
  segments?: TerrainSegment[]
  shape?: Path2D
  erasures?: { path: Path2D; diameter?: number }[]
  material?: GpuMaterial
}

type FboTarget = {
  fbo: WebGLFramebuffer
  textures: [WebGLTexture, WebGLTexture, WebGLTexture]
}

export type GpuDiagnostics = {
  backend: 'webgl2'
  vendor: string
  renderer: string
  isSoftwareRenderer: boolean
  cachedTiles: number
  maxCachedTiles: number
  estimatedVramBytes: number
  materialTextures: number
  lastRenderMs: number
  totalFrames: number
  contextLostCount: number
}

export type GpuRenderResult = {
  dirtyRect: TileRect | null
  dirtyTileCount: number
  renderMs: number
}

const SOFTWARE_RENDERER_RE = /swiftshader|llvmpipe|software|microsoft basic render|warp|softpipe/i

const QUAD_VERTEX_SRC = `#version 300 es
precision highp float;
in vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`

const INIT_TILE_FRAG_SRC = `#version 300 es
precision highp float;
uniform vec2 uTileOrigin;
uniform sampler2D uGroundHeightTex;
uniform vec2 uHeightDims;

layout(location = 0) out vec4 outAtt0;
layout(location = 1) out vec4 outAtt1;
layout(location = 2) out vec4 outAtt2;

float sampleElevation(sampler2D tex, vec2 worldPos) {
  vec2 uv = (max(worldPos, vec2(0.0)) / 8.0 + vec2(0.5)) / uHeightDims;
  return texture(tex, uv).r;
}

vec2 packElevation(float elev) {
  float normE = clamp((elev + 16.0) / 64.0, 0.0, 1.0);
  float q = floor(normE * 65535.0 + 0.5);
  float hi = floor(q / 256.0);
  float lo = q - hi * 256.0;
  return vec2(hi / 255.0, lo / 255.0);
}

void main() {
  vec2 worldPos = uTileOrigin + gl_FragCoord.xy;
  float elev = sampleElevation(uGroundHeightTex, worldPos);
  outAtt0 = vec4(0.0, 0.0, 0.0, 0.0);
  outAtt1 = vec4(0.0, 0.0, 0.0, 1.0);
  outAtt2 = vec4(packElevation(elev), 0.0, 0.0);
}
`

const PAINT_FEATURE_FRAG_SRC = `#version 300 es
precision highp float;

uniform sampler2D uPrevAtt0;
uniform sampler2D uPrevAtt1;
uniform sampler2D uPrevAtt2;
uniform sampler2D uGroundHeightTex;
uniform vec2 uHeightDims;

uniform vec2 uTileOrigin;
uniform vec2 uTileDims;

uniform int uHasSegments;
uniform int uSegmentCount;
uniform sampler2D uSegmentsTex;

uniform int uHasMask;
uniform sampler2D uMaskTex;
uniform vec2 uMaskScale;

uniform int uHasMaterial;
uniform int uMaterialId;
uniform sampler2D uMatTex;
uniform sampler2D uMatHeightTex;
uniform vec2 uMatTexSize;
uniform vec4 uMatBasis;
uniform vec2 uMatOrigin;
uniform int uMatRepeat;

uniform float uRadius;
uniform float uReach;
uniform float uOpacity;
uniform float uFeather;
uniform float uNoiseAmount;
uniform int uSubtract;
uniform int uClipToLand;
uniform int uUseBlend;
uniform int uHarmonize;
uniform int uRelief;

layout(location = 0) out vec4 outAtt0;
layout(location = 1) out vec4 outAtt1;
layout(location = 2) out vec4 outAtt2;

float latticeNoise(int x, int y) {
  uint h = uint(x) * 374761393u + uint(y) * 668265263u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  h = h ^ (h >> 16u);
  return float(h) / 4294967295.0;
}

float smoothVal(float t) {
  return t * t * (3.0 - 2.0 * t);
}

float smoothStep01(float value) {
  float t = clamp(value, 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

float terrainNoiseGL(float x, float y) {
  float fx = floor(x);
  float fy = floor(y);
  int ix = int(fx);
  int iy = int(fy);
  float sx = smoothVal(x - fx);
  float sy = smoothVal(y - fy);
  float n00 = latticeNoise(ix, iy);
  float n10 = latticeNoise(ix + 1, iy);
  float n01 = latticeNoise(ix, iy + 1);
  float n11 = latticeNoise(ix + 1, iy + 1);
  return mix(mix(n00, n10, sx), mix(n01, n11, sx), sy);
}

float patternGrain(vec2 worldPos) {
  float u = worldPos.x;
  float v = worldPos.y;
  return (terrainNoiseGL(u / 96.0, v / 92.0) - 0.5) * 0.95 +
    (terrainNoiseGL(u / 37.0 + 11.0, v / 35.0 - 5.0) - 0.5) * 0.65 +
    (terrainNoiseGL(u / 13.0 + 17.0, v / 14.0 - 7.0) - 0.5) * 0.30 +
    (terrainNoiseGL(u / 5.2, v / 4.8) - 0.5) * 0.14;
}

float sampleElevation(sampler2D tex, vec2 worldPos) {
  vec2 uv = (max(worldPos, vec2(0.0)) / 8.0 + vec2(0.5)) / uHeightDims;
  return texture(tex, uv).r;
}

vec2 packElevation(float elev) {
  float normE = clamp((elev + 16.0) / 64.0, 0.0, 1.0);
  float q = floor(normE * 65535.0 + 0.5);
  float hi = floor(q / 256.0);
  float lo = q - hi * 256.0;
  return vec2(hi / 255.0, lo / 255.0);
}

float unpackElevation(vec2 rg) {
  float hi = floor(rg.x * 255.0 + 0.5);
  float lo = floor(rg.y * 255.0 + 0.5);
  float q = hi * 256.0 + lo;
  return (q / 65535.0) * 64.0 - 16.0;
}

vec2 packMaterialId(int id) {
  float m = float(id);
  float hi = floor(m / 256.0);
  float lo = m - hi * 256.0;
  return vec2(hi / 255.0, lo / 255.0);
}

int unpackMaterialId(vec2 ba) {
  int hi = int(floor(ba.x * 255.0 + 0.5));
  int lo = int(floor(ba.y * 255.0 + 0.5));
  return hi * 256 + lo;
}

float minDistSq(vec2 worldPos) {
  float best = 1e20;
  for (int i = 0; i < 4096; i++) {
    if (i >= uSegmentCount) break;
    int sx = i & 1023;
    int sy = i >> 10;
    vec4 seg = texelFetch(uSegmentsTex, ivec2(sx, sy), 0);
    vec2 diff = worldPos - seg.xy;
    vec2 delta = seg.zw;
    float denom = dot(delta, delta);
    float inv = denom > 0.0 ? 1.0 / denom : 1.0;
    float t = clamp(dot(diff, delta) * inv, 0.0, 1.0);
    vec2 proj = diff - t * delta;
    float d2 = dot(proj, proj);
    best = min(best, d2);
  }
  return best;
}

void applyBlendPixel(
  vec2 worldPos,
  float weight,
  inout vec3 rgb,
  inout float alpha,
  inout float elev,
  inout float reliefVal,
  inout int matId,
  inout float prevWeightStored
) {
  bool same = (matId == uMaterialId);
  float previousWeight = same ? prevWeightStored : 0.0;
  bool smartRepeat = (uUseBlend == 1) && same;
  if (smartRepeat && weight <= previousWeight) return;

  float a = smartRepeat ? (weight - previousWeight) / max(1e-5, 1.0 - previousWeight) : weight;
  float under = alpha * (1.0 - a);
  float total = a + under;
  if (total <= 1e-6) return;
  float ratio = a / total;

  float u = worldPos.x * uMatBasis.x + worldPos.y * uMatBasis.y + uMatOrigin.x;
  float v = worldPos.x * uMatBasis.z + worldPos.y * uMatBasis.w + uMatOrigin.y;
  if (uMatRepeat == 1) {
    u -= floor(u / uMatTexSize.x) * uMatTexSize.x;
    v -= floor(v / uMatTexSize.y) * uMatTexSize.y;
  } else {
    u = clamp(u, 0.0, uMatTexSize.x - 1.0);
    v = clamp(v, 0.0, uMatTexSize.y - 1.0);
  }
  vec2 matUv = (vec2(u, v) + vec2(0.5)) / uMatTexSize;
  vec3 source = texture(uMatTex, matUv).rgb * 255.0;

  float harmonize = (uUseBlend == 1 && uHarmonize == 1 && !same)
    ? 4.0 * weight * (1.0 - weight) * under * 0.28
    : 0.0;
  vec3 lower = rgb * 255.0;
  vec3 balanced = source + clamp(lower - source, vec3(-70.0), vec3(70.0)) * harmonize;
  rgb = mix(lower, balanced, ratio) / 255.0;

  float h = sampleElevation(uMatHeightTex, worldPos);
  elev = mix(elev, h, a);
  reliefVal = mix(reliefVal, uRelief == 1 ? 1.0 : 0.0, a);
  alpha = total;
  matId = uMaterialId;
  prevWeightStored = smartRepeat ? weight : a + previousWeight * (1.0 - a);
}

void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  vec4 a0 = texelFetch(uPrevAtt0, px, 0);
  vec4 a1 = texelFetch(uPrevAtt1, px, 0);
  vec4 a2 = texelFetch(uPrevAtt2, px, 0);

  vec3 rgb = a0.rgb;
  float alpha = a0.a;
  float land = a1.r;
  float reliefVal = a1.g;
  float prevWeight = a1.b;
  float elev = unpackElevation(a2.rg);
  int matId = unpackMaterialId(a2.ba);

  vec2 worldPos = uTileOrigin + gl_FragCoord.xy;
  float coverage = uHasMask == 1
    ? texelFetch(uMaskTex, px, 0).a
    : 1.0;

  if (coverage > 0.0 && uOpacity > 0.0) {
    float distSq = uHasSegments == 1 ? minDistSq(worldPos) : 0.0;
    float edge = uHasSegments == 1 ? uRadius - sqrt(distSq) : 1.0;
    float grain = uHasSegments == 1 ? patternGrain(worldPos) : 0.0;
    float displaced = edge + grain * (uReach * 0.72);
    float hard = coverage * (uHasSegments == 1 ? smoothStep01((displaced + 1.0) / 2.0) : 1.0);

    if (uSubtract == 1) {
      if (hard > 0.0) land *= 1.0 - hard * uOpacity;
      float core = uHasSegments == 1
        ? coverage * smoothStep01((edge - uReach + 1.0) / 2.0)
        : (uReach > 0.0 ? 0.0 : hard);
      if (core > 0.0) {
        float remaining = 1.0 - core * uOpacity;
        alpha *= remaining;
        prevWeight = 0.0;
        matId = 0;
        reliefVal *= remaining;
        elev = mix(sampleElevation(uGroundHeightTex, worldPos), elev, remaining);
      }
    } else if (uClipToLand == 1) {
      float maskWeight = max(land, alpha);
      if (maskWeight > 0.001) {
        float fill = uHasSegments == 1
          ? (uUseBlend == 1
              ? smoothStep01((edge + grain * uNoiseAmount) / uFeather)
              : smoothStep01((displaced + grain * uNoiseAmount + uFeather) / (uFeather * 2.0))) * coverage
          : coverage;
        float weight = fill * maskWeight * uOpacity;
        if (uHasMaterial == 1 && weight > 0.001) {
          applyBlendPixel(worldPos, weight, rgb, alpha, elev, reliefVal, matId, prevWeight);
        }
      }
    } else {
      float fill = uHasSegments == 1
        ? (uUseBlend == 1
            ? smoothStep01((edge + grain * uNoiseAmount) / uFeather)
            : smoothStep01((displaced + grain * uNoiseAmount + uFeather) / (uFeather * 2.0))) * coverage
        : coverage;
      float coastalFill = uHasSegments == 1
        ? coverage * smoothStep01((edge + uReach + 4.0) / 10.0)
        : hard;
      float weight = mix(coastalFill, fill, land) * uOpacity;
      land = land + hard * (1.0 - land);
      if (uHasMaterial == 1 && weight > 0.001) {
        applyBlendPixel(worldPos, weight, rgb, alpha, elev, reliefVal, matId, prevWeight);
      }
    }
  }

  outAtt0 = vec4(clamp(rgb, 0.0, 1.0), clamp(alpha, 0.0, 1.0));
  outAtt1 = vec4(clamp(land, 0.0, 1.0), clamp(reliefVal, 0.0, 1.0), clamp(prevWeight, 0.0, 1.0), 1.0);
  outAtt2 = vec4(packElevation(elev), packMaterialId(matId));
}
`

const COMPOSITE_RELIEF_FRAG_SRC = `#version 300 es
precision highp float;

uniform sampler2D uTileAtt0;
uniform sampler2D uTileAtt1;
uniform sampler2D uTileAtt2;
uniform vec4 uTargetRect;

out vec4 fragColor;

float unpackElevation(vec2 rg) {
  float hi = floor(rg.x * 255.0 + 0.5);
  float lo = floor(rg.y * 255.0 + 0.5);
  float q = hi * 256.0 + lo;
  return (q / 65535.0) * 64.0 - 16.0;
}

void main() {
  int px = int(floor(gl_FragCoord.x - uTargetRect.x));
  int glPy = int(floor(gl_FragCoord.y - uTargetRect.y));
  int py = int(uTargetRect.w) - 1 - glPy;
  ivec2 cell = ivec2(px + 1, py + 1);

  vec4 a0 = texelFetch(uTileAtt0, cell, 0);
  float alpha = a0.a;
  if (alpha <= 0.001) {
    fragColor = vec4(0.0);
    return;
  }

  vec4 a1 = texelFetch(uTileAtt1, cell, 0);
  float landL = texelFetch(uTileAtt1, cell + ivec2(-1, 0), 0).r;
  float landR = texelFetch(uTileAtt1, cell + ivec2(1, 0), 0).r;
  float landU = texelFetch(uTileAtt1, cell + ivec2(0, -1), 0).r;
  float landD = texelFetch(uTileAtt1, cell + ivec2(0, 1), 0).r;

  float light = 1.0;
  if (landL > 0.95 && landR > 0.95 && landU > 0.95 && landD > 0.95) {
    float elevL = unpackElevation(texelFetch(uTileAtt2, cell + ivec2(-1, 0), 0).rg);
    float elevR = unpackElevation(texelFetch(uTileAtt2, cell + ivec2(1, 0), 0).rg);
    float elevU = unpackElevation(texelFetch(uTileAtt2, cell + ivec2(0, -1), 0).rg);
    float elevD = unpackElevation(texelFetch(uTileAtt2, cell + ivec2(0, 1), 0).rg);
    float dx = elevR - elevL;
    float dy = elevD - elevU;
    light = 1.0 + clamp((dx + dy) * 0.37, -0.11, 0.11) * a1.g;
  }

  vec3 litRgb = clamp(a0.rgb * light, 0.0, 1.0);
  fragColor = vec4(litRgb * alpha, alpha);
}
`

const tileColumns = Math.ceil(atlasWidth / GPU_TILE_SIZE)
const tileRows = Math.ceil(atlasHeight / GPU_TILE_SIZE)

function boundsOfWorld(points: WorldPoint[], pad = 0): TerrainBounds {
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  for (const point of points) {
    if (point.x < left) left = point.x
    if (point.y < top) top = point.y
    if (point.x > right) right = point.x
    if (point.y > bottom) bottom = point.y
  }
  return { left: left - pad, top: top - pad, right: right + pad, bottom: bottom + pad }
}

function intersectsTile(bounds: TerrainBounds, tile: TileRect): boolean {
  return (
    bounds.left < tile.x + tile.width &&
    bounds.right > tile.x &&
    bounds.top < tile.y + tile.height &&
    bounds.bottom > tile.y
  )
}

function tileBounds(key: number): TileRect {
  const x = (key % tileColumns) * GPU_TILE_SIZE
  const y = Math.floor(key / tileColumns) * GPU_TILE_SIZE
  return {
    x,
    y,
    width: Math.min(GPU_TILE_SIZE, atlasWidth - x),
    height: Math.min(GPU_TILE_SIZE, atlasHeight - y),
  }
}

function tileWithHalo(tile: TileRect): TileRect {
  return {
    x: tile.x - GPU_HALO,
    y: tile.y - GPU_HALO,
    width: tile.width + 2 * GPU_HALO,
    height: tile.height + 2 * GPU_HALO,
  }
}

function tilesInBounds(bounds: TerrainBounds): number[] {
  const tiles: number[] = []
  const top = Math.max(0, Math.floor((bounds.top - GPU_HALO) / GPU_TILE_SIZE))
  const left = Math.max(0, Math.floor((bounds.left - GPU_HALO) / GPU_TILE_SIZE))
  const bottom = Math.min(tileRows - 1, Math.floor((bounds.bottom + GPU_HALO) / GPU_TILE_SIZE))
  const right = Math.min(tileColumns - 1, Math.floor((bounds.right + GPU_HALO) / GPU_TILE_SIZE))
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      tiles.push(y * tileColumns + x)
    }
  }
  return tiles
}

function surfaceFor(brush: TerrainFeature['brush'], surfaces?: TerrainTextures) {
  if (!brush?.terrain || !brush.generated || brush.blend) return undefined
  return surfaces?.[
    terrainSurfaceKey({
      terrain: brush.terrain,
      scale: brush.textureScale ?? 100,
      rotation: brush.rotation ?? 0,
    })
  ]
}

function textureTileFor(
  feature: TerrainFeature,
  textures?: TerrainTextures,
  surfaces?: TerrainTextures
) {
  const { brush } = feature
  if (!brush?.terrain) return undefined
  return (
    surfaceFor(brush, surfaces) ||
    textures?.[resolveTerrainName(brush.terrain)] ||
    textures?.[brush.terrain]
  )
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('Unable to allocate WebGL2 shader')
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || 'Unknown shader compile error'
    gl.deleteShader(shader)
    throw new Error(info)
  }
  return shader
}

function createProgram(
  gl: WebGL2RenderingContext,
  vsSource: string,
  fsSource: string
): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource)
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource)
  const program = gl.createProgram()
  if (!program) {
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    throw new Error('Unable to allocate WebGL2 program')
  }
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  gl.deleteShader(vs)
  gl.deleteShader(fs)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program) || 'Unknown program link error'
    gl.deleteProgram(program)
    throw new Error(info)
  }
  return program
}

export class WebGL2TerrainRenderer {
  private readonly canvas: HTMLCanvasElement
  private gl: WebGL2RenderingContext
  private readonly maskCanvas: HTMLCanvasElement
  private readonly maskCtx: CanvasRenderingContext2D

  private readonly vendor: string
  private readonly rendererName: string
  private readonly isSoftwareRenderer: boolean
  private readonly onContextLost?: () => void
  private readonly onContextRestored?: () => void

  private vao: WebGLVertexArrayObject | null = null
  private quadVbo: WebGLBuffer | null = null
  private initProgram: WebGLProgram | null = null
  private paintProgram: WebGLProgram | null = null
  private compositeProgram: WebGLProgram | null = null

  private groundHeightTex: WebGLTexture | null = null
  private maskTex: WebGLTexture | null = null
  private segmentsTex: WebGLTexture | null = null
  private segmentsTexRows = 0
  private segmentScratch = new Float32Array(SEG_TEX_COLS * 4)

  private ping!: FboTarget
  private pong!: FboTarget

  private readonly committedTiles = new Map<number, CachedTile>()
  private readonly materials = new Map<string, GpuMaterial>()
  private readonly draftPrevTiles = new Set<number>()

  private scene: TerrainFeature[] = []
  private prepared: PreparedGpu[] = []
  private textures: TerrainTextures | undefined
  private surfaces: TerrainTextures | undefined
  private draft: TerrainFeature | null = null
  private initializedOutput = false

  private lastRenderMs = 0
  private totalFrames = 0
  private contextLostCount = 0
  private disposed = false

  private constructor(
    canvas: HTMLCanvasElement,
    gl: WebGL2RenderingContext,
    vendor: string,
    rendererName: string,
    isSoftwareRenderer: boolean,
    hooks?: { onContextLost?: () => void; onContextRestored?: () => void }
  ) {
    this.canvas = canvas
    this.gl = gl
    this.vendor = vendor
    this.rendererName = rendererName
    this.isSoftwareRenderer = isSoftwareRenderer
    this.onContextLost = hooks?.onContextLost
    this.onContextRestored = hooks?.onContextRestored

    this.maskCanvas = document.createElement('canvas')
    this.maskCanvas.width = GPU_TILE_STRIDE
    this.maskCanvas.height = GPU_TILE_STRIDE
    const maskCtx = this.maskCanvas.getContext('2d', { willReadFrequently: false })
    if (!maskCtx) throw new Error('Unable to create 2D mask canvas')
    this.maskCtx = maskCtx

    this.initGlResources()
    this.canvas.addEventListener('webglcontextlost', this.handleContextLost)
    this.canvas.addEventListener('webglcontextrestored', this.handleContextRestored)
  }

  static create(options?: {
    allowSoftwareForTest?: boolean
    onContextLost?: () => void
    onContextRestored?: () => void
  }): WebGL2TerrainRenderer | null {
    if (typeof document === 'undefined') return null
    const canvas = document.createElement('canvas')
    canvas.width = atlasWidth
    canvas.height = atlasHeight
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    })
    if (!gl) return null

    const maxAttachments = Number(gl.getParameter(gl.MAX_COLOR_ATTACHMENTS) ?? 0)
    const maxDrawBuffers = Number(gl.getParameter(gl.MAX_DRAW_BUFFERS) ?? 0)
    const maxTexSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE) ?? 0)
    if (maxAttachments < 3 || maxDrawBuffers < 3 || maxTexSize < atlasWidth) {
      return null
    }

    let vendor = 'Unknown'
    let rendererName = 'WebGL2'
    const debugExt = gl.getExtension('WEBGL_debug_renderer_info')
    if (debugExt) {
      vendor = String(gl.getParameter(debugExt.UNMASKED_VENDOR_WEBGL) || vendor)
      rendererName = String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) || rendererName)
    } else {
      vendor = String(gl.getParameter(gl.VENDOR) || vendor)
      rendererName = String(gl.getParameter(gl.RENDERER) || rendererName)
    }
    const isSoftware = SOFTWARE_RENDERER_RE.test(`${vendor} ${rendererName}`)
    if (isSoftware && !options?.allowSoftwareForTest) {
      return null
    }

    try {
      return new WebGL2TerrainRenderer(canvas, gl, vendor, rendererName, isSoftware, options)
    } catch {
      return null
    }
  }

  private readonly handleContextLost = (event: Event) => {
    event.preventDefault()
    this.contextLostCount += 1
    this.committedTiles.clear()
    this.materials.clear()
    this.prepared = []
    this.initializedOutput = false
    this.onContextLost?.()
  }

  private readonly handleContextRestored = () => {
    if (this.disposed) return
    try {
      this.initGlResources()
      this.scene = []
      this.draft = null
      this.prepared = []
      this.committedTiles.clear()
      this.materials.clear()
      this.initializedOutput = false
      this.onContextRestored?.()
    } catch {
      this.onContextLost?.()
    }
  }

  private createRgba8Texture(w: number, h: number, data: ArrayBufferView | null = null): WebGLTexture {
    const gl = this.gl
    const tex = gl.createTexture()
    if (!tex) throw new Error('Unable to allocate WebGL2 texture')
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data)
    return tex
  }

  private createMrtTarget(): FboTarget {
    const gl = this.gl
    const fbo = gl.createFramebuffer()
    if (!fbo) throw new Error('Unable to allocate WebGL2 FBO')
    const textures: [WebGLTexture, WebGLTexture, WebGLTexture] = [
      this.createRgba8Texture(GPU_TILE_STRIDE, GPU_TILE_STRIDE),
      this.createRgba8Texture(GPU_TILE_STRIDE, GPU_TILE_STRIDE),
      this.createRgba8Texture(GPU_TILE_STRIDE, GPU_TILE_STRIDE),
    ]
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, textures[0], 0)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, textures[1], 0)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT2, gl.TEXTURE_2D, textures[2], 0)
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2])
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      throw new Error(`Incomplete MRT framebuffer: ${status}`)
    }
    return { fbo, textures }
  }

  private createHeightTexture(field: Float32Array): WebGLTexture {
    const gl = this.gl
    const tex = gl.createTexture()
    if (!tex) throw new Error('Unable to allocate height texture')
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.R16F,
      TERRAIN_RELIEF_COLUMNS,
      TERRAIN_RELIEF_ROWS,
      0,
      gl.RED,
      gl.FLOAT,
      field
    )
    return tex
  }

  private initGlResources() {
    const gl = this.gl
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.STENCIL_TEST)
    gl.disable(gl.BLEND)

    this.initProgram = createProgram(gl, QUAD_VERTEX_SRC, INIT_TILE_FRAG_SRC)
    this.paintProgram = createProgram(gl, QUAD_VERTEX_SRC, PAINT_FEATURE_FRAG_SRC)
    this.compositeProgram = createProgram(gl, QUAD_VERTEX_SRC, COMPOSITE_RELIEF_FRAG_SRC)

    const vao = gl.createVertexArray()
    const vbo = gl.createBuffer()
    if (!vao || !vbo) throw new Error('Unable to allocate VAO/VBO')
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.bindVertexArray(null)
    this.vao = vao
    this.quadVbo = vbo

    this.groundHeightTex = this.createHeightTexture(getGroundHeightField())
    this.maskTex = this.createRgba8Texture(GPU_TILE_STRIDE, GPU_TILE_STRIDE)

    const segTex = gl.createTexture()
    if (!segTex) throw new Error('Unable to allocate segments texture')
    gl.bindTexture(gl.TEXTURE_2D, segTex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    this.segmentsTexRows = 1
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, SEG_TEX_COLS, 1, 0, gl.RGBA, gl.FLOAT, this.segmentScratch)
    this.segmentsTex = segTex

    this.ping = this.createMrtTarget()
    this.pong = this.createMrtTarget()

    const err = gl.getError()
    if (err !== gl.NO_ERROR) {
      throw new Error(`WebGL2 initialization error: ${err}`)
    }
  }

  private getOrCreateMaterial(brush: NonNullable<TerrainFeature['brush']>): GpuMaterial | undefined {
    if (!brush.terrain) return undefined
    const canonical = resolveTerrainName(brush.terrain)
    const settings = {
      terrain: canonical,
      scale: brush.textureScale ?? 100,
      rotation: brush.rotation ?? 0,
    }
    const surface = surfaceFor(brush, this.surfaces)
    const tile = surface || this.textures?.[canonical] || this.textures?.[brush.terrain]
    if (!tile) return undefined

    const key = JSON.stringify([
      settings,
      Boolean(surface),
      Boolean(brush.blend?.relief),
      tile.pixels.width,
      tile.pixels.height,
    ])
    const cached = this.materials.get(key)
    if (cached) return cached

    const gl = this.gl
    const transform = textureTransformFor(tile.pixels, brush, Boolean(surface))
    const tex = gl.createTexture()
    if (!tex) throw new Error('Unable to allocate material texture')
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_WRAP_S,
      transform.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE
    )
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_WRAP_T,
      transform.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE
    )
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      tile.pixels.width,
      tile.pixels.height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      tile.pixels.data
    )

    const heightField = makeTerrainHeightField(canonical, surface)
    const heightTex = this.createHeightTexture(heightField)
    const material: GpuMaterial = {
      id: this.materials.size + 1,
      key,
      tex,
      texWidth: tile.pixels.width,
      texHeight: tile.pixels.height,
      heightTex,
      transform,
    }
    this.materials.set(key, material)
    return material
  }

  private clearMaterialCache() {
    const gl = this.gl
    for (const mat of this.materials.values()) {
      gl.deleteTexture(mat.tex)
      gl.deleteTexture(mat.heightTex)
    }
    this.materials.clear()
  }

  private deleteTileTextures(tile: CachedTile) {
    const gl = this.gl
    gl.deleteTexture(tile.textures[0])
    gl.deleteTexture(tile.textures[1])
    gl.deleteTexture(tile.textures[2])
  }

  private clearCommittedTiles() {
    for (const entry of this.committedTiles.values()) {
      this.deleteTileTextures(entry)
    }
    this.committedTiles.clear()
  }

  private prepareFeature(feature: TerrainFeature): PreparedGpu {
    const { brush } = feature
    const material = brush ? this.getOrCreateMaterial(brush) : undefined
    const points = feature.points.map(toWorld)
    const erasures = feature.erasures?.map(erase => {
      if (erase.points.length === 1) {
        const point = toWorld(erase.points[0])
        const path = new Path2D()
        path.arc(point.x, point.y, erase.diameter / 2, 0, Math.PI * 2)
        return { path }
      }
      return { path: new Path2D(terrainBrushPath(erase.points, true)), diameter: erase.diameter }
    })
    return {
      feature,
      bounds: featureBounds(feature),
      material,
      ...(brush && !brush.shape
        ? { segments: strokeSegments(points, brush) }
        : { shape: shapePath(points, brush?.shape) }),
      erasures,
    }
  }

  private uploadMask(prepared: PreparedGpu, tile: TileRect): boolean {
    if (!prepared.shape && !prepared.erasures) return false
    const ctx = this.maskCtx
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, tile.width, tile.height)
    ctx.translate(-tile.x, -tile.y)
    ctx.fillStyle = '#000000'
    ctx.strokeStyle = '#000000'
    if (prepared.shape) {
      ctx.fill(prepared.shape)
      const { brush } = prepared.feature
      const reach =
        brush && !brush.subtract && brush.shape !== 'Fill'
          ? coastDisplacementReach(brush.roughness)
          : 0
      if (reach > 0) {
        ctx.lineWidth = reach * 2
        ctx.lineJoin = 'round'
        ctx.stroke(prepared.shape)
      }
    } else {
      ctx.fillRect(tile.x, tile.y, tile.width, tile.height)
    }
    if (prepared.erasures) {
      ctx.globalCompositeOperation = 'destination-out'
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      for (const { path, diameter } of prepared.erasures) {
        if (diameter) {
          ctx.lineWidth = diameter
          ctx.stroke(path)
        } else {
          ctx.fill(path)
        }
      }
    }
    ctx.restore()

    const gl = this.gl
    gl.bindTexture(gl.TEXTURE_2D, this.maskTex)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
    const imageData = ctx.getImageData(0, 0, tile.width, tile.height)
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      tile.width,
      tile.height,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      imageData.data
    )
    return true
  }

  private uploadTileSegments(prepared: PreparedGpu, tile: TileRect): number {
    const segments = prepared.segments
    if (!segments?.length) return 0
    const intersecting: TerrainSegment[] = []
    for (const seg of segments) {
      if (intersectsTile(seg.bounds, tile)) intersecting.push(seg)
    }
    if (!intersecting.length) return 0

    const count = intersecting.length
    const neededRows = Math.max(1, Math.ceil(count / SEG_TEX_COLS))
    const gl = this.gl
    gl.bindTexture(gl.TEXTURE_2D, this.segmentsTex)
    if (neededRows > this.segmentsTexRows) {
      this.segmentsTexRows = neededRows
      this.segmentScratch = new Float32Array(SEG_TEX_COLS * neededRows * 4)
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA32F,
        SEG_TEX_COLS,
        neededRows,
        0,
        gl.RGBA,
        gl.FLOAT,
        this.segmentScratch
      )
    }
    const scratch = this.segmentScratch
    for (let i = 0; i < count; i++) {
      const seg = intersecting[i]
      const base = i * 4
      scratch[base] = seg.start.x
      scratch[base + 1] = seg.start.y
      scratch[base + 2] = seg.dx
      scratch[base + 3] = seg.dy
    }
    const rowsToUpload = Math.min(neededRows, Math.ceil(count / SEG_TEX_COLS))
    const view =
      rowsToUpload === neededRows
        ? scratch
        : scratch.subarray(0, SEG_TEX_COLS * rowsToUpload * 4)
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      SEG_TEX_COLS,
      rowsToUpload,
      gl.RGBA,
      gl.FLOAT,
      view
    )
    return count
  }

  private drawInitTile(targetFbo: FboTarget, tile: TileRect) {
    const gl = this.gl
    const prog = this.initProgram!
    gl.bindFramebuffer(gl.FRAMEBUFFER, targetFbo.fbo)
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2])
    gl.disable(gl.SCISSOR_TEST)
    gl.viewport(0, 0, tile.width, tile.height)
    gl.useProgram(prog)
    gl.uniform2f(gl.getUniformLocation(prog, 'uTileOrigin'), tile.x, tile.y)
    gl.uniform2f(
      gl.getUniformLocation(prog, 'uHeightDims'),
      TERRAIN_RELIEF_COLUMNS,
      TERRAIN_RELIEF_ROWS
    )
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.groundHeightTex)
    gl.uniform1i(gl.getUniformLocation(prog, 'uGroundHeightTex'), 0)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  private drawFeaturePass(
    prevTextures: readonly [WebGLTexture, WebGLTexture, WebGLTexture],
    dstFbo: FboTarget,
    prepared: PreparedGpu,
    tile: TileRect
  ): boolean {
    if (!intersectsTile(prepared.bounds, tile)) return false
    const brush = prepared.feature.brush
    const opacity = brush?.opacity ?? 1
    if (opacity <= 0) return false

    const hasSegments = Boolean(prepared.segments)
    let segmentCount = 0
    if (hasSegments) {
      segmentCount = this.uploadTileSegments(prepared, tile)
      if (segmentCount === 0) return false
    }

    const hasMask = this.uploadMask(prepared, tile)
    const gl = this.gl
    const prog = this.paintProgram!

    gl.bindFramebuffer(gl.FRAMEBUFFER, dstFbo.fbo)
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2])
    gl.disable(gl.SCISSOR_TEST)
    gl.viewport(0, 0, tile.width, tile.height)
    gl.useProgram(prog)

    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, prevTextures[0])
    gl.uniform1i(gl.getUniformLocation(prog, 'uPrevAtt0'), 0)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, prevTextures[1])
    gl.uniform1i(gl.getUniformLocation(prog, 'uPrevAtt1'), 1)
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, prevTextures[2])
    gl.uniform1i(gl.getUniformLocation(prog, 'uPrevAtt2'), 2)
    gl.activeTexture(gl.TEXTURE3)
    gl.bindTexture(gl.TEXTURE_2D, this.groundHeightTex)
    gl.uniform1i(gl.getUniformLocation(prog, 'uGroundHeightTex'), 3)
    gl.activeTexture(gl.TEXTURE4)
    gl.bindTexture(gl.TEXTURE_2D, this.segmentsTex)
    gl.uniform1i(gl.getUniformLocation(prog, 'uSegmentsTex'), 4)
    gl.activeTexture(gl.TEXTURE5)
    gl.bindTexture(gl.TEXTURE_2D, this.maskTex)
    gl.uniform1i(gl.getUniformLocation(prog, 'uMaskTex'), 5)

    gl.uniform2f(
      gl.getUniformLocation(prog, 'uHeightDims'),
      TERRAIN_RELIEF_COLUMNS,
      TERRAIN_RELIEF_ROWS
    )
    gl.uniform2f(gl.getUniformLocation(prog, 'uTileOrigin'), tile.x, tile.y)
    gl.uniform2f(gl.getUniformLocation(prog, 'uTileDims'), tile.width, tile.height)

    gl.uniform1i(gl.getUniformLocation(prog, 'uHasSegments'), hasSegments ? 1 : 0)
    gl.uniform1i(gl.getUniformLocation(prog, 'uSegmentCount'), segmentCount)
    gl.uniform1i(gl.getUniformLocation(prog, 'uHasMask'), hasMask ? 1 : 0)
    gl.uniform2f(gl.getUniformLocation(prog, 'uMaskScale'), tile.width, tile.height)

    const mat = prepared.material
    if (mat) {
      gl.activeTexture(gl.TEXTURE6)
      gl.bindTexture(gl.TEXTURE_2D, mat.tex)
      gl.uniform1i(gl.getUniformLocation(prog, 'uMatTex'), 6)
      gl.activeTexture(gl.TEXTURE7)
      gl.bindTexture(gl.TEXTURE_2D, mat.heightTex)
      gl.uniform1i(gl.getUniformLocation(prog, 'uMatHeightTex'), 7)
      gl.uniform1i(gl.getUniformLocation(prog, 'uHasMaterial'), 1)
      gl.uniform1i(gl.getUniformLocation(prog, 'uMaterialId'), mat.id)
      gl.uniform2f(gl.getUniformLocation(prog, 'uMatTexSize'), mat.texWidth, mat.texHeight)
      gl.uniform4f(
        gl.getUniformLocation(prog, 'uMatBasis'),
        mat.transform.ux,
        mat.transform.uy,
        mat.transform.vx,
        mat.transform.vy
      )
      gl.uniform2f(gl.getUniformLocation(prog, 'uMatOrigin'), 0, 0)
      gl.uniform1i(gl.getUniformLocation(prog, 'uMatRepeat'), mat.transform.repeat ? 1 : 0)
    } else {
      gl.uniform1i(gl.getUniformLocation(prog, 'uHasMaterial'), 0)
      gl.uniform1i(gl.getUniformLocation(prog, 'uMaterialId'), 0)
    }

    const radius = (brush?.diameter ?? 0) / 2
    const blend = brush?.blend
    const reach = coastDisplacementReach(brush?.roughness ?? 0)
    const feather = blend
      ? Math.max(0.8, radius * (1 - blend.hardness / 100) * blend.strength / 100)
      : 5.5
    const noiseAmount = blend
      ? Math.min(feather * 0.78, radius * 0.34) * blend.noise / 100
      : 10

    gl.uniform1f(gl.getUniformLocation(prog, 'uRadius'), radius)
    gl.uniform1f(gl.getUniformLocation(prog, 'uReach'), reach)
    gl.uniform1f(gl.getUniformLocation(prog, 'uOpacity'), opacity)
    gl.uniform1f(gl.getUniformLocation(prog, 'uFeather'), feather)
    gl.uniform1f(gl.getUniformLocation(prog, 'uNoiseAmount'), noiseAmount)
    gl.uniform1i(gl.getUniformLocation(prog, 'uSubtract'), brush?.subtract ? 1 : 0)
    gl.uniform1i(gl.getUniformLocation(prog, 'uClipToLand'), brush?.clipToLand ? 1 : 0)
    gl.uniform1i(gl.getUniformLocation(prog, 'uUseBlend'), blend ? 1 : 0)
    gl.uniform1i(gl.getUniformLocation(prog, 'uHarmonize'), blend?.harmonize ? 1 : 0)
    gl.uniform1i(gl.getUniformLocation(prog, 'uRelief'), blend?.relief ? 1 : 0)

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    return true
  }

  private copyFboToCachedTile(srcFbo: FboTarget): CachedTile {
    const gl = this.gl
    const cachedTextures: [WebGLTexture, WebGLTexture, WebGLTexture] = [
      this.createRgba8Texture(GPU_TILE_STRIDE, GPU_TILE_STRIDE),
      this.createRgba8Texture(GPU_TILE_STRIDE, GPU_TILE_STRIDE),
      this.createRgba8Texture(GPU_TILE_STRIDE, GPU_TILE_STRIDE),
    ]
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, srcFbo.fbo)
    for (let c = 0; c < 3; c++) {
      gl.readBuffer(gl.COLOR_ATTACHMENT0 + c)
      gl.bindTexture(gl.TEXTURE_2D, cachedTextures[c])
      gl.copyTexSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        0,
        0,
        GPU_TILE_STRIDE,
        GPU_TILE_STRIDE
      )
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
    return {
      textures: cachedTextures,
      byteSize: GPU_TILE_STRIDE * GPU_TILE_STRIDE * 4 * 3,
    }
  }

  private compositeTile(
    textures: readonly [WebGLTexture, WebGLTexture, WebGLTexture],
    target: TileRect
  ) {
    const gl = this.gl
    const prog = this.compositeProgram!
    const vpY = atlasHeight - (target.y + target.height)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(target.x, vpY, target.width, target.height)
    gl.viewport(target.x, vpY, target.width, target.height)
    gl.useProgram(prog)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, textures[0])
    gl.uniform1i(gl.getUniformLocation(prog, 'uTileAtt0'), 0)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, textures[1])
    gl.uniform1i(gl.getUniformLocation(prog, 'uTileAtt1'), 1)
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, textures[2])
    gl.uniform1i(gl.getUniformLocation(prog, 'uTileAtt2'), 2)
    gl.uniform4f(
      gl.getUniformLocation(prog, 'uTargetRect'),
      target.x,
      vpY,
      target.width,
      target.height
    )
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  private clearTargetTile(target: TileRect) {
    const gl = this.gl
    const vpY = atlasHeight - (target.y + target.height)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(target.x, vpY, target.width, target.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
  }

  render(
    scene: TerrainFeature[],
    draft: TerrainFeature | null,
    textures: TerrainTextures,
    surfaces: TerrainTextures
  ): GpuRenderResult {
    const start = performance.now()
    if (this.disposed || this.gl.isContextLost()) {
      throw new Error('WebGL2 context lost')
    }

    const dirty = new Set<number>()
    const oldTextures = this.textures
    const oldSurfaces = this.surfaces
    const textureChanged = textures !== oldTextures || surfaces !== oldSurfaces
    const changedTile = (feature: TerrainFeature) =>
      textureChanged &&
      textureTileFor(feature, oldTextures, oldSurfaces) !==
        textureTileFor(feature, textures, surfaces)

    if (!this.initializedOutput) {
      this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null)
      this.gl.disable(this.gl.SCISSOR_TEST)
      this.gl.clearColor(0, 0, 0, 0)
      this.gl.clear(this.gl.COLOR_BUFFER_BIT)
      this.initializedOutput = true
    }

    if (textureChanged || scene !== this.scene) {
      const previous = new Map(this.prepared.map(item => [item.feature.id, item]))
      const next = new Map(scene.map((feature, index) => [feature.id, { feature, index }]))
      this.textures = textures
      this.surfaces = surfaces

      const resetMaterials = this.materials.size > scene.length + 40
      if (resetMaterials) {
        this.clearMaterialCache()
        this.clearCommittedTiles()
      }

      this.prepared.forEach((item, index) => {
        const replacement = next.get(item.feature.id)
        if (
          resetMaterials ||
          changedTile(item.feature) ||
          replacement?.feature !== item.feature ||
          replacement.index !== index
        ) {
          for (const key of tilesInBounds(item.bounds)) dirty.add(key)
        }
      })

      const indices = new Map(this.scene.map((feature, index) => [feature.id, index]))
      this.prepared = scene
        .filter(feature => feature.points.length)
        .map((feature, index) => {
          const old = previous.get(feature.id)
          const same =
            !resetMaterials &&
            old?.feature === feature &&
            indices.get(feature.id) === index &&
            !changedTile(feature)
          const item = same ? old : this.prepareFeature(feature)
          if (!same) {
            for (const key of tilesInBounds(item.bounds)) dirty.add(key)
          }
          return item
        })

      for (const key of dirty) {
        const prev = this.committedTiles.get(key)
        if (prev) {
          this.deleteTileTextures(prev)
          this.committedTiles.delete(key)
        }
      }
      this.scene = scene
    }

    if (draft && changedTile(draft)) {
      for (const key of tilesInBounds(featureBounds(draft))) dirty.add(key)
    }

    if (draft !== this.draft) {
      const previous = this.draft
      if (draft && previous?.id === draft.id && !draft.brush?.shape) {
        const tail = draft.points.slice(Math.max(0, previous.points.length - 2)).map(toWorld)
        for (const key of tilesInBounds(boundsOfWorld(tail, strokePadding(draft.brush)))) {
          dirty.add(key)
        }
      } else {
        if (previous) {
          for (const key of tilesInBounds(featureBounds(previous))) dirty.add(key)
        }
        if (draft) {
          for (const key of tilesInBounds(featureBounds(draft))) dirty.add(key)
        }
      }
      this.draft = draft
    }

    if (!dirty.size) {
      return { dirtyRect: null, dirtyTileCount: 0, renderMs: 0 }
    }

    const preview = draft?.points.length ? this.prepareFeature(draft) : undefined
    const gl = this.gl
    gl.bindVertexArray(this.vao)

    let minX = atlasWidth
    let minY = atlasHeight
    let maxX = 0
    let maxY = 0
    let renderedCount = 0

    try {
      for (const key of dirty) {
        const target = tileBounds(key)
        const tile = tileWithHalo(target)
        minX = Math.min(minX, target.x)
        minY = Math.min(minY, target.y)
        maxX = Math.max(maxX, target.x + target.width)
        maxY = Math.max(maxY, target.y + target.height)
        renderedCount += 1

        let committed = this.committedTiles.get(key)
        if (committed) {
          // Promote in LRU order
          this.committedTiles.delete(key)
          this.committedTiles.set(key, committed)
        } else {
          const intersecting = this.prepared.filter(item => intersectsTile(item.bounds, tile))
          if (intersecting.length === 0 && (!preview || !intersectsTile(preview.bounds, tile))) {
            this.clearTargetTile(target)
            continue
          }
          let src = this.ping
          let dst = this.pong
          this.drawInitTile(src, tile)
          for (const item of intersecting) {
            if (this.drawFeaturePass(src.textures, dst, item, tile)) {
              const tmp = src
              src = dst
              dst = tmp
            }
          }
          committed = this.copyFboToCachedTile(src)
          if (this.committedTiles.size >= GPU_MAX_CACHED_TILES) {
            const oldestKey = this.committedTiles.keys().next().value
            if (oldestKey !== undefined) {
              const oldest = this.committedTiles.get(oldestKey)
              if (oldest) this.deleteTileTextures(oldest)
              this.committedTiles.delete(oldestKey)
            }
          }
          this.committedTiles.set(key, committed)
        }

        if (preview && intersectsTile(preview.bounds, tile)) {
          if (this.drawFeaturePass(committed.textures, this.ping, preview, tile)) {
            this.compositeTile(this.ping.textures, target)
            this.draftPrevTiles.add(key)
            continue
          }
        }
        this.draftPrevTiles.delete(key)
        this.compositeTile(committed.textures, target)
      }
    } finally {
      gl.disable(gl.SCISSOR_TEST)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.bindVertexArray(null)
    }

    const glErr = gl.getError()
    if (glErr !== gl.NO_ERROR) {
      throw new Error(`WebGL2 runtime error: ${glErr}`)
    }

    this.lastRenderMs = performance.now() - start
    this.totalFrames += 1

    const dirtyRect =
      renderedCount > 0 && maxX > minX && maxY > minY
        ? { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
        : null

    return {
      dirtyRect,
      dirtyTileCount: renderedCount,
      renderMs: this.lastRenderMs,
    }
  }

  getCanvas(): HTMLCanvasElement {
    return this.canvas
  }

  simulateContextLoss() {
    const ext = this.gl.getExtension('WEBGL_lose_context')
    if (ext) {
      ext.loseContext()
    } else {
      this.handleContextLost(new Event('webglcontextlost'))
    }
    return ext
  }

  invalidateAll() {
    this.clearCommittedTiles()
    this.scene = []
    this.draft = null
    this.prepared = []
    this.initializedOutput = false
  }

  getDiagnostics(): GpuDiagnostics {
    let tileBytes = 0
    for (const tile of this.committedTiles.values()) tileBytes += tile.byteSize
    return {
      backend: 'webgl2',
      vendor: this.vendor,
      renderer: this.rendererName,
      isSoftwareRenderer: this.isSoftwareRenderer,
      cachedTiles: this.committedTiles.size,
      maxCachedTiles: GPU_MAX_CACHED_TILES,
      estimatedVramBytes: tileBytes + GPU_TILE_STRIDE * GPU_TILE_STRIDE * 4 * 6,
      materialTextures: this.materials.size,
      lastRenderMs: this.lastRenderMs,
      totalFrames: this.totalFrames,
      contextLostCount: this.contextLostCount,
    }
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost)
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored)

    const gl = this.gl
    this.clearCommittedTiles()
    this.clearMaterialCache()

    if (this.ping) {
      gl.deleteFramebuffer(this.ping.fbo)
      this.ping.textures.forEach(t => gl.deleteTexture(t))
    }
    if (this.pong) {
      gl.deleteFramebuffer(this.pong.fbo)
      this.pong.textures.forEach(t => gl.deleteTexture(t))
    }
    if (this.groundHeightTex) gl.deleteTexture(this.groundHeightTex)
    if (this.maskTex) gl.deleteTexture(this.maskTex)
    if (this.segmentsTex) gl.deleteTexture(this.segmentsTex)
    if (this.vao) gl.deleteVertexArray(this.vao)
    if (this.quadVbo) gl.deleteBuffer(this.quadVbo)
    if (this.initProgram) gl.deleteProgram(this.initProgram)
    if (this.paintProgram) gl.deleteProgram(this.paintProgram)
    if (this.compositeProgram) gl.deleteProgram(this.compositeProgram)

    this.prepared = []
    this.scene = []
    this.draft = null
    this.canvas.width = 1
    this.canvas.height = 1
    this.maskCanvas.width = 1
    this.maskCanvas.height = 1
  }
}
