//* Points - WebGPU Implementation ==============================
// WebGPU point primitives are always 1px (three: "with both backends"), so `size`,
// `sizeAttenuation` and PointMaterial's circle could never show on a THREE.Points.
// This draws the cloud the way three documents for sized points on WebGPU: one
// THREE.Sprite, instanced once per point, with a PointsNodeMaterial-compatible material.
//
// - The geometry is an InstancedBufferGeometry: a unit quad (position, uv, index) plus
//   per-instance `instancePosition`, `color` and `size` attributes.
// - The material's positionNode is pointed at `instancePosition`. That is the only
//   thing Points changes on a material, and only when the material has none of its own.
//   Plain <pointsMaterial> works too: the renderer converts it to PointsNodeMaterial
//   and copies positionNode across.
// - `color` is picked up by NodeMaterial when `vertexColors` is set, as on WebGL.
//   `size` is uploaded but, as on WebGL, PointsMaterial ignores it; read it in a
//   custom material with `sizeNode = attribute('size')`.
// - A Sprite raycasts as one quad and frustum-culls on its origin, so raycasting is
//   reimplemented per point (Points.raycast semantics) and frustum culling is off by
//   default. With `frustumCulled` the cloud is culled on the bounding sphere of its
//   points (three >= 0.186, where objects cull through intersectsFrustum()).

import * as THREE from 'three/webgpu'
import * as React from 'react'
import { ThreeElement, ThreeElements, extend, useFrame } from '@react-three/fiber'
import { attribute, vec3 } from 'three/tsl'
import { ForwardRefComponent } from '../../../utils/ts-utils'

declare module '@react-three/fiber' {
  interface ThreeElements {
    positionPointWebGPU: ThreeElement<typeof PositionPoint>
  }
}

//* Geometry & material plumbing ==============================

/** @internal exported for tests */
export const INSTANCE_POSITION = 'instancePosition'

const _box = /* @__PURE__ */ new THREE.Box3()
const _vertex = /* @__PURE__ */ new THREE.Vector3()

function readInstance(positions: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, index: number) {
  return _vertex.set(positions.getX(index), positions.getY(index), positions.itemSize > 2 ? positions.getZ(index) : 0)
}

/**
 * The geometry of a WebGPU `<Points>`: a unit quad drawn once per point. Its bounding
 * sphere covers the drawn points (`instancePosition`, up to `instanceCount`) rather than
 * the quad, so it is what `frustumCulled` tests against.
 */
export class PointsGeometry extends THREE.InstancedBufferGeometry {
  computeBoundingSphere() {
    const sphere = (this.boundingSphere ??= new THREE.Sphere())
    const positions = this.getAttribute(INSTANCE_POSITION)
    const count = positions ? Math.min(this.instanceCount, positions.count) : 0
    if (count === 0) {
      sphere.makeEmpty()
      return
    }

    _box.makeEmpty()
    for (let i = 0; i < count; i++) _box.expandByPoint(readInstance(positions, i))
    _box.getCenter(sphere.center)

    let maxRadiusSq = 0
    for (let i = 0; i < count; i++) {
      maxRadiusSq = Math.max(maxRadiusSq, sphere.center.distanceToSquared(readInstance(positions, i)))
    }
    sphere.radius = Math.sqrt(maxRadiusSq)
  }
}

/** Unit quad matching THREE.Sprite's own geometry, as an instanced geometry. @internal */
export function createQuadGeometry(): PointsGeometry {
  const geometry = new PointsGeometry()
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)
  )
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2))
  return geometry
}

export function instanced(array: Float32Array, itemSize: number) {
  const attr = new THREE.InstancedBufferAttribute(array, itemSize)
  attr.setUsage(THREE.DynamicDrawUsage)
  return attr
}

const positionNodes = {
  2: /* @__PURE__ */ vec3(attribute<'vec2'>(INSTANCE_POSITION, 'vec2'), 0),
  3: /* @__PURE__ */ attribute<'vec3'>(INSTANCE_POSITION, 'vec3'),
}
const ownNodes = new Set<unknown>(Object.values(positionNodes))

type PositionedMaterial = THREE.Material & { positionNode?: THREE.Node | null }

/** Point the material at the instance positions, unless it brought its own positionNode. @internal */
export function bindPositionNode(material: THREE.Material | THREE.Material[], stride: 2 | 3) {
  for (const m of Array.isArray(material) ? material : [material]) {
    const mat = m as PositionedMaterial
    const current = mat.positionNode ?? null
    if (current !== null && !ownNodes.has(current)) continue
    if (current === positionNodes[stride]) continue
    mat.positionNode = positionNodes[stride]
    mat.needsUpdate = true
  }
}

