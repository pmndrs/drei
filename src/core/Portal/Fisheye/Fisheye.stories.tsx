import * as React from 'react'
import { Mesh, Vector3 } from 'three'
import { useFrame } from '@react-three/fiber/extension'
import { Meta, StoryObj } from '@storybook/react-vite'

import { Setup } from '@sb/Setup'

import { Fisheye, OrbitControls } from 'drei'

export default {
  title: 'Portals/Fisheye',
  component: Fisheye,
  decorators: [
    (Story, context) => (
      <Setup renderer={context.globals.renderer} cameraPosition={new Vector3(0, 0, 5)} controls={false}>
        <Story />
      </Setup>
    ),
  ],
} satisfies Meta<typeof Fisheye>

type Story = StoryObj<typeof Fisheye>

//* Fisheye Scene ==============================

function FisheyeScene(props: React.ComponentProps<typeof Fisheye>) {
  return (
    <Fisheye {...props}>
      <color attach="background" args={['#22CFC1']} />
      <OrbitControls makeDefault />

      {/* Lighting */}
      <ambientLight intensity={0.5} />
      <directionalLight position={[10, 10, 5]} intensity={1} />

      {/* Objects */}
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="hotpink" />
      </mesh>

      <mesh position={[2, 0, 0]}>
        <sphereGeometry args={[0.5, 32, 32]} />
        <meshStandardMaterial color="orange" />
      </mesh>

      <mesh position={[-2, 0, 0]}>
        <cylinderGeometry args={[0.5, 0.5, 1, 32]} />
        <meshStandardMaterial color="lightblue" />
      </mesh>

      <gridHelper args={[10, 10, '#444', '#333']} position={[0, -1, 0]} />
    </Fisheye>
  )
}

//* Stories ==============================

export const FisheyeSt = {
  args: {
    zoom: 0,
    resolution: 256,
  },
  argTypes: {
    zoom: { control: { type: 'range', min: 0, max: 1, step: 0.01 } },
    resolution: { control: { type: 'range', min: 64, max: 1024, step: 64 } },
  },
  render: (args) => <FisheyeScene {...args} />,
  name: 'Default',
} satisfies Story

//* Render checks ==============================

function createRedProbe() {
  const ctx = Object.assign(document.createElement('canvas'), { width: 80, height: 60 }).getContext('2d', {
    willReadFrequently: true,
  })!
  let frames = 0

  function Probe() {
    useFrame(
      ({ renderer }) => {
        ctx.drawImage(renderer.domElement, 0, 0, 80, 60)
        frames++
      },
      { after: 'render' }
    )
    return null
  }

  async function red() {
    const deadline = performance.now() + 10000
    while (frames < 3) {
      if (performance.now() > deadline) throw new Error(`Fisheye: only ${frames} frame(s) rendered`)
      await new Promise((resolve) => setTimeout(resolve, 16))
    }
    const { data } = ctx.getImageData(0, 0, 80, 60)
    const count = { left: 0, right: 0 }
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > 150 && data[i + 1] < 100 && data[i + 2] < 100) count[(i / 4) % 80 < 40 ? 'left' : 'right']++
    }
    return count
  }

  return { Probe, red }
}

const orientation = createRedProbe()
const fisheyeRef = React.createRef<Mesh>()
export const RenderOrientation = {
  name: 'Render state: not mirrored',
  render: () => (
    <>
      <Fisheye ref={fisheyeRef} resolution={64}>
        <mesh position={[3, 0, 0]}>
          <sphereGeometry />
          <meshBasicMaterial color="red" />
        </mesh>
      </Fisheye>
      <orientation.Probe />
    </>
  ),
  play: async () => {
    const { left, right } = await orientation.red()
    if (!fisheyeRef.current?.isMesh) throw new Error('Fisheye did not pass its mesh to the ref')
    if (left || !right) throw new Error(`Object on the right drew ${left} red pixels left, ${right} right`)
  },
} satisfies Story

const noTakeover = createRedProbe()
export const RenderPriorityZero = {
  name: 'Render state: renderPriority={0}',
  render: () => (
    <>
      <color attach="background" args={['red']} />
      <Fisheye resolution={64} renderPriority={0}>
        <color attach="background" args={['blue']} />
      </Fisheye>
      <noTakeover.Probe />
    </>
  ),
  play: async () => {
    const { left, right } = await noTakeover.red()
    if (!left || !right) throw new Error('renderPriority={0} left the canvas blank instead of the default render')
  },
} satisfies Story
