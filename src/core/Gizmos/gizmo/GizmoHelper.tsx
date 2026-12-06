import * as React from 'react'
import { ThreeElements } from '@react-three/fiber'
import { useFrame, useThree } from '@react-three/fiber/extension'
import { Group, Matrix4, Object3D, OrthographicCamera as OrthographicCameraImpl, Quaternion, Vector3 } from '#three'
import { OrbitControls as OrbitControlsType } from 'three/examples/jsm/controls/OrbitControls.js'

//* Core Components --------------------------------
import { OrthographicCamera } from '../../Cameras/OrthographicCamera'

//* External Components --------------------------------
import { CameraControls as CameraControlsType } from '../../../external/Controls/CameraControls'

//* Platform Components (WebGL/WebGPU split) --------------------------------
import { Hud } from '#drei-platform'

type GizmoHelperContext = {
  tweenCamera: (direction: Vector3) => void
}

const Context = /* @__PURE__ */ React.createContext<GizmoHelperContext>({} as GizmoHelperContext)

/**
 * Hook to access the GizmoHelper context for creating custom gizmos.
 * Provides `tweenCamera(direction)` to animate camera rotation.
 */
export const useGizmoContext = () => {
  return React.useContext<GizmoHelperContext>(Context)
}

const turnRate = 2 * Math.PI // turn rate in angles per second
const dummy = /* @__PURE__ */ new Object3D()
const matrix = /* @__PURE__ */ new Matrix4()
const [q1, q2] = [/* @__PURE__ */ new Quaternion(), /* @__PURE__ */ new Quaternion()]
const targetPosition = /* @__PURE__ */ new Vector3()

type ControlsProto = { update(delta?: number): void; target: Vector3 }

export type GizmoHelperProps = ThreeElements['group'] & {
  alignment?:
    | 'top-left'
    | 'top-right'
    | 'bottom-right'
    | 'bottom-left'
    | 'bottom-center'
    | 'center-right'
    | 'center-left'
    | 'center-center'
    | 'top-center'
  margin?: [number, number]
  renderPriority?: number
  autoClear?: boolean
  onUpdate?: () => void // update controls during animation
  // TODO: in a new major state.controls should be the only means of consuming controls, the
  // onTarget prop can then be removed!
  onTarget?: () => Vector3 // return the target to rotate around
}

// state.controls is null until a controls component sets makeDefault
const isOrbitControls = (controls: ControlsProto | null): controls is OrbitControlsType => {
  return !!controls && 'minPolarAngle' in (controls as OrbitControlsType)
}

const isCameraControls = (controls: CameraControlsType | ControlsProto | null): controls is CameraControlsType => {
  return !!controls && 'getTarget' in (controls as CameraControlsType)
}

/**
 * Container for camera position visualization widgets (GizmoViewport, GizmoViewcube).
 * Set `makeDefault` on your controls to enable automatic integration.
 *
 * @example With GizmoViewport
 * ```jsx
 * <GizmoHelper alignment="bottom-right" margin={[80, 80]}>
 *   <GizmoViewport axisColors={['red', 'green', 'blue']} labelColor="black" />
 * </GizmoHelper>
 * <OrbitControls makeDefault />
 * ```
 */