/** Default material, mirroring THREE.Points' default PointsMaterial. */
function useDefaultMaterial() {
  const [material] = React.useState(() => new THREE.PointsNodeMaterial())
  React.useEffect(() => () => material.dispose(), [material])
  return material
}

//* Raycasting ==============================

const _inverseMatrix = /* @__PURE__ */ new THREE.Matrix4()
const _ray = /* @__PURE__ */ new THREE.Ray()
const _sphere = /* @__PURE__ */ new THREE.Sphere()
const _position = /* @__PURE__ */ new THREE.Vector3()
const _point = /* @__PURE__ */ new THREE.Vector3()

/** THREE.Points.raycast, reading `instancePosition` up to `instanceCount`. @internal */
export function raycastInstances(this: THREE.Sprite, raycaster: THREE.Raycaster, intersects: THREE.Intersection[]) {
  const geometry = this.geometry as THREE.InstancedBufferGeometry
  const positions = geometry.getAttribute(INSTANCE_POSITION) as THREE.InstancedBufferAttribute | undefined
  if (!positions) return

  const threshold = raycaster.params.Points?.threshold ?? 1
  _inverseMatrix.copy(this.matrixWorld).invert()
  _ray.copy(raycaster.ray).applyMatrix4(_inverseMatrix)
  const localThreshold = threshold / ((this.scale.x + this.scale.y + this.scale.z) / 3)
  const localThresholdSq = localThreshold * localThreshold

  const count = Math.min(geometry.instanceCount, positions.count)
  for (let index = 0; index < count; index++) {
    _position.set(positions.getX(index), positions.getY(index), positions.itemSize > 2 ? positions.getZ(index) : 0)
    const distanceToRaySq = _ray.distanceSqToPoint(_position)
    if (distanceToRaySq >= localThresholdSq) continue

    _ray.closestPointToPoint(_position, _point)
    _point.applyMatrix4(this.matrixWorld)
    const distance = raycaster.ray.origin.distanceTo(_point)
    if (distance < raycaster.near || distance > raycaster.far) continue

    intersects.push({
      distance,
      distanceToRay: Math.sqrt(distanceToRaySq),
      point: _point.clone(),
      index,
      face: null,
      faceIndex: null,
      barycoord: null,
      object: this,
    })
  }
}

//* Frustum culling ==============================

const _cullSphere = /* @__PURE__ */ new THREE.Sphere()

/**
 * Culls the cloud on the bounding sphere of its points; a Sprite culls on its own origin.
 * The renderer calls this from three 0.186 on, and only when `frustumCulled` is set.
 * The sphere is the geometry's, so it is computed once: after moving points in a buffer,
 * call `geometry.computeBoundingSphere()`. Point size is not included, as on THREE.Points.
 * @internal
 */
export function intersectsFrustumInstances(this: THREE.Sprite, frustum: THREE.Frustum | THREE.FrustumArray) {
  const geometry = this.geometry
  if (geometry.boundingSphere === null) geometry.computeBoundingSphere()
  const sphere = geometry.boundingSphere!
  if (sphere.isEmpty()) return false
  return frustum.intersectsSphere(_cullSphere.copy(sphere).applyMatrix4(this.matrixWorld))
}

//* Instances ==============================

type Api = {
  getParent: () => React.RefObject<THREE.Sprite>
  subscribe: (ref) => void
}

export type PointsInstancesProps = Omit<ThreeElements['sprite'], 'ref' | 'geometry'> & {
  range?: number
  limit?: number
}

export class PositionPoint extends THREE.Group {
  size: number
  color: THREE.Color
  instance: React.RefObject<THREE.Sprite | undefined>
  instanceKey: React.RefObject<PositionPoint | undefined>
  constructor() {
    super()
    this.size = 0
    this.color = new THREE.Color('white')
    this.instance = { current: undefined }
    this.instanceKey = { current: undefined }
  }

  // This will allow the virtual instance have bounds
  get geometry() {
    return this.instance.current?.geometry
  }

