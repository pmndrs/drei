//* PointMaterial - TSL WebGPU Implementation ==============================
// Antialiased round points. The WebGL twin patches PointsMaterial's GLSL through
// onBeforeCompile; NodeMaterial never calls that hook, so the mask is rebuilt here
// as an opacityNode on PointsNodeMaterial.
//
// WebGPU notes:
// - WebGPU point primitives are always 1px (three docs: "with both backends"), so a
//   THREE.Points can't show a circle at all. Sized points need instanced quads:
//   a THREE.Sprite with instancing, which is what drei's WebGPU <Points> renders.
// - On a quad the mask reads uv(), which plays the role of gl_PointCoord.
// - On a THREE.Points there is no quad to mask, so the mask is skipped and the
//   material behaves like a plain PointsNodeMaterial. A one-time warning says why.

import * as THREE from 'three/webgpu'
import * as React from 'react'
import { ThreeElements } from '@react-three/fiber'
import { Fn, float, fwidth, lengthSq, materialOpacity, smoothstep, uv } from 'three/tsl'
import { ForwardRefComponent } from '../../../utils/ts-utils'

const warned = new WeakSet<object>()

/**
 * Circle mask, matching the legacy fragment patch:
 * `r = dot(cxy, cxy); mask = 1 - smoothstep(1 - fwidth(r), 1 + fwidth(r), r)`.
 */
const pointOpacity = /* @__PURE__ */ Fn((builder: THREE.NodeBuilder) => {
  const object = builder.object
  if ((object as THREE.Points | undefined)?.isPoints) {
    if (!warned.has(object)) {
      warned.add(object)
      console.warn(
        'drei: <PointMaterial> on a THREE.Points renders 1px points under WebGPU, so there is no circle to draw. ' +
          "Use drei's <Points>, which draws instanced sprites on WebGPU."
      )
    }
    return materialOpacity
  }
  const cxy = uv().mul(2).sub(1)
  const r = lengthSq(cxy)
  const delta = float(fwidth(r))
  const mask = smoothstep(delta.oneMinus(), delta.add(1), r).oneMinus()
  return materialOpacity.mul(mask)
})

export class PointMaterialImpl extends THREE.PointsNodeMaterial {
  constructor(props?: THREE.PointsMaterialParameters | null) {
    super(props ?? undefined)
    this.opacityNode = pointOpacity()
  }
}

export type PointMaterialProps = Omit<ThreeElements['pointsMaterial'], 'ref'>

/**
 * Anti-aliased round point material for Points/PointCloud.
 *
 * On WebGPU the circle only shows on instanced quads, which drei's `<Points>` renders.
 * Inside a plain `<points>` it draws 1px points, as every WebGPU points material does.
 *
 * @example
 * ```jsx
 * <Points positions={positions}>
 *   <PointMaterial size={5} color="red" transparent />
 * </Points>
 * ```
 */
export const PointMaterial: ForwardRefComponent<PointMaterialProps, PointMaterialImpl> =
  /* @__PURE__ */ React.forwardRef<PointMaterialImpl, PointMaterialProps>((props, ref) => {
    const [material] = React.useState(() => new PointMaterialImpl(null))
    return <primitive {...props} object={material} ref={ref} attach="material" />
  })
