import { describe, expect, it } from 'vitest'
import { Box3, Matrix4, Raycaster, Vector3 } from 'three/webgpu'
import type { Intersection } from 'three/webgpu'
import { DEFAULT_TEXT_FONT, fontKind, raycastText, type TextObject } from './Text'

// Not part of `yarn test` yet (vitest.config.ts only includes test/canary). Run with:
//   npx vitest run --config /dev/null src/webgpu/UI/Text/Text.test.ts --environment node
// What the text draws is tested in a browser, on both renderers: test/browser/Text.test.tsx

/** What raycastText reads of a glyph Text: the box its ink fills, in local units, and its world matrix. */
function text(box: Box3, matrixWorld = new Matrix4()) {
  return { boundingBox: box, matrixWorld } as unknown as TextObject
}

function cast(object: TextObject, origin: [number, number, number], direction: [number, number, number] = [0, 0, -1]) {
  const raycaster = new Raycaster(new Vector3(...origin), new Vector3(...direction).normalize())
  const hits: Intersection[] = []
  raycastText.call(object, raycaster, hits)
  return { hits, raycaster }
}

const box = () => new Box3(new Vector3(-2, -0.5, 0), new Vector3(2, 0.5, 0))

describe('Text (WebGPU) raycast', () => {
  it('hits inside the rectangle the text is drawn in', () => {
    const object = text(box())
    const { hits } = cast(object, [1.5, 0.25, 10])
    expect(hits).toHaveLength(1)
    expect(hits[0].object).toBe(object)
    expect(hits[0].distance).toBeCloseTo(10)
    expect(hits[0].point.toArray()).toEqual([1.5, 0.25, 0])
  })

  it('misses outside it', () => {
    expect(cast(text(box()), [2.1, 0, 10]).hits).toHaveLength(0)
    expect(cast(text(box()), [0, 0.6, 10]).hits).toHaveLength(0)
  })

  it('misses a text with no ink', () => {
    expect(cast(text(new Box3()), [0, 0, 10]).hits).toHaveLength(0)
  })

  it('misses a text behind the ray, and one the ray runs along', () => {
    expect(cast(text(box()), [0, 0, 10], [0, 0, 1]).hits).toHaveLength(0)
    expect(cast(text(box()), [-10, 0, 0], [1, 0, 0]).hits).toHaveLength(0)
  })

  it('follows the transform of the text', () => {
    // Moved 5 to the right, turned a quarter around y: the text now spans z, not x
    const matrixWorld = new Matrix4().makeRotationY(Math.PI / 2).setPosition(5, 0, 0)
    const object = text(box(), matrixWorld)
    expect(cast(object, [10, 0, 1.5], [-1, 0, 0]).hits).toHaveLength(1)
    expect(cast(object, [10, 0, 2.5], [-1, 0, 0]).hits).toHaveLength(0)
    const [hit] = cast(object, [10, 0.25, -1], [-1, 0, 0]).hits
    expect(hit.point.x).toBeCloseTo(5)
    expect(hit.point.y).toBeCloseTo(0.25)
    expect(hit.point.z).toBeCloseTo(-1)
    expect(hit.distance).toBeCloseTo(5)
  })

  it('respects the near and far of the raycaster', () => {
    const object = text(box())
    const raycaster = new Raycaster(new Vector3(0, 0, 10), new Vector3(0, 0, -1), 0, 5)
    const hits: Intersection[] = []
    raycastText.call(object, raycaster, hits)
    expect(hits).toHaveLength(0)
    raycaster.far = 20
    raycaster.near = 11
    raycastText.call(object, raycaster, hits)
    expect(hits).toHaveLength(0)
  })
})

describe('Text (WebGPU) fonts', () => {
  it('takes a .font.glb as baked', () => {
    expect(fontKind('/fonts/inter.font.glb')).toBe('baked')
    expect(fontKind('https://example.com/fonts/Inter.GLB?v=2#regular')).toBe('baked')
  })

  it('takes .ttf, .otf and URLs without an extension as sources to bake in the browser', () => {
    expect(fontKind('/fonts/Inter-Regular.ttf')).toBe('source')
    expect(fontKind('/fonts/Inter-Regular.otf?v=2')).toBe('source')
    expect(fontKind('https://example.com/font?family=Inter')).toBe('source')
    expect(fontKind('blob:https://example.com/0c7f')).toBe('source')
  })

  it('refuses .woff and .woff2, which glyph does not read', () => {
    expect(fontKind('/fonts/Inter-Regular.woff')).toBe('unreadable')
    expect(fontKind('https://fonts.gstatic.com/s/inter/v20/abc.woff2?x=1')).toBe('unreadable')
  })

  it('defaults to a font glyph can bake', () => {
    expect(fontKind(DEFAULT_TEXT_FONT)).toBe('source')
  })
})
