import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import {
  INSTANCE_POSITION,
  PositionPoint,
  bindPositionNode,
  createQuadGeometry,
  instanced,
  intersectsFrustumInstances,
  raycastInstances,
} from './Points'

// Not part of `yarn test` yet (vitest.config.ts only includes test/canary). Run with:
//   npx vitest run --config /dev/null src/webgpu/Geometry/Points/Points.test.ts --environment node

function cloud(positions: number[], stride: 2 | 3 = 3) {
  const geometry = createQuadGeometry()
  geometry.setAttribute(INSTANCE_POSITION, instanced(new Float32Array(positions), stride))
  geometry.instanceCount = positions.length / stride
  const sprite = new THREE.Sprite(new THREE.PointsNodeMaterial())
  sprite.geometry = geometry
  sprite.updateMatrixWorld()
  return sprite
}

function castDownZ(sprite: THREE.Sprite, x: number, y: number, threshold = 0.1) {
  const raycaster = new THREE.Raycaster(new THREE.Vector3(x, y, 10), new THREE.Vector3(0, 0, -1))
  raycaster.params.Points = { threshold }
  const hits: THREE.Intersection[] = []
  raycastInstances.call(sprite, raycaster, hits)
  return hits
}

describe('Points (WebGPU) geometry', () => {
  it('is a unit quad like THREE.Sprite, drawn once per point', () => {
    const geometry = createQuadGeometry()
    expect(geometry.isInstancedBufferGeometry).toBe(true)
    expect(geometry.index!.count).toBe(6)
    expect(geometry.getAttribute('position').count).toBe(4)
    expect(geometry.getAttribute('uv').count).toBe(4)
  })

  it('stores per-point data as instanced attributes', () => {
    const attr = instanced(new Float32Array(9), 3)
    expect(attr.isInstancedBufferAttribute).toBe(true)
    expect(attr.count).toBe(3)
  })
})

describe('Points (WebGPU) raycast', () => {
  it('hits the point under the ray, not the sprite quad at the origin', () => {
    const sprite = cloud([0, 0, 0, 2, 0, 0, 4, 0, 0])
    const hits = castDownZ(sprite, 4, 0)
    expect(hits).toHaveLength(1)
    expect(hits[0].index).toBe(2)
    expect(hits[0].object).toBe(sprite)
    expect(hits[0].point.x).toBeCloseTo(4)
  })

  it('misses outside the threshold', () => {
    expect(castDownZ(cloud([0, 0, 0]), 0.5, 0, 0.1)).toHaveLength(0)
    expect(castDownZ(cloud([0, 0, 0]), 0.05, 0, 0.1)).toHaveLength(1)
  })

  it('ignores points past instanceCount, as THREE.Points ignores points past drawRange', () => {
    const sprite = cloud([0, 0, 0, 4, 0, 0])
    ;(sprite.geometry as THREE.InstancedBufferGeometry).instanceCount = 1
    expect(castDownZ(sprite, 4, 0)).toHaveLength(0)
    expect(castDownZ(sprite, 0, 0)).toHaveLength(1)
  })

  it('reads stride-2 positions with z = 0', () => {
    const sprite = cloud([0, 0, 3, 1], 2)
    const hits = castDownZ(sprite, 3, 1)
    expect(hits).toHaveLength(1)
    expect(hits[0].index).toBe(1)
    expect(hits[0].point.z).toBeCloseTo(0)
  })

  it('applies the object transform', () => {
    const sprite = cloud([1, 0, 0])
    sprite.position.set(5, 0, 0)
    sprite.updateMatrixWorld()
    expect(castDownZ(sprite, 1, 0)).toHaveLength(0)
    expect(castDownZ(sprite, 6, 0)).toHaveLength(1)
  })
})

/** A sprite holding <Point>s the way PointsInstances wires them, all drawn. */
function instances(points: [number, number, number][]) {
  const sprite = cloud(points.flat())
  const keys = points.map((position) => {
    const point = new PositionPoint()
    point.position.set(...position)
    const key = { current: point }
    point.instance.current = sprite
    point.instanceKey = key
    sprite.add(point)
    return key
  })
  sprite.userData.instances = keys
  sprite.updateMatrixWorld(true)
  return { sprite, points: keys.map((key) => key.current) }
}

function castPoint(point: PositionPoint, from: THREE.Vector3, threshold = 0.1) {
  const raycaster = new THREE.Raycaster(from, new THREE.Vector3(0, 0, -1))
  raycaster.params.Points = { threshold }
  const hits: THREE.Intersection[] = []
  point.raycast(raycaster, hits)
  return hits
}

