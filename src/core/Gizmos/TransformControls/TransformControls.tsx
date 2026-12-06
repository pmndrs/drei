import { ReactThreeFiber, ThreeElement, ThreeElements } from '@react-three/fiber'
import { useThree } from '@react-three/fiber/extension'
import * as React from 'react'
import * as THREE from '#three'
import { TransformControls as TransformControlsImpl } from 'three/examples/jsm/controls/TransformControls.js'
import { ForwardRefComponent } from '../../../utils/ts-utils'

type ControlsProto = {
  enabled: boolean
}

export type TransformControlsProps = Omit<ThreeElement<typeof TransformControlsImpl>, 'ref' | 'args'> &
  Omit<ThreeElements['group'], 'ref'> & {
    object?: THREE.Object3D | React.RefObject<THREE.Object3D>
    enabled?: boolean
    axis?: string | null
    domElement?: HTMLElement
    mode?: 'translate' | 'rotate' | 'scale'
    translationSnap?: number | null
    rotationSnap?: number | null
    scaleSnap?: number | null
    space?: 'world' | 'local'
    size?: number
    showX?: boolean
    showY?: boolean
    showZ?: boolean
    showXY?: boolean
    showYZ?: boolean
    showXZ?: boolean
    showXYZE?: boolean
    showE?: boolean
    /** Bounds the attached object's position is clamped to while translating */
    minX?: number
    maxX?: number
    minY?: number
    maxY?: number
    minZ?: number
    maxZ?: number
    children?: React.ReactElement<THREE.Object3D>
    camera?: THREE.Camera
    onChange?: (e?: THREE.Event) => void
    onMouseDown?: (e?: THREE.Event) => void
    onMouseUp?: (e?: THREE.Event) => void
    onObjectChange?: (e?: THREE.Event) => void
    makeDefault?: boolean
  }

/**
 * Abstraction around THREE.TransformControls for translate/rotate/scale gizmos.
 * Wrap objects or reference them via the `object` prop.
 * Auto-disables other controls (Orbit, etc.) when dragging.
 *
 * @example Wrap object
 * ```jsx
 * <TransformControls mode="translate">
 *   <mesh />
 * </TransformControls>
 * ```
 *
 * @example Reference object
 * ```jsx
 * <TransformControls object={meshRef} mode="rotate" />
 * <mesh ref={meshRef} />
 * ```
 */
export const TransformControls: ForwardRefComponent<TransformControlsProps, TransformControlsImpl> =
  /* @__PURE__ */ React.forwardRef<TransformControlsImpl, TransformControlsProps>(
    (
      {
        children,
        domElement,
        onChange,
        onMouseDown,
        onMouseUp,
        onObjectChange,
        object,
        makeDefault,
        camera,
        // Transform
        enabled,
        axis,
        mode,
        translationSnap,
        rotationSnap,
        scaleSnap,
        space,
        size,
        showX,
        showY,
        showZ,
        showXY,
        showYZ,
        showXZ,
        showXYZE,
        showE,
        minX,
        maxX,
        minY,
        maxY,
        minZ,
        maxZ,
        ...props
      },
      ref
    ) => {
      const defaultControls = useThree((state) => state.controls) as unknown as ControlsProto | undefined
      const renderer = useThree((state) => state.renderer)
      const events = useThree((state) => state.events)
      const defaultCamera = useThree((state) => state.camera)
      const invalidate = useThree((state) => state.invalidate)
      const get = useThree((state) => state.get)
      const set = useThree((state) => state.set)
      const explCamera = camera || defaultCamera
      const explDomElement = (domElement || events.connected || renderer.domElement) as HTMLElement
      const controls = React.useMemo(
        () => new TransformControlsImpl(explCamera, explDomElement),
        [explCamera, explDomElement]
      )
      // The controls are not a scene object: what draws the gizmo is their helper
      const helper = React.useMemo(() => controls.getHelper(), [controls])
      const group = React.useRef<THREE.Group>(null!)

      React.useLayoutEffect(() => {
        if (object) {
          controls.attach(
            object instanceof THREE.Object3D ? object : (object as React.RefObject<THREE.Object3D>).current
          )
        } else if (group.current instanceof THREE.Object3D) {
          controls.attach(group.current)
        }

        return () => void controls.detach()
      }, [object, children, controls])

      React.useEffect(() => {
        if (defaultControls) {
          const callback = (event) => (defaultControls.enabled = !event.value)
          controls.addEventListener('dragging-changed', callback)
          return () => controls.removeEventListener('dragging-changed', callback)
        }
      }, [controls, defaultControls])

      const onChangeRef = React.useRef<((e?: THREE.Event) => void) | undefined>(undefined)
      const onMouseDownRef = React.useRef<((e?: THREE.Event) => void) | undefined>(undefined)
      const onMouseUpRef = React.useRef<((e?: THREE.Event) => void) | undefined>(undefined)
      const onObjectChangeRef = React.useRef<((e?: THREE.Event) => void) | undefined>(undefined)

      React.useLayoutEffect(() => void (onChangeRef.current = onChange), [onChange])
      React.useLayoutEffect(() => void (onMouseDownRef.current = onMouseDown), [onMouseDown])
      React.useLayoutEffect(() => void (onMouseUpRef.current = onMouseUp), [onMouseUp])
      React.useLayoutEffect(() => void (onObjectChangeRef.current = onObjectChange), [onObjectChange])

      React.useEffect(() => {
        const onChange = (e: THREE.Event) => {
          invalidate()
          onChangeRef.current?.(e)
        }

        const onMouseDown = (e: THREE.Event) => onMouseDownRef.current?.(e)
        const onMouseUp = (e: THREE.Event) => onMouseUpRef.current?.(e)
        const onObjectChange = (e: THREE.Event) => onObjectChangeRef.current?.(e)

        controls.addEventListener('change', onChange)
        controls.addEventListener('mouseDown', onMouseDown)
        controls.addEventListener('mouseUp', onMouseUp)
        controls.addEventListener('objectChange', onObjectChange)

        return () => {
          controls.removeEventListener('change', onChange)
          controls.removeEventListener('mouseDown', onMouseDown)
          controls.removeEventListener('mouseUp', onMouseUp)
          controls.removeEventListener('objectChange', onObjectChange)
        }
      }, [invalidate, controls])

      React.useEffect(() => {
        if (makeDefault) {
          const old = get().controls
          set({ controls })
          return () => set({ controls: old })
        }
      }, [makeDefault, controls])

      return (
        <>
          <primitive
            ref={ref}
            object={controls}
            enabled={enabled}
            axis={axis}
            mode={mode}
            translationSnap={translationSnap}
            rotationSnap={rotationSnap}
            scaleSnap={scaleSnap}
            space={space}
            size={size}
            showX={showX}
            showY={showY}
            showZ={showZ}
            showXY={showXY}
            showYZ={showYZ}
            showXZ={showXZ}
            showXYZE={showXYZE}
            showE={showE}
            minX={minX}
            maxX={maxX}
            minY={minY}
            maxY={maxY}
            minZ={minZ}
            maxZ={maxZ}
          />
          <primitive object={helper} />
          <group ref={group} {...props}>
            {children}
          </group>
        </>
      )
    }
  )
