import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Object3D, PerspectiveCamera } from 'three'
import { ScreenSizer } from './ScreenSizer'

// Runs under `yarn test:canary` (vitest.config.ts maps `#three` to three).
// The frame callback is captured instead of rendering a Canvas, and the
// container ref is a real Object3D, so the scale math runs for real.

type FrameState = { camera: PerspectiveCamera; size: { width: number; height: number } }
type FrameCallback = (state: FrameState) => void

let frameCallback: FrameCallback | null = null
let container: Object3D

vi.mock('@react-three/fiber/extension', () => ({
  useFrame: (callback: FrameCallback) => {
    frameCallback = callback
  },
}))

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>()
  return {
    ...actual,
    forwardRef: (render: unknown) => render,
    useRef: () => ({ current: container }),
    useImperativeHandle: () => {},
  }
})

const size = { width: 800, height: 600 }

function appliedScale(scale: number) {
  container = new Object3D()
  frameCallback = null
  ;(ScreenSizer as unknown as (props: { scale: number }, ref: null) => void)({ scale }, null)
  const camera = new PerspectiveCamera(75, size.width / size.height, 0.1, 1000)
  camera.position.set(0, 0, 5)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  frameCallback!({ camera, size })
  return container.scale.x
}

describe('ScreenSizer', () => {
  beforeEach(() => {
    frameCallback = null
  })

  it('applies scale linearly: scale={n} is n times the scale={1} size', () => {
    const base = appliedScale(1)
    expect(base).toBeGreaterThan(0)
    expect(appliedScale(2) / base).toBeCloseTo(2)
    expect(appliedScale(10) / base).toBeCloseTo(10)
    expect(appliedScale(0.5) / base).toBeCloseTo(0.5)
  })
})
