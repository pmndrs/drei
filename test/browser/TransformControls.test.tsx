import * as React from 'react'
import { createRoot, extend } from '@react-three/fiber/legacy'
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, WebGLRenderer } from 'three'
import type { TransformControls as TransformControlsImpl } from 'three/examples/jsm/controls/TransformControls.js'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { TransformControls } from '../../src/core/Gizmos/TransformControls/TransformControls'

// #2337: minX/maxX/... and the plane-handle toggles are TransformControls properties, so they
// must reach the controls rather than the wrapping group.

extend({ Mesh, BoxGeometry, MeshBasicMaterial })

let canvas: HTMLCanvasElement
let renderer: WebGLRenderer
let root: ReturnType<typeof createRoot>
let camera: PerspectiveCamera

beforeEach(async () => {
  canvas = document.createElement('canvas')
  document.body.appendChild(canvas)
  renderer = new WebGLRenderer({ canvas })
  camera = new PerspectiveCamera(50, 1, 0.1, 100)
  camera.position.set(0, 0, 10)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  root = createRoot(canvas)
  await root.configure({
    gl: renderer,
    camera,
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

describe('TransformControls (#2337)', () => {
  test('adds the gizmo to the scene', async () => {
    // Since three r169 the controls are not a scene object: the gizmo is controls.getHelper()
    const controls = React.createRef<TransformControlsImpl>()
    await root.render(
      <TransformControls ref={controls}>
        <mesh>
          <boxGeometry />
          <meshBasicMaterial />
        </mesh>
      </TransformControls>
    )
    const helper = controls.current!.getHelper()
    expect((helper.parent as Scene | null)?.isScene).toBe(true)
    expect(helper.visible).toBe(true)
  })

  test('passes bounds and plane-handle toggles to the controls', async () => {
    const controls = React.createRef<TransformControlsImpl>()
    const mesh = React.createRef<Mesh>()
    await root.render(
      <TransformControls ref={controls} minX={-1} maxX={1} minY={-2} maxY={2} minZ={-3} maxZ={3} showXY={false}>
        <mesh ref={mesh}>
          <boxGeometry />
          <meshBasicMaterial />
        </mesh>
      </TransformControls>
    )
    const c = controls.current!
    expect([c.minX, c.maxX, c.minY, c.maxY, c.minZ, c.maxZ]).toEqual([-1, 1, -2, 2, -3, 3])
    expect(c.showXY).toBe(false)
    // The wrapping group is not given the controls' properties
    const group = mesh.current!.parent as Group & Record<string, unknown>
    expect(group.minX).toBeUndefined()
    expect(group.showXY).toBeUndefined()
  })

  test('clamps a drag to maxX', async () => {
    const controls = React.createRef<TransformControlsImpl>()
    const mesh = React.createRef<Mesh>()
    await root.render(
      <TransformControls ref={controls} mode="translate" maxX={1}>
        <mesh ref={mesh}>
          <boxGeometry />
          <meshBasicMaterial />
        </mesh>
      </TransformControls>
    )
    const c = controls.current!
    c.getHelper().updateMatrixWorld(true)
    c.axis = 'X'
    c.pointerDown({ x: 0, y: 0, button: 0 })
    c.pointerMove({ x: 0.9, y: 0, button: -1 }) // three expects -1 for a move
    c.pointerUp({ x: 0.9, y: 0, button: 0 })
    // The group wrapping the mesh is what the controls move
    expect(mesh.current!.parent!.position.x).toBe(1)
  })
})
