import * as React from 'react'
import * as ReactDOM from 'react-dom/client'
import {
  Vector2,
  Vector3,
  Group,
  Object3D,
  Matrix4,
  Camera,
  PerspectiveCamera,
  OrthographicCamera,
  Raycaster,
  Mesh,
} from '#three'
import { Assign } from 'utility-types'
import { ThreeElements } from '@react-three/fiber'
import { useFrame, useThree } from '@react-three/fiber/extension'
import { ForwardRefComponent } from '../../../utils/ts-utils'
import { roundEven } from '../../../utils/roundEven'
import { roundToPixelRatio } from '../../../utils/generic'

const v1 = /* @__PURE__ */ new Vector3()
const v2 = /* @__PURE__ */ new Vector3()
const v3 = /* @__PURE__ */ new Vector3()
const v4 = /* @__PURE__ */ new Vector2()

function defaultCalculatePosition(el: Object3D, camera: Camera, size: { width: number; height: number }) {
  const objectPos = v1.setFromMatrixPosition(el.matrixWorld)
  objectPos.project(camera)
  const widthHalf = size.width / 2
  const heightHalf = size.height / 2
  return [objectPos.x * widthHalf + widthHalf, -(objectPos.y * heightHalf) + heightHalf]
}

export type CalculatePosition = typeof defaultCalculatePosition

function isObjectBehindCamera(el: Object3D, camera: Camera) {
  const objectPos = v1.setFromMatrixPosition(el.matrixWorld)
  const cameraPos = v2.setFromMatrixPosition(camera.matrixWorld)
  const deltaCamObj = objectPos.sub(cameraPos)
  const camDir = camera.getWorldDirection(v3)
  return deltaCamObj.angleTo(camDir) > Math.PI / 2
}

function isObjectVisible(el: Object3D, camera: Camera, raycaster: Raycaster, occlude: Object3D[]) {
  const elPos = v1.setFromMatrixPosition(el.matrixWorld)
  const screenPos = elPos.clone()
  screenPos.project(camera)
  v4.set(screenPos.x, screenPos.y)
  raycaster.setFromCamera(v4, camera)
  const intersects = raycaster.intersectObjects(occlude, true)
  if (intersects.length) {
    const intersectionDistance = intersects[0].distance
    const pointDistance = elPos.distanceTo(raycaster.ray.origin)
    return pointDistance < intersectionDistance
  }
  return true
}

function objectScale(el: Object3D, camera: Camera) {
  if (camera instanceof OrthographicCamera) {
    return camera.zoom
  } else if (camera instanceof PerspectiveCamera) {
    const objectPos = v1.setFromMatrixPosition(el.matrixWorld)
    const cameraPos = v2.setFromMatrixPosition(camera.matrixWorld)
    const vFOV = (camera.fov * Math.PI) / 180
    const dist = objectPos.distanceTo(cameraPos)
    const scaleFOV = 2 * Math.tan(vFOV / 2) * dist
    return 1 / scaleFOV
  } else {
    return 1
  }
}

function objectZIndex(el: Object3D, camera: Camera, zIndexRange: Array<number>) {
  if (camera instanceof PerspectiveCamera || camera instanceof OrthographicCamera) {
    const objectPos = v1.setFromMatrixPosition(el.matrixWorld)
    const cameraPos = v2.setFromMatrixPosition(camera.matrixWorld)
    const dist = objectPos.distanceTo(cameraPos)
    const A = (zIndexRange[1] - zIndexRange[0]) / (camera.far - camera.near)
    const B = zIndexRange[1] - A * camera.far
    return Math.round(A * dist + B)
  }
  return undefined
}

const epsilon = (value: number) => (Math.abs(value) < 1e-10 ? 0 : value)

function getCSSMatrix(matrix: Matrix4, multipliers: number[], append = '') {
  let matrix3d = 'matrix3d('
  for (let i = 0; i !== 16; i++) {
    matrix3d += epsilon(multipliers[i] * matrix.elements[i]) + (i !== 15 ? ',' : ')')
  }
  return matrix3d + append
}

const getCameraCSSMatrix = ((multipliers: number[]) => {
  return (matrix: Matrix4) => getCSSMatrix(matrix, multipliers)
})([1, -1, 1, 1, 1, -1, 1, 1, 1, -1, 1, 1, 1, -1, 1, 1])

const getObjectCSSMatrix = ((scaleMultipliers: (n: number) => number[]) => {
  return (matrix: Matrix4, factor: number) => getCSSMatrix(matrix, scaleMultipliers(factor), 'translate(-50%,-50%)')
})((f: number) => [1 / f, 1 / f, 1 / f, 1, -1 / f, -1 / f, -1 / f, -1, 1 / f, 1 / f, 1 / f, 1, 1, 1, 1, 1])

