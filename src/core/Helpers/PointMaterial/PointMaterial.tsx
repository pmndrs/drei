//* PointMaterial ==============================
// Two implementations, picked per build by the #drei-platform alias:
// - WebGL (/legacy): a fragment-shader patch on PointsMaterial — src/legacy/Materials/PointMaterial
// - WebGPU (root, /webgpu): the same circle mask in TSL — src/webgpu/Materials/PointMaterial
// They are not added to the legacy/webgpu barrels: both entries already re-export core.

export { PointMaterial, PointMaterialImpl } from '#drei-platform'
export type { PointMaterialProps } from '#drei-platform'
