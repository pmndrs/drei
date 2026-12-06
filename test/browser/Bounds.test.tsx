import * as React from 'react'
import { createRoot, flushSync } from '@react-three/fiber/legacy'
import { PerspectiveCamera, WebGLRenderer } from 'three'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { Bounds, BoundsApi, useBounds } from '../../src/core/Staging/Bounds/Bounds'

let canvas: HTMLCanvasElement
let renderer: WebGLRenderer
let root: ReturnType<typeof createRoot>
const camera = new PerspectiveCamera(75, 1, 0.1, 100)

beforeEach(async () => {
  canvas = document.createElement('canvas')
  document.body.appendChild(canvas)
  renderer = new WebGLRenderer({ canvas })
  root = createRoot(canvas)
  camera.position.set(0, 0, 10)
  await root.configure({
    gl: renderer,
    camera,
    frameloop: 'never',
    size: { width: 100, height: 100, top: 0, left: 0 },
  })
})

afterEach(() => {
  root.unmount()
  renderer.dispose()
  canvas.remove()
})

// The fit distance used atan where the framing formula needs tan, so at fov 75 the camera stopped
// about 32% further away than the distance that fills the view.
test('the fit distance frames the bounding box exactly in the view height', () => {
  let api: BoundsApi | undefined
  function Capture() {
    api = useBounds()
    return null
  }
  flushSync(() =>
    root.render(
      <Bounds margin={1}>
        <mesh>
          <boxGeometry args={[2, 2, 2]} />
        </mesh>
        <Capture />
      </Bounds>
    )
  )
  const { distance } = api!.refresh().getSize()
  // At that distance the vertical field of view spans exactly the box's largest side (2)
  const viewHeight = 2 * distance * Math.tan((camera.fov * Math.PI) / 360)
  expect(viewHeight).toBeCloseTo(2, 5)
})
