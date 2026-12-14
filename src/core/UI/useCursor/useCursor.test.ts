import { createElement } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { useCursor } from './useCursor'

let root: ReturnType<typeof createRoot>
let originalCursor: string

beforeEach(() => {
  root = createRoot(document.createElement('div'))
  originalCursor = document.body.style.cursor
  document.body.style.cursor = 'wait'
})

afterEach(() => {
  root.unmount()
  document.body.style.cursor = originalCursor
})

test('leaves the body cursor alone until hover and resets it on pointer out', () => {
  function Cursor({ hovered }: { hovered: boolean }) {
    useCursor(hovered)
    return null
  }

  flushSync(() => root.render(createElement(Cursor, { hovered: false })))
  expect(document.body.style.cursor).toBe('wait')

  flushSync(() => root.render(createElement(Cursor, { hovered: true })))
  expect(document.body.style.cursor).toBe('pointer')

  flushSync(() => root.render(createElement(Cursor, { hovered: false })))
  expect(document.body.style.cursor).toBe('auto')
})

test('applies custom cursors only to the supplied container and cleans up on unmount', () => {
  const container = document.createElement('canvas')
  function Cursor() {
    useCursor(true, 'grab', 'crosshair', container)
    return null
  }

  flushSync(() => root.render(createElement(Cursor)))
  expect(container.style.cursor).toBe('grab')
  expect(document.body.style.cursor).toBe('wait')

  flushSync(() => root.render(null))
  expect(container.style.cursor).toBe('crosshair')
  expect(document.body.style.cursor).toBe('wait')
})
