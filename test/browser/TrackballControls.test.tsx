import * as React from 'react'
import { createRoot, useThree, type RootState } from '@react-three/fiber/legacy'
import { WebGLRenderer } from 'three'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { TrackballControls } from '../../src/core/Controls/TrackballControls/TrackballControls'

let canvas: HTMLCanvasElement
let renderer: WebGLRenderer
let root: ReturnType<typeof createRoot>
let state: RootState

function CaptureState() {
  state = useThree()
  return null
}

beforeEach(async () => {
  canvas = document.createElement('canvas')
  canvas.style.width = canvas.style.height = '200px'
  document.body.appendChild(canvas)
  renderer = new WebGLRenderer({ canvas })
  root = createRoot(canvas)
  await root.configure({ gl: renderer, frameloop: 'demand', size: { width: 200, height: 200, top: 0, left: 0 } })
  root.render(
    <>
      <CaptureState />
      <TrackballControls />
    </>
  )
  await expect.poll(() => state).toBeDefined()
  // Let the mount frames settle so the loop is idle, as it is under demand
  await new Promise((resolve) => setTimeout(resolve, 100))
})

afterEach(() => {
  root.unmount()
  renderer.dispose()
  canvas.remove()
})

// TrackballControls applies input only in update(), which drei runs in useFrame, and dispatches
// `change` only from update(). Under frameloop="demand" nothing scheduled that first frame.
test('zooming with the wheel moves the camera under frameloop="demand"', async () => {
  const distance = state.camera.position.length()
  canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, deltaMode: 0, bubbles: true, cancelable: true }))
  await expect.poll(() => state.camera.position.length()).toBeLessThan(distance - 0.1)
})

test('dragging rotates the camera under frameloop="demand"', async () => {
  const start = state.camera.position.clone()
  const rect = canvas.getBoundingClientRect()
  const pointer = (type: string, x: number, y: number) =>
    canvas.dispatchEvent(
      new PointerEvent(type, {
        pointerId: 1,
        pointerType: 'mouse',
        isPrimary: true,
        button: 0,
        buttons: type === 'pointerup' ? 0 : 1,
        clientX: rect.left + x,
        clientY: rect.top + y,
        bubbles: true,
      })
    )
  pointer('pointerdown', 100, 100)
  for (let x = 110; x <= 160; x += 10) {
    pointer('pointermove', x, 100)
    await new Promise((resolve) => requestAnimationFrame(resolve))
  }
  pointer('pointerup', 160, 100)
  await expect.poll(() => state.camera.position.distanceTo(start)).toBeGreaterThan(0.1)
})
