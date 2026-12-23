import * as React from 'react'
import { createRoot } from '@react-three/fiber/legacy'
import { Texture, WebGLRenderer } from 'three'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const mockClear = vi.fn()

vi.mock('@react-three/fiber', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@react-three/fiber')>()
  const mockUseLoader = Object.assign(() => ({ renderTarget: { texture: new Texture() } }), {
    clear: (...args: unknown[]) => mockClear(...args),
  })
  return {
    ...actual,
    useLoader: mockUseLoader,
  }
})

import { useEnvironment } from '../../src/core/Staging/useEnvironment/useEnvironment'

let container: HTMLDivElement
let canvas: HTMLCanvasElement
let renderer: WebGLRenderer
let root: ReturnType<typeof createRoot>

beforeEach(async () => {
  mockClear.mockClear()
  container = document.createElement('div')
  document.body.appendChild(container)
  canvas = document.createElement('canvas')
  container.appendChild(canvas)
  renderer = new WebGLRenderer({ canvas })
  root = createRoot(canvas)
  await root.configure({
    gl: renderer,
    frameloop: 'never',
    size: { width: 100, height: 100, top: 0, left: 0 },
  })
})

afterEach(() => {
  root.unmount()
  renderer.dispose()
  container.remove()
})

test('removes webglcontextlost listener when gainmap files change and on unmount', async () => {
  const addSpy = vi.spyOn(canvas, 'addEventListener')
  const removeSpy = vi.spyOn(canvas, 'removeEventListener')

  try {
    function EnvConsumer({ files }: { files: string }) {
      useEnvironment({ files })
      return null
    }

    root.render(<EnvConsumer files="/a.jpg" />)
    await expect.poll(() => addSpy.mock.calls.filter(([type]) => type === 'webglcontextlost').length).toBe(1)

    const firstListener = addSpy.mock.calls.find(([type]) => type === 'webglcontextlost')![1]

    // Changing files should remove the previous listener before adding the new one
    root.render(<EnvConsumer files="/b.jpg" />)
    await expect.poll(() => addSpy.mock.calls.filter(([type]) => type === 'webglcontextlost').length).toBe(2)
    expect(removeSpy).toHaveBeenCalledWith('webglcontextlost', firstListener)

    const secondListener = addSpy.mock.calls.filter(([type]) => type === 'webglcontextlost')[1][1]

    // Unmounting should remove the active listener
    root.render(null)
    await expect
      .poll(() =>
        removeSpy.mock.calls.some(([type, listener]) => type === 'webglcontextlost' && listener === secondListener)
      )
      .toBe(true)
  } finally {
    addSpy.mockRestore()
    removeSpy.mockRestore()
  }
})
