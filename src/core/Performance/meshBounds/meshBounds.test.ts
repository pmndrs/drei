import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { meshBounds } from './meshBounds'

// Runs under `yarn test:canary` (vitest.config.ts maps `#three` to three).

/** A unit box that raycasts with meshBounds. Its bounding box is left null, as three leaves it. */
function box(name: string, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial())
  mesh.name = name
  mesh.raycast = meshBounds
  mesh.position.set(x, y, z)
  mesh.updateMatrixWorld(true)
  return mesh
}

/** Hits along -z from `from`, sorted by distance as Raycaster and r3f sort them. */
function cast(objects: THREE.Object3D[], from: [number, number, number], near = 0, far = Infinity) {
  const raycaster = new THREE.Raycaster(new THREE.Vector3(...from), new THREE.Vector3(0, 0, -1), near, far)
  return raycaster.intersectObjects(objects, false)
}

const closeTo = (values: number[]) => values.map((v) => expect.closeTo(v))

describe('meshBounds', () => {
  it('reports the hit point and distance in world space', () => {
    const mesh = box('box', 5, 0, 0)
    mesh.geometry.computeBoundingBox()
    const [hit] = cast([mesh], [5, 0, 10])
    expect(hit.point.toArray()).toEqual(closeTo([5, 0, 0.5]))
    expect(hit.distance).toBeCloseTo(9.5)
  })

  it('puts the nearer of two meshes on one ray first', () => {
    const near = box('near', 0, 0, 0)
    const far = box('far', 0, 0, -5)
    near.geometry.computeBoundingBox()
    far.geometry.computeBoundingBox()
    const hits = cast([far, near], [0, 0, 10])
    expect(hits.map((hit) => hit.object.name)).toEqual(['near', 'far'])
    expect(hits.map((hit) => hit.distance)).toEqual(closeTo([9.5, 14.5]))
  })

  it('tests the bounding box when the geometry has not computed it yet', () => {
    // 0.7 off-centre: inside the bounding sphere (radius 0.87) but outside the box
    const missed = box('missed', 5, 0, 0)
    expect(missed.geometry.boundingBox).toBeNull()
    expect(cast([missed], [5.7, 0, 10])).toHaveLength(0)

    const mesh = box('hit', 5, 0, 0)
    expect(mesh.geometry.boundingBox).toBeNull()
    const [hit] = cast([mesh], [5, 0, 10])
    expect(hit.point.toArray()).toEqual(closeTo([5, 0, 0.5]))
    expect(hit.distance).toBeCloseTo(9.5)
  })

  it('agrees with Mesh.raycast on a rotated, scaled box in a transformed parent', () => {
    const parent = new THREE.Group()
    parent.position.set(1, 2, -3)
    parent.rotation.set(0.3, 0.5, 0)
    parent.scale.setScalar(2)
    const mesh = box('box', 0.5, 0, 0)
    mesh.rotation.set(0, 0, 0.4)
    mesh.scale.set(1, 3, 0.5)
    parent.add(mesh)
    parent.updateMatrixWorld(true)
    mesh.geometry.computeBoundingBox()

    const raycaster = new THREE.Raycaster(new THREE.Vector3(2.2, 2.5, 10), new THREE.Vector3(0, 0, -1))
    // On a box the bounding box is the geometry, so three's triangle test is the reference
    const exact: THREE.Intersection[] = []
    THREE.Mesh.prototype.raycast.call(mesh, raycaster, exact)
    expect(exact).toHaveLength(1)

    const [hit] = raycaster.intersectObject(mesh, false)
    expect(hit.point.toArray()).toEqual(closeTo(exact[0].point.toArray()))
    expect(hit.distance).toBeCloseTo(exact[0].distance)
  })

  // Mesh.raycast is no reference here: its own sphere check drops this ray
  it.each([
    ['stretched', 10],
    ['mirrored', -10],
  ])('hits a rotated box that a %s parent shears', (_, scaleX) => {
    const parent = new THREE.Group()
    parent.scale.set(scaleX, 1, 1)
    const mesh = box('box', 0, 0, 0)
    mesh.rotation.z = Math.PI / 4
    parent.add(mesh)
    parent.updateMatrixWorld(true)

    // the box reaches x = 7.07
    const hits = cast([mesh], [6.8, 0, 10])
    expect(hits).toHaveLength(1)
    expect(hits[0].point.toArray()).toEqual(closeTo([6.8, 0, 0.5]))
    expect(hits[0].distance).toBeCloseTo(9.5)
    expect(cast([mesh], [7.2, 0, 10])).toHaveLength(0)
  })

  it('drops hits outside raycaster.near and raycaster.far, as Mesh.raycast does', () => {
    const mesh = box('box', 0, 0, 0)
    mesh.geometry.computeBoundingBox()
    // the hit is 9.5 from the ray origin
    expect(cast([mesh], [0, 0, 10], 0, 9)).toHaveLength(0)
    expect(cast([mesh], [0, 0, 10], 10)).toHaveLength(0)
    expect(cast([mesh], [0, 0, 10], 9, 10)).toHaveLength(1)
  })
})
