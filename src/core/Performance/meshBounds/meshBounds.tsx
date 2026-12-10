import { Raycaster, Matrix4, Ray, Sphere, Vector3, Intersection } from '#three'

const _inverseMatrix = /* @__PURE__ */ new Matrix4()
const _ray = /* @__PURE__ */ new Ray()
const _sphere = /* @__PURE__ */ new Sphere()
const _vA = /* @__PURE__ */ new Vector3()

/**
 * Fast raycasting using bounding box/sphere instead of full geometry.
 * Assign to mesh.raycast for faster hit-testing on complex meshes.
 *
 * @example
 * ```jsx
 * <mesh raycast={meshBounds} />
 * ```
 */
export function meshBounds(raycaster: Raycaster, intersects: Intersection[]) {
  const geometry = this.geometry
  const material = this.material
  const matrixWorld = this.matrixWorld
  if (material === undefined) return
  // Checking boundingSphere distance to ray
  if (geometry.boundingSphere === null) geometry.computeBoundingSphere()
  _sphere.copy(geometry.boundingSphere)
  _sphere.applyMatrix4(matrixWorld)
  if (raycaster.ray.intersectsSphere(_sphere) === false) return
  _inverseMatrix.copy(matrixWorld).invert()
  _ray.copy(raycaster.ray).applyMatrix4(_inverseMatrix)
  // The box test is the hit test here, so unlike in Mesh.raycast it cannot be skipped
  if (geometry.boundingBox === null) geometry.computeBoundingBox()
  if (_ray.intersectBox(geometry.boundingBox, _vA) === null) return
  // The hit is in local space; report it in world space, as Mesh.raycast does
  _vA.applyMatrix4(matrixWorld)
  const distance = raycaster.ray.origin.distanceTo(_vA)
  if (distance < raycaster.near || distance > raycaster.far) return
  intersects.push({
    distance,
    point: _vA.clone(),
    object: this,
  })
}
