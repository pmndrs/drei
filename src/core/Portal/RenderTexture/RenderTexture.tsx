//* RenderTexture - Platform-agnostic Render-to-Texture Component ==============================
// Renders children to a texture that can be used on other materials.
// Uses RenderTarget from #drei-platform for WebGL/WebGPU compatibility.
//
// NOTE: One target, no ping-pong. The capture is its own render pass and runs before the consumer
// renders, so the texture is never written and sampled in the same pass (WebGPU's actual rule).
// A portal whose own contents sample this texture would be a feedback loop either way.
//
// BUG WORKAROUND: We pass vScene explicitly because createPortal doesn't correctly set
// state.scene in useFrame. This is an R3F bug that should be reported.

import * as THREE from '#three'
import * as React from 'react'
import { createPortal, ThreeElements } from '@react-three/fiber'
import { useFrame, useThree } from '@react-three/fiber/extension'
import { ForwardRefComponent } from '@utils/ts-utils'
import { RenderTarget } from '#drei-platform'
import { withRenderTarget } from '@utils/renderState'

//* Types ==============================

export type RenderTextureProps = Omit<ThreeElements['texture'], 'ref' | 'args'> & {
  /** Optional width of the texture, defaults to viewport bounds */
  width?: number
  /** Optional height of the texture, defaults to viewport bounds */
  height?: number
  /** Optional fbo samples */
  samples?: number
  /** Optional stencil buffer, defaults to false */
  stencilBuffer?: boolean
  /** Optional depth buffer, defaults to true */
  depthBuffer?: boolean
  /** Optional generate mipmaps, defaults to false */
  generateMipmaps?: boolean
  /** Optional render priority, defaults to 0 */
  renderPriority?: number
  /** Optional event priority, defaults to 0 */
  eventPriority?: number
  /** Optional frame count, defaults to Infinity. If you set it to 1, it would only render a single frame, etc */
  frames?: number
  /** Optional event compute, defaults to undefined */
  compute?: (event: any, state: any, previous: any) => false | undefined
  /** Children will be rendered into a portal */
  children: React.ReactNode
}

//* RenderTexture Component ==============================

export const RenderTexture: ForwardRefComponent<RenderTextureProps, THREE.Texture> = /* @__PURE__ */ React.forwardRef(
  (
    {
      children,
      compute,
      width,
      height,
      samples = 4, // WebGPU only supports 1 and 4
      renderPriority = 0,
      eventPriority = 0,
      frames = Infinity,
      stencilBuffer = false,
      depthBuffer = true,
      generateMipmaps = false,
      ...props
    },
    forwardRef
  ) => {
    const { size, viewport, isLegacy } = useThree()
    const fboWidth = (width || size.width) * viewport.dpr
    const fboHeight = (height || size.height) * viewport.dpr

    const fboRef = React.useRef<InstanceType<typeof RenderTarget> | null>(null)
    if (!fboRef.current) {
      fboRef.current = new RenderTarget(fboWidth, fboHeight, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        type: THREE.HalfFloatType,
        samples,
        stencilBuffer,
        depthBuffer,
        generateMipmaps,
      })
    }
    const fbo = fboRef.current

    // WebGPU textures need flipY = false (they're not flipped like WebGL)
    React.useLayoutEffect(() => {
      ;(fbo.texture as THREE.Texture).flipY = isLegacy
    }, [fbo, isLegacy])

    React.useLayoutEffect(() => {
      fbo.setSize(fboWidth, fboHeight)
    }, [fbo, fboWidth, fboHeight])

    React.useEffect(() => {
      return () => {
        fboRef.current?.dispose()
        fboRef.current = null
      }
    }, [])

    const [vScene] = React.useState(() => new THREE.Scene())

    const uvCompute = React.useCallback(
      (event: any, state: any, previous: any) => {
        let parent = (fbo.texture as any)?.__r3f?.parent?.object
        while (parent && !(parent instanceof THREE.Object3D)) {
          parent = parent.__r3f?.parent?.object
        }
        if (!parent) return false

        if (!previous.raycaster.camera) previous.events.compute(event, previous, previous.previousRoot?.getState())

        const [intersection] = previous.raycaster.intersectObject(parent)
        if (!intersection) return false

        const uv = intersection.uv
        if (!uv) return false
        state.raycaster.setFromCamera(state.pointer.set(uv.x * 2 - 1, uv.y * 2 - 1), state.camera)
      },
      [fbo]
    )

    React.useImperativeHandle(forwardRef, () => fbo.texture as THREE.Texture, [fbo])

    return (
      <>
        {createPortal(
          <Container renderPriority={renderPriority} frames={frames} fbo={fbo}>
            {children}
            <group onPointerOver={() => null} />
          </Container>,
          vScene,
          { events: { compute: compute || uvCompute, priority: eventPriority } }
        )}
        {React.createElement('primitive', { object: fbo.texture, ...props })}
      </>
    )
  }
)

//* Container Component ==============================
// Separated to ensure useFrame receives the portal's state, not the parent's state.
// NOTE: useThree() returns portal state correctly, useFrame does not (scheduler bug)

function Container({
  frames,
  renderPriority,
  children,
  fbo,
}: {
  frames: number
  renderPriority: number
  children: React.ReactNode
  fbo: InstanceType<typeof RenderTarget>
}) {
  // Get portal state from useThree (works correctly, unlike useFrame's state)
  const { scene: portalScene, camera: portalCamera } = useThree()

  // A ref, not a body-level `let`: a re-render must not restart a finite `frames` (#2884)
  const count = React.useRef(0)

  useFrame(
    (state) => {
      if (frames === Infinity || count.current < frames) {
        const { renderer } = state
        // Save state
        const oldAutoClear = renderer.autoClear
        const oldXrEnabled = renderer.xr.enabled
        const oldIsPresenting = renderer.xr.isPresenting

        // Render portal scene into the texture
        // Using portalScene/portalCamera from useThree (useFrame state has scheduler bug)
        renderer.autoClear = true
        renderer.xr.enabled = false
        // three types WebGPU's XRManager.isPresenting readonly, but it is a plain
        // writable field in both builds — three itself save/restores it this way.
        ;(renderer.xr as { isPresenting: boolean }).isPresenting = false
        try {
          withRenderTarget(renderer, () => {
            renderer.setRenderTarget(fbo as THREE.WebGLRenderTarget)
            renderer.render(portalScene, portalCamera)
          })
        } finally {
          // Restore state
          renderer.autoClear = oldAutoClear
          renderer.xr.enabled = oldXrEnabled
          ;(renderer.xr as { isPresenting: boolean }).isPresenting = oldIsPresenting
        }

        count.current++
      }
    },
    { phase: renderPriority > 0 ? 'render' : 'update', priority: -renderPriority }
  )

  return <>{children}</>
}
