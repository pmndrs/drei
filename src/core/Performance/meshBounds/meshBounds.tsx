import { Raycaster, Matrix4, Ray, Sphere, Vector3, Intersection } from '#three'

const _inverseMatrix = /* @__PURE__ */ new Matrix4()
const _ray = /* @__PURE__ */ new Ray()
const _sphere = /* @__PURE__ */ new Sphere()
const _vA = /* @__PURE__ */ new Vector3()

/**
 * An upper bound on how far `matrix` stretches a vector, to scale a bounding sphere by.
 * `Matrix4.getMaxScaleOnAxis` is too small when the axes are sheared, as they are for a rotated mesh in a
 * non-uniformly scaled parent. This is the square root of the largest absolute row sum of AᵀA, where A is
 * the linear part of `matrix`. The two are equal when the axes are orthogonal.
 */
function getMaxStretch(matrix: Matrix4) {
  const te = matrix.elements
  const xx = te[0] * te[0] + te[1] * te[1] + te[2] * te[2]
  const yy = te[4] * te[4] + te[5] * te[5] + te[6] * te[6]
  const zz = te[8] * te[8] + te[9] * te[9] + te[10] * te[10]
  const xy = Math.abs(te[0] * te[4] + te[1] * te[5] + te[2] * te[6])
  const xz = Math.abs(te[0] * te[8] + te[1] * te[9] + te[2] * te[10])
  const yz = Math.abs(te[4] * te[8] + te[5] * te[9] + te[6] * te[10])
  return Math.sqrt(Math.max(xx + xy + xz, xy + yy + yz, xz + yz + zz))
}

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
  _sphere.center.applyMatrix4(matrixWorld)
  _sphere.radius *= getMaxStretch(matrixWorld)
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
