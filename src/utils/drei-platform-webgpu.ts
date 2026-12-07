//* Drei Platform Components - WebGPU Version ==============================
// This file re-exports drei components that have separate WebGL/WebGPU implementations.
// For WebGPU builds, this file is used via the #drei-platform alias.
// Core components can import from here to get platform-appropriate implementations.

//* Shadows --------------------------------
export { ContactShadows } from '../webgpu/Staging/ContactShadows'
export type { ContactShadowsProps } from '../webgpu/Staging/ContactShadows'

export { AccumulativeShadows, RandomizedLight } from '../webgpu/Staging/AccumulativeShadows'
export type { AccumulativeShadowsProps, RandomizedLightProps } from '../webgpu/Staging/AccumulativeShadows'

//* Materials --------------------------------
export { Caustics } from '../webgpu/Effects/Caustics'
export { MeshTransmissionMaterial } from '../webgpu/Materials/MeshTransmissionMaterial'
export { MeshReflectorMaterial } from '../webgpu/Materials/MeshReflectorMaterial'
export { MeshRefractionMaterial } from '../webgpu/Materials/MeshRefractionMaterial'
export { MeshPortalMaterial } from '../webgpu/Materials/MeshPortalMaterial'
export { MeshDistortMaterial } from '../webgpu/Materials/MeshDistortMaterial'
export { MeshWobbleMaterial } from '../webgpu/Materials/MeshWobbleMaterial'
export { FakeCloudMaterial as CloudMaterial } from '../webgpu/Materials/FakeCloudMaterial'
// Note: StarfieldMaterial not exported here - Stars is WebGL-only (legacy); WebGPU users go to @pmndrs/sky
// Note: SparklesMaterial not exported here - Sparkles component is platform-specific (not aliased)

//* Effects & Helpers --------------------------------
export { Outlines } from '../webgpu/Effects/Outlines'
export type { OutlinesProps } from '../webgpu/Effects/Outlines'

//* Platform-specific Three.js classes --------------------------------
export { RenderTarget } from 'three/webgpu'
export { CubeRenderTarget } from 'three/webgpu'

//* Loaders --------------------------------
// Gainmap decoding renders on the GPU and reads the result back, so each renderer needs its own loader
export { GainMapLoader, HDRJPGLoader } from '@monogrid/gainmap-js/webgpu'

//* Helpers --------------------------------
export { useDepthBuffer } from '../webgpu/Helpers/useDepthBuffer'

//* Portal --------------------------------
export { RenderTexture } from '../core/Portal/RenderTexture'
export { RenderCubeTexture } from '../core/Portal/RenderCubeTexture'
export { Hud } from '../core/Portal/Hud'

//* Geometry --------------------------------
export { Line } from '../webgpu/Geometry/Line'
export type { LineProps } from '../webgpu/Geometry/Line'
export { Segments, Segment, SegmentObject } from '../webgpu/Geometry/Segments'
export type { SegmentsProps, SegmentProps } from '../webgpu/Geometry/Segments'

//* Modifiers --------------------------------
// three's TSL Flow behind the GLSL Flow's { value } uniforms
export { CurveModifierFlow } from '../webgpu/Geometry/CurveModifier/CurveModifierFlow'

//* Effects --------------------------------
export { Trail, useTrail } from '../webgpu/Effects/Trail'
export type { TrailProps } from '../webgpu/Effects/Trail'

//* Points --------------------------------
// WebGPU point primitives are always 1px, so the WebGPU build draws instanced sprites.
export { Points, PointsBuffer, Point, PositionPoint } from '../webgpu/Geometry/Points'
export type { PointsBuffersProps, PointsInstancesProps } from '../webgpu/Geometry/Points'
export { PointMaterial, PointMaterialImpl } from '../webgpu/Materials/PointMaterial'
export type { PointMaterialProps } from '../webgpu/Materials/PointMaterial'

//* UI --------------------------------
// @pmndrs/glyph, which draws on WebGPURenderer only
export { Text } from '../webgpu/UI/Text'
export type { TextProps } from '../webgpu/UI/Text'

// Add more split components here as needed
