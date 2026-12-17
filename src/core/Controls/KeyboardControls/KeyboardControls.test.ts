import { describe, expect, it, vi } from 'vitest'
import { KeyboardControls } from './KeyboardControls'

// Runs under `yarn test:canary` (vitest.config.ts). No Canvas/WebGL: the
// effect is captured instead of rendered, and key events are dispatched on a
// real EventTarget passed as domElement, so the handler logic runs for real.

let effect: (() => void | (() => void)) | null = null

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>()
  return {
    ...actual,
    useMemo: (factory: () => unknown) => factory(),
    useEffect: (fn: () => void | (() => void)) => {
      effect = fn
    },
  }
})

type KeyEvent = Event & { key: string; code: string }

function setup(map: { name: string; keys: string[]; up?: boolean }[]) {
  const changes: [string, boolean][] = []
  const domElement = new EventTarget() as HTMLElement
  const windowTarget = new EventTarget()
  ;(globalThis as { window?: EventTarget }).window = windowTarget
  effect = null
  const element = KeyboardControls({
    map,
    domElement,
    onChange: (name, pressed) => changes.push([name, pressed]),
    children: null,
  }) as { props: { value: [unknown, () => Record<string, boolean>] } }
  const getState = element.props.value[1]
  const cleanup = effect!()
  const dispatch = (type: 'keydown' | 'keyup', key: string, code = key) => {
    const event = new Event(type) as KeyEvent
    event.key = key
    event.code = code
    domElement.dispatchEvent(event)
  }
  const blur = () => windowTarget.dispatchEvent(new Event('blur'))
  return { getState, changes, dispatch, blur, cleanup }
}

describe('KeyboardControls', () => {
  it('stays pressed while any mapped key is held', () => {
    const { getState, changes, dispatch } = setup([{ name: 'forward', keys: ['ArrowUp', 'KeyW'] }])

    dispatch('keydown', 'ArrowUp')
    dispatch('keydown', 'w', 'KeyW')
    expect(getState().forward).toBe(true)

    // Releasing W must not clear the action while ArrowUp is still held.
    dispatch('keyup', 'w', 'KeyW')
    expect(getState().forward).toBe(true)

    dispatch('keyup', 'ArrowUp')
    expect(getState().forward).toBe(false)
    expect(changes).toEqual([
      ['forward', true],
      ['forward', false],
    ])
  })

  it('does not re-fire on key repeat', () => {
    const { changes, dispatch } = setup([{ name: 'jump', keys: ['Space'] }])
    dispatch('keydown', ' ', 'Space')
    dispatch('keydown', ' ', 'Space')
    dispatch('keyup', ' ', 'Space')
    expect(changes).toEqual([
      ['jump', true],
      ['jump', false],
    ])
  })

  it('supports one key driving two actions', () => {
    const { getState, dispatch } = setup([
      { name: 'forward', keys: ['KeyW'] },
      { name: 'sprint', keys: ['KeyW', 'ShiftLeft'] },
    ])
    dispatch('keydown', 'w', 'KeyW')
    expect(getState()).toEqual({ forward: true, sprint: true })
    dispatch('keyup', 'w', 'KeyW')
    expect(getState()).toEqual({ forward: false, sprint: false })
  })

  it('does not emit a release for a keyup with no observed keydown', () => {
    const { getState, changes, dispatch } = setup([{ name: 'forward', keys: ['KeyW'] }])
    dispatch('keyup', 'w', 'KeyW')
    expect(getState().forward).toBe(false)
    expect(changes).toEqual([])

    // A duplicate keyup after a real press/release is also not a transition.
    dispatch('keydown', 'w', 'KeyW')
    dispatch('keyup', 'w', 'KeyW')
    dispatch('keyup', 'w', 'KeyW')
    expect(changes).toEqual([
      ['forward', true],
      ['forward', false],
    ])
  })

  it('does not re-emit a release when keyup arrives after blur', () => {
    const { getState, changes, dispatch, blur } = setup([{ name: 'forward', keys: ['KeyW'] }])
    dispatch('keydown', 'w', 'KeyW')
    blur()
    blur()
    // Blur already reported the release; the late keyup must not report it again.
    dispatch('keyup', 'w', 'KeyW')
    expect(getState().forward).toBe(false)
    expect(changes).toEqual([
      ['forward', true],
      ['forward', false],
    ])
  })

  it('keeps up: false silent on release, blur and stray keyup', () => {
    const { getState, changes, dispatch, blur } = setup([{ name: 'jump', keys: ['Space'], up: false }])
    dispatch('keyup', ' ', 'Space')
    expect(changes).toEqual([])
    dispatch('keydown', ' ', 'Space')
    dispatch('keyup', ' ', 'Space')
    expect(changes).toEqual([['jump', true]])
    blur()
    dispatch('keyup', ' ', 'Space')
    expect(getState().jump).toBe(false)
    expect(changes).toEqual([['jump', true]])
  })
})