export const GizmoHelper = ({
  alignment = 'bottom-right',
  margin = [80, 80],
  renderPriority = 1,
  onUpdate,
  onTarget,
  children,
}: GizmoHelperProps): any => {
  const size = useThree((state) => state.size)
  const mainCamera = useThree((state) => state.camera)
  // @ts-ignore
  const defaultControls = useThree((state) => state.controls) as ControlsProto
  const invalidate = useThree((state) => state.invalidate)
  const gizmoRef = React.useRef<Group>(null!)
  const virtualCam = React.useRef<OrthographicCameraImpl>(null!)

  const animating = React.useRef(false)
  const radius = React.useRef(0)
  const focusPoint = React.useRef(new Vector3(0, 0, 0))
  const defaultUp = React.useRef(new Vector3(0, 0, 0))

  React.useEffect(() => {
    defaultUp.current.copy(mainCamera.up)
    dummy.up.copy(mainCamera.up)
  }, [mainCamera])

  const tweenCamera = React.useCallback(
    (direction: Vector3) => {
      animating.current = true
      if (defaultControls || onTarget) {
        focusPoint.current =
          onTarget?.() ||
          (isCameraControls(defaultControls) ? defaultControls.getTarget(focusPoint.current) : defaultControls?.target)
      }
      // Orbit the focus point (controls target or onTarget), not the world origin (#2374)
      radius.current = mainCamera.position.distanceTo(focusPoint.current)

      // Rotate from current camera orientation
      q1.copy(mainCamera.quaternion)

      // To new current camera orientation. dummy sits at the origin, so it looks along the
      // direction itself; applyTweenRotation adds the focus point back when placing the camera.
      targetPosition.copy(direction).multiplyScalar(radius.current)

      dummy.lookAt(targetPosition)

      q2.copy(dummy.quaternion)

      invalidate()
    },
    [defaultControls, mainCamera, onTarget, invalidate]
  )

  // Push the current tween rotation (q1) onto the main camera and the controls
  const applyTweenRotation = React.useCallback(
    (delta: number) => {
      mainCamera.position.set(0, 0, 1).applyQuaternion(q1).multiplyScalar(radius.current).add(focusPoint.current)
      mainCamera.up.set(0, 1, 0).applyQuaternion(q1).normalize()
      mainCamera.quaternion.copy(q1)

      if (isCameraControls(defaultControls))
        defaultControls.setPosition(mainCamera.position.x, mainCamera.position.y, mainCamera.position.z)

      if (onUpdate) onUpdate()
      else if (defaultControls) defaultControls.update(delta)
      invalidate()
    },
    [defaultControls, mainCamera, onUpdate, invalidate]
  )

  useFrame((_, delta) => {
    if (virtualCam.current && gizmoRef.current) {
      // Animate step
      if (animating.current) {
        if (q1.angleTo(q2) < 0.01) {
          animating.current = false
          // The final rotation needs to land on q2 exactly, otherwise the camera keeps a small
          // residual offset off the requested axis. When that offset sits right on the orbit pole
          // for the top/bottom views it snaps the view to a seemingly random angle, because the
          // controls re-derive the azimuth from it (theta = atan2(offset.x, offset.z)).
          q1.copy(q2)
          applyTweenRotation(delta)
          // Orbit controls uses UP vector as the orbit axes,
          // so we need to reset it after the animation is done
          // moving it around for the controls to work correctly
          if (isOrbitControls(defaultControls)) {
            mainCamera.up.copy(defaultUp.current)
          }
        } else {
          const step = delta * turnRate
          // animate position by doing a slerp and then scaling the position on the unit sphere
          q1.rotateTowards(q2, step)
          // animate orientation
          applyTweenRotation(delta)
        }
      }

      // Sync Gizmo with main camera orientation
      matrix.copy(mainCamera.matrix).invert()
      gizmoRef.current?.quaternion.setFromRotationMatrix(matrix)
    }
  })

  const gizmoHelperContext = React.useMemo(() => ({ tweenCamera }), [tweenCamera])

  // Position gizmo component within scene
  const [marginX, marginY] = margin
  const x = alignment.endsWith('-center')
    ? 0
    : alignment.endsWith('-left')
      ? -size.width / 2 + marginX
      : size.width / 2 - marginX
  const y = alignment.startsWith('center-')
    ? 0
    : alignment.startsWith('top-')
      ? size.height / 2 - marginY
      : -size.height / 2 + marginY

  return (
    <Hud renderPriority={renderPriority}>
      <Context.Provider value={gizmoHelperContext}>
        <OrthographicCamera makeDefault ref={virtualCam} position={[0, 0, 200]} />
        <group ref={gizmoRef} position={[x, y, 0]}>
          {children}
        </group>
      </Context.Provider>
    </Hud>
  )
}
