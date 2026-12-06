import { memo, useEffect, useRef, useState } from 'react'
import { atlasHeight, atlasWidth } from './atlasPaths'
import type { AtlasPathFeature, AtlasTerrain, WorldPoint } from './atlasPaths'
import { loadPathTextures, paintAtlasPaths } from './atlasPathPaint'
import type { Textures } from './atlasPathPaint'

const fallback: Textures = {}

export default memo(function AtlasPathLayer({ paths, terrainAt, carvedRivers = false }: {
  paths: AtlasPathFeature[]
  terrainAt: (point: WorldPoint) => AtlasTerrain
  carvedRivers?: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [textures, setTextures] = useState(fallback)
  const hasPaths = paths.length > 0
  useEffect(() => {
    if (!hasPaths) return
    let active = true
    void loadPathTextures().then(loaded => {
      if (active) setTextures(current => (current === loaded ? current : loaded))
    })
    return () => { active = false }
  }, [hasPaths, loadPathTextures])

  useEffect(() => {
    if (!canvas.current || !hasPaths) return
    const target = canvas.current
    const frame = requestAnimationFrame(() => paintAtlasPaths(target, paths, textures, terrainAt, carvedRivers))
    return () => cancelAnimationFrame(frame)
  }, [hasPaths, paths, textures, terrainAt, carvedRivers])

  return hasPaths ? <canvas ref={canvas} width={atlasWidth} height={atlasHeight} data-atlas-paths=""
    className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true" /> : null
})
