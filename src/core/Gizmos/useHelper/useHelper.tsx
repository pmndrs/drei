import * as React from 'react'
import { Object3D } from '#three'
import { useThree, useFrame } from '@react-three/fiber/extension'
import { Falsey } from 'utility-types'

type HelperType = Object3D & { update: () => void; dispose: () => void }
type HelperConstructor = new (...args: any[]) => any
// Helpers whose constructor takes no arguments (three-mesh-bvh's BVHHelper
// extends Group) yield an empty tuple; that must map to [], not never, or no
// argument list is assignable at all.
type HelperArgs<T> = T extends [infer _, ...infer R] ? R : []
// What the helper is built on: its constructor's first parameter (an Object3D for
// three's helpers, a Raycaster for RaycasterHelper).
type HelperTarget<T> = T extends [infer F, ...any[]] ? F : Object3D

/**
 * Adds a helper visualization to an existing object. Auto-updates and removes on unmount.
 *
 * @param object3D - Ref to the object (pass falsey to hide)
 * @param helperConstructor - THREE helper class (BoxHelper, etc.)
 * @param args - Additional args for the helper constructor
 *
 * @example
 * ```jsx
 * const mesh = useRef()
 * useHelper(mesh, BoxHelper, 'cyan')
 * <mesh ref={mesh} />
 * ```
 */
export function useHelper<T extends HelperConstructor>(
  object3D: React.RefObject<HelperTarget<ConstructorParameters<T>> | null> | Falsey,
  helperConstructor: T,
  ...args: HelperArgs<ConstructorParameters<T>>
) {
  const helper = React.useRef<HelperType>(null)
  const scene = useThree((state) => state.scene)
  React.useLayoutEffect(() => {
    let currentHelper: HelperType = undefined!

    if (object3D && object3D?.current && helperConstructor) {
      helper.current = currentHelper = new (helperConstructor as any)(object3D.current, ...args)
    }

    if (currentHelper) {
      // Prevent the helpers from blocking rays
      currentHelper.traverse((child) => (child.raycast = () => null))
      scene.add(currentHelper)
      return () => {
        helper.current = undefined!
        scene.remove(currentHelper)
        currentHelper.dispose?.()
      }
    }
  }, [scene, helperConstructor, object3D, ...args])

  useFrame(() => void helper.current?.update?.())
  return helper
}

//

export type HelperProps<T extends HelperConstructor> = {
  type: T
  args?: HelperArgs<ConstructorParameters<T>>
}

/**
 * Declarative component for adding helpers to parent mesh.
 *
 * @example
 * ```jsx
 * <mesh>
 *   <boxGeometry />
 *   <Helper type={BoxHelper} args={['cyan']} />
 * </mesh>
 * ```
 */
export const Helper = <T extends HelperConstructor>({
  type: helperConstructor,
  args = [] as never,
}: HelperProps<T>) => {
  const thisRef = React.useRef<Object3D>(null!)
  // <Helper> always builds on its parent, an Object3D
  const parentRef = React.useRef<HelperTarget<ConstructorParameters<T>>>(null!)

  React.useLayoutEffect(() => {
    parentRef.current = thisRef.current.parent as HelperTarget<ConstructorParameters<T>>
  })

  useHelper(parentRef, helperConstructor, ...args)

  return <object3D ref={thisRef} />
}
