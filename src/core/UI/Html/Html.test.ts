import { describe, expect, it } from 'vitest'
import { Group, Object3D, OrthographicCamera, PerspectiveCamera } from '#three'
import { defaultCalculatePosition } from './calculatePosition'

const size = { width: 800, height: 400 }

function positionObject(x: number, y: number, z = 0) {
  const object = new Object3D()
  object.position.set(x, y, z)
  object.updateMatrixWorld(true)
  return object
}

function orthoCamera() {
  const camera = new OrthographicCamera(-2, 2, 1, -1, 0.1, 100)
  camera.position.z = 5
  camera.updateMatrixWorld(true)
  return camera
}

describe('Html defaultCalculatePosition', () => {
  it('maps the center and edges to CSS coordinates with Y pointing down', () => {
    const camera = orthoCamera()
    expect(defaultCalculatePosition(positionObject(0, 0), camera, size)).toEqual([400, 200])
    expect(defaultCalculatePosition(positionObject(2, 1), camera, size)).toEqual([800, 0])
    expect(defaultCalculatePosition(positionObject(-2, -1), camera, size)).toEqual([0, 400])
  })

  it('uses world position including the parent transform', () => {
    const parent = new Group()
    const object = new Object3D()
    parent.position.set(1, 0.5, 0)
    object.position.set(-0.5, 0, 0)
    parent.add(object)
    parent.updateMatrixWorld(true)
    expect(defaultCalculatePosition(object, orthoCamera(), size)).toEqual([500, 100])
  })

  it('responds to viewport resizing, including odd CSS dimensions', () => {
    const camera = orthoCamera()
    expect(defaultCalculatePosition(positionObject(0, 0), camera, { width: 801, height: 401 })).toEqual([400.5, 200.5])
    expect(defaultCalculatePosition(positionObject(1, 0.5), camera, { width: 400, height: 200 })).toEqual([300, 50])
  })

  it('projects perspective points closer to the center at greater distance', () => {
    const camera = new PerspectiveCamera(90, 2, 0.1, 100)
    camera.position.z = 5
    camera.updateMatrixWorld(true)
    const near = defaultCalculatePosition(positionObject(1, 0, 4), camera, size)
    const far = defaultCalculatePosition(positionObject(1, 0, 0), camera, size)
    expect(near[0]).toBeCloseTo(600)
    expect(far[0]).toBeCloseTo(440)
    expect(near[1]).toBeCloseTo(200)
    expect(far[1]).toBeCloseTo(200)
  })
})
