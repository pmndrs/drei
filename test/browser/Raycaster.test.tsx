import * as React from 'react'
import { advance, createRoot, flushSync } from '@react-three/fiber/legacy'
import { BufferGeometry, Material, Mesh, Raycaster as ThreeRaycaster, Scene, WebGLRenderer } from 'three'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { Raycaster, RaycasterHelper } from '../../src/core/Gizmos/Raycaster'

let canvas: HTMLCanvasElement
let renderer: WebGLRenderer
let root: ReturnType<typeof createRoot>
let scene: Scene
let time = 0

beforeEach(async () => {
  canvas = document.createElement('canvas')
  document.body.appendChild(canvas)
  renderer = new WebGLRenderer({ canvas })
  root = createRoot(canvas)
  scene = new Scene()
  await root.configure({
    gl: renderer,
    scene,
    frameloop: 'never',
    dpr: 1,
    size: { width: 200, height: 200, top: 0, left: 0 },
  })
})

afterEach(() => {
  root.unmount()
  renderer.dispose()
  canvas.remove()
})

// The raycast runs in useFrame, before the render that updates world matrices: a mesh that
// just mounted or moved is seen from the second frame on, as with pointer events.
const frame = () => {
  advance((time += 1000 / 60))
  advance((time += 1000 / 60))
}
// Commit synchronously, so the next frame sees the new props
const render = (element: React.ReactNode) => flushSync(() => root.render(element))
const findHelper = () => scene.children.find((c): c is RaycasterHelper => c instanceof RaycasterHelper)

function Box({ y = 0, name = 'box' }: { y?: number; name?: string }) {
  return (
    <mesh name={name} position={[0, y, 0]}>
      <boxGeometry />
      <meshBasicMaterial />
    </mesh>
  )
}

describe('Raycaster', () => {
  test('reports the mesh it hits, and never the helper itself', async () => {
    render(
      <>
        <Raycaster origin={[-4, 0, 0]} direction={[1, 0, 0]} near={1} far={8} helper />
        <Box />
      </>
    )
    frame()
    const helper = findHelper()!
    expect(helper).toBeDefined()
    // A box is entered and left: two faces
    expect(helper.hits.map((h) => h.object.name)).toEqual(['box', 'box'])
    expect(helper.hits[0].point.x).toBeCloseTo(-0.5)
    expect(helper.hitPoints.count).toBe(2)
    expect(helper.origin.material.color.getHex()).toBe(0x0eec82)
  })

  test('reports nothing for a miss', async () => {
    render(
      <>
        <Raycaster origin={[-4, 0, 0]} direction={[1, 0, 0]} helper />
        <Box y={5} />
      </>
    )
    frame()
    const helper = findHelper()!
    expect(helper.hits).toEqual([])
    expect(helper.hitPoints.count).toBe(0)
    expect(helper.origin.material.color.getHex()).toBe(0xff005b)
  })

  test('respects near and far', async () => {
    render(
      <>
        <Raycaster origin={[-4, 0, 0]} direction={[1, 0, 0]} near={1} far={3} helper />
        <Box />
      </>
    )
    frame()
    expect(findHelper()!.hits).toEqual([])
  })

  test('moves the ray when origin and direction change', async () => {
    const ref = React.createRef<ThreeRaycaster>()
    const ui = (props: { origin: [number, number, number]; direction: [number, number, number] }) => (
      <>
        <Raycaster ref={ref} {...props} helper />
        <Box y={5} />
      </>
    )
    render(ui({ origin: [-4, 0, 0], direction: [1, 0, 0] }))
    frame()
    expect(findHelper()!.hits).toHaveLength(0)

    render(ui({ origin: [0, 0, 0], direction: [0, 2, 0] }))
    frame()
    expect(ref.current!.ray.origin.toArray()).toEqual([0, 0, 0])
    expect(ref.current!.ray.direction.toArray()).toEqual([0, 1, 0])
    expect(findHelper()!.hits.map((h) => h.object.name)).toEqual(['box', 'box'])
  })

  test('adds the helper only while `helper` is set, and disposes it on removal and unmount', async () => {
    render(<Raycaster origin={[0, 0, 0]} direction={[1, 0, 0]} />)
    frame()
    expect(findHelper()).toBeUndefined()

    const watch = () => {
      const helper = findHelper()!
      const resources = new Set<BufferGeometry | Material>()
      helper.traverse((o) => {
        if (o instanceof Mesh || o.type === 'Line') {
          resources.add((o as Mesh).geometry)
          resources.add((o as Mesh).material as Material)
        }
      })
      const disposed = new Set<BufferGeometry | Material>()
      resources.forEach((r) => r.addEventListener('dispose', () => disposed.add(r)))
      return { helper, resources, disposed }
    }

    render(<Raycaster origin={[0, 0, 0]} direction={[1, 0, 0]} helper />)
    frame()
    const first = watch()
    expect(first.helper.parent).toBe(scene)
    // origin, near, far, nearToFar, originToNear, hitPoints; near and far share their square
    expect(first.resources.size).toBe(11)

    render(<Raycaster origin={[0, 0, 0]} direction={[1, 0, 0]} helper={false} />)
    expect(findHelper()).toBeUndefined()
    expect(first.disposed.size).toBe(first.resources.size)

    render(<Raycaster origin={[0, 0, 0]} direction={[1, 0, 0]} helper={[5]} />)
    const second = watch()
    expect(second.helper.numberOfHitsToVisualize).toBe(5)

    render(null)
    expect(findHelper()).toBeUndefined()
    expect(second.helper.parent).toBeNull()
    expect(second.disposed.size).toBe(second.resources.size)
  })

  test('keeps one helper across re-renders with a new `helper` array', async () => {
    render(<Raycaster origin={[0, 0, 0]} direction={[1, 0, 0]} helper={[20]} />)
    const helper = findHelper()
    render(<Raycaster origin={[0, 0, 0]} direction={[1, 0, 0]} helper={[20]} />)
    expect(findHelper()).toBe(helper)
    expect(scene.children.filter((c) => c instanceof RaycasterHelper)).toHaveLength(1)
  })
})
