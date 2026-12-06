//* Outlines - TSL WebGPU Implementation ==============================
// Outline effect by rendering back-faces expanded along normals
// Supports both screenspace and world-space thickness modes
// TSL Conversion: drei webgpu migration

import * as THREE from 'three/webgpu'
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu'
import {
  Fn,
  uniform,
  vec4,
  positionLocal,
  normalLocal,
  modelViewMatrix,
  modelViewProjection,
  cameraProjectionMatrix,
  normalize,
  select,
  materialColor,
  materialOpacity,
} from 'three/tsl'
import * as React from 'react'
import { extend, applyProps, ReactThreeFiber, useThree, ThreeElements } from '@react-three/fiber'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { withUniforms } from '@utils/withUniforms'

//* Types ==============================

export type OutlinesProps = Omit<ThreeElements['group'], 'ref'> & {
  /** Outline color, default: black */
  color?: ReactThreeFiber.Color
  /** Thickness is in pixels, independent of zoom; otherwise it is in world units. Default: false */
  screenspace?: boolean
  /** Outline opacity, default: 1 */
  opacity?: number
  /** Outline transparency, default: false */
  transparent?: boolean
  /** Outline thickness, default 0.05 */
  thickness?: number
  /** Geometry crease angle (0 === no crease), default: Math.PI */
  angle?: number
  /** Clipping planes */
  clippingPlanes?: THREE.Plane[]
  /** Enable tone mapping, default: true */
  toneMapped?: boolean
  /** Enable polygon offset, default: false */
  polygonOffset?: boolean
  /** Polygon offset factor, default: 0 */
  polygonOffsetFactor?: number
  /** Render order, default: 0 */
  renderOrder?: number
}

//* OutlinesMaterial Implementation ==============================

class OutlinesMaterial extends withUniforms(MeshBasicNodeMaterial, {
  /** Whether thickness is constant in screen pixels */
  screenspace: () => uniform(false),
  /** Outline thickness */
  thickness: () => uniform(0.05),
  /** Drawing-buffer size, for screenspace thickness */
  size: () => uniform(new THREE.Vector2(1, 1)),
}) {
  /** Type flag for identification */
  readonly isOutlinesMaterial = true

  constructor() {
    super()

    //* Base Material Properties --
    this.color.set('black')
    this.side = THREE.BackSide
    this.transparent = false

    this._buildOutlineShader()
  }

  private _buildOutlineShader() {
    const { screenspace, thickness, size } = this.uniforms

    //* World-space mode: push vertices out along the normal, in local units --
    // positionLocal and normalLocal already carry skinning, morphs and the instance matrix here.
    this.positionNode = select(screenspace, positionLocal, positionLocal.add(normalLocal.mul(thickness)))

    //* Screenspace mode: offset in clip space, so the thickness is in drawing-buffer pixels --
    // Same maths as the GLSL version: the clip-space normal's direction, scaled to `thickness`
    // pixels and multiplied by w so the perspective divide leaves it constant at any distance.
    this.vertexNode = Fn(() => {
      // @types/three types modelViewProjection as a bare Node; it is the vec4 clip position
      const clipPosition = (modelViewProjection as unknown as Node<'vec4'>).toVar()
      const clipNormal = cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(normalLocal, 0.0)))
      const offset = normalize(clipNormal.xy).mul(thickness).div(size).mul(clipPosition.w).mul(2.0)
      return select(screenspace, vec4(clipPosition.xy.add(offset), clipPosition.zw), clipPosition)
    })()

    //* Output Node - Flat colour from three's own color/opacity --
    this.outputNode = Fn(() => vec4(materialColor, materialOpacity))()
  }
}

//* React Component ==============================

export function Outlines({
  color = 'black',
  opacity = 1,
  transparent = false,
  screenspace = false,
  toneMapped = true,
  polygonOffset = false,
  polygonOffsetFactor = 0,
  renderOrder = 0,
  thickness = 0.05,
  angle = Math.PI,
  clippingPlanes,
  ...props
}: OutlinesProps) {
  const ref = React.useRef<THREE.Group>(null)
  const [material] = React.useState(() => new OutlinesMaterial())
  const { renderer } = useThree()
  const contextSize = renderer.getDrawingBufferSize(new THREE.Vector2())

  // Extend R3F with our material
  React.useMemo(() => extend({ OutlinesMaterial }), [])

  const oldAngle = React.useRef(0)
  const oldGeometry = React.useRef<THREE.BufferGeometry | null>(null)

  // Setup outline mesh based on parent geometry
  React.useLayoutEffect(() => {
    const group = ref.current
    if (!group) return

    const parent = group.parent as THREE.Mesh & THREE.SkinnedMesh & THREE.InstancedMesh
    if (parent && parent.geometry) {
      if (oldAngle.current !== angle || oldGeometry.current !== parent.geometry) {
        // Remove old mesh. Its geometry is a creased copy unless it is the parent geometry it was
        // built from, and only a copy is ours to dispose.
        let mesh = group.children?.[0] as any
        if (mesh) {
          if (mesh.geometry !== oldGeometry.current) mesh.geometry.dispose()
          group.remove(mesh)
        }

        oldAngle.current = angle
        oldGeometry.current = parent.geometry

        // Create appropriate mesh type based on parent
        if (parent.skeleton) {
          // SkinnedMesh - need to bind skeleton
          mesh = new THREE.SkinnedMesh()
          mesh.material = material
          mesh.bind(parent.skeleton, parent.bindMatrix)
          group.add(mesh)
        } else if (parent.isInstancedMesh) {
          // InstancedMesh - share instance matrix
          mesh = new THREE.InstancedMesh(parent.geometry, material, parent.count)
          mesh.instanceMatrix = parent.instanceMatrix
          group.add(mesh)
        } else {
          // Regular Mesh
          mesh = new THREE.Mesh()
          mesh.material = material
          group.add(mesh)
        }

        // Use creased normals for better edge detection, or original geometry
        mesh.geometry = angle ? toCreasedNormals(parent.geometry, angle) : parent.geometry
        mesh.morphTargetInfluences = parent.morphTargetInfluences
        mesh.morphTargetDictionary = parent.morphTargetDictionary
      }
    }
  })

  // Update material properties
  React.useLayoutEffect(() => {
    const group = ref.current
    if (!group) return

    const mesh = group.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.Material>
    if (mesh) {
      mesh.renderOrder = renderOrder

      const parent = group.parent as THREE.Mesh & THREE.SkinnedMesh & THREE.InstancedMesh

      // Sync morph targets with parent
      applyProps(mesh, {
        morphTargetInfluences: parent.morphTargetInfluences,
        morphTargetDictionary: parent.morphTargetDictionary,
      })

      // Update material uniforms
      applyProps(mesh.material, {
        transparent,
        thickness,
        color,
        opacity,
        size: contextSize,
        screenspace,
        toneMapped,
        polygonOffset,
        polygonOffsetFactor,
        clippingPlanes,
        clipping: clippingPlanes && clippingPlanes.length > 0,
      })
    }
  })

  // Cleanup on unmount
  React.useEffect(() => {
    // React clears the ref before this cleanup runs, so keep the group from setup
    const group = ref.current
    return () => {
      if (!group) return

      const mesh = group.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.Material>
      if (mesh) {
        if (mesh.geometry !== oldGeometry.current) mesh.geometry.dispose()
        group.remove(mesh)
      }
    }
  }, [])

  return <group ref={ref} {...props} />
}
