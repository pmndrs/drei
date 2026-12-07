//* Drei Platform Components - WebGL Version ==============================
// This file re-exports drei components that have separate WebGL/WebGPU implementations.
// For WebGL builds, this file is used via the #drei-platform alias.
// Core components can import from here to get platform-appropriate implementations.

//* Shadows --------------------------------
export { ContactShadows } from '../legacy/Materials/ContactShadows'
export type { ContactShadowsProps } from '../legacy/Materials/ContactShadows'

export { AccumulativeShadows, RandomizedLight } from '../legacy/Materials/AccumulativeShadows'
export type { AccumulativeShadowsProps, RandomizedLightProps } from '../legacy/Materials/AccumulativeShadows'

//* Materials --------------------------------
export { Caustics } from '../legacy/Materials/Caustics'
export { MeshTransmissionMaterial } from '../legacy/Materials/MeshTransmissionMaterial'
export { MeshReflectorMaterial } from '../legacy/Materials/MeshReflectorMaterial'
export { MeshRefractionMaterial } from '../legacy/Materials/MeshRefractionMaterial'
export { MeshPortalMaterial } from '../legacy/Materials/MeshPortalMaterial'
export { MeshDistortMaterial } from '../legacy/Materials/MeshDistortMaterial'
export { MeshWobbleMaterial } from '../legacy/Materials/MeshWobbleMaterial'
export { CloudMaterial } from '../legacy/Materials/CloudMaterial'
// Note: StarfieldMaterial not exported here - Stars is WebGL-only (legacy); WebGPU users go to @pmndrs/sky
// Note: SparklesMaterial not exported here - Sparkles component is platform-specific (not aliased)

//* Effects & Helpers --------------------------------
export { Outlines } from '../legacy/Effects/Outlines'
export type { OutlinesProps } from '../legacy/Effects/Outlines'
export { Effects } from '../legacy/Abstractions/Effects'

//* Platform-specific Three.js classes --------------------------------
export { WebGLRenderTarget as RenderTarget } from 'three'
// WebGL uses WebGLCubeRenderTarget directly
export { WebGLCubeRenderTarget as CubeRenderTarget } from 'three'

//* Loaders --------------------------------
// Gainmap decoding renders on the GPU and reads the result back, so each renderer needs its own loader
export { GainMapLoader, HDRJPGLoader } from '@monogrid/gainmap-js'

//* Helpers --------------------------------
export { useDepthBuffer } from '../legacy/Helpers/useDepthBuffer'

//* Portal --------------------------------
export { RenderTexture } from '../legacy/Portal/RenderTexture'
export { RenderCubeTexture } from '../legacy/Portal/RenderCubeTexture'
export { Hud } from '../legacy/Portal/Hud'

//* Geometry --------------------------------
export { Line } from '../legacy/Geometry/Line'
export type { LineProps } from '../legacy/Geometry/Line'
export { Segments, Segment, SegmentObject } from '../legacy/Geometry/Segments'
export type { SegmentsProps, SegmentProps } from '../legacy/Geometry/Segments'

//* Modifiers --------------------------------
// three's GLSL Flow patches the material with onBeforeCompile. Its d.ts types curveArray as number[]
// and leaves out spineLength, so it is typed here as the CurveModifierRef it is at runtime.
import { Flow as GLSLFlow } from 'three/examples/jsm/modifiers/CurveModifier.js'
import type { Mesh } from 'three'
import type { CurveModifierRef } from '../core/Geometry/CurveModifier/CurveModifier'
export const CurveModifierFlow = GLSLFlow as unknown as new (mesh: Mesh, numberOfCurves?: number) => CurveModifierRef

//* Effects --------------------------------
export { Trail, useTrail } from '../legacy/Effects/Trail'
export type { TrailProps } from '../legacy/Effects/Trail'

//* Points --------------------------------
// WebGPU point primitives are always 1px, so the WebGPU build draws instanced sprites.
export { Points, PointsBuffer, Point, PositionPoint } from '../legacy/Geometry/Points'
export type { PointsBuffersProps, PointsInstancesProps } from '../legacy/Geometry/Points'
export { PointMaterial, PointMaterialImpl } from '../legacy/Materials/PointMaterial'
export type { PointMaterialProps } from '../legacy/Materials/PointMaterial'

//* UI --------------------------------
// troika-three-text, which draws on WebGLRenderer only
export { Text } from '../legacy/UI/Text'
export type { TextProps } from '../legacy/UI/Text'

// Add more split components here as needed
