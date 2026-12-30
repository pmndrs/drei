// Authors:
//   N8, https://twitter.com/N8Programs
//   drcmda, https://twitter.com/0xca0a
// https://github.com/N8python/maskBlur

import * as THREE from '#three'
import * as React from 'react'
import { ReactThreeFiber, ThreeElements, extend, useFrame, useThree } from '@react-three/fiber/legacy'
import { useIntersect } from '@core/UI/useIntersect'
import { useFBO } from '@core/Portal/Fbo'
import { RenderTexture } from '@legacy/Portal/RenderTexture'
import { shaderMaterial } from '@legacy/Materials/shaderMaterial'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { version } from '@utils/constants'
import { ForwardRefComponent } from '@utils/ts-utils'
import { withRenderTarget } from '@utils/renderState'

const PortalMaterialImpl = /* @__PURE__ */ shaderMaterial(
  {
    blur: 0,
    map: null,
    sdf: null,
    blend: 0,
    size: 0,
    resolution: /* @__PURE__ */ new THREE.Vector2(),
  },
  `varying vec2 vUv;
   void main() {
     gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
     vUv = uv;
   }`,
  `uniform sampler2D sdf;
   uniform sampler2D map;
   uniform float blur;
   uniform float size;
   uniform float time;
   uniform vec2 resolution;
   varying vec2 vUv;
   #include <packing>
   void main() {
     vec2 uv = gl_FragCoord.xy / resolution.xy;
     vec4 t = texture2D(map, uv);
     float k = blur;
     float d = texture2D(sdf, vUv).r/size;
     float alpha = 1.0 - smoothstep(0.0, 1.0, clamp(d/k + 1.0, 0.0, 1.0));
     gl_FragColor = vec4(t.rgb, blur == 0.0 ? t.a : t.a * alpha);
     #include <tonemapping_fragment>
     #include <${version >= 154 ? 'colorspace_fragment' : 'encodings_fragment'}>
   }`
)

declare module '@react-three/fiber/legacy' {
  interface ThreeElements {
    portalMaterialImpl: ThreeElements['shaderMaterial'] & {
      resolution: ReactThreeFiber.Vector2
      blur?: number
      blend?: number
      size?: number
      sdf?: THREE.Texture
      map?: THREE.Texture
    }
  }
}

export type PortalProps = Omit<ThreeElements['portalMaterialImpl'], 'ref' | 'blend' | 'resolution'> & {
  /** Mix the portals own scene with the world scene, 0 = world scene render,
   *  0.5 = both scenes render, 1 = portal scene renders, defaults to 0 */
  blend?: number
  /** Edge fade blur, 0 = no blur (default) */
  blur?: number
  /** SDF resolution, the smaller the faster is the start-up time (default: 512) */
  resolution?: number
  /** By default portals use relative coordinates, contents are affects by the local matrix transform */
  worldUnits?: boolean
  /** Optional event priority, defaults to 0 */
  eventPriority?: number
  /** Optional render priority, defaults to 0 */
  renderPriority?: number
  /** Optionally disable events inside the portal, defaults to false */
  events?: boolean
  /** Optional samples, defaults to 8 */
  samples?: number
}

/**
 * Material that portals into another scene rendered onto a mesh surface.
 * Supports edge blur and smooth blending transitions into the portal.
 *
 * @example Basic portal
 * ```jsx
 * <mesh>
 *   <planeGeometry />
 *   <MeshPortalMaterial>
 *     <mesh><sphereGeometry /></mesh>
 *   </MeshPortalMaterial>
 * </mesh>
 * ```
 */
