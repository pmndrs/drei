// The author of the original code is @mrdoob https://twitter.com/mrdoob
// https://threejs.org/examples/?q=con#webgl_shadow_contact

import * as React from 'react'
import * as THREE from '#three'
import { ThreeElements, useFrame, useThree } from '@react-three/fiber/legacy'
import { HorizontalBlurShader } from 'three/examples/jsm/shaders/HorizontalBlurShader.js'
import { VerticalBlurShader } from 'three/examples/jsm/shaders/VerticalBlurShader.js'
import { ForwardRefComponent } from '@utils/ts-utils'
import { withRenderTarget } from '@utils/renderState'

export type ContactShadowsProps = Omit<ThreeElements['group'], 'ref' | 'scale'> & {
  opacity?: number
  width?: number
  height?: number
  blur?: number
  near?: number
  far?: number
  smooth?: boolean
  resolution?: number
  frames?: number
  scale?: number | [x: number, y: number]
  color?: THREE.ColorRepresentation
  depthWrite?: boolean
}

/**
 * A contact shadow implementation with automatic blur.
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

    width = width * (Array.isArray(scale) ? scale[0] : scale || 1)
    height = height * (Array.isArray(scale) ? scale[1] : scale || 1)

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
      const renderTarget = new THREE.WebGLRenderTarget(resolution, resolution)
      const renderTargetBlur = new THREE.WebGLRenderTarget(resolution, resolution)
      renderTargetBlur.texture.generateMipmaps = renderTarget.texture.generateMipmaps = false
      const planeGeometry = new THREE.PlaneGeometry(width, height)
      const blurPlane = new THREE.Mesh(planeGeometry)
      // The blur passes get a camera of their own that stays framed on the blur plane. The shadow
      // camera moves with the component and would see the plane off-centre, or not at all.
      const blurCamera = new THREE.OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, -1, 1)
      const depthMaterial = new THREE.MeshDepthMaterial()
      depthMaterial.depthTest = depthMaterial.depthWrite = false
      depthMaterial.onBeforeCompile = (shader) => {
        shader.uniforms = {
          ...shader.uniforms,
          ucolor: { value: new THREE.Color(color) },
        }
        shader.fragmentShader = shader.fragmentShader.replace(
          `void main() {`, //
          `uniform vec3 ucolor;
           void main() {
          `
        )
        shader.fragmentShader = shader.fragmentShader.replace(
          'vec4( vec3( 1.0 - fragCoordZ ), opacity );',
          // Colorize the shadow, multiply by the falloff so that the center can remain darker
          'vec4( ucolor * fragCoordZ * 2.0, ( 1.0 - fragCoordZ ) * 1.0 );'
        )
      }

      const horizontalBlurMaterial = new THREE.ShaderMaterial(HorizontalBlurShader)
      const verticalBlurMaterial = new THREE.ShaderMaterial(VerticalBlurShader)
      verticalBlurMaterial.depthTest = horizontalBlurMaterial.depthTest = false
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
    }, [resolution, width, height, color])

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

    const blurShadows = (blur) => {
      blurPlane.visible = true

      blurPlane.material = horizontalBlurMaterial
      horizontalBlurMaterial.uniforms.tDiffuse.value = renderTarget.texture
      horizontalBlurMaterial.uniforms.h.value = (blur * 1) / 256

      renderer.setRenderTarget(renderTargetBlur)
      renderer.render(blurPlane, blurCamera)

      blurPlane.material = verticalBlurMaterial
      verticalBlurMaterial.uniforms.tDiffuse.value = renderTargetBlur.texture
      verticalBlurMaterial.uniforms.v.value = (blur * 1) / 256

      renderer.setRenderTarget(renderTarget)
      renderer.render(blurPlane, blurCamera)

      blurPlane.visible = false
    }

    let count = 0
    useFrame(() => {
      if (shadowCamera.current && (frames === Infinity || count < frames)) {
        count++

        const initialBackground = scene.background
        const initialOverrideMaterial = scene.overrideMaterial
        const initialVisible = ref.current.visible
        try {
          ref.current.visible = false
          scene.background = null
          scene.overrideMaterial = depthMaterial

          withRenderTarget(renderer, () => {
            renderer.setRenderTarget(renderTarget)
            renderer.render(scene, shadowCamera.current!)

            blurShadows(blur)
            if (smooth) blurShadows(blur * 0.4)
          })
        } finally {
          // The previous visibility, not `true`: a hidden <ContactShadows visible={false}> stays hidden.
          ref.current.visible = initialVisible
          scene.overrideMaterial = initialOverrideMaterial
          scene.background = initialBackground
        }
      }
    })

    React.useImperativeHandle(fref, () => ref.current, [])

    return (
      <group rotation-x={Math.PI / 2} {...props} ref={ref}>
        <mesh renderOrder={renderOrder} geometry={planeGeometry} scale={[1, -1, 1]} rotation={[Math.PI, 0, 0]}>
          <meshBasicMaterial transparent map={renderTarget.texture} opacity={opacity} depthWrite={depthWrite} />
        </mesh>
        <orthographicCamera ref={shadowCamera} args={[-width / 2, width / 2, height / 2, -height / 2, near, far]} />
      </group>
    )
  }
)
