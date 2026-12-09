import * as React from 'react'
import { createRoot as createLegacyRoot } from '@react-three/fiber/legacy'
import { createRoot as createWebGPURoot, type RootState } from '@react-three/fiber'
import { useFrame, useThree } from '@react-three/fiber/extension'
import { Mesh, MeshBasicMaterial, PlaneGeometry, RenderTarget, Scene, WebGLRenderer, WebGLRenderTarget } from 'three'
import { WebGPURenderer } from 'three/webgpu'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { Hud } from '../../src/core/Portal/Hud/Hud'

describe.each(['WebGLRenderer', 'WebGPURenderer'] as const)('Hud, %s', (rendererType) => {
  let canvas: HTMLCanvasElement
  let renderer: WebGLRenderer | WebGPURenderer
  let root: ReturnType<typeof createLegacyRoot>
  let state: RootState | undefined

  beforeEach(async () => {
    canvas = document.createElement('canvas')
    document.body.appendChild(canvas)
    const config = { frameloop: 'never' as const, size: { width: 64, height: 64, top: 0, left: 0 }, dpr: 1 }
    if (rendererType === 'WebGLRenderer') {
      renderer = new WebGLRenderer({ canvas })
      root = createLegacyRoot(canvas)
      await root.configure({ ...config, gl: renderer })
    } else {
      const requireWebGPU = import.meta.env.DREI_STRICT_GPU === '1'
      const gpuRenderer = new WebGPURenderer({ canvas, forceWebGL: !requireWebGPU })
      await gpuRenderer.init()
      if (requireWebGPU) expect(gpuRenderer.backend).toHaveProperty('isWebGPUBackend', true)
      renderer = gpuRenderer
      const gpuRoot = createWebGPURoot(canvas)
      await gpuRoot.configure({ ...config, renderer: gpuRenderer })
      root = gpuRoot as unknown as typeof root
    }
  })

  afterEach(() => {
    vi.restoreAllMocks()
    renderer.setRenderTarget(null)
    root.unmount()
    renderer.dispose()
    canvas.remove()
    state = undefined
  })

  function RootScene() {
    state = useThree()
    return <SceneName name="main" />
  }

  function SceneName({ name }: { name: string }) {
    const scene = useThree((state) => state.scene)
    React.useLayoutEffect(() => {
      scene.name = name
    }, [scene, name])
    return null
  }

  test('renders the main scene once and stacks HUDs in increasing priority', async () => {
    const render = vi.spyOn(renderer, 'render')
    root.render(
      <>
        <RootScene />
        <Hud renderPriority={2}>
          <SceneName name="upper HUD" />
        </Hud>
        <Hud renderPriority={1}>
          <SceneName name="lower HUD" />
        </Hud>
      </>
    )
    await expect.poll(() => state?.scene.name).toBe('main')
    state!.advance(performance.now())
    expect(render.mock.calls.map(([scene]) => scene.name)).toEqual(['main', 'lower HUD', 'upper HUD'])
  })

  test('draws over a custom render pass without clearing its color or changing autoClear', async () => {
    const target = renderer instanceof WebGLRenderer ? new WebGLRenderTarget(64, 64) : new RenderTarget(64, 64)
    const output = new Scene()
    output.name = 'custom output'
    const geometry = new PlaneGeometry(20, 20)
    const material = new MeshBasicMaterial({ color: 'red', toneMapped: false })
    const foreground = new Mesh(geometry, material)
    foreground.position.z = 2
    output.add(foreground)

    function CustomPass() {
      useFrame(
        ({ camera }) => {
          renderer.setRenderTarget(target)
          renderer.render(output, camera)
        },
        { phase: 'render' }
      )
      return null
    }

    async function readPixel(x: number, y: number) {
      if (renderer instanceof WebGLRenderer) {
        const pixel = new Uint8Array(4)
        renderer.readRenderTargetPixels(target as WebGLRenderTarget, x, y, 1, 1, pixel)
        return [...pixel]
      }
      return [...(await renderer.readRenderTargetPixelsAsync(target, x, y, 1, 1))]
    }

    try {
      const render = vi.spyOn(renderer, 'render')
      root.render(
        <>
          <RootScene />
          <CustomPass />
          <Hud>
            <SceneName name="HUD" />
            <mesh>
              <planeGeometry args={[1.5, 1.5]} />
              <meshBasicMaterial color="green" toneMapped={false} />
            </mesh>
          </Hud>
        </>
      )
      await expect.poll(() => state?.scene.name).toBe('main')
      renderer.autoClear = true
      state!.advance(performance.now())

      expect(render.mock.calls.map(([scene]) => scene.name)).toEqual(['custom output', 'HUD'])
      expect(await readPixel(3, 3)).toEqual([255, 0, 0, 255])
      const [red, green, blue, alpha] = await readPixel(32, 32)
      expect(red).toBe(0)
      expect(green).toBeGreaterThan(0)
      expect(blue).toBe(0)
      expect(alpha).toBe(255)
      expect(renderer.autoClear).toBe(true)
      expect(renderer.getRenderTarget()).toBe(target)
    } finally {
      renderer.setRenderTarget(null)
      target.dispose()
      geometry.dispose()
      material.dispose()
    }
  })
})