type PointerEventsProperties =
  | 'auto'
  | 'none'
  | 'visiblePainted'
  | 'visibleFill'
  | 'visibleStroke'
  | 'visible'
  | 'painted'
  | 'fill'
  | 'stroke'
  | 'all'
  | 'inherit'

function isRefObject(ref: any): ref is React.RefObject<any> {
  return ref && typeof ref === 'object' && 'current' in ref
}

export interface HtmlProps extends Omit<Assign<React.HTMLAttributes<HTMLDivElement>, ThreeElements['group']>, 'ref'> {
  prepend?: boolean
  center?: boolean
  fullscreen?: boolean
  eps?: number
  portal?: React.RefObject<HTMLElement>
  distanceFactor?: number
  sprite?: boolean
  transform?: boolean
  zIndexRange?: Array<number>
  calculatePosition?: CalculatePosition
  as?: string
  wrapperClass?: string
  pointerEvents?: PointerEventsProperties

  // Occlusion based off work by Jerome Etienne and James Baicoianu
  // https://www.youtube.com/watch?v=ScZcUEDGjJI
  // as well as Joe Pea in CodePen: https://codepen.io/trusktr/pen/RjzKJx
  occlude?: React.RefObject<Object3D>[] | boolean | 'raycast' | 'blending'
  onOcclude?: (hidden: boolean) => void
  material?: React.ReactNode // Material for occlusion plane
  geometry?: React.ReactNode // Material for occlusion plane
  castShadow?: boolean // Cast shadow for occlusion plane
  receiveShadow?: boolean // Receive shadow for occlusion plane
  /** Snaps translate3d values to physical device pixels to prevent subpixel blurriness, default true */
  pixelPerfect?: boolean
}

/**
 * Renders HTML content in 3D space, positioned at a 3D point.
 * Supports occlusion, transforms, sprites, and distancing.
 *
 * @example Basic HTML
 * ```jsx
 * <Html position={[0, 1, 0]}>
 *   <h1>Hello World</h1>
 * </Html>
 * ```
 *
 * @example With transforms and center
 * ```jsx
 * <Html center transform occlude>
 *   <div className="label">Annotation</div>
 * </Html>
 * ```
 */
