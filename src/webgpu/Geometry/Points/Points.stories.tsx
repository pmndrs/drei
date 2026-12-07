import * as React from 'react'
import { MathUtils, Vector3 } from 'three/webgpu'
import * as THREE from 'three/webgpu'
import { attribute } from 'three/tsl'
import { Meta, StoryObj } from '@storybook/react-vite'
import { useFrame, useThree } from '@react-three/fiber'

import { Setup } from '@sb/Setup'

import { Point, Points } from './Points'
import { PointMaterial } from '@webgpu/Materials/PointMaterial'

import { lerp, quat, remap, vec3, type Quat, type Vec3 } from 'math'

export default {
  title: 'Geometry/Points (WebGPU)',
  component: Points,
  // Each scene builds its own buffers and spreads args over them, so a Controls value
  // (stride, positions, ...) would only replace them with nonsense.
  parameters: { controls: { disable: true } },
  decorators: [
    (Story, context) => (
      <Setup renderer={context.globals.renderer} limitedTo="webgpu" cameraPosition={new Vector3(10, 10, 10)}>
        <Story />
      </Setup>
    ),
  ],
  tags: ['webgpuOnly'],
} satisfies Meta<typeof Points>

type Story = StoryObj<typeof Points>

const rotationAxis: Vec3 = [0, 1, 0]
const q = quat.create()
const v = vec3.create()

// Rotates every xyz triplet of `buffer` by `q`, in place
function rotateBuffer(buffer: Float32Array, q: Quat) {
  for (let i = 0; i < buffer.length; i += 3) {
    vec3.set(v, buffer[i], buffer[i + 1], buffer[i + 2])
    vec3.transformQuat(v, v, q)
    buffer[i] = v[0]
    buffer[i + 1] = v[1]
    buffer[i + 2] = v[2]
  }
}

// Writes the element-wise lerp of `a` and `b` into `out`
function lerpBuffer(a: Float32Array, b: Float32Array, out: Float32Array, t: number) {
  for (let i = 0; i < out.length; i++) out[i] = lerp(a[i], b[i], t)
}

// @ts-ignore
const makeBuffer = (...args) => Float32Array.from(...args)

/**
 * Per-point size and colour, the WebGPU counterpart of the WebGL story's custom shader:
 * `size` is a per-instance attribute that a PointsNodeMaterial reads through sizeNode.
 */
function useSizedMaterial() {
  const [material] = React.useState(() => {
    const m = new THREE.PointsNodeMaterial({ vertexColors: true })
    // With sizeAttenuation the material already scales by (canvas height / 2) / depth,
    // which is what the WebGL shader's hard-coded `300.0 / -mvPosition.z` approximates.
    m.sizeNode = attribute<'float'>('size', 'float')
    return m
  })
  React.useEffect(() => () => material.dispose(), [material])
  return material
}

function BasicPointsBufferScene(props: React.ComponentProps<typeof Points>) {
  const n = 10_000
  const [positionA] = React.useState(() => makeBuffer({ length: n * 3 }, () => MathUtils.randFloatSpread(5)))
  const [positionB] = React.useState(() => makeBuffer({ length: n * 3 }, () => MathUtils.randFloatSpread(10)))
  const [positionFinal] = React.useState(() => positionB.slice(0))
  const [color] = React.useState(() => makeBuffer({ length: n * 3 }, () => Math.random()))
  const [size] = React.useState(() => makeBuffer({ length: n }, () => Math.random() * 0.2))
  const material = useSizedMaterial()

  useFrame(({ elapsed }) => {
    const t = remap(Math.sin(elapsed), -1, 1, 0, 1)
    rotateBuffer(color, quat.setAxisAngle(q, rotationAxis, t * 0.01))
    lerpBuffer(positionA, positionB, positionFinal, t)
    rotateBuffer(positionB, quat.setAxisAngle(q, rotationAxis, t * t * 0.1))
  })

  return <Points {...props} positions={positionFinal} colors={color} sizes={size} material={material} />
}

export const BasicPointsBuffer = {
  render: (args) => <BasicPointsBufferScene {...args} />,
  name: 'Buffer',
} satisfies Story

//

