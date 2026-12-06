import type { Curve, DataTexture, Mesh, Vector3 } from 'three/webgpu'
import { Flow } from 'three/examples/jsm/modifiers/CurveModifierGPU.js'
import type {
  CurveModifierRef,
  CurveModifierUniform,
  CurveModifierUniforms,
} from '../../../core/Geometry/CurveModifier/CurveModifier'

type GPUUniforms = Flow['uniforms']

/** A `{ value }` view of one entry of the GPU Flow's plain uniforms object, which its TSL `reference` nodes read every frame. */
function view<K extends keyof GPUUniforms>(
  raw: GPUUniforms,
  key: K,
  writable = true
): CurveModifierUniform<GPUUniforms[K]> {
  return Object.defineProperty({} as CurveModifierUniform<GPUUniforms[K]>, 'value', {
    enumerable: true,
    get: () => raw[key],
    set: writable
      ? (value: GPUUniforms[K]) => {
          raw[key] = value
        }
      : undefined,
  })
}

/**
 * three's `CurveModifierGPU` Flow with the GLSL Flow's uniforms shape.
 *
 * The GPU Flow keeps its uniforms as plain values (`uniforms.pathOffset = 0.5`), the GLSL one as
 * `{ value }` objects (`uniforms.pathOffset.value = 0.5`), which is what CurveModifier documents.
 * This wraps the GPU Flow and exposes each uniform as a `{ value }` accessor over the plain object,
 * so reads and writes reach the same object the shader's `reference` nodes read.
 *
 * `spineTexture` is read-only: the TSL shader samples the texture it was built with.
 */
export class CurveModifierFlow implements CurveModifierRef {
  readonly object3D: Mesh
  readonly splineTexture: DataTexture
  readonly uniforms: CurveModifierUniforms
  readonly curveArray: Curve<Vector3>[]
  readonly curveLengthArray: number[]
  private readonly flow: Flow

  constructor(mesh: Mesh, numberOfCurves = 1) {
    const flow = new Flow(mesh, numberOfCurves)
    const raw = flow.uniforms
    this.flow = flow
    this.object3D = flow.object3D
    this.splineTexture = flow.splineTexture
    // three's types say number[]; the Flow stores the curves
    this.curveArray = flow.curveArray as unknown as Curve<Vector3>[]
    this.curveLengthArray = flow.curveLengthArray
    this.uniforms = {
      spineTexture: view(raw, 'spineTexture', false),
      pathOffset: view(raw, 'pathOffset'),
      pathSegment: view(raw, 'pathSegment'),
      spineOffset: view(raw, 'spineOffset'),
      spineLength: view(raw, 'spineLength'),
      flow: view(raw, 'flow'),
    }
  }

  updateCurve(index: number, curve: Curve<Vector3>): void {
    this.flow.updateCurve(index, curve)
  }

  moveAlongCurve(amount: number): void {
    this.flow.moveAlongCurve(amount)
  }
}
