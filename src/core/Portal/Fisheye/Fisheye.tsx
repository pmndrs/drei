/**
 * Event compute by Garrett Johnson https://twitter.com/garrettkjohnson
 * https://discourse.threejs.org/t/how-to-use-three-raycaster-with-a-sphere-projected-envmap/56803/10
 */

import * as THREE from '#three'
import * as React from 'react'
import { ThreeElements } from '@react-three/fiber'
import { useFrame, useThree } from '@react-three/fiber/extension'
import { RenderCubeTexture, RenderCubeTextureApi } from '../RenderCubeTexture/RenderCubeTexture'

export type FisheyeProps = ThreeElements['mesh'] & {
  /** Zoom factor, 0..1, 0 */
  zoom?: number
  /** Number of segments, 64 */
  segments?: number
  /** Cubemap resolution (for each of the 6 takes), null === full screen resolution, default: 896 */
  resolution?: number
  /** Children will be projected into the fisheye */
  children: React.ReactNode
  /** Optional render priority, defaults to 1 */
  renderPriority?: number
}

/**
 * Renders children into a fisheye projection that fills the screen.
 * Takes over system rendering with 6 cube-camera renders per frame.
 * Lower resolution improves performance.
 *
 * @example Basic fisheye
 * ```jsx
 * <Canvas camera={{ position: [0, 0, 5] }}>
 *   <Fisheye>
 *     <YourScene />
 *   </Fisheye>
 *   <OrbitControls />
 * </Canvas>
 * ```
 */
export function Fisheye({
  renderPriority = 1,
  zoom = 0,
  segments = 64,
  children,
  resolution = 896,
  ref,
  ...props
}: FisheyeProps) {
  const sphere = React.useRef<THREE.Mesh>(null!)
  React.useImperativeHandle(ref, () => sphere.current, [])
  const cubeApi = React.useRef<RenderCubeTextureApi>(null!)

  // This isn't more than a simple sphere and a fixed orthographic camera
  // pointing at it. A virtual scene is portalled into the environment map
  // of its material. The cube-camera filming that scene is being synced to
  // the portals default camera with the <UpdateCubeCamera> component.

  const { width, height } = useThree((state) => state.size)
  const renderer = useThree((state) => state.renderer)
  const [orthoC] = React.useState(() => new THREE.OrthographicCamera())

  React.useLayoutEffect(() => {
    orthoC.position.set(0, 0, 100)
    orthoC.zoom = 100
    orthoC.left = width / -2
    orthoC.right = width / 2
    orthoC.top = height / 2
    orthoC.bottom = height / -2
    orthoC.updateProjectionMatrix()
  }, [width, height])

  // On the WebGPU backend three ignores `isRenderTargetTexture`, the flag `flip` sets (#2824)
  React.useLayoutEffect(() => {
    if (renderer.coordinateSystem !== THREE.WebGPUCoordinateSystem) return
    const { position, normal } = sphere.current.geometry.attributes
    for (let i = 0; i < normal.count; i++) normal.setX(i, -position.getX(i))
    normal.needsUpdate = true
  }, [renderer, segments])

  const radius = (Math.sqrt(width * width + height * height) / 100) * (0.5 + zoom / 2)
  const normal = new THREE.Vector3()
  const sph = new THREE.Sphere(new THREE.Vector3(), radius)
  const normalMatrix = new THREE.Matrix3()

  const compute = React.useCallback(
    (event, state, prev) => {
      // Raycast from the render camera to the sphere and get the surface normal
      // of the point hit in world space of the sphere scene
      // We have to set the raycaster using the orthocam and pointer
      // to perform sphere interscetions.
      state.pointer.set((event.offsetX / state.size.width) * 2 - 1, -(event.offsetY / state.size.height) * 2 + 1)
      state.raycaster.setFromCamera(state.pointer, orthoC)
      if (!state.raycaster.ray.intersectSphere(sph, normal)) return
      else normal.normalize()
      // Get the matrix for transforming normals into world space
      normalMatrix.getNormalMatrix(cubeApi.current.camera.matrixWorld)
      // Get the ray
      cubeApi.current.camera.getWorldPosition(state.raycaster.ray.origin)
      state.raycaster.ray.direction.set(0, 0, 1).reflect(normal)
      state.raycaster.ray.direction.x *= -1 // flip across X to accommodate the "flip" of the env map
      state.raycaster.ray.direction.applyNormalMatrix(normalMatrix).multiplyScalar(-1)
      return undefined
    },
    [width, height]
  ) // fix things when resized #2165

  // An enabled job in the render phase turns off r3f's own render
  useFrame(() => renderer.render(sphere.current, orthoC), { phase: 'render', enabled: !!renderPriority })

  return (
    <>
      <mesh ref={sphere} {...props} scale={radius}>
        <sphereGeometry args={[1, segments, segments]} />
        <meshBasicMaterial>
          <RenderCubeTexture compute={compute} attach="envMap" flip resolution={resolution} ref={cubeApi}>
            {children}
            <UpdateCubeCamera api={cubeApi} />
          </RenderCubeTexture>
        </meshBasicMaterial>
      </mesh>
    </>
  )
}

function UpdateCubeCamera({ api }: { api: React.RefObject<RenderCubeTextureApi> }) {
  // Get portal camera from useThree (useFrame's state.camera is buggy in portals)
  const { camera: portalCamera } = useThree()

  const t = new THREE.Vector3()
  const r = new THREE.Quaternion()
  const s = new THREE.Vector3()
  const e = new THREE.Euler(0, Math.PI, 0)

  useFrame(() => {
    // Read out the camera's whereabouts from portalCamera
    portalCamera.matrixWorld.decompose(t, r, s)
    // Apply its position and rotation, flip the Y axis
    api.current.camera.position.copy(t)
    api.current.camera.quaternion.setFromEuler(e).premultiply(r)
  })

  return null
}