describe('Points (WebGPU) frustum culling', () => {
  // A camera at the origin looking down -z
  function frustum() {
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
    camera.updateMatrixWorld()
    return new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    )
  }

  it('bounds the points, not the unit quad', () => {
    const { geometry } = cloud([10, 0, 0, 14, 0, 0])
    geometry.computeBoundingSphere()
    expect(geometry.boundingSphere!.center.toArray()).toEqual([12, 0, 0])
    expect(geometry.boundingSphere!.radius).toBeCloseTo(2)
  })

  it('bounds only the drawn points, and stride-2 points at z = 0', () => {
    const sprite = cloud([1, 1, 3, 1, 100, 100], 2)
    sprite.geometry.instanceCount = 2
    sprite.geometry.computeBoundingSphere()
    expect(sprite.geometry.boundingSphere!.center.toArray()).toEqual([2, 1, 0])
    expect(sprite.geometry.boundingSphere!.radius).toBeCloseTo(1)
  })

  it('keeps a cloud whose points are in view although its origin is not', () => {
    const sprite = cloud([500, 0, -10, 501, 0, -10])
    sprite.position.set(-500, 0, 0)
    sprite.updateMatrixWorld()
    // Sprite's own test looks at the origin, which is far outside
    expect(frustum().intersectsSprite(sprite)).toBe(false)
    expect(intersectsFrustumInstances.call(sprite, frustum())).toBe(true)
  })

  it('culls a cloud whose points are out of view although its origin is in view', () => {
    const sprite = cloud([500, 0, -10, 501, 0, -10])
    sprite.position.set(0, 0, -10)
    sprite.updateMatrixWorld()
    expect(frustum().intersectsSprite(sprite)).toBe(true)
    expect(intersectsFrustumInstances.call(sprite, frustum())).toBe(false)
  })

  it('culls an empty cloud', () => {
    const sprite = cloud([])
    expect(intersectsFrustumInstances.call(sprite, frustum())).toBe(false)
  })

  it('keeps the sphere until it is recomputed, as THREE.Points does', () => {
    const sprite = cloud([0, 0, -10])
    expect(intersectsFrustumInstances.call(sprite, frustum())).toBe(true)
    sprite.geometry.getAttribute(INSTANCE_POSITION).setXYZ(0, 500, 0, -10)
    expect(intersectsFrustumInstances.call(sprite, frustum())).toBe(true)
    sprite.geometry.computeBoundingSphere()
    expect(intersectsFrustumInstances.call(sprite, frustum())).toBe(false)
  })
})

describe('Points (WebGPU) <Point> raycast', () => {
  it('reports the hit point and distance in world space', () => {
    const { points } = instances([[1, 2, 3]])
    const [hit] = castPoint(points[0], new THREE.Vector3(1, 2, 10))
    expect(hit.point.toArray()).toEqual([1, 2, 3].map((v) => expect.closeTo(v)))
    expect(hit.distance).toBeCloseTo(7)
    expect(hit.index).toBe(0)
  })

  it('applies the parent transform once', () => {
    const { sprite, points } = instances([[1, 0, 0]])
    sprite.position.set(5, 0, 0)
    sprite.updateMatrixWorld(true)
    expect(castPoint(points[0], new THREE.Vector3(1, 0, 10))).toHaveLength(0)
    const [hit] = castPoint(points[0], new THREE.Vector3(6, 0, 10))
    expect(hit.point.x).toBeCloseTo(6)
  })

  it('ignores the first point past instanceCount', () => {
    const { sprite, points } = instances([
      [0, 0, 0],
      [4, 0, 0],
    ])
    ;(sprite.geometry as THREE.InstancedBufferGeometry).instanceCount = 1
    expect(castPoint(points[1], new THREE.Vector3(4, 0, 10))).toHaveLength(0)
    expect(castPoint(points[0], new THREE.Vector3(0, 0, 10))).toHaveLength(1)
  })
})

describe('Points (WebGPU) material binding', () => {
  type WithPosition = THREE.Material & { positionNode?: THREE.Node | null }

  it('points a material without a positionNode at the instance positions', () => {
    const material = new THREE.PointsNodeMaterial() as WithPosition
    const version = material.version
    bindPositionNode(material, 3)
    expect(material.positionNode).toBeTruthy()
    expect(material.version).toBeGreaterThan(version)
  })

  it('also binds a plain PointsMaterial, which the renderer converts and copies from', () => {
    const material = new THREE.PointsMaterial() as WithPosition
    bindPositionNode(material, 3)
    expect(material.positionNode).toBeTruthy()
  })

  it('leaves a user positionNode alone', () => {
    const material = new THREE.PointsNodeMaterial() as WithPosition
    const own = new THREE.Node()
    material.positionNode = own
    bindPositionNode(material, 3)
    expect(material.positionNode).toBe(own)
  })

  it('is idempotent, and swaps its own node when the stride changes', () => {
    const material = new THREE.PointsNodeMaterial() as WithPosition
    bindPositionNode(material, 3)
    const vec3Node = material.positionNode
    const version = material.version
    bindPositionNode(material, 3)
    expect(material.version).toBe(version)

    bindPositionNode(material, 2)
    expect(material.positionNode).not.toBe(vec3Node)
    expect(material.version).toBeGreaterThan(version)
  })

  it('binds every material of a multi-material object', () => {
    const materials = [new THREE.PointsNodeMaterial(), new THREE.PointsNodeMaterial()] as WithPosition[]
    bindPositionNode(materials, 3)
    expect(materials.every((m) => m.positionNode)).toBe(true)
  })
})
