import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { PointMaterialImpl } from './PointMaterial'

// Not part of `yarn test` yet (vitest.config.ts only includes test/canary). Run with:
//   npx vitest run --config /dev/null src/webgpu/Materials/PointMaterial/PointMaterial.test.ts --environment node

describe('PointMaterial (WebGPU)', () => {
  it('is a node material, so the renderer uses it as-is instead of dropping onBeforeCompile', () => {
    const material = new PointMaterialImpl()
    expect(material).toBeInstanceOf(THREE.PointsNodeMaterial)
    expect(material.isNodeMaterial).toBe(true)
  })

  it('carries the circle mask as its opacityNode', () => {
    expect(new PointMaterialImpl().opacityNode).toBeTruthy()
  })

  it('accepts PointsMaterial parameters', () => {
    const material = new PointMaterialImpl({ size: 12, color: 'red', sizeAttenuation: false, transparent: true })
    expect(material.size).toBe(12)
    expect(material.color.getHex()).toBe(0xff0000)
    expect(material.sizeAttenuation).toBe(false)
    expect(material.transparent).toBe(true)
  })

  it('accepts null, as the component constructs it', () => {
    expect(() => new PointMaterialImpl(null)).not.toThrow()
  })
})
