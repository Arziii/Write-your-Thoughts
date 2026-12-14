import { memo, useEffect, useLayoutEffect, useRef } from 'react'
import { atlasHeight, atlasWidth } from './atlasPaths'
import { HybridTerrainEngine } from './hybridTerrainEngine'
import type { TerrainFeature, TerrainTextures } from './terrainBlend'

export default memo(function TerrainBlendLayer({
  features,
  draft,
  textures,
  surfaces,
  engine,
  immediate = false,
}: {
  features: TerrainFeature[]
  draft: TerrainFeature | null
  textures: TerrainTextures
  surfaces: TerrainTextures
  engine?: HybridTerrainEngine | null
  immediate?: boolean
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const ownedEngineRef = useRef<HybridTerrainEngine | null>(null)
  const activeEngine = engine ?? (ownedEngineRef.current ??= new HybridTerrainEngine())

  useLayoutEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    activeEngine.attachCanvas(canvas)
    return () => {
      activeEngine.attachCanvas(null)
    }
  }, [activeEngine])

  useLayoutEffect(() => {
    activeEngine.scheduleRender(features, draft, textures, surfaces, immediate)
  }, [activeEngine, features, draft, textures, surfaces, immediate])

  useEffect(() => {
    return () => {
      if (!engine && ownedEngineRef.current) {
        ownedEngineRef.current.dispose()
        ownedEngineRef.current = null
      }
    }
  }, [engine])

  return (
    <foreignObject x="0" y="0" width={atlasWidth} height={atlasHeight} pointerEvents="none">
      <canvas
        ref={canvasRef}
        width={atlasWidth}
        height={atlasHeight}
        data-terrain-blend=""
        style={{ display: 'block' }}
      />
    </foreignObject>
  )
})
