import { Vector3, type Object3D, type Camera } from '#three'

const position = /* @__PURE__ */ new Vector3()

export function defaultCalculatePosition(el: Object3D, camera: Camera, size: { width: number; height: number }) {
  position.setFromMatrixPosition(el.matrixWorld).project(camera)
  const widthHalf = size.width / 2
  const heightHalf = size.height / 2
  return [position.x * widthHalf + widthHalf, -(position.y * heightHalf) + heightHalf]
}
