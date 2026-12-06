import * as React from 'react'
import { createRoot as createLegacyRoot } from '@react-three/fiber/legacy'
import { createRoot as createWebGPURoot } from '@react-three/fiber'
import { WebGLRenderer } from 'three'
import { WebGPURenderer } from 'three/webgpu'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { Splat } from '../../src/external/Geometry/Splat/Splat'

class Catch extends React.Component<{ onError: (error: Error) => void; children: React.ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: Error) {
    this.props.onError(error)
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

describe.each(['WebGLRenderer', 'WebGPURenderer'] as const)('Splat, %s', (rendererType) => {
  let canvas: HTMLCanvasElement
  let renderer: WebGLRenderer | WebGPURenderer
  let root: ReturnType<typeof createLegacyRoot>
  let fetchSpy: ReturnType<typeof vi.spyOn>
  let reportSpy: ReturnType<typeof vi.spyOn>

  beforeEach(async () => {
    // r3f's root passes errors that a boundary caught to reportError, which the runner counts as
    // unhandled. The boundary below already records them.
    reportSpy = vi.spyOn(window, 'reportError').mockImplementation(() => {})
    // The file never arrives: only whether Splat asked for it matters here
    fetchSpy = vi.spyOn(window, 'fetch').mockImplementation(() => new Promise(() => {}))
    canvas = document.createElement('canvas')
    document.body.appendChild(canvas)
    const config = { frameloop: 'never' as const, size: { width: 64, height: 64, top: 0, left: 0 } }
    if (rendererType === 'WebGLRenderer') {
      renderer = new WebGLRenderer({ canvas })
      root = createLegacyRoot(canvas)
      await root.configure({ ...config, gl: renderer })
    } else {
      // WebGPURenderer's WebGL backend, so the test runs without a GPU adapter
      renderer = new WebGPURenderer({ canvas, forceWebGL: true })
      await renderer.init()
      root = createWebGPURoot(canvas) as unknown as typeof root
      await root.configure({ ...config, renderer } as any)
    }
  })

  afterEach(() => {
    root.unmount()
    renderer.dispose()
    canvas.remove()
    fetchSpy.mockRestore()
    reportSpy.mockRestore()
  })

  function renderSplat() {
    const errors: Error[] = []
    const onError = (error: Error) => errors.push(error)
    root.render(
      <Catch onError={onError}>
        <React.Suspense fallback={null}>
          <Splat src="/splat-test/nothing.splat" />
        </React.Suspense>
      </Catch>
    )
    return errors
  }

  if (rendererType === 'WebGPURenderer') {
    test('fails before loading, saying why and what to use instead', async () => {
      const errors = renderSplat()
      await expect.poll(() => errors.length).toBe(1)
      const message = errors[0].message
      expect(message).toContain('<Splat>')
      expect(message).toContain('WebGPURenderer')
      expect(message).toContain('GLSL')
      expect(message).toContain("Canvas from '@react-three/fiber/legacy'")
      expect(message).toContain("'@react-three/drei'")
      expect(fetchSpy).not.toHaveBeenCalled()
    })
  } else {
    test('loads on WebGLRenderer', async () => {
      const errors = renderSplat()
      await expect.poll(() => fetchSpy.mock.calls.length).toBe(1)
      expect(String(fetchSpy.mock.calls[0][0])).toContain('/splat-test/nothing.splat')
      expect(errors).toEqual([])
    })
  }
})
