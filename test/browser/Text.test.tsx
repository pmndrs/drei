import * as React from 'react'
import { createRoot, flushSync, useThree } from '@react-three/fiber/legacy'
import { createRoot as createWebGPURoot } from '@react-three/fiber'
import { NoToneMapping, OrthographicCamera, Raycaster, Scene, Vector2, WebGLRenderer } from 'three'
import { RenderTarget, WebGPURenderer } from 'three/webgpu'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { Text as LegacyText } from '../../src/legacy/UI/Text/Text'
import { Text as WebGPUText, type TextObject } from '../../src/webgpu/UI/Text/Text'
import ttfUrl from './fixtures/Inter-Regular.ttf?url'
import bakedUrl from './fixtures/inter-hi.font.glb?url'

// One pixel per world unit, y up, origin in the middle
const SIZE = 200
const HALF = SIZE / 2

type Ink = { count: number; left: number; right: number; bottom: number; top: number; width: number; height: number }
type Channel = 'red' | 'green' | 'blue'

describe.each(['WebGLRenderer', 'WebGPURenderer'] as const)('Text, %s', { timeout: 30_000 }, (rendererType) => {
  // /legacy ships the troika Text for WebGLRenderer, the root entry the glyph Text for WebGPURenderer
  const isLegacy = rendererType === 'WebGLRenderer'
  const Impl = (isLegacy ? LegacyText : WebGPUText) as React.FC<Record<string, unknown>>
  const font = isLegacy ? ttfUrl : bakedUrl

  let canvas: HTMLCanvasElement
  let renderer: WebGLRenderer | WebGPURenderer
  let target: RenderTarget
  let root: ReturnType<typeof createRoot>
  let camera: OrthographicCamera
  let scene: Scene | undefined
  let flipY = false
  const gpuErrors: string[] = []

  function CaptureScene() {
    scene = useThree((state) => state.scene) as Scene
    return null
  }

  async function readPixels(): Promise<Uint8Array> {
    if (renderer instanceof WebGLRenderer) {
      renderer.render(scene!, camera)
      const gl = renderer.getContext()
      const pixels = new Uint8Array(SIZE * SIZE * 4)
      gl.readPixels(0, 0, SIZE, SIZE, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      return pixels
    }
    renderer.setRenderTarget(target)
    renderer.render(scene!, camera)
    renderer.setRenderTarget(null)
    return (await renderer.readRenderTargetPixelsAsync(target, 0, 0, SIZE, SIZE)) as Uint8Array
  }

  /** Bounds, in world units, of the pixels where `channel` clearly dominates. */
  async function ink(channel: Channel = 'red'): Promise<Ink> {
    const pixels = await readPixels()
    const c = { red: 0, green: 1, blue: 2 }[channel]
    const result = { count: 0, left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity, width: 0, height: 0 }
    for (let row = 0; row < SIZE; row++) {
      for (let x = 0; x < SIZE; x++) {
        const i = (row * SIZE + x) * 4
        const others = Math.max(pixels[i + ((c + 1) % 3)], pixels[i + ((c + 2) % 3)])
        if (pixels[i + c] < 160 || others > 90) continue
        // WebGL reads rows bottom-up, the WebGPU backend top-down
        const y = flipY ? SIZE - 1 - row : row
        result.count++
        result.left = Math.min(result.left, x - HALF)
        result.right = Math.max(result.right, x + 1 - HALF)
        result.bottom = Math.min(result.bottom, y - HALF)
        result.top = Math.max(result.top, y + 1 - HALF)
      }
    }
    if (result.count) {
      result.width = result.right - result.left
      result.height = result.top - result.bottom
    }
    return result
  }

  function render(element: React.ReactNode) {
    flushSync(() =>
      root.render(
        <>
          <CaptureScene />
          <React.Suspense fallback={null}>{element}</React.Suspense>
        </>
      )
    )
  }

  /** Render `element` and wait until it is laid out and `channel` ink shows up. */
  async function draw(element: React.ReactElement<Record<string, unknown>>, channel: Channel = 'red'): Promise<Ink> {
    render(element)
    // glyph lays text out in the frame that draws it. troika does it in a worker, draws the
    // previous layout meanwhile, and calls onSync only for changes that need a new layout.
    type Troika = { text?: string; _needsSync: boolean; _isSyncing: boolean; _textRenderInfo: unknown }
    const settled = () => {
      if (!isLegacy) return true
      const troika = scene?.children.find((child) => 'text' in child) as Troika | undefined
      return troika !== undefined && !troika._needsSync && !troika._isSyncing && !!troika._textRenderInfo
    }
    let result!: Ink
    await expect
      .poll(async () => (result = await ink(channel)).count > 0 && settled(), { timeout: 25_000, interval: 50 })
      .toBe(true)
    return result
  }

  beforeEach(async () => {
    gpuErrors.length = 0
    canvas = document.createElement('canvas')
    document.body.appendChild(canvas)
    camera = new OrthographicCamera(-HALF, HALF, HALF, -HALF, 0.1, 100)
    camera.position.z = 10
    const config = {
      camera,
      frameloop: 'never' as const,
      dpr: 1,
      size: { width: SIZE, height: SIZE, top: 0, left: 0 },
    }
    if (isLegacy) {
      renderer = new WebGLRenderer({ canvas, preserveDrawingBuffer: true })
      root = createRoot(canvas)
      await root.configure({ ...config, gl: renderer })
      // After configure, which sets fiber's default: pure colours have to stay pure
      renderer.toneMapping = NoToneMapping
    } else {
      // The WebGPU backend where Chromium has an adapter (DREI_WEBGPU_FLAGS), else WebGPURenderer's
      // WebGL2 backend, so the test also runs without one
      const adapter = await navigator.gpu?.requestAdapter().catch(() => null)
      renderer = new WebGPURenderer({ canvas, forceWebGL: !adapter })
      await renderer.init()
      const backend = renderer.backend as { isWebGPUBackend?: boolean; device?: GPUDevice }
      flipY = backend.isWebGPUBackend === true
      backend.device?.addEventListener('uncapturederror', (event) => gpuErrors.push(event.error.message))
      target = new RenderTarget(SIZE, SIZE)
      root = createWebGPURoot(canvas) as unknown as typeof root
      await root.configure({ ...config, renderer } as any)
    }
  })

  afterEach(() => {
    root.unmount()
    target?.dispose()
    renderer.dispose()
    canvas.remove()
    expect(gpuErrors).toEqual([])
  })

  test('draws the text in its colour', async () => {
    const red = await draw(
      <Impl font={font} fontSize={40} color="#ff0000">
        HI
      </Impl>
    )
    // Two capitals of a 40 unit font: tens of units wide, about a cap height tall
    expect(red.count).toBeGreaterThan(300)
    expect(red.width).toBeGreaterThan(25)
    expect(red.width).toBeLessThan(60)
    expect(red.height).toBeGreaterThan(24)
    expect(red.height).toBeLessThan(34)
    expect((await ink('green')).count).toBe(0)

    const green = await draw(
      <Impl font={font} fontSize={40} color="#00ff00">
        HI
      </Impl>,
      'green'
    )
    expect(green.count).toBeGreaterThan(300)
    expect((await ink('red')).count).toBe(0)
  })

  test('fontSize scales the glyphs', async () => {
    const small = await draw(
      <Impl font={font} fontSize={20} color="#ff0000">
        HI
      </Impl>
    )
    const large = await draw(
      <Impl font={font} fontSize={60} color="#ff0000">
        HI
      </Impl>
    )
    expect(large.height / small.height).toBeGreaterThan(2.6)
    expect(large.height / small.height).toBeLessThan(3.4)
    expect(large.width / small.width).toBeGreaterThan(2.6)
    expect(large.width / small.width).toBeLessThan(3.4)
  })

  test('anchorX and anchorY place the text around its origin', async () => {
    const text = (anchorX: string, anchorY: string) => (
      <Impl font={font} fontSize={40} color="#ff0000" anchorX={anchorX} anchorY={anchorY}>
        HI
      </Impl>
    )
    // The default is the middle of the text block
    const centered = await draw(
      <Impl font={font} fontSize={40} color="#ff0000">
        HI
      </Impl>
    )
    expect(centered.left).toBeLessThan(-10)
    expect(centered.right).toBeGreaterThan(10)
    expect(centered.bottom).toBeLessThan(-8)
    expect(centered.top).toBeGreaterThan(8)

    const topLeft = await draw(text('left', 'top'))
    expect(topLeft.left).toBeGreaterThanOrEqual(0)
    expect(topLeft.top).toBeLessThanOrEqual(0)

    const bottomRight = await draw(text('right', 'bottom'))
    expect(bottomRight.right).toBeLessThanOrEqual(0)
    expect(bottomRight.bottom).toBeGreaterThanOrEqual(0)

    // Capitals sit on the baseline: anchored there, they rise from the origin
    const baseline = await draw(text('center', 'bottom-baseline'))
    expect(Math.abs(baseline.bottom)).toBeLessThanOrEqual(1)
    expect(baseline.top).toBeGreaterThan(24)
  })

  test('maxWidth wraps the text', async () => {
    const line = await draw(
      <Impl font={font} fontSize={20} color="#ff0000">
        HI HI HI HI
      </Impl>
    )
    expect(line.width).toBeGreaterThan(90)
    const wrapped = await draw(
      <Impl font={font} fontSize={20} color="#ff0000" maxWidth={60}>
        HI HI HI HI
      </Impl>
    )
    expect(wrapped.width).toBeLessThanOrEqual(60)
    expect(wrapped.height).toBeGreaterThan(line.height * 2)
  })

  test('lineHeight and letterSpacing are multiples of fontSize', async () => {
    const text = (props: Record<string, unknown>) => (
      <Impl font={font} fontSize={20} color="#ff0000" maxWidth={30} {...props}>
        HI HI
      </Impl>
    )
    const tight = await draw(text({ lineHeight: 1 }))
    const loose = await draw(text({ lineHeight: 3 }))
    // Two lines: the second moves down by two more font sizes
    expect(loose.height - tight.height).toBeGreaterThan(36)
    expect(loose.height - tight.height).toBeLessThan(44)

    const plain = await draw(text({ maxWidth: 1000 }))
    const spaced = await draw(text({ maxWidth: 1000, letterSpacing: 0.5 }))
    // Five characters, so four gaps of half a font size between the first and the last ink
    expect(spaced.width - plain.width).toBeGreaterThan(36)
    expect(spaced.width - plain.width).toBeLessThan(44)
  })

  test('textAlign is physical, whatever the direction', async () => {
    // Two lines, the second a single I: which side of the block it sits on is the alignment
    const text = (props: Record<string, unknown>) => (
      <Impl font={font} fontSize={20} color="#ff0000" {...props}>
        {'HI HI HI HI\nI'}
      </Impl>
    )
    const shortLine = async () => {
      const pixels = await readPixels()
      let left = Infinity
      // The second line is below the middle of the block, which is at the origin
      for (let row = 0; row < SIZE; row++) {
        const y = flipY ? SIZE - 1 - row : row
        if (y >= HALF) continue
        for (let x = 0; x < SIZE; x++) {
          const i = (row * SIZE + x) * 4
          if (pixels[i] > 160 && pixels[i + 1] < 90) left = Math.min(left, x - HALF)
        }
      }
      return left
    }
    for (const direction of ['ltr', 'rtl'] as const) {
      await draw(text({ direction, textAlign: 'left' }))
      expect(await shortLine()).toBeLessThan(-30)
      await draw(text({ direction, textAlign: 'right' }))
      expect(await shortLine()).toBeGreaterThan(30)
    }
  })

  test('outlineWidth draws an outline around the glyphs', async () => {
    const plain = await draw(
      <Impl font={font} fontSize={60} color="#ff0000">
        HI
      </Impl>
    )
    expect((await ink('blue')).count).toBe(0)
    render(
      <Impl font={font} fontSize={60} color="#ff0000" outlineWidth="5%" outlineColor="#0000ff">
        HI
      </Impl>
    )
    let outline!: Ink
    await expect.poll(async () => (outline = await ink('blue')).count, { timeout: 20_000 }).toBeGreaterThan(100)
    // 5% of 60 is 3 units on every side
    expect(outline.width - plain.width).toBeGreaterThan(3)
    expect(outline.width - plain.width).toBeLessThan(9)

    // glyph: an outline wider than the atlas has distances for would fill each glyph's quad
    if (!isLegacy) {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      render(
        <Impl font={font} fontSize={60} color="#ff0000" outlineWidth="30%" outlineColor="#0000ff">
          HI
        </Impl>
      )
      await ink('blue')
      const clamped = await ink('blue')
      expect(clamped.width - plain.width).toBeLessThan(11)
      expect(warn.mock.calls.some((call) => String(call[0]).includes('outlineWidth'))).toBe(true)
      warn.mockRestore()
    }
  })

  test('onSync reports the text once it is laid out', async () => {
    const onSync = vi.fn()
    const ref = React.createRef<{ isObject3D: boolean }>()
    await draw(
      <Impl ref={ref} font={font} fontSize={40} color="#ff0000" onSync={onSync}>
        HI
      </Impl>
    )
    expect(onSync).toHaveBeenCalled()
    expect(ref.current!.isObject3D).toBe(true)
    expect(onSync.mock.calls[0][0]).toBe(ref.current)
  })

  test('pointer rays hit the rectangle the text is drawn in', async () => {
    const ref = React.createRef<TextObject>()
    await draw(
      <Impl ref={ref} font={font} fontSize={40} color="#ff0000" position={[30, 0, 0]}>
        HI
      </Impl>
    )
    const raycaster = new Raycaster()
    const hits = (x: number, y: number) => {
      raycaster.setFromCamera(new Vector2(x / HALF, y / HALF), camera)
      return raycaster.intersectObject(ref.current!, false)
    }
    expect(hits(30, 0)).toHaveLength(1)
    expect(hits(30, 0)[0].object).toBe(ref.current)
    expect(hits(30, 0)[0].point.x).toBeCloseTo(30, 3)
    expect(hits(-60, 0)).toHaveLength(0)
    expect(hits(30, 60)).toHaveLength(0)
  })
})

describe('Text on WebGPU, fonts', () => {
  let canvas: HTMLCanvasElement
  let renderer: WebGPURenderer
  let root: ReturnType<typeof createWebGPURoot>
  let warn: ReturnType<typeof vi.spyOn>
  const drei = () =>
    warn.mock.calls.map((call: unknown[]) => String(call[0])).filter((m: string) => m.startsWith('drei:'))

  beforeEach(async () => {
    canvas = document.createElement('canvas')
    document.body.appendChild(canvas)
    renderer = new WebGPURenderer({ canvas, forceWebGL: true })
    await renderer.init()
    root = createWebGPURoot(canvas)
    await root.configure({ frameloop: 'never', size: { width: 50, height: 50, top: 0, left: 0 }, renderer })
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    warn.mockRestore()
    root.unmount()
    renderer.dispose()
    canvas.remove()
  })

  test('a .ttf is baked in the browser, with a warning', { timeout: 60_000 }, async () => {
    const onSync = vi.fn()
    let scene: Scene | undefined
    function CaptureScene() {
      scene = useThree((state) => state.scene) as Scene
      return null
    }
    flushSync(() =>
      root.render(
        <>
          <CaptureScene />
          <React.Suspense fallback={null}>
            <WebGPUText font={ttfUrl} onSync={onSync}>
              HI
            </WebGPUText>
          </React.Suspense>
        </>
      )
    )
    const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 10)
    camera.position.z = 5
    // The layout is reported from the frame that first draws the text
    await expect
      .poll(() => (renderer.render(scene!, camera), onSync.mock.calls.length), { timeout: 50_000, interval: 100 })
      .toBeGreaterThan(0)
    expect(onSync.mock.calls[0][0].measure().glyphCount).toBe(2)
    expect(drei().filter((message: string) => message.includes('in the browser'))).toHaveLength(1)
  })
})

