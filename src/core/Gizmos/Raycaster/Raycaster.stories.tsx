import * as React from 'react'
import * as THREE from '#three'
import { Meta, StoryObj } from '@storybook/react-vite'
import { useFrame } from '@react-three/fiber'

import { Raycaster } from 'drei'
import { Setup } from '@sb/Setup'

export default {
  title: 'Gizmos/Raycaster',
  component: Raycaster,
  decorators: [
    (Story, context) => (
      <Setup renderer={context.globals.renderer} cameraPosition={new THREE.Vector3(0, 0, 10)}>
        <Story />
      </Setup>
    ),
  ],
  argTypes: {
    near: { control: { type: 'range', min: 0, max: 15 } },
    far: { control: { type: 'range', min: 0, max: 15 } },
  },
} satisfies Meta<typeof Raycaster>

type Story = StoryObj<typeof Raycaster>

function Capsule(props: React.ComponentProps<'mesh'>) {
  const mesh = React.useRef<THREE.Mesh>(null)

  useFrame(({ elapsed }) => {
    if (!mesh.current) return
    mesh.current.position.y = Math.sin(elapsed * 0.5 + mesh.current.position.x)
    mesh.current.rotation.z = Math.sin(elapsed * 0.5) * Math.PI
  })

  return (
    <mesh ref={mesh} {...props}>
      <capsuleGeometry args={[0.5, 0.5, 4, 32]} />
      <meshNormalMaterial side={THREE.DoubleSide} />
    </mesh>
  )
}

function RaycasterScene(props: React.ComponentProps<typeof Raycaster>) {
  return (
    <>
      <color attach="background" args={['#303030']} />

      <Raycaster {...props} />

      <Capsule position-x={-2} />
      <Capsule />
      <Capsule position-x={2} />
    </>
  )
}

export const RaycasterSt = {
  render: (args) => <RaycasterScene {...args} />,
  args: {
    origin: [-4, 0, 0],
    direction: [1, 0, 0],
    near: 1,
    far: 8,
    helper: [20],
  },
  name: 'Default',
} satisfies Story
