//* Outlines Component - Platform Re-export ==============================
// This file re-exports the platform-specific Outlines implementation.
// WebGL builds get legacy/Effects/Outlines (GLSL), WebGPU builds get webgpu/Effects/Outlines (TSL).

export { Outlines } from '#drei-platform'
export type { OutlinesProps } from '#drei-platform'