describe('Text on WebGPU, props troika has and glyph does not', () => {
  test('warn once and are not set on the object', async () => {
    const canvas = document.createElement('canvas')
    document.body.appendChild(canvas)
    const renderer = new WebGPURenderer({ canvas, forceWebGL: true })
    await renderer.init()
    const root = createWebGPURoot(canvas)
    await root.configure({ frameloop: 'never', size: { width: 50, height: 50, top: 0, left: 0 }, renderer })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const ref = React.createRef<TextObject>()
    const Loose = WebGPUText as React.FC<Record<string, unknown>>
    try {
      for (let i = 0; i < 2; i++) {
        flushSync(() =>
          root.render(
            <React.Suspense fallback={null}>
              <Loose ref={ref} font={bakedUrl} strokeWidth={i + 1} curveRadius={5}>
                HI
              </Loose>
            </React.Suspense>
          )
        )
        await expect.poll(() => ref.current).toBeTruthy()
      }
      const messages = warn.mock.calls.map((call) => String(call[0])).filter((message) => message.startsWith('drei:'))
      expect(messages.filter((message) => message.includes('`strokeWidth`'))).toHaveLength(1)
      expect(messages.filter((message) => message.includes('`curveRadius`'))).toHaveLength(1)
      expect(ref.current).not.toHaveProperty('strokeWidth')
    } finally {
      warn.mockRestore()
      root.unmount()
      renderer.dispose()
      canvas.remove()
    }
  })
})
