import * as React from 'react'
import { createRoot, extend } from '@react-three/fiber/legacy'
import { Mesh, MeshBasicMaterial, Object3D, PerspectiveCamera, ShapeGeometry, WebGLRenderer } from 'three'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { Svg, type SvgProps } from '../../src/core/Helpers/Svg/Svg'

// #2137: a user's renderOrder must not be discarded; paths count up from it.

extend({ Object3D, Mesh, ShapeGeometry, MeshBasicMaterial })

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
  '<rect x="10" y="10" width="40" height="40" fill="red" stroke="black" stroke-width="2"/>' +
  '<rect x="30" y="30" width="40" height="40" fill="blue" stroke="black" stroke-width="2"/>' +
  '</svg>'

let canvas: HTMLCanvasElement
let renderer: WebGLRenderer
let root: ReturnType<typeof createRoot>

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

/** renderOrder of each mesh in draw order: fill, stroke, fill, stroke. */
async function renderOrders(props: Partial<SvgProps>) {
  const ref = React.createRef<Object3D>()
  await root.render(
    <React.Suspense fallback={null}>
      <Svg ref={ref} src={SVG} {...props} />
    </React.Suspense>
  )
  const orders = () => {
    const result: number[] = []
    ref.current?.traverse((child) => {
      if ((child as Mesh).isMesh) result.push(child.renderOrder)
    })
    return result
  }
  await expect.poll(() => orders().length).toBe(4)
  return orders()
}

describe('Svg (#2137)', () => {
  test('counts up from 0 without a renderOrder', async () => {
    expect(await renderOrders({})).toEqual([0, 1, 2, 3])
  })

  test('counts up from the renderOrder given on Svg', async () => {
    expect(await renderOrders({ renderOrder: 10 })).toEqual([10, 11, 12, 13])
  })

  test('counts up from the renderOrder given on the mesh props', async () => {
    expect(await renderOrders({ fillMeshProps: { renderOrder: 5 }, strokeMeshProps: { renderOrder: 100 } })).toEqual([
      5, 101, 7, 103,
    ])
  })
})

describe('Svg (#2929)', () => {
  test('fills paths without the createShapes() deprecation warning that three r185 added', async () => {
    const warn = vi.spyOn(console, 'warn')
    try {
      expect(await renderOrders({})).toEqual([0, 1, 2, 3])
      expect(warn).not.toHaveBeenCalledWith(expect.stringContaining('createShapes() is deprecated'))
    } finally {
      warn.mockRestore()
    }
  })
})
