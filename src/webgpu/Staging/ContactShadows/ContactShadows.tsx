//* ContactShadows - WebGPU TSL Implementation ==============================
// The author of the original code is @mrdoob https://twitter.com/mrdoob
// https://threejs.org/examples/?q=con#webgl_shadow_contact
//
// TSL Conversion: Dennis Smolek
//
// The color prop is ignored. Multiplicative blending over white supports grayscale shadows only.

import * as React from 'react'
import * as THREE from 'three/webgpu'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import { Fn, uniform, uniformTexture, uv, vec4, vec2, float } from 'three/tsl'
import { ThreeElements, useFrame, useThree } from '@react-three/fiber'
import { ForwardRefComponent } from '@utils/ts-utils'
import { withUniforms } from '@utils/withUniforms'
import { saveClearState, withRenderTarget } from '@utils/renderState'

//* Types ==============================

export type ContactShadowsProps = Omit<ThreeElements['group'], 'ref' | 'scale'> & {
  /** Shadow opacity, default: 1 */
  opacity?: number
  /** Shadow plane width multiplier, default: 1 */
  width?: number
  /** Shadow plane height multiplier, default: 1 */
  height?: number
  /** Blur amount, default: 1 */
  blur?: number
  /** Shadow camera near plane, default: 0 */
  near?: number
  /** Shadow camera far plane, default: 10 */
  far?: number
  /** Apply additional blur pass for smoothing, default: true */
  smooth?: boolean
  /** Render target resolution, default: 512 */
  resolution?: number
  /** Number of frames to render (Infinity for continuous), default: Infinity */
  frames?: number
  /** Scale of the shadow plane, default: 10 */
  scale?: number | [x: number, y: number]
  /** Shadow color, default: '#000000' */
  color?: THREE.ColorRepresentation
  /** Whether to write to depth buffer, default: false */
  depthWrite?: boolean
}

//* TSL Depth Material ==============================
// Custom depth material that mimics MeshDepthMaterial behavior
// Uses manual camera matrix uniform since TSL's built-in nodes may be bound to wrong camera

class DepthNodeMaterial extends withUniforms(MeshBasicNodeMaterial, {
  /** Shadow strength, 1 = full darkening, 0 = none */
  shadowOpacity: () => uniform(1),
}) {
  constructor(opacity: number = 1) {
    super()
    this.shadowOpacity = opacity
    this.depthTest = false
    this.depthWrite = false
    this._buildShader()
  }

  private _buildShader() {
    const { shadowOpacity } = this.uniforms

    // Multiply blend: gray shadows on white background
    // opacity 1 -> gray 0.3 (70% darkening)
    // opacity 0 -> gray 1.0 (no darkening)
    // TODO: Color support needs proper implementation - current multiply blend
    // approach doesn't correctly support colored shadows
    this.colorNode = Fn(() => {
      const shadowStrength = shadowOpacity.mul(0.7)
      const gray = float(1.0).sub(shadowStrength)
      return vec4(gray, gray, gray, 1.0)
    })()
  }
}

//* TSL Blur Material ==============================
// Gaussian blur material using TSL nodes

class BlurNodeMaterial extends withUniforms(MeshBasicNodeMaterial, {
  /** Texture to blur */
  inputTexture: () => uniformTexture(new THREE.Texture()),
  /** Per-tap UV offset */
  blurAmount: () => uniform(0.0),
}) {
  private _direction: 'horizontal' | 'vertical'

  constructor(direction: 'horizontal' | 'vertical' = 'horizontal') {
    super()

    this._direction = direction

    this.depthTest = false
    this.depthWrite = false

    this._buildShader()
  }

  private _buildShader() {
    const { inputTexture: inputTex, blurAmount: blurAmountUniform } = this.uniforms
    const isHorizontal = this._direction === 'horizontal'

    // 9-tap Gaussian blur weights (from three blur shaders)
    const weights = [0.051, 0.0918, 0.12245, 0.1531, 0.1633, 0.1531, 0.12245, 0.0918, 0.051]

    this.colorNode = Fn(() => {
      const texCoord = uv()
      const result = vec4(0.0, 0.0, 0.0, 0.0).toVar()

      // Sample at 9 offsets with Gaussian weights
      for (let i = 0; i < 9; i++) {
        const offset = float(i - 4).mul(blurAmountUniform)
        const sampleUV = isHorizontal ? texCoord.add(vec2(offset, 0.0)) : texCoord.add(vec2(0.0, offset))

        // Sample texture using the uniformTexture node
        const sampledColor = inputTex.sample(sampleUV)
        result.addAssign(sampledColor.mul(weights[i]))
      }

      return result
    })()
  }
}

