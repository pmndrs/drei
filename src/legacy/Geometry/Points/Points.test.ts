import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { PositionPoint } from './Points'

// Not part of `yarn test` yet (vitest.config.ts only includes test/canary). Run with:
//   npx vitest run --config /dev/null src/legacy/Geometry/Points/Points.test.ts --environment node

/** A THREE.Points holding <Point>s the way PointsInstances wires them, all drawn. */
function instances(points: [number, number, number][]) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3))
  geometry.drawRange.count = points.length
  const parent = new THREE.Points(geometry)
  const keys = points.map((position) => {
    const point = new PositionPoint()
    point.position.set(...position)
    const key = { current: point }
    point.instance.current = parent
    point.instanceKey = key
    parent.add(point)
    return key
  })
  parent.userData.instances = keys
  parent.updateMatrixWorld(true)
  return { parent, points: keys.map((key) => key.current) }
}

function castPoint(point: PositionPoint, from: THREE.Vector3, threshold = 0.1) {
  const raycaster = new THREE.Raycaster(from, new THREE.Vector3(0, 0, -1))
  raycaster.params.Points = { threshold }
  const hits: THREE.Intersection[] = []
  point.raycast(raycaster, hits)
  return hits
}

describe('Points (WebGL) <Point> raycast', () => {
  it('reports the hit point and distance in world space', () => {
    const { points } = instances([[1, 2, 3]])
    const [hit] = castPoint(points[0], new THREE.Vector3(1, 2, 10))
    expect(hit.point.toArray()).toEqual([1, 2, 3].map((v) => expect.closeTo(v)))
    expect(hit.distance).toBeCloseTo(7)
    expect(hit.index).toBe(0)
  })

  it('applies the parent transform once', () => {
    const { parent, points } = instances([[1, 0, 0]])
    parent.position.set(5, 0, 0)
    parent.updateMatrixWorld(true)
    expect(castPoint(points[0], new THREE.Vector3(1, 0, 10))).toHaveLength(0)
    const [hit] = castPoint(points[0], new THREE.Vector3(6, 0, 10))
    expect(hit.point.x).toBeCloseTo(6)
  })

  it('ignores the first point past drawRange.count', () => {
    const { parent, points } = instances([
      [0, 0, 0],
      [4, 0, 0],
    ])
    parent.geometry.drawRange.count = 1
    expect(castPoint(points[1], new THREE.Vector3(4, 0, 10))).toHaveLength(0)
    expect(castPoint(points[0], new THREE.Vector3(0, 0, 10))).toHaveLength(1)
  })
})
