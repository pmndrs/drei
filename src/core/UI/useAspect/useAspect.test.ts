import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAspect } from './useAspect'

type MockViewport = {
  width: number
  height: number
  aspect: number
}

let viewport: MockViewport = { width: 10, height: 10, aspect: 1 }

function setViewport(width: number, height: number) {
  viewport = { width, height, aspect: width / height }
}

vi.mock('@react-three/fiber/extension', () => ({
  useThree: (selector: (state: { viewport: MockViewport }) => unknown) => selector({ viewport }),
}))

describe('useAspect', () => {
  beforeEach(() => {
    setViewport(10, 10)
  })

  it('scales to viewport width when the viewport is wider than the content', () => {
    setViewport(20, 10)
    const [w, h, z] = useAspect(16, 10)
    expect(w).toBeCloseTo(20)
    expect(h).toBeCloseTo(12.5)
    expect(h).toBeGreaterThan(10)
    expect(w / h).toBeCloseTo(16 / 10)
    expect(z).toBe(1)
  })

  it('scales to viewport height when the viewport is taller than the content', () => {
    setViewport(10, 20)
    const [w, h, z] = useAspect(16, 9)
    expect(w).toBeCloseTo(320 / 9)
    expect(h).toBeCloseTo(20)
    expect(w).toBeGreaterThan(10)
    expect(w / h).toBeCloseTo(16 / 9)
    expect(z).toBe(1)
  })

  it('matches the viewport dimensions when aspect ratios are equal', () => {
    setViewport(16, 9)
    const [w, h, z] = useAspect(1920, 1080)
    expect(w).toBeCloseTo(16)
    expect(h).toBeCloseTo(9)
    expect(z).toBe(1)
  })

  it('scales width and height by factor while keeping z at 1', () => {
    setViewport(16, 9)
    expect(useAspect(1920, 1080)).toEqual([16, 9, 1])
    expect(useAspect(1920, 1080, 0.5)).toEqual([8, 4.5, 1])
    expect(useAspect(1920, 1080, 2)).toEqual([32, 18, 1])
    expect(useAspect(1920, 1080, 0)).toEqual([0, 0, 1])
  })

  it('handles portrait and square inputs across wide and tall viewports', () => {
    setViewport(16, 9)
    const [pw, ph, pz] = useAspect(1080, 1920)
    expect(pw).toBeCloseTo(16)
    expect(ph).toBeCloseTo((16 * 1920) / 1080)
    expect(pz).toBe(1)

    expect(useAspect(1, 1)).toEqual([16, 16, 1])

    setViewport(9, 16)
    expect(useAspect(1, 1)).toEqual([16, 16, 1])
  })

  it('recalculates when the viewport changes', () => {
    setViewport(20, 10)
    const first = useAspect(1920, 1080)
    expect(first[0]).toBeCloseTo(20)
    expect(first[1]).toBeCloseTo(11.25)
    expect(first[2]).toBe(1)

    setViewport(8, 12)
    const second = useAspect(1920, 1080)
    expect(second[0]).toBeCloseTo(64 / 3)
    expect(second[1]).toBeCloseTo(12)
    expect(second[2]).toBe(1)
  })
})
