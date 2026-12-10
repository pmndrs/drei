import * as THREE from '#three'
import * as React from 'react'
import { createPortal } from '@react-three/fiber'
import { useFrame, useThree } from '@react-three/fiber/extension'

function RenderHud({ renderPriority }: { renderPriority: number }) {
  const { renderer, scene, camera } = useThree()
  useFrame(
    () => {
      const autoClear = renderer.autoClear
      // The render phase already drew the scene, including any custom render pass.
      renderer.autoClear = false
      try {
        renderer.clearDepth()
        renderer.render(scene, camera)
      } finally {
        renderer.autoClear = autoClear
      }
    },
    // Fiber orders higher scheduler priorities first. Higher HUD layers draw last.
    { after: 'render', priority: -renderPriority }
  )
  // Without an element that receives pointer events state.pointer will always be 0/0
  return <group onPointerOver={() => null} />
}

export type HudProps = {
  /** Any React node */
  children: React.ReactNode
  /** Overlay order. Higher values render later. Defaults to 1. */
  renderPriority?: number
}

/**
 * Renders a heads-up-display (HUD) scene on top of the main scene.
 * Each HUD is isolated via createPortal - can have its own camera, environment, etc.
 * HUDs render after Fiber's render phase and clear only depth, so they overlay custom render passes.
 *
 * @example Overlay HUD
 * ```jsx
 * <Hud>
 *   <PerspectiveCamera makeDefault position={[0, 0, 10]} />
 *   <mesh><ringGeometry /></mesh>
 * </Hud>
 * ```
 *
 * @example Multiple HUDs stacked
 * ```jsx
 * <Hud renderPriority={1}><mesh /></Hud>
 * <Hud renderPriority={2}><mesh /></Hud>
 * ```
 */
export function Hud({ children, renderPriority = 1 }: HudProps) {
  const [hudScene] = React.useState(() => new THREE.Scene())
  return (
    <>
      {createPortal(
        <>
          {children}
          <RenderHud renderPriority={renderPriority} />
        </>,
        hudScene,
        { events: { priority: renderPriority + 1 } }
      )}
    </>
  )
}
