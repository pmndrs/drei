import * as React from 'react'
import { createRoot, flushSync, useThree, type RootState } from '@react-three/fiber/legacy'
import {
  BasicShadowMap,
  MeshLambertMaterial,
  OrthographicCamera,
  PCFShadowMap,
  WebGLRenderer,
  WebGLRenderTarget,
  type ShadowMapType,
} from 'three'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { SoftShadows, type SoftShadowsProps } from '../../src/legacy/Materials/SoftShadows/SoftShadows'

const SIZE = 64

describe.each([
  ['PCFShadowMap', PCFShadowMap],
  ['BasicShadowMap', BasicShadowMap],
])('legacy SoftShadows, %s', (_, shadowMapType) => {
  let canvas: HTMLCanvasElement
  let renderer: WebGLRenderer
  let root: ReturnType<typeof createRoot>
  let state: RootState | undefined

  function CaptureState() {
    state = useThree()
    return null
  }

  async function setup() {
    state = undefined
    canvas = document.createElement('canvas')
    document.body.appendChild(canvas)
    // Looks straight down at the floor
    const camera = new OrthographicCamera(-3, 3, 3, -3, 0.1, 20)
    camera.position.set(0, 10, 0)
    camera.lookAt(0, 0, 0)
    // Keep r3f from fitting the frustum to the canvas size
    ;(camera as any).manual = true
    renderer = new WebGLRenderer({ canvas })
    root = createRoot(canvas)
    await root.configure({
      camera,
      frameloop: 'never',
      size: { width: SIZE, height: SIZE, top: 0, left: 0 },
      gl: renderer,
    })
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = shadowMapType as ShadowMapType
  }

  function teardown() {
    flushSync(() => root.unmount())
    renderer.dispose()
    canvas.remove()
  }

  beforeEach(setup)
  afterEach(teardown)

  /** Renders a box above a floor, lit from +x at 45 degrees, and returns the pixels across the shadow. */
  async function renderFloor(softShadows: SoftShadowsProps | null, floorMaterial?: MeshLambertMaterial[]) {
    flushSync(() =>
      root.render(
        <>
          <CaptureState />
          {softShadows && <SoftShadows {...softShadows} />}
          <directionalLight castShadow position={[5, 5, 0]} intensity={3} shadow-mapSize={[512, 512]}>
            <orthographicCamera attach="shadow-camera" args={[-5, 5, 5, -5, 0.1, 20]} />
          </directionalLight>
          <mesh castShadow position={[1.5, 1.5, 0]}>
            <boxGeometry />
            <meshLambertMaterial />
          </mesh>
          <mesh receiveShadow position={[0, -0.5, 0]} material={floorMaterial}>
            <boxGeometry args={[10, 1, 10]} />
            {!floorMaterial && <meshLambertMaterial />}
          </mesh>
        </>
      )
    )
    await expect.poll(() => state).toBeDefined()
    const target = new WebGLRenderTarget(SIZE, SIZE)
    renderer.setRenderTarget(target)
    renderer.render(state!.scene, state!.camera)
    const pixels = new Uint8Array(SIZE * 4)
    renderer.readRenderTargetPixels(target, 0, SIZE / 2, SIZE, 1, pixels)
    renderer.setRenderTarget(null)
    target.dispose()
    return Array.from(pixels)
  }

  /** The pixels from a new renderer that only ever saw these props */
  async function renderFresh(...args: Parameters<typeof renderFloor>) {
    teardown()
    await setup()
    return renderFloor(...args)
  }

  // three reuses a compiled program until every material using it is disposed, and it doesn't look at
  // ShaderChunk to tell programs apart, so the shader with the new props was never compiled.
  test.each<[string, SoftShadowsProps | null, SoftShadowsProps | null]>([
    ['changing size', { size: 0 }, { size: 25 }],
    ['changing samples', { samples: 1 }, { samples: 20 }],
    ['changing focus', { focus: 0 }, { focus: 2 }],
    ['mounting', null, {}],
    ['unmounting', {}, null],
  ])('%s after the first frame updates the shadow', async (_, from, to) => {
    const first = await renderFloor(from)
    const changed = await renderFloor(to)
    expect(changed).not.toEqual(first)
    expect(changed).toEqual(await renderFresh(to))
  })

  test('changing size updates a mesh with an array of materials', async () => {
    const materials = () => Array.from({ length: 6 }, () => new MeshLambertMaterial())
    const floor = materials()
    const first = await renderFloor({ size: 0 }, floor)
    const changed = await renderFloor({ size: 25 }, floor)
    expect(changed).not.toEqual(first)
    expect(changed).toEqual(await renderFresh({ size: 25 }, materials()))
  })

  test('changing props leaves no old programs behind', async () => {
    await renderFloor({ size: 0 })
    const count = renderer.info.programs!.length
    for (const size of [5, 10, 15]) await renderFloor({ size })
    expect(renderer.info.programs!.length).toBe(count)
  })
})
