//* useDepthBuffer - WebGL Version ==============================
// Renders the scene into a target with a DepthTexture and returns that texture. A mesh that samples
// it while the scene is captured forms a feedback loop, so consumers hide themselves or copy it (see
// legacy SpotLight). The WebGPU build gets webgpu/Helpers/useDepthBuffer through #drei-platform.

import { DepthTexture, DepthFormat, UnsignedShortType, type WebGLRenderTarget } from 'three'
import * as React from 'react'
import { useThree, useFrame } from '@react-three/fiber/legacy'
import { useFBO } from '@core/Portal/Fbo'
import { withRenderTarget } from '@utils/renderState'

function useDepthBuffer({ size = 256, frames = Infinity }: { size?: number; frames?: number } = {}) {
  const dpr = useThree((state) => state.viewport.dpr)
  const { width, height } = useThree((state) => state.size)
  const w = size || width * dpr
  const h = size || height * dpr

  const depthConfig = React.useMemo(() => {
    const depthTexture = new DepthTexture(w, h)
    depthTexture.format = DepthFormat
    depthTexture.type = UnsignedShortType
    return { depthTexture }
  }, [w, h])

  // A ref, so the count survives re-renders and `frames` holds
  const count = React.useRef(0)
  const depthFBO = useFBO(w, h, depthConfig)
  useFrame((state) => {
    if (frames === Infinity || count.current < frames) {
      withRenderTarget(state.renderer, () => {
        state.renderer.setRenderTarget(depthFBO as WebGLRenderTarget)
        state.renderer.render(state.scene, state.camera)
      })
      count.current++
    }
  })
  return depthFBO.depthTexture
}

export { useDepthBuffer }
