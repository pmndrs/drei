import * as React from 'react'
import { advance, createRoot } from '@react-three/fiber/legacy'
import { Group, Mesh, MeshBasicMaterial, PerspectiveCamera, WebGLRenderer } from 'three'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { SpriteAnimator } from '../../src/core/Helpers/SpriteAnimator/SpriteAnimator'

// #2251: a plain sprite sheet (textureImageURL + numberOfFrames, no JSON) must load.

let canvas: HTMLCanvasElement
let renderer: WebGLRenderer
let root: ReturnType<typeof createRoot>

/** A 4 x 2 sheet of 32 x 32 frames, each filled with an opaque colour. */
function makeSheet(): string {
  const sheet = document.createElement('canvas')
  sheet.width = 128
  sheet.height = 64
  const ctx = sheet.getContext('2d')!
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = `hsl(${i * 45}, 80%, 50%)`
    ctx.fillRect((i % 4) * 32, Math.floor(i / 4) * 32, 32, 32)
  }
  return sheet.toDataURL('image/png')
}

beforeEach(async () => {
  canvas = document.createElement('canvas')
  document.body.appendChild(canvas)
  renderer = new WebGLRenderer({ canvas })
  root = createRoot(canvas)
  await root.configure({
    gl: renderer,
    camera: new PerspectiveCamera(50, 1, 0.1, 100),
    frameloop: 'never',
    dpr: 1,
    size: { width: 200, height: 200, top: 0, left: 0 },
  })
})

afterEach(() => {
  root.unmount()
  renderer.dispose()
  canvas.remove()
})

describe('SpriteAnimator (#2251)', () => {
  test.each([true, false])('loads an image-only sprite sheet (asSprite=%s)', async (asSprite) => {
    const group = React.createRef<Group>()
    const url = makeSheet()
    await root.render(
      <SpriteAnimator ref={group} textureImageURL={url} numberOfFrames={8} fps={30} asSprite={asSprite} loop />
    )

    const material = () => {
      let found: MeshBasicMaterial | undefined
      group.current?.traverse((child) => {
        if ((child as Mesh).isMesh) found = (child as Mesh).material as MeshBasicMaterial
      })
      return found
    }

    await expect.poll(() => material()?.map?.image, { timeout: 5000 }).toBeTruthy()
    const map = material()!.map!
    expect((map.image as HTMLImageElement).width).toBe(128)
    // One frame of a 4 x 2 sheet
    await expect.poll(() => map.repeat.x).toBeCloseTo(0.25)
    expect(map.repeat.y).toBeCloseTo(0.5)

    // And it animates: the offset moves between frames.
    const offsets = new Set<string>()
    let time = performance.now()
    for (let i = 0; i < 20; i++) {
      advance((time += 1000 / 10))
      offsets.add(`${map.offset.x.toFixed(3)},${map.offset.y.toFixed(3)}`)
      await new Promise((resolve) => setTimeout(resolve, 40))
    }
    expect(offsets.size).toBeGreaterThan(1)
  })
})
