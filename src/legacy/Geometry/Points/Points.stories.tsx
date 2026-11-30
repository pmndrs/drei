import * as React from 'react'
import { MathUtils, Quaternion, Vector3 } from 'three'
import { Meta, StoryObj } from '@storybook/react-vite'

import { Setup } from '@sb/Setup'

import { Point, Points } from './Points'
import { PointMaterial } from '@legacy/Materials/PointMaterial'
import { shaderMaterial } from '../../Materials/shaderMaterial/shaderMaterial'
import { extend, useFrame, useThree } from '@react-three/fiber/legacy'

import * as buffer from 'maath/buffer'
import * as misc from 'maath/misc'

export default {
  title: 'Geometry/Points',
  tags: ['legacyOnly'],
  component: Points,
  // Each scene builds its own buffers and spreads args over them, so a Controls value
  // (stride, positions, ...) would only replace them with nonsense.
  parameters: { controls: { disable: true } },
  decorators: [
    (Story, context) => (
      <Setup renderer={context.globals.renderer} limitedTo="legacy" cameraPosition={new Vector3(10, 10, 10)}>
        <Story />
      </Setup>
    ),
  ],
} satisfies Meta<typeof Points>

type Story = StoryObj<typeof Points>

const rotationAxis = new Vector3(0, 1, 0).normalize()
const q = new Quaternion()

const MyPointsMaterial = shaderMaterial(
  {
    u: 1,
  },
  /* glsl */ `
    attribute float size;
    attribute vec3 color;

    varying vec3 vColor;

    void main() {
      vColor = color;
      vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
      gl_PointSize = size * ( 300.0 / -mvPosition.z );
      gl_Position = projectionMatrix * mvPosition;
    }

  `,
  /* glsl */ `
    varying vec3 vColor;

    void main() {
      gl_FragColor = vec4( vColor, 1.0 );

      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `
)

extend({ MyPointsMaterial })

// @ts-ignore
const makeBuffer = (...args) => Float32Array.from(...args)

function BasicPointsBufferScene(props: React.ComponentProps<typeof Points>) {
  const n = 10_000
  const [positionA] = React.useState(() => makeBuffer({ length: n * 3 }, () => MathUtils.randFloatSpread(5)))
  const [positionB] = React.useState(() => makeBuffer({ length: n * 3 }, () => MathUtils.randFloatSpread(10)))
  const [positionFinal] = React.useState(() => positionB.slice(0))
  const [color] = React.useState(() => makeBuffer({ length: n * 3 }, () => Math.random()))
  const [size] = React.useState(() => makeBuffer({ length: n }, () => Math.random() * 0.2))

  useFrame(({ elapsed }) => {
    const et = elapsed
    const t = misc.remap(Math.sin(et), [-1, 1], [0, 1])

    buffer.rotate(color, { q: q.setFromAxisAngle(rotationAxis, t * 0.01) })

    buffer.lerp(positionA, positionB, positionFinal, t)
    buffer.rotate(positionB, {
      q: q.setFromAxisAngle(rotationAxis, t * t * 0.1),
    })
  })

  return (
    <>
      <Points {...props} positions={positionFinal} colors={color} sizes={size}>
        {/* @ts-ignore */}
        <myPointsMaterial />
      </Points>
    </>
  )
}

export const BasicPointsBuffer = {
  render: (args) => <BasicPointsBufferScene {...args} />,
  name: 'Buffer',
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

function BasicPointsInstancesScene(props: React.ComponentProps<typeof Points>) {
  const [points] = React.useState(() => {
    const n = 10
    return Array.from({ length: n * n * n }, () => {
      return [MathUtils.randFloatSpread(4), MathUtils.randFloatSpread(4), MathUtils.randFloatSpread(4)]
    })
  })
  const raycaster = useThree((state) => state.raycaster)
  React.useEffect(() => {
    if (raycaster.params.Points) {
      const old = raycaster.params.Points.threshold
      raycaster.params.Points.threshold = 0.05
      return () => {
        if (raycaster.params.Points) raycaster.params.Points.threshold = old
      }
    }
  }, [])
  return (
    <>
      <Points {...props}>
        {points.map((p, i) => (
          <PointEvent
            key={i}
            position={p as [number, number, number]}
            color={p as [number, number, number]}
            size={Math.random() * 0.5 + 0.1}
          />
        ))}
        {/* @ts-ignore */}
        <myPointsMaterial />
      </Points>
    </>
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

  const raycaster = useThree((state) => state.raycaster)
  React.useEffect(() => {
    if (raycaster.params.Points) {
      const old = raycaster.params.Points.threshold
      raycaster.params.Points.threshold = 0.175
      return () => {
        if (raycaster.params.Points) raycaster.params.Points.threshold = old
      }
    }
  }, [])

  return (
    <>
      <Points {...props} limit={points.length} range={points.length}>
        <PointMaterial transparent vertexColors size={15} sizeAttenuation={false} depthWrite={false} />
        {points.map((position, i) => (
          <PointEvent key={i} color="orange" position={position} />
        ))}
      </Points>
    </>
  )
}

export const BasicPointsInstancesSelection = {
  render: (args) => <BasicPointsInstancesSelectionScene {...args} />,
  name: 'Selection',
} satisfies Story
