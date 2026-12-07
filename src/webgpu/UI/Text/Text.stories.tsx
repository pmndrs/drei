import * as React from 'react'
import { Vector3 } from 'three/webgpu'
import { Meta, StoryObj } from '@storybook/react-vite'

import { Setup } from '@sb/Setup'
import { createTextProbe } from '@sb/textProbe'

import { Text } from './Text'

// The stories shared with the troika Text are in src/legacy/UI/Text/Text.stories.tsx. These
// cover what the props do on WebGPU, one prop family at a time.

// Keeps a story's test alive until its text is laid out and drawn
const probe = createTextProbe()

// Baked ahead of time (.storybook/public/fonts), so the text is there on the first frames
const INTER_BAKED = '/fonts/inter-latin.font.glb'

const PANGRAM = 'The quick brown fox jumps over the lazy dog, then naps in the sun.'

export default {
  title: 'UI/Text (WebGPU)',
  component: Text,
  tags: ['webgpuOnly'],
  args: { font: INTER_BAKED },
  beforeEach: () => probe.reset(),
  play: () => probe.ready(),
  decorators: [
    (Story, context) => (
      <Setup
        renderer={context.globals.renderer}
        limitedTo="webgpu"
        controls={false}
        lights={false}
        cameraPosition={new Vector3(0, 0, 10)}
      >
        <Story />
      </Setup>
    ),
  ],
} satisfies Meta<typeof Text>

type Story = StoryObj<typeof Text>

/** A cross at the origin a text is anchored to. */
function Origin() {
  return (
    <group>
      <mesh>
        <planeGeometry args={[0.5, 0.02]} />
        <meshBasicMaterial color="#3793fe" />
      </mesh>
      <mesh>
        <planeGeometry args={[0.02, 0.5]} />
        <meshBasicMaterial color="#3793fe" />
      </mesh>
    </group>
  )
}

//

const ANCHORS_X = ['left', 'center', 'right'] as const
const ANCHORS_Y = ['top', 'top-baseline', 'middle', 'bottom-baseline', 'bottom'] as const

export const Anchors = {
  args: { fontSize: 0.35, color: '#ffffff' },
  render: (args) => (
    <>
      {ANCHORS_Y.map((anchorY, row) =>
        ANCHORS_X.map((anchorX, column) => (
          <group key={`${anchorX} ${anchorY}`} position={[(column - 1) * 4.5, (2 - row) * 1.4, 0]}>
            <Origin />
            <Text {...args} anchorX={anchorX} anchorY={anchorY} onSync={probe.onSync}>
              {anchorY}
            </Text>
          </group>
        ))
      )}
    </>
  ),
  name: 'anchorX and anchorY',
} satisfies Story

//

const ALIGNMENTS = ['left', 'center', 'right', 'justify'] as const

export const Paragraphs = {
  args: { fontSize: 0.3, maxWidth: 3, lineHeight: 1.3, letterSpacing: 0, color: '#ffffff' },
  argTypes: {
    maxWidth: { control: { type: 'range', min: 1, max: 4, step: 0.1 } },
    lineHeight: { control: { type: 'range', min: 0.8, max: 3, step: 0.1 } },
    letterSpacing: { control: { type: 'range', min: -0.1, max: 0.5, step: 0.01 } },
  },
  render: (args) => (
    <>
      {ALIGNMENTS.map((textAlign, index) => (
        <Text
          key={textAlign}
          {...args}
          textAlign={textAlign}
          anchorX="left"
          anchorY="top"
          position={[-7 + index * 3.6, 2, 0]}
          onSync={probe.onSync}
        >
          {`${textAlign}: ${PANGRAM}`}
        </Text>
      ))}
    </>
  ),
  name: 'maxWidth, textAlign, lineHeight, letterSpacing',
} satisfies Story

//

export const OutlineAndShadow = {
  args: { fontSize: 1.2, color: '#ffd600' },
  render: (args) => (
    <>
      <Text {...args} position={[0, 2.4, 0]} outlineWidth="5%" outlineColor="#3793fe" onSync={probe.onSync}>
        outlineWidth
      </Text>
      <Text {...args} position={[0, 0.8, 0]} fillOpacity={0} outlineWidth="4%" outlineColor="#ffffff">
        fillOpacity 0
      </Text>
      <Text {...args} position={[0, -0.8, 0]} outlineOffsetX="6%" outlineOffsetY="6%" outlineColor="#3793fe">
        outlineOffset
      </Text>
      <Text {...args} position={[0, -2.4, 0]} outlineWidth="4%" outlineColor="#000000" outlineOpacity={0.4}>
        outlineOpacity
      </Text>
    </>
  ),
  name: 'Outline, shadow and opacity',
} satisfies Story

//

function HoverText(props: React.ComponentProps<typeof Text>) {
  const [hovered, setHovered] = React.useState(false)
  const [clicks, setClicks] = React.useState(0)
  return (
    <Text
      {...props}
      color={hovered ? '#ffd600' : '#ffffff'}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
      onClick={() => setClicks((count) => count + 1)}
      onSync={probe.onSync}
    >
      {`hover and click me: ${clicks}`}
    </Text>
  )
}

export const PointerEvents = {
  args: { fontSize: 1 },
  render: (args) => <HoverText {...args} />,
  name: 'Pointer events',
} satisfies Story

//

// No font: Roboto, fetched from Google's font CDN and baked to an MSDF atlas in a worker.
// The other stories skip that wait with a font baked ahead of time.
export const DefaultFont = {
  args: { font: undefined, fontSize: 1, maxWidth: 12, color: '#ffffff' },
  render: (args) => (
    <Text {...args} onSync={probe.onSync}>
      {PANGRAM}
    </Text>
  ),
  play: () => probe.ready(60000),
  name: 'Default font, baked in the browser',
} satisfies Story