export const MeshPortalMaterial: ForwardRefComponent<PortalProps, ThreeElements['portalMaterialImpl']> =
  /* @__PURE__ */ React.forwardRef(
    (
      {
        children,
        events = undefined,
        blur = 0,
        blend = 0,
        samples = 8,
        eventPriority = 0,
        renderPriority = 0,
        worldUnits = false,
        resolution = 512,
        ...props
      },
      fref
    ) => {
      extend({ PortalMaterialImpl })

      const ref = React.useRef<ThreeElements['portalMaterialImpl']>(null!)
      const { scene, renderer, size, viewport, setEvents } = useThree()
      const maskRenderTarget = useFBO(resolution, resolution)

      const [priority, setPriority] = React.useState(0)
      useFrame(() => {
        // If blend is > 0 then the portal is being entered, the render-priority must change
        const p = (ref.current.blend ?? 0) > 0 ? Math.max(1, renderPriority) : 0
        if (priority !== p) setPriority(p)
      })

      React.useEffect(() => {
        if (events !== undefined) setEvents({ enabled: !events })
      }, [events])

      const [visible, setVisible] = React.useState(true)
      // See if the parent mesh is in the camera frustum
      const parent = useIntersect(setVisible) as React.RefObject<THREE.Mesh<THREE.BufferGeometry>>
      React.useLayoutEffect(() => {
        // Since the ref above is not tied to a mesh directly (we're inside a material),
        // it has to be tied to the parent mesh here
        parent.current = (ref.current as any)?.__r3f.parent?.object
      }, [])

      React.useLayoutEffect(() => {
        if (!parent.current) return

        // Apply the SDF mask only once
        if (blur && ref.current.sdf === null) {
          const material = ref.current
          const { sdf: previousSdf, size: previousSize } = material
          const tempMaterial = new THREE.MeshBasicMaterial()
          const tempMesh = new THREE.Mesh(parent.current.geometry, tempMaterial)
          const boundingBox = new THREE.Box3().setFromBufferAttribute(
            tempMesh.geometry.attributes.position as THREE.BufferAttribute
          )
          const orthoCam = new THREE.OrthographicCamera(
            boundingBox.min.x * (1 + 2 / resolution),
            boundingBox.max.x * (1 + 2 / resolution),
            boundingBox.max.y * (1 + 2 / resolution),
            boundingBox.min.y * (1 + 2 / resolution),
            0.1,
            1000
          )
          orthoCam.position.set(0, 0, 1)
          orthoCam.lookAt(0, 0, 0)

          let sdf: THREE.WebGLRenderTarget
          withRenderTarget(renderer, () => {
            renderer.setRenderTarget(maskRenderTarget)
            renderer.render(tempMesh, orthoCam)
            const sg = makeSDFGenerator(resolution, resolution, renderer)
            sdf = sg(maskRenderTarget.texture)
            const readSdf = new Float32Array(resolution * resolution)
            renderer.readRenderTargetPixels(sdf, 0, 0, resolution, resolution, readSdf)
            // Get smallest value in sdf
            let min = Infinity
            for (let i = 0; i < readSdf.length; i++) {
              if (readSdf[i] < min) min = readSdf[i]
            }
            min = -min
            ref.current.size = min
            ref.current.sdf = sdf.texture
          })
          tempMaterial.dispose()

          return () => {
            sdf.dispose()
            // Restored, so the mask is drawn again if the effect re-runs
            material.sdf = previousSdf
            material.size = previousSize
          }
        }
      }, [resolution, blur])

      React.useImperativeHandle(fref, () => ref.current)

      const compute = React.useCallback((event, state, previous) => {
        if (!parent.current) return false
        state.pointer.set((event.offsetX / state.size.width) * 2 - 1, -(event.offsetY / state.size.height) * 2 + 1)
        state.raycaster.setFromCamera(state.pointer, state.camera)

        if (ref.current?.blend === 0) {
          // We run a quick check against the parent, if it isn't hit there's no need to raycast at all
          const [intersection] = state.raycaster.intersectObject(parent.current)
          if (!intersection) {
            // Cancel out the raycast camera if the parent mesh isn't hit
            state.raycaster.camera = undefined
            return false
          }
        }
      }, [])

      return (
        <portalMaterialImpl
          ref={ref as any}
          blur={blur}
          blend={0}
          resolution={[size.width * viewport.dpr, size.height * viewport.dpr]}
          attach="material"
          {...props}
        >
          <RenderTexture
            attach="map"
            frames={visible ? Infinity : 0}
            eventPriority={eventPriority}
            renderPriority={renderPriority}
            compute={compute}
            samples={samples}
          >
            {children}
            <ManagePortalScene
              events={events}
              rootScene={scene}
              priority={priority}
              material={ref}
              worldUnits={worldUnits}
            />
          </RenderTexture>
        </portalMaterialImpl>
      )
    }
  )