//* ContactShadows Component ==============================

/**
 * A contact shadow implementation with automatic blur using WebGPU TSL.
 * Renders a shadow plane beneath your objects without needing a light to cast shadows.
 *
 * @example Basic usage
 * ```jsx
 * <ContactShadows
 *   opacity={1}
 *   scale={10}
 *   blur={1}
 *   far={10}
 *   resolution={256}
 *   color="#000000"
 * />
 * ```
 *
 * @example Static shadows (limited frames)
 * ```jsx
 * <ContactShadows frames={1} />
 * ```
 */
export const ContactShadows: ForwardRefComponent<ContactShadowsProps, THREE.Group> = /* @__PURE__ */ React.forwardRef(
  (
    {
      scale = 10,
      frames = Infinity,
      opacity = 1,
      width = 1,
      height = 1,
      blur = 1,
      near = 0,
      far = 10,
      resolution = 512,
      smooth = true,
      color = '#000000',
      depthWrite = false,
      renderOrder,
      ...props
    },
    fref
  ) => {
    const ref = React.useRef<THREE.Group>(null!)
    const scene = useThree((state) => state.scene)
    const renderer = useThree((state) => state.renderer)
    const shadowCamera = React.useRef<THREE.OrthographicCamera>(null!)

    // Calculate actual dimensions based on scale
    const actualWidth = width * (Array.isArray(scale) ? scale[0] : scale || 1)
    const actualHeight = height * (Array.isArray(scale) ? scale[1] : scale || 1)

    // Create render targets and materials
    const [
      renderTarget,
      planeGeometry,
      depthMaterial,
      blurPlane,
      blurCamera,
      horizontalBlurMaterial,
      verticalBlurMaterial,
      renderTargetBlur,
    ] = React.useMemo(() => {
      // Render targets - WebGPU compatible with RGBA for transparency
      const renderTarget = new THREE.RenderTarget(resolution, resolution, {
        format: THREE.RGBAFormat,
        type: THREE.HalfFloatType,
      })
      const renderTargetBlur = new THREE.RenderTarget(resolution, resolution, {
        format: THREE.RGBAFormat,
        type: THREE.HalfFloatType,
      })
      renderTargetBlur.texture.generateMipmaps = renderTarget.texture.generateMipmaps = false

      // Shadow plane geometry
      const planeGeometry = new THREE.PlaneGeometry(actualWidth, actualHeight)

      // Blur plane mesh
      const blurPlane = new THREE.Mesh(planeGeometry)
      blurPlane.visible = false

      // The blur passes get a camera of their own that stays framed on the blur plane. The shadow
      // camera moves with the component and would see the plane off-centre, or not at all.
      const blurCamera = new THREE.OrthographicCamera(
        -actualWidth / 2,
        actualWidth / 2,
        actualHeight / 2,
        -actualHeight / 2,
        -1,
        1
      )

      // TSL depth material
      const depthMaterial = new DepthNodeMaterial(opacity)

      // TSL blur materials
      const horizontalBlurMaterial = new BlurNodeMaterial('horizontal')
      const verticalBlurMaterial = new BlurNodeMaterial('vertical')

      return [
        renderTarget,
        planeGeometry,
        depthMaterial,
        blurPlane,
        blurCamera,
        horizontalBlurMaterial,
        verticalBlurMaterial,
        renderTargetBlur,
      ]
    }, [resolution, actualWidth, actualHeight, color, near, far])

    // Blur shadows function
    const blurShadows = React.useCallback(
      (blurAmount: number) => {
        blurPlane.visible = true

        // Horizontal blur pass
        blurPlane.material = horizontalBlurMaterial
        horizontalBlurMaterial.inputTexture = renderTarget.texture
        horizontalBlurMaterial.blurAmount = blurAmount / 256

        renderer.setRenderTarget(renderTargetBlur as any)
        renderer.render(blurPlane, blurCamera)

        // Vertical blur pass
        blurPlane.material = verticalBlurMaterial
        verticalBlurMaterial.inputTexture = renderTargetBlur.texture
        verticalBlurMaterial.blurAmount = blurAmount / 256

        renderer.setRenderTarget(renderTarget as any)
        renderer.render(blurPlane, blurCamera)

        blurPlane.visible = false
      },
      [renderer, blurPlane, blurCamera, horizontalBlurMaterial, verticalBlurMaterial, renderTarget, renderTargetBlur]
    )

    // Frame counter and state preservation
    let count = 0
    const savedClearColor = React.useMemo(() => new THREE.Color(), [])

    useFrame(() => {
      if (shadowCamera.current && (frames === Infinity || count < frames)) {
        count++

        // Store initial scene state
        const initialBackground = scene.background
        const initialOverrideMaterial = scene.overrideMaterial
        const initialVisible = ref.current.visible
        const restoreClear = saveClearState(renderer, savedClearColor)

        try {
          // Hide shadow plane during capture
          ref.current.visible = false
          scene.background = null
          scene.overrideMaterial = depthMaterial

          withRenderTarget(renderer, () => {
            // Render depth to shadow render target
            // Clear to WHITE (multiply blend: white = no change)
            renderer.setRenderTarget(renderTarget as any)
            renderer.setClearColor(0xffffff, 1)
            renderer.clear(true, true, false)
            renderer.render(scene, shadowCamera.current!)

            // Apply blur passes
            blurShadows(blur)
            if (smooth) blurShadows(blur * 0.4)
          })
        } finally {
          // Restore scene state. The previous visibility, not `true`; and the caller's clear
          // colour, which used to be left white for the canvas.
          restoreClear()
          ref.current.visible = initialVisible
          scene.overrideMaterial = initialOverrideMaterial
          scene.background = initialBackground
        }
      }
    })

    // Expose ref
    React.useImperativeHandle(fref, () => ref.current, [])

    // Sync opacity when prop changes
    React.useEffect(() => {
      depthMaterial.shadowOpacity = opacity
    }, [opacity, depthMaterial])

    // Cleanup on unmount
    React.useEffect(() => {
      return () => {
        renderTarget.dispose()
        renderTargetBlur.dispose()
        planeGeometry.dispose()
        depthMaterial.dispose()
        horizontalBlurMaterial.dispose()
        verticalBlurMaterial.dispose()
      }
    }, [renderTarget, renderTargetBlur, planeGeometry, depthMaterial, horizontalBlurMaterial, verticalBlurMaterial])

    return (
      <group rotation-x={Math.PI / 2} {...props} ref={ref}>
        {/* Shadow display plane - multiply blend darkens ground where shadows are */}
        <mesh renderOrder={renderOrder} geometry={planeGeometry} scale={[1, -1, 1]} rotation={[Math.PI, 0, 0]}>
          <meshBasicMaterial
            map={renderTarget.texture}
            blending={THREE.MultiplyBlending}
            premultipliedAlpha
            depthWrite={depthWrite}
          />
        </mesh>

        {/* Shadow capture camera */}
        <orthographicCamera
          ref={shadowCamera}
          args={[-actualWidth / 2, actualWidth / 2, actualHeight / 2, -actualHeight / 2, near, far]}
        />
      </group>
    )
  }
)