/** PointMaterial on a buffer: every point should be a soft-edged circle, not a square or a 1px dot. */
function PointMaterialBufferScene(props: React.ComponentProps<typeof Points>) {
  const [positions] = React.useState(() => makeBuffer({ length: 300 * 3 }, () => MathUtils.randFloatSpread(8)))
  const [colors] = React.useState(() => makeBuffer({ length: 300 * 3 }, () => Math.random()))
  return (
    <Points {...props} positions={positions} colors={colors}>
      <PointMaterial transparent vertexColors size={0.5} depthWrite={false} />
    </Points>
  )
}

export const PointMaterialBuffer = {
  render: (args) => <PointMaterialBufferScene {...args} />,
  name: 'PointMaterial',
} satisfies Story

//

/**
 * `frustumCulled` culls on the bounding sphere of the points. The object sits 500 units to
 * the left, far out of view, and its points are 500 units to its right, at the centre: a
 * Sprite's own test looks at the object's origin and would drop the whole cloud.
 */
function FrustumCulledScene(props: React.ComponentProps<typeof Points>) {
  const [positions] = React.useState(() =>
    makeBuffer({ length: 2_000 * 3 }, (_, i) => (i % 3 === 0 ? 500 : 0) + MathUtils.randFloatSpread(8))
  )
  return (
    <Points {...props} positions={positions} position={[-500, 0, 0]} frustumCulled>
      <PointMaterial transparent color="orange" size={0.25} depthWrite={false} />
    </Points>
  )
}

export const FrustumCulled = {
  render: (args) => <FrustumCulledScene {...args} />,
  name: 'Frustum culled',
} satisfies Story

//

function PointEvent({ color, ...props }) {
  const [hovered, setHover] = React.useState(false)
  const [clicked, setClick] = React.useState(false)
  return (
    <Point
      {...props}
      color={clicked ? 'hotpink' : hovered ? 'red' : color}
      onPointerOver={(e) => (e.stopPropagation(), setHover(true))}
      onPointerOut={() => setHover(false)}
      onClick={(e) => (e.stopPropagation(), setClick((state) => !state))}
    />
  )
}

function usePointsThreshold(threshold: number) {
  const raycaster = useThree((state) => state.raycaster)
  React.useEffect(() => {
    if (raycaster.params.Points) {
      const old = raycaster.params.Points.threshold
      raycaster.params.Points.threshold = threshold
      return () => {
        if (raycaster.params.Points) raycaster.params.Points.threshold = old
      }
    }
  }, [raycaster, threshold])
}

function BasicPointsInstancesScene(props: React.ComponentProps<typeof Points>) {
  const [points] = React.useState(() => {
    const n = 10
    return Array.from({ length: n * n * n }, () => {
      return [MathUtils.randFloatSpread(4), MathUtils.randFloatSpread(4), MathUtils.randFloatSpread(4)]
    })
  })
  const material = useSizedMaterial()
  usePointsThreshold(0.05)
  return (
    <Points {...props} material={material}>
      {points.map((p, i) => (
        <PointEvent
          key={i}
          position={p as [number, number, number]}
          color={p as [number, number, number]}
          size={Math.random() * 0.5 + 0.1}
        />
      ))}
    </Points>
  )
}

export const BasicPointsInstances = {
  render: (args) => <BasicPointsInstancesScene {...args} />,
  name: 'Instances',
} satisfies Story

//

function BasicPointsInstancesSelectionScene(props: React.ComponentProps<typeof Points>) {
  const [points] = React.useState(() =>
    Array.from({ length: 100 }, () => [
      MathUtils.randFloatSpread(10),
      MathUtils.randFloatSpread(10),
      MathUtils.randFloatSpread(10),
    ])
  )
  usePointsThreshold(0.175)

  return (
    <Points {...props} limit={points.length} range={points.length}>
      <PointMaterial transparent vertexColors size={15} sizeAttenuation={false} depthWrite={false} />
      {points.map((position, i) => (
        <PointEvent key={i} color="orange" position={position} />
      ))}
    </Points>
  )
}

export const BasicPointsInstancesSelection = {
  render: (args) => <BasicPointsInstancesSelectionScene {...args} />,
  name: 'Selection',
} satisfies Story