function ManagePortalScene({
  events = undefined,
  rootScene,
  material,
  priority,
  worldUnits,
}: {
  events?: boolean
  rootScene: THREE.Scene
  material: React.RefObject<ThreeElements['portalMaterialImpl']>
  priority: number
  worldUnits: boolean
}) {
  const scene = useThree((state) => state.scene)
  const setEvents = useThree((state) => state.setEvents)
  const buffer1 = useFBO()
  const buffer2 = useFBO()

  React.useLayoutEffect(() => {
    scene.matrixAutoUpdate = false
  }, [])

  React.useEffect(() => {
    if (events !== undefined) setEvents({ enabled: events })
  }, [events])

  const [quad, blend] = React.useMemo(() => {
    // This fullscreen-quad is used to blend the two textures
    const blend = { value: 0 }
    const quad = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: {
          a: { value: buffer1.texture },
          b: { value: buffer2.texture },
          blend,
        },
        vertexShader: /*glsl*/ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
          }`,
        fragmentShader: /*glsl*/ `
          uniform sampler2D a;
          uniform sampler2D b;
          uniform float blend;
          varying vec2 vUv;
          #include <packing>
          void main() {
            vec4 ta = texture2D(a, vUv);
            vec4 tb = texture2D(b, vUv);
            gl_FragColor = mix(tb, ta, blend);
            #include <tonemapping_fragment>
            #include <${version >= 154 ? 'colorspace_fragment' : 'encodings_fragment'}>
          }`,
      })
    )
    return [quad, blend]
  }, [])

  React.useEffect(() => {
    return () => {
      ;(quad.material as THREE.Material).dispose()
      quad.dispose()
    }
  }, [quad])

  useFrame(
    (state) => {
      let parent = (material?.current as any)?.__r3f.parent?.object
      if (parent) {
        // Move portal contents along with the parent if worldUnits is true
        if (!worldUnits) {
          // If the portal renders exclusively the original scene needs to be updated
          if (priority && material.current?.blend === 1) parent.updateWorldMatrix(true, false)
          scene.matrixWorld.copy(parent.matrixWorld)
        } else scene.matrixWorld.identity()

        // This bit is only necessary if the portal is blended, now it has a render-priority
        // and will take over the render loop
        if (priority) {
          if (material.current?.blend && material.current?.blend > 0 && material.current?.blend < 1) {
            // If blend is ongoing (> 0 and < 1) then we need to render both the root scene
            // and the portal scene, both will then be mixed in the quad from above
            blend.value = material.current.blend
            withRenderTarget(state.renderer, () => {
              state.renderer.setRenderTarget(buffer1)
              state.renderer.render(scene, state.camera)
              state.renderer.setRenderTarget(buffer2)
              state.renderer.render(rootScene, state.camera)
            })
            // The mix goes wherever the frame was going (the canvas at top level, not always), as
            // the blend === 1 branch below renders into the current target too.
            quad.render(state.renderer)
          } else if (material.current?.blend === 1) {
            // However if blend is 1 we only need to render the portal scene
            state.renderer.render(scene, state.camera)
          }
        }
      }
    },
    { phase: priority > 0 ? 'render' : 'update', priority: -priority }
  )
  return <></>
}

const makeSDFGenerator = (clientWidth, clientHeight, renderer) => {
  let finalTarget = new THREE.WebGLRenderTarget(clientWidth, clientHeight, {
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    type: THREE.FloatType,
    format: THREE.RedFormat,
    generateMipmaps: true,
  })
  let outsideRenderTarget = new THREE.WebGLRenderTarget(clientWidth, clientHeight, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
  })
  let insideRenderTarget = new THREE.WebGLRenderTarget(clientWidth, clientHeight, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
  })
  let outsideRenderTarget2 = new THREE.WebGLRenderTarget(clientWidth, clientHeight, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
  })
  let insideRenderTarget2 = new THREE.WebGLRenderTarget(clientWidth, clientHeight, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
  })
  let outsideRenderTargetFinal = new THREE.WebGLRenderTarget(clientWidth, clientHeight, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    type: THREE.FloatType,
    format: THREE.RedFormat,
  })
  let insideRenderTargetFinal = new THREE.WebGLRenderTarget(clientWidth, clientHeight, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    type: THREE.FloatType,
    format: THREE.RedFormat,
  })
  const uvRender = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: { tex: { value: null } },
      vertexShader: /*glsl*/ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        }`,
      fragmentShader: /*glsl*/ `
        uniform sampler2D tex;
        varying vec2 vUv;
        #include <packing>
        void main() {
          gl_FragColor = pack2HalfToRGBA(vUv * (round(texture2D(tex, vUv).x)));
        }`,
    })
  )
  const uvRenderInside = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: { tex: { value: null } },
      vertexShader: /*glsl*/ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        }`,
      fragmentShader: /*glsl*/ `
        uniform sampler2D tex;
        varying vec2 vUv;
        #include <packing>
        void main() {
          gl_FragColor = pack2HalfToRGBA(vUv * (1.0 - round(texture2D(tex, vUv).x)));
        }`,
    })
  )
  const jumpFloodRender = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: {
        tex: { value: null },
        offset: { value: 0.0 },
        level: { value: 0.0 },
        maxSteps: { value: 0.0 },
      },
      vertexShader: /*glsl*/ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        }`,
      fragmentShader: /*glsl*/ `
        varying vec2 vUv;
        uniform sampler2D tex;
        uniform float offset;
        uniform float level;
        uniform float maxSteps;
        #include <packing>
        void main() {
          float closestDist = 9999999.9;
          vec2 closestPos = vec2(0.0);
          for (float x = -1.0; x <= 1.0; x += 1.0) {
            for (float y = -1.0; y <= 1.0; y += 1.0) {
              vec2 voffset = vUv;
              voffset += vec2(x, y) * vec2(${1 / clientWidth}, ${1 / clientHeight}) * offset;
              vec2 pos = unpackRGBATo2Half(texture2D(tex, voffset));
              float dist = distance(pos.xy, vUv);
              if(pos.x != 0.0 && pos.y != 0.0 && dist < closestDist) {
                closestDist = dist;
                closestPos = pos;
              }
            }
          }
          gl_FragColor = pack2HalfToRGBA(closestPos);
        }`,
    })
  )
  const distanceFieldRender = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: {
        tex: { value: null },
        size: { value: new THREE.Vector2(clientWidth, clientHeight) },
      },
      vertexShader: /*glsl*/ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        }`,
      fragmentShader: /*glsl*/ `
        varying vec2 vUv;
        uniform sampler2D tex;
        uniform vec2 size;
        #include <packing>
        void main() {
          gl_FragColor = vec4(distance(size * unpackRGBATo2Half(texture2D(tex, vUv)), size * vUv), 0.0, 0.0, 0.0);
        }`,
    })
  )
  const compositeRender = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: {
        inside: { value: insideRenderTargetFinal.texture },
        outside: { value: outsideRenderTargetFinal.texture },
        tex: { value: null },
      },
      vertexShader: /*glsl*/ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        }`,
      fragmentShader: /*glsl*/ `
        varying vec2 vUv;
        uniform sampler2D inside;
        uniform sampler2D outside;
        uniform sampler2D tex;
        #include <packing>
        void main() {
          float i = texture2D(inside, vUv).x;
          float o =texture2D(outside, vUv).x;
          if (texture2D(tex, vUv).x == 0.0) {
            gl_FragColor = vec4(o, 0.0, 0.0, 0.0);
          } else {
            gl_FragColor = vec4(-i, 0.0, 0.0, 0.0);
          }
        }`,
    })
  )

  return (image: THREE.Texture) => {
    let ft = finalTarget
    image.minFilter = THREE.NearestFilter
    image.magFilter = THREE.NearestFilter
    const uvRenderMaterial = uvRender.material as THREE.ShaderMaterial
    uvRenderMaterial.uniforms.tex.value = image
    renderer.setRenderTarget(outsideRenderTarget)
    uvRender.render(renderer)

    const passes = Math.ceil(Math.log(Math.max(clientWidth, clientHeight)) / Math.log(2.0))
    let lastTarget = outsideRenderTarget
    let target: THREE.WebGLRenderTarget = null!
    for (let i = 0; i < passes; i++) {
      const offset = Math.pow(2, passes - i - 1)
      target = lastTarget === outsideRenderTarget ? outsideRenderTarget2 : outsideRenderTarget
      const jfMaterial = jumpFloodRender.material as THREE.ShaderMaterial
      jfMaterial.uniforms.level.value = i
      jfMaterial.uniforms.maxSteps.value = passes
      jfMaterial.uniforms.offset.value = offset
      jfMaterial.uniforms.tex.value = lastTarget.texture
      renderer.setRenderTarget(target)
      jumpFloodRender.render(renderer)
      lastTarget = target
    }
    renderer.setRenderTarget(outsideRenderTargetFinal)
    ;(distanceFieldRender.material as THREE.ShaderMaterial).uniforms.tex.value = target.texture
    distanceFieldRender.render(renderer)
    ;(uvRenderInside.material as THREE.ShaderMaterial).uniforms.tex.value = image
    renderer.setRenderTarget(insideRenderTarget)
    uvRenderInside.render(renderer)
    lastTarget = insideRenderTarget

    for (let i = 0; i < passes; i++) {
      const offset = Math.pow(2, passes - i - 1)
      target = lastTarget === insideRenderTarget ? insideRenderTarget2 : insideRenderTarget
      const jfMaterial = jumpFloodRender.material as THREE.ShaderMaterial
      jfMaterial.uniforms.level.value = i
      jfMaterial.uniforms.maxSteps.value = passes
      jfMaterial.uniforms.offset.value = offset
      jfMaterial.uniforms.tex.value = lastTarget.texture
      renderer.setRenderTarget(target)
      jumpFloodRender.render(renderer)
      lastTarget = target
    }
    renderer.setRenderTarget(insideRenderTargetFinal)
    ;(distanceFieldRender.material as THREE.ShaderMaterial).uniforms.tex.value = target.texture
    distanceFieldRender.render(renderer)
    renderer.setRenderTarget(ft)
    ;(compositeRender.material as THREE.ShaderMaterial).uniforms.tex.value = image
    compositeRender.render(renderer)
    // Left as is: the only caller, the SDF layout effect, restores its binding with withRenderTarget.
    renderer.setRenderTarget(null)

    // Only the final target is kept, everything else was needed for this one run
    for (const target of [
      outsideRenderTarget,
      insideRenderTarget,
      outsideRenderTarget2,
      insideRenderTarget2,
      outsideRenderTargetFinal,
      insideRenderTargetFinal,
    ]) {
      target.dispose()
    }
    for (const quad of [uvRender, uvRenderInside, jumpFloodRender, distanceFieldRender, compositeRender]) {
      ;(quad.material as THREE.Material).dispose()
      quad.dispose()
    }
    return ft
  }
}
