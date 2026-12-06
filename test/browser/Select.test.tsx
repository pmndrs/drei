import * as React from 'react'
import { createRoot, events, flushSync } from '@react-three/fiber/legacy'
import { Mesh, Object3D, WebGLRenderer } from 'three'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Select } from '../../src/core/UI/Select/Select'

const SIZE = 200
let canvas: HTMLCanvasElement
let renderer: WebGLRenderer
let root: ReturnType<typeof createRoot>

beforeEach(async () => {
  canvas = document.createElement('canvas')
  canvas.style.cssText = `position: fixed; left: 0; top: 0; width: ${SIZE}px; height: ${SIZE}px`
  document.body.appendChild(canvas)
  renderer = new WebGLRenderer({ canvas })
  root = createRoot(canvas)
  await root.configure({
    gl: renderer,
    events,
    frameloop: 'never',
    size: { width: SIZE, height: SIZE, top: 0, left: 0 },
  })
})

afterEach(() => {
  root.unmount()
  renderer.dispose()
  canvas.remove()
})

function click(x: number, y: number) {
  const init = { clientX: x, clientY: y, bubbles: true, cancelable: true, pointerId: 1, button: 0 }
  canvas.dispatchEvent(new PointerEvent('pointerdown', init))
  canvas.dispatchEvent(new PointerEvent('pointerup', init))
  canvas.dispatchEvent(new MouseEvent('click', init))
}

// onChange only fired while `downed`, which only box selection sets, so a click selection (and the
// initial empty selection) never reached it although the docs say it fires on selection changes.
test('onChange fires on mount and on a click selection', async () => {
  const onChange = vi.fn<(selected: Object3D[]) => void>()
  const mesh = React.createRef<Mesh>()
  flushSync(() =>
    root.render(
      <Select onChange={onChange}>
        <mesh ref={mesh}>
          <boxGeometry args={[2, 2, 2]} />
        </mesh>
      </Select>
    )
  )
  await expect.poll(() => onChange.mock.calls.length).toBeGreaterThan(0)
  expect(onChange.mock.calls[0][0]).toEqual([])

  click(SIZE / 2, SIZE / 2)
  await expect.poll(() => onChange.mock.lastCall?.[0]).toEqual([mesh.current])
})
