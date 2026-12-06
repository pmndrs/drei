import * as React from 'react'
import { advance, createRoot } from '@react-three/fiber/legacy'
import { PerspectiveCamera, Vector3, WebGLRenderer } from 'three'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { GizmoHelper, useGizmoContext } from '../../src/core/Gizmos/gizmo/GizmoHelper'

// #2374: the tween must orbit the controls target / onTarget point, not the world origin.

let canvas: HTMLCanvasElement
let renderer: WebGLRenderer
let root: ReturnType<typeof createRoot>
let camera: PerspectiveCamera

const focus = new Vector3(10, 0, 0)

beforeEach(async () => {
  canvas = document.createElement('canvas')
  document.body.appendChild(canvas)
  renderer = new WebGLRenderer({ canvas })
  camera = new PerspectiveCamera(50, 1, 0.1, 1000)
  camera.position.set(10, 0, 10)
  camera.lookAt(focus)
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

async function tweenTo(direction: Vector3) {
  let tween: ((direction: Vector3) => void) | undefined
  function Grab() {
    tween = useGizmoContext().tweenCamera
    return null
  }
  await root.render(
    <GizmoHelper onTarget={() => focus}>
      <Grab />
    </GizmoHelper>
  )
  await expect.poll(() => tween).toBeTypeOf('function')
  tween!(direction)
  // Two seconds of 60Hz frames; a half turn takes half a second at the gizmo's turn rate.
  let time = 1000
  for (let i = 0; i < 120; i++) advance((time += 1000 / 60))
}

describe('GizmoHelper (#2374)', () => {
  test.each([
    ['+x', new Vector3(1, 0, 0), new Vector3(20, 0, 0)],
    ['-z', new Vector3(0, 0, -1), new Vector3(10, 0, -10)],
    ['-x', new Vector3(-1, 0, 0), new Vector3(0, 0, 0)],
  ])('keeps its distance to an off-origin target when tweening to %s', async (_, direction, expected) => {
    await tweenTo(direction)
    expect(camera.position.distanceTo(focus)).toBeCloseTo(10, 3)
    expect(camera.position.x).toBeCloseTo(expected.x, 3)
    expect(camera.position.y).toBeCloseTo(expected.y, 3)
    expect(camera.position.z).toBeCloseTo(expected.z, 3)
  })
})