  raycast(raycaster: THREE.Raycaster, intersects: THREE.Intersection[]) {
    const parent = this.instance.current
    if (!parent || !parent.geometry) return
    const instanceId = parent.userData.instances.indexOf(this.instanceKey)
    // If the instance wasn't found or isn't drawn (past the parent's instanceCount), bail out
    if (instanceId === -1 || instanceId >= (parent.geometry as THREE.InstancedBufferGeometry).instanceCount) return

    const threshold = raycaster.params.Points?.threshold ?? 1
    _sphere.set(this.getWorldPosition(_position), threshold)
    if (raycaster.ray.intersectsSphere(_sphere) === false) return

    // Test in the parent's space, where the point is drawn: the same transform useFrame
    // applies when it writes the point into the buffer, and the space THREE.Points tests in.
    _inverseMatrix.copy(parent.matrixWorld).invert()
    _ray.copy(raycaster.ray).applyMatrix4(_inverseMatrix)
    _position.applyMatrix4(_inverseMatrix)

    const localThreshold = threshold / ((parent.scale.x + parent.scale.y + parent.scale.z) / 3)
    const localThresholdSq = localThreshold * localThreshold
    const rayPointDistanceSq = _ray.distanceSqToPoint(_position)

    if (rayPointDistanceSq < localThresholdSq) {
      const intersectPoint = new THREE.Vector3()
      _ray.closestPointToPoint(_position, intersectPoint)
      intersectPoint.applyMatrix4(parent.matrixWorld)
      const distance = raycaster.ray.origin.distanceTo(intersectPoint)
      if (distance < raycaster.near || distance > raycaster.far) return
      intersects.push({
        distance: distance,
        distanceToRay: Math.sqrt(rayPointDistanceSq),
        point: intersectPoint,
        index: instanceId,
        face: null,
        object: this,
      })
    }
  }
}

let i, positionRef
const context = /* @__PURE__ */ React.createContext<Api>(null!)
const parentMatrix = /* @__PURE__ */ new THREE.Matrix4()
const position = /* @__PURE__ */ new THREE.Vector3()

/**
 * Instance implementation, relies on react + context to update the attributes based on the children of this component
 */
const PointsInstances: ForwardRefComponent<PointsInstancesProps, THREE.Sprite> = /* @__PURE__ */ React.forwardRef<
  THREE.Sprite,
  PointsInstancesProps
>(({ children, range, limit = 1000, ...props }, ref) => {
  const parentRef = React.useRef<THREE.Sprite>(null!)
  React.useImperativeHandle(ref, () => parentRef.current, [])
  const [refs, setRefs] = React.useState<React.RefObject<PositionPoint>[]>([])
  const defaultMaterial = useDefaultMaterial()
  const [geometry] = React.useState(() => {
    const geometry = createQuadGeometry()
    geometry.setAttribute(INSTANCE_POSITION, instanced(new Float32Array(limit * 3), 3))
    geometry.setAttribute(
      'color',
      instanced(
        Float32Array.from({ length: limit * 3 }, () => 1),
        3
      )
    )
    geometry.setAttribute(
      'size',
      instanced(
        Float32Array.from({ length: limit }, () => 1),
        1
      )
    )
    geometry.instanceCount = 0
    return geometry
  })
  React.useEffect(() => () => geometry.dispose(), [geometry])

  React.useLayoutEffect(() => bindPositionNode(parentRef.current.material, 3))

  useFrame(() => {
    const parent = parentRef.current
    bindPositionNode(parent.material, 3)
    parent.updateMatrix()
    parent.updateMatrixWorld()
    parentMatrix.copy(parent.matrixWorld).invert()

    geometry.instanceCount = Math.min(limit, range !== undefined ? range : limit, refs.length)

    const positions = geometry.getAttribute(INSTANCE_POSITION) as THREE.InstancedBufferAttribute
    const colors = geometry.getAttribute('color') as THREE.InstancedBufferAttribute
    const sizes = geometry.getAttribute('size') as THREE.InstancedBufferAttribute
    for (i = 0; i < refs.length; i++) {
      positionRef = refs[i].current
      positionRef.getWorldPosition(position).applyMatrix4(parentMatrix)
      position.toArray(positions.array, i * 3)
      positionRef.matrixWorldNeedsUpdate = true
      positionRef.color.toArray(colors.array, i * 3)
      sizes.array[i] = positionRef.size
    }
    if (refs.length) {
      positions.needsUpdate = true
      colors.needsUpdate = true
      sizes.needsUpdate = true
    }
    // The points were just rewritten, so the sphere frustum culling tests is stale
    if (parent.frustumCulled) geometry.computeBoundingSphere()
  })

  const api: Api = React.useMemo(
    () => ({
      getParent: () => parentRef,
      subscribe: (ref) => {
        setRefs((refs) => [...refs, ref])
        return () => setRefs((refs) => refs.filter((item) => item.current !== ref.current))
      },
    }),
    []
  )

  return (
    <sprite
      userData={{ instances: refs }}
      matrixAutoUpdate={false}
      ref={parentRef}
      raycast={() => null}
      frustumCulled={false}
      intersectsFrustum={intersectsFrustumInstances}
      geometry={geometry}
      material={defaultMaterial}
      {...props}
    >
      <context.Provider value={api}>{children}</context.Provider>
    </sprite>
  )
})

