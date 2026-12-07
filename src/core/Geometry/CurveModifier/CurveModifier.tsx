import * as React from 'react'
import * as THREE from '#three'
import { createPortal, ThreeElements } from '@react-three/fiber'
import { CurveModifierFlow } from '#drei-platform'
import { ForwardRefComponent } from '../../../utils/ts-utils'

export interface CurveModifierProps {
  /** The mesh to deform along the curve */
  children: React.ReactElement<ThreeElements['mesh']>
  /** The curve to follow. Use THREE.CatmullRomCurve3 or any THREE.Curve */
  curve?: THREE.Curve<THREE.Vector3>
}

/** A uniform the curve shader reads. Writing `value` takes effect on the next frame. */
export interface CurveModifierUniform<T> {
  value: T
}

export interface CurveModifierUniforms {
  /** The curve's points and Frenet frames. Read-only on WebGPU: the shader holds the texture it was built with. */
  spineTexture: CurveModifierUniform<THREE.DataTexture>
  /** Position along the curve, in curve lengths (wraps at 1). `moveAlongCurve` adds to it. */
  pathOffset: CurveModifierUniform<number>
  /** Fraction of the curve one curve length of the mesh covers. Default 1. */
  pathSegment: CurveModifierUniform<number>
  /** Offset added to the mesh's x before it is mapped onto the curve. Default 161. */
  spineOffset: CurveModifierUniform<number>
  /** Length of the curve, set by `updateCurve`. */
  spineLength: CurveModifierUniform<number>
  /** 1 bends the mesh along the curve, 0 keeps its x extent and only moves it. */
  flow: CurveModifierUniform<number>
}

/**
 * three's `Flow`: the GLSL one (`CurveModifier.js`) on the `/legacy` build, an adapter over the
 * TSL one (`CurveModifierGPU.js`) on the WebGPU builds that keeps the same `{ value }` uniforms.
 */
export interface CurveModifierRef {
  /** The bent copy of the child mesh, with cloned materials. */
  object3D: THREE.Mesh
  splineTexture: THREE.DataTexture
  uniforms: CurveModifierUniforms
  curveArray: THREE.Curve<THREE.Vector3>[]
  curveLengthArray: number[]
  updateCurve(index: number, curve: THREE.Curve<THREE.Vector3>): void
  moveAlongCurve(amount: number): void
}

/**
 * Deforms a mesh so it follows a curve. Based on three.js Curve Modifier.
 * Use the ref to move along the curve via `moveAlongCurve()` or `uniforms.pathOffset`.
 *
 * @example Basic usage
 * ```jsx
 * const curveRef = useRef()
 * const curve = new THREE.CatmullRomCurve3([...points], true, 'centripetal')
 *
 * useFrame(() => curveRef.current?.moveAlongCurve(0.001))
 *
 * <CurveModifier ref={curveRef} curve={curve}>
 *   <mesh>
 *     <boxGeometry args={[10, 10]} />
 *   </mesh>
 * </CurveModifier>
 * ```
 *
 * @example With scroll controls
 * ```jsx
 * const curveRef = useRef()
 * const scroll = useScroll()
 *
 * useFrame(() => {
 *   curveRef.current.uniforms.pathOffset.value = scroll.offset
 * })
 *
 * <CurveModifier ref={curveRef} curve={curve}>
 *   <mesh><boxGeometry /></mesh>
 * </CurveModifier>
 * ```
 */
export const CurveModifier: ForwardRefComponent<CurveModifierProps, CurveModifierRef> =
  /* @__PURE__ */ React.forwardRef(({ children, curve }: CurveModifierProps, ref) => {
    const [scene] = React.useState(() => new THREE.Scene())
    const [obj, set] = React.useState<THREE.Object3D>()
    const modifier = React.useRef<CurveModifierRef>(null!)

    React.useLayoutEffect(() => {
      // Picked per build: WebGPURenderer ignores the GLSL Flow's shader patch
      modifier.current = new CurveModifierFlow(scene.children[0] as THREE.Mesh)
      set(modifier.current.object3D)
    }, [children])

    React.useEffect(() => {
      if (curve) modifier.current?.updateCurve(0, curve)
    }, [curve])

    React.useImperativeHandle(ref, () => modifier.current)

    return (
      <>
        {createPortal(children, scene)}
        {obj && <primitive object={obj} />}
      </>
    )
  })
