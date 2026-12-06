import * as React from 'react'
import { createRoot as createLegacyRoot } from '@react-three/fiber/legacy'
import { createRoot as createWebGPURoot } from '@react-three/fiber'
import { Mesh, MeshBasicMaterial, WebGLRenderer } from 'three'
import { WebGPURenderer } from 'three/webgpu'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { GradientTexture as LegacyGradientTexture } from '../../src/legacy/Textures/GradientTexture/GradientTexture'
import { GradientTexture as WebGPUGradientTexture } from '../../src/webgpu/Textures/GradientTexture/GradientTexture'

describe.each(['WebGLRenderer', 'WebGPURenderer'] as const)('%s', (rendererType) => {
  const GradientTexture = (
    rendererType === 'WebGLRenderer' ? LegacyGradientTexture : WebGPUGradientTexture
  ) as typeof LegacyGradientTexture
  let canvas: HTMLCanvasElement
  let renderer: WebGLRenderer | WebGPURenderer
  let root: ReturnType<typeof createLegacyRoot>

  beforeEach(async () => {
    canvas = document.createElement('canvas')
    document.body.appendChild(canvas)
    const config = { frameloop: 'never' as const, size: { width: 100, height: 100, top: 0, left: 0 } }
    if (rendererType === 'WebGLRenderer') {
      renderer = new WebGLRenderer({ canvas })
      root = createLegacyRoot(canvas)
      await root.configure({ ...config, gl: renderer })
    } else {
      // WebGPURenderer's WebGL backend, so the test runs without a GPU adapter
      renderer = new WebGPURenderer({ canvas, forceWebGL: true })
      await renderer.init()
      root = createWebGPURoot(canvas) as unknown as typeof root
      await root.configure({ ...config, renderer } as any)
    }
  })

  afterEach(() => {
    root.unmount()
    renderer.dispose()
    canvas.remove()
  })

  // The canvas was memoized on `stops` alone, so with the same stops array the texture kept
  // drawing whatever it was first drawn with.
  test('the texture follows colors, size and width while stops stay the same', async () => {
    const stops = [0, 1]
    const mesh = React.createRef<Mesh>()
    const image = () =>
      ((mesh.current?.material as MeshBasicMaterial | undefined)?.map?.image ?? null) as HTMLCanvasElement | null
    const topLeft = () => Array.from(image()!.getContext('2d')!.getImageData(0, 0, 1, 1).data.slice(0, 3))
    function Scene({ colors, size, width }: { colors: string[]; size?: number; width?: number }) {
      return (
        <mesh ref={mesh}>
          <planeGeometry />
          <meshBasicMaterial>
            <GradientTexture stops={stops} colors={colors} size={size} width={width} />
          </meshBasicMaterial>
        </mesh>
      )
    }

    root.render(<Scene colors={['red', 'red']} size={32} width={4} />)
    await expect.poll(() => image()).not.toBeNull()
    expect(topLeft()).toEqual([255, 0, 0])

    root.render(<Scene colors={['blue', 'blue']} size={32} width={4} />)
    await expect.poll(topLeft).toEqual([0, 0, 255])

    root.render(<Scene colors={['blue', 'blue']} size={64} width={8} />)
    await expect.poll(() => [image()!.width, image()!.height]).toEqual([8, 64])
  })
})
