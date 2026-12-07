//* Text ==============================
// Two implementations, picked per build by the #drei-platform alias:
// - WebGL (/legacy): troika-three-text, which draws on WebGLRenderer only, src/legacy/UI/Text
// - WebGPU (root, /webgpu): @pmndrs/glyph, which draws on WebGPURenderer only (its WebGPU and
//   WebGL2 backends), src/webgpu/UI/Text
// The two take the same prop names where both libraries can honour them; TextProps is the
// build's own, so a prop only one of them has is a type error on the other.
// They are not added to the legacy/webgpu barrels: both entries already re-export core.

export { Text } from '#drei-platform'
export type { TextProps } from '#drei-platform'
