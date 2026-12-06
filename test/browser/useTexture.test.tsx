import * as React from 'react'
import { createRoot } from '@react-three/fiber/legacy'
import { Texture, WebGLRenderer } from 'three'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useTexture } from '../../src/core/Loaders/useTexture/useTexture'

let canvas: HTMLCanvasElement
let renderer: WebGLRenderer
let root: ReturnType<typeof createRoot>

function dataUrl(color: string) {
  const image = document.createElement('canvas')
  image.width = image.height = 2
  const context = image.getContext('2d')!
  context.fillStyle = color
  context.fillRect(0, 0, 2, 2)
  return image.toDataURL()
}

beforeEach(async () => {
  canvas = document.createElement('canvas')
  document.body.appendChild(canvas)
  renderer = new WebGLRenderer({ canvas })
  root = createRoot(canvas)
  await root.configure({ gl: renderer, frameloop: 'never', size: { width: 100, height: 100, top: 0, left: 0 } })
})

afterEach(() => {
  root.unmount()
  renderer.dispose()
  canvas.remove()
})

test('onLoad receives the textures keyed like the input record', async () => {
  const input = { map: dataUrl('red'), normalMap: dataUrl('blue') }
  const onLoad = vi.fn()
  let returned: Record<string, Texture> | undefined
  function Textures() {
    returned = useTexture(input, onLoad)
    return null
  }
  root.render(
    <React.Suspense fallback={null}>
      <Textures />
    </React.Suspense>
  )
  await expect.poll(() => onLoad.mock.calls.length).toBe(1)
  const loaded = onLoad.mock.calls[0][0]
  expect(Array.isArray(loaded)).toBe(false)
  expect(Object.keys(loaded)).toEqual(['map', 'normalMap'])
  expect(loaded.map).toBeInstanceOf(Texture)
  expect(loaded).toEqual(returned)
})
