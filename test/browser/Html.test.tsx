import * as React from 'react'
import { flushSync as flushDOM } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { createRoot as createThreeRoot, extend, flushSync } from '@react-three/fiber/legacy'
import { Group, Mesh, Vector3, WebGLRenderer } from 'three'
import { WebGPURenderer } from 'three/webgpu'
import { createRoot as createWebGPURoot, type RootState } from '@react-three/fiber'
import { useThree } from '@react-three/fiber/extension'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { Html } from '../../src/core/UI/Html/Html'

extend({ Group })
let container: HTMLDivElement
let root: Root
let sceneRoot: ReturnType<typeof createThreeRoot>
let renderer: WebGLRenderer | WebGPURenderer
let activeLabels: number
let errors: ReturnType<typeof vi.spyOn>

describe.each(['WebGLRenderer', 'WebGPURenderer'])('%s', (rendererType) => {
  beforeEach(async () => {
    activeLabels = 0
    container = document.createElement('div')
    document.body.appendChild(container)
    const canvas = document.createElement('canvas')
    container.appendChild(canvas)
    const config = { frameloop: 'never' as const, size: { width: 300, height: 300, top: 0, left: 0 } }
    if (rendererType === 'WebGLRenderer') {
      renderer = new WebGLRenderer({ canvas })
      sceneRoot = createThreeRoot(canvas)
      await sceneRoot.configure({ ...config, gl: renderer })
    } else {
      // Exercise WebGPURenderer's supported WebGL backend without requiring a
      // native GPU adapter on CI. Html's lifecycle is independent of the backend.
      renderer = new WebGPURenderer({ canvas, forceWebGL: true })
      await renderer.init()
      sceneRoot = createWebGPURoot(canvas)
      await sceneRoot.configure({ ...config, renderer })
    }
    root = createRoot(document.createElement('div'))
    errors = vi.spyOn(console, 'error')
  })

  afterEach(async () => {
    try {
      root.unmount()
      await expect.poll(() => activeLabels).toBe(0)
      expectNoRootWarnings()
    } finally {
      sceneRoot.unmount()
      renderer.dispose()
      container.remove()
      errors.mockRestore()
    }
  })

  function Label({ index }: { index: number }) {
    const [clicks, setClicks] = React.useState(0)
    React.useEffect(() => {
      activeLabels++
      return () => {
        activeLabels--
      }
    }, [])
    return (
      <button data-label={index} onClick={() => setClicks((value) => value + 1)}>
        Label {index}: {clicks}
      </button>
    )
  }

  function Labels({
    visible = true,
    transform = false,
    portal,
  }: {
    visible?: boolean
    transform?: boolean
    portal?: React.RefObject<HTMLElement>
  }) {
    // Reproduce a scene commit nested in a DOM commit, as happens when Canvas
    // mounts synchronously inside a layout effect. Both renderers are real.
    React.useLayoutEffect(() => {
      flushSync(() =>
        sceneRoot.render(
          <React.StrictMode>
            {visible &&
              Array.from({ length: 3 }, (_, index) => (
                <Html key={index} transform={transform} portal={portal}>
                  <Label index={index} />
                </Html>
              ))}
          </React.StrictMode>
        )
      )
    }, [visible, transform, portal])
    React.useLayoutEffect(
      () => () => {
        flushSync(() => sceneRoot.render(null))
      },
      []
    )
    return null
  }

  function expectNoRootWarnings() {
    expect(
      errors.mock.calls
        .flat()
        .map(String)
        .filter((message) =>
          /synchronously unmount a root|already been passed to createRoot|unmounted root|NotFoundError/.test(message)
        )
    ).toEqual([])
  }

  test.each([false, true])('labels mount and clean up safely with StrictMode=%s', async (strict) => {
    const labels = <Labels />
    root.render(strict ? <React.StrictMode>{labels}</React.StrictMode> : labels)
    await expect.poll(() => activeLabels).toBe(3)
    expect(container.querySelectorAll('[data-label]').length).toBe(3)
  })

  test('removing and remounting labels releases the old roots without losing new content', async () => {
    root.render(<Labels />)
    await expect.poll(() => activeLabels).toBe(3)
    root.render(<Labels visible={false} />)
    await expect.poll(() => activeLabels).toBe(0)
    expect(container.querySelector('[data-label]')).toBeNull()
    root.render(<Labels />)
    await expect.poll(() => activeLabels).toBe(3)
    expect(container.querySelectorAll('[data-label]').length).toBe(3)
  })

  test('an immediate remount survives teardown of the previous labels', async () => {
    root.render(<Labels />)
    await expect.poll(() => activeLabels).toBe(3)
    flushDOM(() => root.render(<Labels visible={false} />))
    flushDOM(() => root.render(<Labels />))
    await expect.poll(() => activeLabels).toBe(3)
    expect(container.querySelectorAll('[data-label]').length).toBe(3)
  })

  test('moving labels to another portal preserves their DOM and child state', async () => {
    const target = document.createElement('div')
    container.appendChild(target)
    root.render(<Labels />)
    await expect.poll(() => activeLabels).toBe(3)
    const button = container.querySelector<HTMLButtonElement>('[data-label="0"]')!
    button.click()
    await expect.poll(() => button.textContent).toBe('Label 0: 1')
    root.render(<Labels portal={{ current: target }} />)
    await expect.poll(() => target.querySelectorAll('[data-label]').length).toBe(3)
    expect(target.querySelector('[data-label="0"]')).toBe(button)
    expect(button.textContent).toBe('Label 0: 1')
  })

  test('switching transform mode keeps all labels mounted and tears down the final children', async () => {
    root.render(<Labels />)
    await expect.poll(() => activeLabels).toBe(3)
    root.render(<Labels transform />)
    await expect
      .poll(() => container.querySelector('[data-label]')?.parentElement?.parentElement?.style.pointerEvents)
      .toBe('auto')
    await expect.poll(() => activeLabels).toBe(3)
    root.render(<Labels />)
    await expect.poll(() => container.querySelector('[data-label]')?.parentElement?.style.transform).toBe('none')
    expect(container.querySelectorAll('[data-label]').length).toBe(3)
  })

  test('changing occlude recomputes occlusion without the camera moving', async () => {
    let state!: RootState
    function CaptureState() {
      state = useThree()
      return null
    }
    const wall = React.createRef<Mesh>()
    const onOcclude = vi.fn()
    function Scene({ occlude }: { occlude?: React.RefObject<Mesh>[] }) {
      return (
        <>
          <CaptureState />
          {/* Between the default camera (z = 5) and the label at the origin */}
          <mesh ref={wall} position={[0, 0, 2]}>
            <planeGeometry args={[4, 4]} />
            <meshBasicMaterial />
          </mesh>
          <Html occlude={occlude} onOcclude={onOcclude}>
            <div data-occluded />
          </Html>
        </>
      )
    }
    sceneRoot.render(<Scene />)
    await expect.poll(() => container.querySelector('[data-occluded]')).not.toBeNull()
    state.advance(performance.now())
    expect(onOcclude).not.toHaveBeenCalled()

    // Nothing moves; only the prop changes
    const lastOcclusion = () => {
      state.advance(performance.now())
      return onOcclude.mock.lastCall?.[0]
    }
    sceneRoot.render(<Scene occlude={[wall as React.RefObject<Mesh>]} />)
    await expect.poll(lastOcclusion).toBe(true)
    sceneRoot.render(<Scene />)
    await expect.poll(lastOcclusion).toBe(false)
  })

  test('a transformed label stays on its projected position when the canvas width is odd', async () => {
    container.style.position = 'relative'
    await sceneRoot.configure({ size: { width: 301, height: 301, top: 0, left: 0 } })
    let state!: RootState
    function CaptureState() {
      state = useThree()
      return null
    }
    const position = new Vector3(1, 0.5, 0)
    sceneRoot.render(
      <>
        <CaptureState />
        <Html transform position={position}>
          <div data-box style={{ width: 20, height: 20 }} />
        </Html>
      </>
    )
    await expect.poll(() => container.querySelector('[data-box]')).not.toBeNull()
    state.advance(performance.now())
    state.advance(performance.now())
    const box = container.querySelector('[data-box]')!.getBoundingClientRect()
    const origin = container.getBoundingClientRect()
    const projected = position.clone().project(state.camera)
    expect(box.x + box.width / 2 - origin.x).toBeCloseTo(((projected.x + 1) / 2) * 301, 0)
    expect(box.y + box.height / 2 - origin.y).toBeCloseTo(((1 - projected.y) / 2) * 301, 0)
  })
})
