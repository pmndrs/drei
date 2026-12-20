import { describe, expect, it, vi } from 'vitest'
import { useIntersect } from './useIntersect'

// Runs under `yarn test:canary` (vitest.config.ts). No Canvas/WebGL: hooks
// and frame callbacks are captured instead of rendered, and the legacy
// onBeforeRender path is driven by hand, so the visibility logic runs for real.

let effects: (() => void | (() => void))[] = []
let frameCallbacks: { phase: string; fn: (state: { isLegacy: boolean }) => void }[] = []

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>()
  return {
    ...actual,
    useRef: (initial: unknown) => ({ current: initial }),
    useMemo: (factory: () => unknown) => factory(),
    useLayoutEffect: (fn: () => void) => fn(),
    useEffect: (fn: () => void | (() => void)) => {
      effects.push(fn)
    },
  }
})

vi.mock('@react-three/fiber/extension', () => ({
  useThree: () => ({ isLegacy: true }),
  useFrame: (fn: (state: { isLegacy: boolean }) => void, opts: { phase: string }) => {
    frameCallbacks.push({ phase: opts.phase, fn })
  },
}))

function setup() {
  effects = []
  frameCallbacks = []
  const changes: boolean[] = []
  // eslint-disable-next-line react-hooks/rules-of-hooks -- hooks are mocked above
  const ref = useIntersect((visible) => changes.push(visible))
  const object = { onBeforeRender: () => {} }
  ;(ref as { current: unknown }).current = object
  const cleanups = effects.map((fn) => fn()).filter(Boolean) as (() => void)[]
  const frame = () => {
    for (const phase of ['start', 'end']) {
      frameCallbacks.filter((c) => c.phase === phase).forEach((c) => c.fn({ isLegacy: true }))
    }
  }
  const renderInFrustum = () => {
    frameCallbacks.filter((c) => c.phase === 'start').forEach((c) => c.fn({ isLegacy: true }))
    object.onBeforeRender()
    frameCallbacks.filter((c) => c.phase === 'end').forEach((c) => c.fn({ isLegacy: true }))
  }
  const unmount = () => cleanups.forEach((fn) => fn())
  return { ref, object, changes, frame, renderInFrustum, unmount }
}

describe('useIntersect', () => {
  it('fires visible=false when the object leaves the frustum', () => {
    const { changes, frame, renderInFrustum } = setup()
    renderInFrustum()
    frame()
    expect(changes).toEqual([true, false])
  })

  it('fires visible=false on unmount while visible', () => {
    const { changes, renderInFrustum, unmount } = setup()
    renderInFrustum()
    unmount()
    expect(changes).toEqual([true, false])
  })

  it('fires visible=false when the ref detaches while visible', () => {
    const { ref, changes, frame, renderInFrustum } = setup()
    renderInFrustum()
    ;(ref as { current: unknown }).current = null
    frame()
    expect(changes).toEqual([true, false])
  })

  it('does not fire on unmount when never visible', () => {
    const { changes, unmount } = setup()
    unmount()
    expect(changes).toEqual([])
  })
})
