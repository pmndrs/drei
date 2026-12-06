import * as React from 'react'
import { createRoot } from '@react-three/fiber/legacy'
import { Mesh, PerspectiveCamera, WebGLRenderer } from 'three'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { useGLTF } from '../../src/core/Loaders/useGLTF/useGLTF'

// #2684: three's meshopt decoder is imported when a meshopt-compressed file is loaded, not with drei.

// A single triangle at (0,0,0), (1,0,0), (0,1,0) whose positions are EXT_meshopt_compression
// encoded (meshoptimizer's encodeGltfBuffer, mode ATTRIBUTES). The extension is required.
const MESHOPT_TRIANGLE =
  'Z2xURgIAAAAAAwAAoAIAAEpTT057ImFzc2V0Ijp7InZlcnNpb24iOiIyLjAifSwiZXh0ZW5zaW9uc1VzZWQiOlsiRVhUX21lc2hvcHRfY29tcHJlc3Npb24iXSwiZXh0ZW5zaW9uc1JlcXVpcmVkIjpbIkVYVF9tZXNob3B0X2NvbXByZXNzaW9uIl0sImJ1ZmZlcnMiOlt7ImJ5dGVMZW5ndGgiOjY4fSx7ImJ5dGVMZW5ndGgiOjM2LCJleHRlbnNpb25zIjp7IkVYVF9tZXNob3B0X2NvbXByZXNzaW9uIjp7ImZhbGxiYWNrIjp0cnVlfX19XSwiYnVmZmVyVmlld3MiOlt7ImJ1ZmZlciI6MSwiYnl0ZUxlbmd0aCI6MzYsImJ5dGVTdHJpZGUiOjEyLCJ0YXJnZXQiOjM0OTYyLCJleHRlbnNpb25zIjp7IkVYVF9tZXNob3B0X2NvbXByZXNzaW9uIjp7ImJ1ZmZlciI6MCwiYnl0ZU9mZnNldCI6MCwiYnl0ZUxlbmd0aCI6NjcsImJ5dGVTdHJpZGUiOjEyLCJjb3VudCI6MywibW9kZSI6IkFUVFJJQlVURVMifX19XSwiYWNjZXNzb3JzIjpbeyJidWZmZXJWaWV3IjowLCJjb21wb25lbnRUeXBlIjo1MTI2LCJjb3VudCI6MywidHlwZSI6IlZFQzMiLCJtaW4iOlswLDAsMF0sIm1heCI6WzEsMSwwXX1dLCJtZXNoZXMiOlt7InByaW1pdGl2ZXMiOlt7ImF0dHJpYnV0ZXMiOnsiUE9TSVRJT04iOjB9fV19XSwibm9kZXMiOlt7Im1lc2giOjAsIm5hbWUiOiJ0cmlhbmdsZSJ9XSwic2NlbmVzIjpbeyJub2RlcyI6WzBdfV0sInNjZW5lIjowfSBEAAAAQklOAKAAAAE8AAAA//8BPAAAAH59AAABDAAAAP8BDAAAAH4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'

let canvas: HTMLCanvasElement
let renderer: WebGLRenderer
let root: ReturnType<typeof createRoot>

const decoderRequested = () =>
  performance.getEntriesByType('resource').some((entry) => entry.name.includes('meshopt_decoder'))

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

describe('useGLTF meshopt (#2684)', () => {
  test('does not import the meshopt decoder up front', () => {
    expect(decoderRequested()).toBe(false)
  })

  test('decodes a meshopt-compressed file', async () => {
    const bytes = Uint8Array.from(atob(MESHOPT_TRIANGLE), (c) => c.charCodeAt(0))
    const url = URL.createObjectURL(new Blob([bytes], { type: 'model/gltf-binary' }))
    let positions: number[] | undefined
    function Model() {
      const { nodes } = useGLTF(url)
      positions = Array.from((nodes.triangle as Mesh).geometry.attributes.position.array)
      return null
    }
    try {
      await root.render(
        <React.Suspense fallback={null}>
          <Model />
        </React.Suspense>
      )
      await expect.poll(() => positions, { timeout: 5000 }).toEqual([0, 0, 0, 1, 0, 0, 0, 1, 0])
      expect(decoderRequested()).toBe(true)
    } finally {
      useGLTF.clear(url)
      URL.revokeObjectURL(url)
    }
  })
})
