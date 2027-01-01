import * as React from 'react'
import { Vector3 } from 'three/webgpu'
import { Meta, StoryObj } from '@storybook/react-vite'

import { Setup } from '@sb/Setup'
import { PlatformSwitch } from '@sb/components/PlatformSwitch'
import { SoftShadows as LegacySoftShadows } from '../../../legacy/Materials/SoftShadows'
import { SoftShadows } from './SoftShadows'

export default {
  title: 'Staging/SoftShadows (WebGPU)',
  component: SoftShadows,
  decorators: [
    (Story, context) => (
      <Setup
        renderer={context.globals.renderer}
        cameraPosition={new Vector3(0, 5, 9)}
        cameraFov={45}
        lights={false}
        floor={false}
      >
        <Story />
      </Setup>
    ),
  ],
  // Not pinned to WebGPU: 'parity' compares this story with the legacy twin, which the toolbar's
  // Legacy renderer shows.
  tags: ['dual', 'parity'],
} satisfies Meta<typeof SoftShadows>

type Story = StoryObj<typeof SoftShadows>

/**
 * Nothing moves, so both renderers draw the same frame. Each shadow should be sharp where the
 * caster is close to the floor and get softer with height: the tall box shows both ends at once,
 * and the two spheres differ only in height.
 */
function SoftShadowsScene(props: React.ComponentProps<typeof SoftShadows>) {
  return (
    <>
      <color attach="background" args={['#d8d8de']} />

      <PlatformSwitch legacy={<LegacySoftShadows {...props} />} webgpu={<SoftShadows {...props} />} />

      <ambientLight intensity={0.5} />
      <directionalLight castShadow position={[4, 8, 4]} intensity={2.5} shadow-mapSize={[1024, 1024]}>
        <orthographicCamera attach="shadow-camera" args={[-6, 6, 6, -6, 0.1, 25]} />
      </directionalLight>

      <mesh castShadow position={[0, 0.5, 0]}>
        <boxGeometry args={[0.6, 3, 0.6]} />
        <meshLambertMaterial color="orange" />
      </mesh>
      <mesh castShadow position={[-2.2, -0.4, 0.5]}>
        <sphereGeometry args={[0.5, 32, 32]} />
        <meshLambertMaterial color="hotpink" />
      </mesh>
      <mesh castShadow position={[2.2, 1.4, 0.5]}>
        <sphereGeometry args={[0.5, 32, 32]} />
        <meshLambertMaterial color="hotpink" />
      </mesh>

      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, -1, 0]}>
        <planeGeometry args={[14, 14]} />
        <meshLambertMaterial color="#b9b9c2" />
      </mesh>
    </>
  )
}

export const SoftShadowsSt = {
  name: 'Default',
  render: (args) => <SoftShadowsScene {...args} />,
  args: {
    size: 25,
    focus: 0,
    samples: 10,
  },
} satisfies Story
