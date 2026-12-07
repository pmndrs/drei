//* Text ==============================
// Two implementations, picked per build by the #drei-platform alias:
// - WebGL (/legacy): troika-three-text, signed distance fields in a GLSL ShaderMaterial,
//   src/legacy/UI/Text
// - WebGPU (root, /webgpu): @pmndrs/glyph, MSDF atlases in TSL node materials, which draws on
//   WebGPURenderer only, src/webgpu/UI/Text
// The two take the same prop names where both libraries can honour them; TextProps is the
// build's own, so a prop only one of them has is a type error on the other.
// They are not added to the legacy/webgpu barrels: both entries already re-export core.

export { Text } from '#drei-platform'
export type { TextProps } from '#drei-platform'