/**
 * Individual point instance within a Points component.
 *
 * @example Basic usage
 * ```jsx
 * <Points>
 *   <Point position={[0, 0, 0]} color="red" />
 *   <Point position={[1, 1, 0]} color="blue" />
 * </Points>
 * ```
 */
export const Point: ForwardRefComponent<ThreeElements['positionPointWebGPU'], PositionPoint> =
  /* @__PURE__ */ React.forwardRef(({ children, ...props }: ThreeElements['positionPointWebGPU'], ref) => {
    React.useMemo(() => extend({ PositionPointWebGPU: PositionPoint }), [])
    const group = React.useRef<PositionPoint>(null!)
    React.useImperativeHandle(ref, () => group.current, [])
    const { subscribe, getParent } = React.useContext(context)
    React.useLayoutEffect(() => subscribe(group), [])
    return (
      <positionPointWebGPU instance={getParent()} instanceKey={group as any} ref={group} {...props}>
        {children}
      </positionPointWebGPU>
    )
  })

//* Buffer ==============================

/**
 * Buffer implementation, relies on complete buffers of the correct number, leaves it to the user to update them
 */
export type PointsBuffersProps = Omit<ThreeElements['sprite'], 'geometry'> & {
  // a buffer containing all points position
  positions: Float32Array
  colors?: Float32Array
  sizes?: Float32Array
  // The size of the points in the buffer
  stride?: 2 | 3
}

export const PointsBuffer: ForwardRefComponent<PointsBuffersProps, THREE.Sprite> = /* @__PURE__ */ React.forwardRef<
  THREE.Sprite,
  PointsBuffersProps
>(({ children, positions, colors, sizes, stride = 3, ...props }, forwardedRef) => {
  const pointsRef = React.useRef<THREE.Sprite>(null!)
  React.useImperativeHandle(forwardedRef, () => pointsRef.current, [])
  const defaultMaterial = useDefaultMaterial()

  const geometry = React.useMemo(() => {
    const geometry = createQuadGeometry()
    geometry.setAttribute(INSTANCE_POSITION, instanced(positions, stride))
    if (colors) geometry.setAttribute('color', instanced(colors, 3))
    if (sizes) geometry.setAttribute('size', instanced(sizes, 1))
    geometry.instanceCount = positions.length / stride
    return geometry
  }, [positions, colors, sizes, stride])
  React.useEffect(() => () => geometry.dispose(), [geometry])

  React.useLayoutEffect(() => bindPositionNode(pointsRef.current.material, stride))

  useFrame(() => {
    bindPositionNode(pointsRef.current.material, stride)
    geometry.getAttribute(INSTANCE_POSITION).needsUpdate = true
    if (colors) geometry.getAttribute('color').needsUpdate = true
    if (sizes) geometry.getAttribute('size').needsUpdate = true
  })

  return (
    <sprite
      ref={pointsRef}
      raycast={raycastInstances}
      frustumCulled={false}
      intersectsFrustum={intersectsFrustumInstances}
      geometry={geometry}
      material={defaultMaterial}
      {...props}
    >
      {children}
    </sprite>
  )
})

/**
 * High-performance point cloud renderer.
 * Accepts either buffer data or declarative Point children.
 *
 * On WebGPU this renders one instanced THREE.Sprite rather than a THREE.Points,
 * because WebGPU point primitives are always 1px. The ref is that Sprite.
 *
 * Frustum culling is off by default. Pass `frustumCulled` to cull the cloud on the
 * bounding sphere of its points (three 0.186 or later). With `<Point>` children the
 * sphere follows them. With buffers it is computed once per set of arrays, as on
 * THREE.Points: after moving points, call `ref.current.geometry.computeBoundingSphere()`.
 *
 * @example With buffers
 * ```jsx
 * // Create the array once (outside render, or in useState/useMemo): a new
 * // array on every render rebuilds the buffers.
 * const positions = new Float32Array([0,0,0, 1,1,0])
 *
 * <Points positions={positions} />
 * ```
 *
 * @example Declarative
 * ```jsx
 * <Points>
 *   <Point position={[0, 0, 0]} />
 * </Points>
 * ```
 */
export const Points: ForwardRefComponent<PointsBuffersProps | PointsInstancesProps, THREE.Sprite> =
  /* @__PURE__ */ React.forwardRef<THREE.Sprite, PointsBuffersProps | PointsInstancesProps>((props, forwardedRef) => {
    if ((props as PointsBuffersProps).positions instanceof Float32Array) {
      return <PointsBuffer {...(props as PointsBuffersProps)} ref={forwardedRef} />
    } else return <PointsInstances {...(props as PointsInstancesProps)} ref={forwardedRef} />
  })