export const Html: ForwardRefComponent<HtmlProps, HTMLDivElement> = /* @__PURE__ */ React.forwardRef(
  (
    {
      children,
      eps = 0.001,
      style,
      className,
      prepend,
      center,
      fullscreen,
      portal,
      distanceFactor,
      sprite = false,
      transform = false,
      occlude,
      onOcclude,
      castShadow,
      receiveShadow,
      material,
      geometry,
      zIndexRange = [16777271, 0],
      calculatePosition = defaultCalculatePosition,
      as = 'div',
      wrapperClass,
      pointerEvents = 'auto',
      pixelPerfect = true,
      ...props
    }: HtmlProps,
    ref: React.Ref<HTMLDivElement>
  ) => {
    const { renderer, camera, scene, size, raycaster, events, viewport, invalidate } = useThree()
    const forceEven = useThree((state) => (state.internal as any).forceEven) as boolean | undefined

    // v10 r3f frustum is available
    const { frustum } = useThree()
    const [el] = React.useState(() => document.createElement(as))
    const root = React.useRef<ReactDOM.Root>(null)
    const group = React.useRef<Group>(null!)
    const oldZoom = React.useRef(0)
    const oldPosition = React.useRef([0, 0])
    const transformOuterRef = React.useRef<HTMLDivElement>(null!)
    const transformInnerRef = React.useRef<HTMLDivElement>(null!)
    // Append to the connected element, which makes HTML work with views
    const target = (portal?.current || events.connected || renderer.domElement.parentNode) as HTMLElement

    const occlusionMeshRef = React.useRef<Mesh>(null!)
    const isMeshSizeSet = React.useRef<boolean>(false)

    const isRayCastOcclusion = React.useMemo(() => {
      return (
        (occlude && occlude !== 'blending') || (Array.isArray(occlude) && occlude.length && isRefObject(occlude[0]))
      )
    }, [occlude])

    React.useLayoutEffect(() => {
      const el = renderer.domElement as HTMLCanvasElement

      if (occlude && occlude === 'blending') {
        el.style.zIndex = `${Math.floor(zIndexRange[0] / 2)}`
        el.style.position = 'absolute'
        el.style.pointerEvents = 'none'
      } else {
        el.style.zIndex = null!
        el.style.position = null!
        el.style.pointerEvents = null!
      }
    }, [occlude, zIndexRange, renderer.domElement])

    React.useLayoutEffect(() => {
      if (group.current) {
        // Only create root once to prevent memory leaks from orphaned roots
        if (!root.current) {
          root.current = ReactDOM.createRoot(el)
          scene.updateMatrixWorld()
          if (transform) {
            el.style.cssText = `position:absolute;top:0;left:0;pointer-events:none;overflow:hidden;`
          } else {
            // Position off-screen initially; useFrame will position correctly on first frame
            el.style.cssText = `position:absolute;top:0;left:0;transform:translate3d(0,-9999px,0);transform-origin:0 0;`
          }
        }
        if (target) {
          if (prepend) target.prepend(el)
          else target.appendChild(el)
        }
        return () => {
          // Only remove from DOM; root lifecycle is managed by the dedicated unmount effect
          if (target && target.contains(el)) {
            target.removeChild(el)
          }
        }
      }
    }, [target, transform, el, prepend, scene])

    React.useLayoutEffect(() => {
      if (wrapperClass) el.className = wrapperClass
    }, [wrapperClass, el])

    // React DOM cannot unmount a root during another root's commit. Defer the
    // teardown, but cancel it when StrictMode replays this effect so the same
    // container never has two live roots.
    const pendingUnmount = React.useRef<ReturnType<typeof setTimeout> | null>(null)
    React.useLayoutEffect(() => {
      if (pendingUnmount.current !== null) {
        clearTimeout(pendingUnmount.current)
        pendingUnmount.current = null
      }
      return () => {
        const currentRoot = root.current
        if (currentRoot) {
          pendingUnmount.current = setTimeout(() => {
            currentRoot.unmount()
            if (root.current === currentRoot) root.current = null
            pendingUnmount.current = null
          }, 0)
        }
      }
    }, [])

    const styles: React.CSSProperties = React.useMemo(() => {
      const width = forceEven ? roundEven(size.width) : size.width
      const height = forceEven ? roundEven(size.height) : size.height
      if (transform) {
        return {
          position: 'absolute',
          top: 0,
          left: 0,
          width,
          height,
          transformStyle: 'preserve-3d',
          transformOrigin: '0 0',
          pointerEvents: 'none',
        }
      } else {
        return {
          position: 'absolute',
          transform: center ? 'translate3d(-50%,-50%,0)' : 'none',
          ...(fullscreen && {
            top: forceEven ? roundEven(-size.height / 2) : -size.height / 2,
            left: forceEven ? roundEven(-size.width / 2) : -size.width / 2,
            width,
            height,
          }),
          ...style,
        }
      }
    }, [style, center, fullscreen, size, transform, forceEven])

    const transformInnerStyles: React.CSSProperties = React.useMemo(
      () => ({ position: 'absolute', transformOrigin: '0 0', pointerEvents }),
      [pointerEvents]
    )

    React.useLayoutEffect(() => {
      isMeshSizeSet.current = false

      if (transform) {
        root.current?.render(
          <div ref={transformOuterRef} style={styles}>
            <div ref={transformInnerRef} style={transformInnerStyles}>
              <div ref={ref} className={className} style={style} children={children} />
            </div>
          </div>
        )
      } else {
        root.current?.render(<div ref={ref} style={styles} className={className} children={children} />)
      }
    }, [transform, styles, transformInnerStyles, ref, className, style, children])

    const visible = React.useRef(true)

    const prevOcclude = React.useRef(occlude)
    React.useEffect(() => {
      // The frame loop below only recomputes occlusion when the camera or the
      // object moves. When the occlude prop itself changes (toggled on/off or
      // new targets) nothing moves, so force one recompute on the next frame.
      // Shallow-compare so an inline array doesn't retrigger on every render.
      const prev = prevOcclude.current
      const changed =
        Array.isArray(occlude) && Array.isArray(prev)
          ? occlude.length !== prev.length || occlude.some((item, index) => item !== prev[index])
          : occlude !== prev
      prevOcclude.current = occlude
      if (changed) {
        oldZoom.current = Infinity
        invalidate()
      }
    })

    useFrame(() => {
      if (group.current) {
        camera.updateMatrixWorld()
        group.current.updateWorldMatrix(true, false)
        const vec = transform ? oldPosition.current : calculatePosition(group.current, camera, size)

        if (
          transform ||
          Math.abs(oldZoom.current - camera.zoom) > eps ||
          Math.abs(oldPosition.current[0] - vec[0]) > eps ||
          Math.abs(oldPosition.current[1] - vec[1]) > eps
        ) {
          const isBehindCamera = isObjectBehindCamera(group.current, camera)
          let raytraceTarget: null | undefined | boolean | Object3D[] = false

          if (isRayCastOcclusion) {
            if (Array.isArray(occlude)) {
              raytraceTarget = occlude.map((item) => item.current) as Object3D[]
            } else if (occlude !== 'blending') {
              raytraceTarget = [scene]
            }
          }

          const previouslyVisible = visible.current
          if (raytraceTarget) {
            const isvisible = isObjectVisible(group.current, camera, raycaster, raytraceTarget)
            visible.current = isvisible && !isBehindCamera
          } else {
            visible.current = !isBehindCamera
          }

          if (previouslyVisible !== visible.current) {
            if (onOcclude) onOcclude(!visible.current)
            else el.style.display = visible.current ? 'block' : 'none'
          }

          const halfRange = Math.floor(zIndexRange[0] / 2)
          const zRange = occlude
            ? isRayCastOcclusion //
              ? [zIndexRange[0], halfRange]
              : [halfRange - 1, 0]
            : zIndexRange

          el.style.zIndex = `${objectZIndex(group.current, camera, zRange)}`

          if (transform) {
            const elWidth = forceEven ? roundEven(size.width) : size.width
            const elHeight = forceEven ? roundEven(size.height) : size.height
            const widthHalf = elWidth / 2
            const heightHalf = elHeight / 2
            const fov = camera.projectionMatrix.elements[5] * heightHalf
            const { isOrthographicCamera, top, left, bottom, right } = camera as OrthographicCamera
            const cameraMatrix = getCameraCSSMatrix(camera.matrixWorldInverse)
            const cameraTransform = isOrthographicCamera
              ? `scale(${fov})translate(${epsilon(-(right + left) / 2)}px,${epsilon((top + bottom) / 2)}px)`
              : `translateZ(${fov}px)`
            let matrix = group.current.matrixWorld
            if (sprite) {
              matrix = camera.matrixWorldInverse.clone().transpose().copyPosition(matrix).scale(group.current.scale)
              matrix.elements[3] = matrix.elements[7] = matrix.elements[11] = 0
              matrix.elements[15] = 1
            }
            el.style.width = elWidth + 'px'
            el.style.height = elHeight + 'px'
            el.style.perspective = isOrthographicCamera ? '' : `${fov}px`
            if (transformOuterRef.current && transformInnerRef.current) {
              transformOuterRef.current.style.transform = `translate(${widthHalf}px,${heightHalf}px)${cameraTransform}${cameraMatrix}`
              transformInnerRef.current.style.transform = getObjectCSSMatrix(matrix, 1 / ((distanceFactor || 10) / 400))
            }
          } else {
            const scale = distanceFactor === undefined ? 1 : objectScale(group.current, camera) * distanceFactor
            let x = forceEven ? roundEven(vec[0]) : vec[0]
            let y = forceEven ? roundEven(vec[1]) : vec[1]
            if (pixelPerfect) {
              x = roundToPixelRatio(x)
              y = roundToPixelRatio(y)
            }
            el.style.transform = `translate3d(${x}px,${y}px,0) scale(${scale})`
          }
          oldPosition.current = vec
          oldZoom.current = camera.zoom
        }
      }

      if (!isRayCastOcclusion && occlusionMeshRef.current && !isMeshSizeSet.current) {
        if (transform) {
          if (transformOuterRef.current) {
            const el = transformOuterRef.current.children[0]

            if (el?.clientWidth && el?.clientHeight) {
              if (geometry) {
                if (props.scale) {
                  if (!Array.isArray(props.scale)) {
                    occlusionMeshRef.current.scale.setScalar(1 / (props.scale as number))
                  } else if ((props.scale as unknown as Vector3).isVector3) {
                    occlusionMeshRef.current.scale.copy((props.scale as unknown as Vector3).clone().divideScalar(1))
                  } else {
                    occlusionMeshRef.current.scale.set(1 / props.scale[0]!, 1 / props.scale[1]!, 1 / props.scale[2]!)
                  }
                }
              } else {
                const ratio = (distanceFactor || 10) / 400
                const w = el.clientWidth * ratio
                const h = el.clientHeight * ratio

                occlusionMeshRef.current.scale.set(w, h, 1)
              }

              isMeshSizeSet.current = true
            }
          }
        } else {
          const ele = el.children[0]

          if (ele?.clientWidth && ele?.clientHeight) {
            const ratio = 1 / viewport.factor
            const w = ele.clientWidth * ratio
            const h = ele.clientHeight * ratio

            occlusionMeshRef.current.scale.set(w, h, 1)

            isMeshSizeSet.current = true
          }

          occlusionMeshRef.current.lookAt(camera.position)
        }
      }
    })

    return (
      <group {...props} ref={group}>
        {occlude && !isRayCastOcclusion && (
          <mesh castShadow={castShadow} receiveShadow={receiveShadow} ref={occlusionMeshRef}>
            {geometry || <planeGeometry />}
            {material}
          </mesh>
        )}
      </group>
    )
  }
)
