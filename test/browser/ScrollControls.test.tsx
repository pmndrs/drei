import * as React from 'react'
import { createPointerEvents, createRoot, useThree, type RootState } from '@react-three/fiber/legacy'
import { WebGLRenderer } from 'three'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { ScrollControls, useScroll } from '../../src/core/Controls/ScrollControls/ScrollControls'

let container: HTMLDivElement
let renderer: WebGLRenderer
let root: ReturnType<typeof createRoot>

beforeEach(async () => {
  container = document.createElement('div')
  container.style.position = 'relative'
  container.style.width = container.style.height = '300px'
  document.body.appendChild(container)
  const canvas = document.createElement('canvas')
  container.appendChild(canvas)
  renderer = new WebGLRenderer({ canvas })
  root = createRoot(canvas)
  await root.configure({
    gl: renderer,
    events: createPointerEvents as (store: unknown) => RootState['events'],
    frameloop: 'never',
    size: { width: 300, height: 300, top: 0, left: 0 },
  })
})

afterEach(() => {
  root.unmount()
  renderer.dispose()
  container.remove()
})

// A Suspense boundary hides the canvas wrapper with display: none while children load. When the
// scroll listener attaches in that window the scroll length reads 0, and nothing re-attaches it
// once the canvas is shown, so the length must be measured when scrolling.
test('scroll offset follows the scroll position when the listener attached while hidden', async () => {
  container.style.display = 'none'
  let scroll!: ReturnType<typeof useScroll>
  let connected: unknown
  function Capture() {
    scroll = useScroll()
    connected = useThree((state) => state.events.connected)
    return null
  }
  root.render(
    <ScrollControls pages={3}>
      <Capture />
    </ScrollControls>
  )
  // Wait until the events are connected to the scroll container and the listener is attached
  await expect.poll(() => scroll?.el && container.contains(scroll.el)).toBe(true)
  await expect.poll(() => connected === scroll.el).toBe(true)
  // The first scroll event is skipped until the next animation frame
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  expect(scroll.el.scrollHeight).toBe(0)

  container.style.display = ''
  // The sticky 300px viewport plus 3 pages of 300px: 900px of scroll travel
  expect(scroll.el.scrollHeight).toBe(1200)
  scroll.el.scrollTop = 450
  await expect.poll(() => scroll.scroll.current).toBeCloseTo(0.5)
})
