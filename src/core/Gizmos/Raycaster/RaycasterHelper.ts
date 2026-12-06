import {
  BufferGeometry,
  Float32BufferAttribute,
  InstancedMesh,
  Line,
  LineBasicMaterial,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Quaternion,
  SphereGeometry,
  Vector3,
} from '#three'
import type { BufferAttribute, ColorRepresentation, Intersection, Raycaster } from '#three'

// Adapted from @gsimone/three-raycaster-helper (MIT), which drei used to reach through three-stdlib.
// Only Mesh, Line and InstancedMesh with basic materials, so it draws on both WebGLRenderer and WebGPURenderer.

/** Length drawn for a ray whose `far` is `Infinity`. */
const UNBOUNDED_LENGTH = 1000

const _m = new Matrix4()
const _q = new Quaternion()
const _z = new Vector3(0, 0, 1)

const noRaycast = () => null

export type RaycasterHelperColors = {
  near: ColorRepresentation
  far: ColorRepresentation
  originToNear: ColorRepresentation
  nearToFar: ColorRepresentation
  /** Origin sphere colour: `[when hitting, when missing]` */
  origin: [ColorRepresentation, ColorRepresentation]
}

function segment() {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(6, 3))
  return new Line(geometry, new LineBasicMaterial())
}

/**
 * Visualises a `THREE.Raycaster`: its origin, the `near` and `far` planes, the ray between them and the points in
 * `hits`. Set `hits` and call `update()` each frame; `<Raycaster helper>` does both.
 */
export class RaycasterHelper extends Object3D {
  raycaster: Raycaster
  /** Intersections to draw, nearest first. `update()` reads it; nothing in the helper fills it. */
  hits: Intersection[] = []

  origin: Mesh<SphereGeometry, MeshBasicMaterial>
  near: Line<BufferGeometry, LineBasicMaterial>
  far: Line<BufferGeometry, LineBasicMaterial>
  nearToFar: Line<BufferGeometry, LineBasicMaterial>
  originToNear: Line<BufferGeometry, LineBasicMaterial>
  hitPoints: InstancedMesh<SphereGeometry, MeshBasicMaterial>

  colors: RaycasterHelperColors = {
    near: 0xffffff,
    far: 0xffffff,
    originToNear: 0x333333,
    nearToFar: 0xffffff,
    origin: [0x0eec82, 0xff005b],
  }

  constructor(
    raycaster: Raycaster,
    public numberOfHitsToVisualize = 20
  ) {
    super()
    this.name = 'RaycasterHelper'
    this.raycaster = raycaster

    this.origin = new Mesh(new SphereGeometry(0.04, 32), new MeshBasicMaterial())
    this.origin.name = 'RaycasterHelper_origin'

    // A closed square, drawn as a Line: WebGPURenderer has no LineLoop
    const size = 0.1
    const square = new BufferGeometry()
    // prettier-ignore
    square.setAttribute('position', new Float32BufferAttribute([
      -size, size, 0,
      size, size, 0,
      size, -size, 0,
      -size, -size, 0,
      -size, size, 0,
    ], 3))

    this.near = new Line(square, new LineBasicMaterial())
    this.near.name = 'RaycasterHelper_near'
    this.far = new Line(square, new LineBasicMaterial())
    this.far.name = 'RaycasterHelper_far'

    this.nearToFar = segment()
    this.nearToFar.name = 'RaycasterHelper_nearToFar'
    this.originToNear = segment()
    this.originToNear.name = 'RaycasterHelper_originToNear'

    this.hitPoints = new InstancedMesh(new SphereGeometry(0.04), new MeshBasicMaterial(), numberOfHitsToVisualize)
    this.hitPoints.name = 'RaycasterHelper_hits'
    this.hitPoints.count = 0

    this.add(this.nearToFar, this.originToNear, this.near, this.far, this.origin, this.hitPoints)

    this.traverse((child) => {
      // The helper must never be hit by the ray it draws, or by pointer events
      child.raycast = noRaycast
      // The segments and hit points move every frame; a bounding sphere computed once would cull them
      child.frustumCulled = false
    })

    this.setColors()
  }

  /** Merge `colors` into `this.colors` and apply them. */
  setColors(colors?: Partial<RaycasterHelperColors>) {
    Object.assign(this.colors, colors)
    this.near.material.color.set(this.colors.near)
    this.far.material.color.set(this.colors.far)
    this.nearToFar.material.color.set(this.colors.nearToFar)
    this.originToNear.material.color.set(this.colors.originToNear)
    this.origin.material.color.set(this.colors.origin[this.hits.length > 0 ? 0 : 1])
  }

  update() {
    const { ray, near, far } = this.raycaster
    const bounded = Number.isFinite(far)

    this.origin.position.copy(ray.origin)
    this.near.position.copy(ray.origin).addScaledVector(ray.direction, near)
    this.far.position.copy(ray.origin).addScaledVector(ray.direction, bounded ? far : near + UNBOUNDED_LENGTH)
    this.far.visible = bounded

    // Face the planes along the ray (lookAt(origin) degenerates when near is 0)
    _q.setFromUnitVectors(_z, ray.direction)
    this.near.quaternion.copy(_q)
    this.far.quaternion.copy(_q)

    const a = this.originToNear.geometry.getAttribute('position') as BufferAttribute
    a.setXYZ(0, ray.origin.x, ray.origin.y, ray.origin.z)
    a.setXYZ(1, this.near.position.x, this.near.position.y, this.near.position.z)
    a.needsUpdate = true

    const b = this.nearToFar.geometry.getAttribute('position') as BufferAttribute
    b.setXYZ(0, this.near.position.x, this.near.position.y, this.near.position.z)
    b.setXYZ(1, this.far.position.x, this.far.position.y, this.far.position.z)
    b.needsUpdate = true

    const count = Math.min(this.hits.length, this.numberOfHitsToVisualize)
    for (let i = 0; i < count; i++) {
      const { point } = this.hits[i]
      this.hitPoints.setMatrixAt(i, _m.makeTranslation(point.x, point.y, point.z))
    }
    this.hitPoints.count = count
    this.hitPoints.instanceMatrix.needsUpdate = true

    this.origin.material.color.set(this.colors.origin[this.hits.length > 0 ? 0 : 1])
  }

  dispose() {
    this.origin.geometry.dispose()
    this.origin.material.dispose()
    this.near.geometry.dispose() // shared with far
    this.near.material.dispose()
    this.far.material.dispose()
    this.nearToFar.geometry.dispose()
    this.nearToFar.material.dispose()
    this.originToNear.geometry.dispose()
    this.originToNear.material.dispose()
    this.hitPoints.geometry.dispose()
    this.hitPoints.material.dispose()
    this.hitPoints.dispose()
  }
}
