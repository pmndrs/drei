//* Points ==============================
// Two implementations, picked per build by the #drei-platform alias:
// - WebGL (/legacy): a THREE.Points — src/legacy/Geometry/Points
// - WebGPU (root, /webgpu): one instanced THREE.Sprite, because WebGPU point
//   primitives are always 1px — src/webgpu/Geometry/Points
// They are not added to the legacy/webgpu barrels: both entries already re-export core.

export { Points, PointsBuffer, Point, PositionPoint } from '#drei-platform'
export type { PointsBuffersProps, PointsInstancesProps } from '#drei-platform'
