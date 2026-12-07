import * as React from 'react'
import { Vector3 } from 'three'
import { Meta, StoryObj } from '@storybook/react-vite'

import { Setup } from '@sb/Setup'
import { PlatformSwitch } from '@sb/components/PlatformSwitch'
import { createTextProbe } from '@sb/textProbe'

import { Billboard, Plane, Box, Cone, OrbitControls } from 'drei'
import { Text as LegacyText } from '../../../legacy/UI/Text/Text'
import { Text as WebGPUText } from '../../../webgpu/UI/Text/Text'
import { ComponentProps } from 'react'

export default {
  title: 'Staging/Billboard',
  component: Billboard,
  decorators: [
    (Story, context) => (
      <Setup
        renderer={context.globals.renderer}
        controls={false}
        cameraPosition={new Vector3(0, 0, 10)}
        limitedTo={context.parameters.limitedTo ?? null}
      >
        <Story />
      </Setup>
    ),
  ],
  args: {
    follow: true,
    lockX: false,
    lockY: false,
    lockZ: false,
  },
  argTypes: {
    follow: { control: 'boolean' },
    lockX: { control: 'boolean' },
    lockY: { control: 'boolean' },
    lockZ: { control: 'boolean' },
  },
} satisfies Meta<typeof Billboard>

type Story = StoryObj<typeof Billboard>

function BillboardScene1(props: ComponentProps<typeof Billboard>) {
  return (
    <>
      <Billboard {...props} position={[-4, -2, 0]}>
        <Plane args={[3, 2]} material-color="red" />
      </Billboard>
      <Billboard {...props} position={[-4, 2, 0]}>
        <Plane args={[3, 2]} material-color="orange" />
      </Billboard>
      <Billboard {...props} position={[0, 0, 0]}>
        <Plane args={[3, 2]} material-color="green" />
      </Billboard>
      <Billboard {...props} position={[4, -2, 0]}>
        <Plane args={[3, 2]} material-color="blue" />
      </Billboard>
      <Billboard {...props} position={[4, 2, 0]}>
        <Plane args={[3, 2]} material-color="yellow" />
      </Billboard>

      <OrbitControls enablePan={true} zoomSpeed={0.5} />
    </>
  )
}

export const BillboardSt1 = {
  render: (args) => <BillboardScene1 {...args} />,
  name: 'Planes',
  parameters: {
    docs: {
      source: {
        code: `
<Billboard follow={true} lockX={false} lockY={false} lockZ={false} position={[0, 0, 0]}>
  <Plane args={[3, 2]} material-color="red" />
</Billboard>

{/* Lock rotation on specific axes */}
<Billboard follow={true} lockY={true} position={[4, 0, 0]}>
  <Plane args={[3, 2]} material-color="blue" />
</Billboard>
        `.trim(),
      },
    },
  },
} satisfies Story

// Baked ahead of time (.storybook/public/fonts), so the label is there on the first frames
const INTER_BAKED = '/fonts/inter-latin.font.glb'
// Keeps the story's test alive until the label is laid out and drawn
const label = createTextProbe()

function BillboardScene2(props: ComponentProps<typeof Billboard>) {
  return (
    <>
      <Billboard {...props} position={[0.5, 2.05, 0.5]}>
        <PlatformSwitch
          legacy={
            <LegacyText
              fontSize={1}
              outlineWidth={'5%'}
              outlineColor="#000000"
              outlineOpacity={1}
              onSync={label.onSync}
            >
              box
            </LegacyText>
          }
          webgpu={
            <WebGPUText
              font={INTER_BAKED}
              fontSize={1}
              outlineWidth={'5%'}
              outlineColor="#000000"
              outlineOpacity={1}
              onSync={label.onSync}
            >
              box
            </WebGPUText>
          }
        />
      </Billboard>
      <Box position={[0.5, 1, 0.5]}>
        <meshStandardMaterial color="red" />
      </Box>
      <group position={[-2.5, -3, -1]}>
        <Billboard {...props} position={[0, 1.05, 0]}>
          <PlatformSwitch
            legacy={
              <LegacyText
                fontSize={1}
                outlineWidth={'5%'}
                outlineColor="#000000"
                outlineOpacity={1}
                onSync={label.onSync}
              >
                cone
              </LegacyText>
            }
            webgpu={
              <WebGPUText
                font={INTER_BAKED}
                fontSize={1}
                outlineWidth={'5%'}
                outlineColor="#000000"
                outlineOpacity={1}
                onSync={label.onSync}
              >
                cone
              </WebGPUText>
            }
          />
        </Billboard>
        <Cone>
          <meshStandardMaterial color="green" />
        </Cone>
      </group>

      <Billboard {...props} position={[0, 0, -5]}>
        <Plane args={[2, 2]}>
          <meshStandardMaterial color="#000066" />
        </Plane>
      </Billboard>
    </>
  )
}

export const BillboardTextStory = {
  render: (args) => <BillboardScene2 {...args} />,
  beforeEach: () => label.reset(),
  play: () => label.ready(),
  name: 'Text',
  parameters: {
    docs: {
      source: {
        code: `
{/* Billboard text label above a mesh */}
<Billboard position={[0.5, 2.05, 0.5]}>
  <Text fontSize={1} outlineWidth={'5%'} outlineColor="#000000" outlineOpacity={1}>
    box
  </Text>
</Billboard>
<Box position={[0.5, 1, 0.5]}>
  <meshStandardMaterial color="red" />
</Box>

{/* Billboard inside a group - inherits group transforms */}
<group position={[-2.5, -3, -1]}>
  <Billboard position={[0, 1.05, 0]}>
    <Text fontSize={1} outlineWidth={'5%'} outlineColor="#000000" outlineOpacity={1}>
      cone
    </Text>
  </Billboard>
  <Cone>
    <meshStandardMaterial color="green" />
  </Cone>
</group>
        `.trim(),
      },
    },
  },
} satisfies Story
