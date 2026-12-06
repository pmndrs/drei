import * as React from 'react'
import { Raycaster as ThreeRaycaster } from '#three'
import type { Vector3 as ThreeVector3 } from '#three'
import { ThreeElements, Vector3 } from '@react-three/fiber'
import { useFrame, useThree } from '@react-three/fiber/extension'
import { Falsey } from 'utility-types'
import { ForwardRefComponent } from '../../../utils/ts-utils'
import { RaycasterHelper } from './RaycasterHelper'

export type RaycasterProps = Omit<ThreeElements['raycaster'], 'ref' | 'args' | 'object'> & {
  /** Origin of the ray, in world space */
  origin: Vector3
  /** Direction of the ray, in world space; normalised for you */
  direction: Vector3
  /** Nearest distance a hit is reported at. @default 0 */
  near?: number
  /** Farthest distance a hit is reported at. @default Infinity */
  far?: number
  /**
   * Draw a `RaycasterHelper` and test the ray against the scene every frame. `true`, or `[numberOfHitsToVisualize]`
   * (default 20). Falsey: no helper and no per-frame raycast.
   * @default false
   */
  helper?: Falsey | true | [numberOfHitsToVisualize?: number]
}

function setVector3(target: ThreeVector3, v: Vector3) {
  if (typeof v === 'number') target.setScalar(v)
  else if (Array.isArray(v)) target.set(v[0], v[1], v[2])
  else target.copy(v as ThreeVector3)
  return target
}

/**
 * A `THREE.Raycaster` with a declarative ray, and a `helper` prop that draws it and the scene objects it hits, tested
 * every frame. The ref is the raycaster.
 *
 * @example Basic usage
 * ```jsx
 * <Raycaster origin={[-4, 0, 0]} direction={[1, 0, 0]} near={1} far={8} helper />
 * ```
 *
 * @example Show at most 5 hits, and read the raycaster
 * ```jsx
 * const raycaster = useRef()
 * <Raycaster ref={raycaster} origin={[0, 5, 0]} direction={[0, -1, 0]} helper={[5]} />
 * ```
 */
export const Raycaster: ForwardRefComponent<RaycasterProps, ThreeRaycaster> = /* @__PURE__ */ React.forwardRef<
  ThreeRaycaster,
  RaycasterProps
>(function Raycaster({ origin, direction, near = 0, far = Infinity, helper = false, ...props }, fref) {
  const [raycaster] = React.useState(() => new ThreeRaycaster())
  React.useImperativeHandle(fref, () => raycaster, [raycaster])

  // THREE.Raycaster has no origin/direction properties: they live on its ray
  React.useLayoutEffect(() => {
    setVector3(raycaster.ray.origin, origin)
    setVector3(raycaster.ray.direction, direction).normalize()
    raycaster.near = near
    raycaster.far = far
  })

  const scene = useThree((state) => state.scene)
  const enabled = !!helper
  const hitCount = Array.isArray(helper) ? helper[0] : undefined
  const helperRef = React.useRef<RaycasterHelper | null>(null)

  React.useLayoutEffect(() => {
    if (!enabled) return
    const current = new RaycasterHelper(raycaster, hitCount)
    helperRef.current = current
    scene.add(current)
    return () => {
      helperRef.current = null
      scene.remove(current)
      current.dispose()
    }
  }, [enabled, hitCount, raycaster, scene])

  useFrame(() => {
    const current = helperRef.current
    if (!current) return
    // Reuse the hits array; the helper's own objects do not raycast
    current.hits.length = 0
    raycaster.intersectObjects(scene.children, true, current.hits)
    current.update()
  })

  return <primitive object={raycaster} {...props} />
})
