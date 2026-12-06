//* useDepthBuffer - Platform Re-export ==============================
// WebGL builds get legacy/Helpers/useDepthBuffer (one target, returns its DepthTexture).
// WebGPU builds get webgpu/Helpers/useDepthBuffer, which copies the depth into a second target so
// a mesh sampling it never samples the attachment being rendered, which WebGPU rejects.

export { useDepthBuffer } from '#drei-platform'
