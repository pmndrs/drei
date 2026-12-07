import * as React from 'react'
import { DoubleSide, Vector3 } from 'three'
import { DoubleSide as NodeDoubleSide } from 'three/webgpu'
import { Meta, StoryObj } from '@storybook/react-vite'
import { defineTextMaterial } from '@pmndrs/glyph/three'

import { Setup } from '@sb/Setup'
import { useTurntable } from '@sb/useTurntable'
import { PlatformSwitch } from '@sb/components/PlatformSwitch'
import { createTextProbe } from '@sb/textProbe'

import { Text as LegacyText } from './Text'
import { Text as WebGPUText } from '../../../webgpu/UI/Text/Text'

// The same stories on both renderers: troika's Text on the WebGL Canvas, glyph's on the WebGPU
// one. Each is imported from its own tree, so the story does not depend on which alias set the
// Storybook build uses. Where glyph cannot do what troika does, `webgpu` says what it draws instead.

type LegacyProps = React.ComponentProps<typeof LegacyText>
type WebGPUProps = React.ComponentProps<typeof WebGPUText>
type StoryProps = Partial<LegacyProps> & {
  /** Props for the WebGPU Text where they differ from the troika ones. */
  webgpu?: Partial<WebGPUProps>
}

// Keeps a story's test alive until its text is laid out and drawn
const probe = createTextProbe()

export default {
  title: 'UI/Text',
  component: LegacyText as React.ComponentType<StoryProps>,
  beforeEach: () => probe.reset(),
  play: () => probe.ready(),
  decorators: [
    (Story, context) => (
      <Setup renderer={context.globals.renderer} controls={false} cameraPosition={new Vector3(0, 0, 200)}>
        <Story />
      </Setup>
    ),
  ],
} satisfies Meta<React.ComponentType<StoryProps>>

type Story = StoryObj<StoryProps>

const LOREM_TEXT =
  'LOREM IPSUM DOLOR SIT AMET, CONSECTETUR ADIPISCING ELIT, SED DO EIUSMOD TEMPOR INCIDIDUNT UT LABORE ET DOLORE MAGNA ALIQUA. UT ENIM AD MINIM VENIAM, QUIS NOSTRUD EXERCITATION ULLAMCO LABORIS NISI UT ALIQUIP EX EA COMMODO CONSEQUAT. DUIS AUTE IRURE DOLOR IN REPREHENDERIT IN VOLUPTATE VELIT ESSE CILLUM DOLORE EU FUGIAT NULLA PARIATUR. EXCEPTEUR SINT OCCAECAT CUPIDATAT NON PROIDENT, SUNT IN CULPA QUI OFFICIA DESERUNT MOLLIT ANIM ID EST LABORUM.'

const RTL_TEXT =
  'إن عدة الشهور عند الله اثنا عشر شهرا في كتاب الله يوم خلق السماوات والارض SOME LATIN TEXT HERE منها أربعة حرم ذلك الدين القيم فلا تظلموا فيهن أنفسكم وقاتلوا المشركين كافة كما يقاتلونكم كافة واعلموا أن الله مع المتقين'

const RALEWAY = 'https://fonts.gstatic.com/s/raleway/v14/1Ptrg8zYS_SKggPNwK4vaqI.woff'
const SCHEHERAZADE = 'https://fonts.gstatic.com/s/scheherazade/v20/YA9Ur0yF4ETZN60keViq1kQgtA.woff'

// troika loads .woff files and builds its distance fields as it goes. glyph takes .ttf and .otf,
// which it bakes in a worker, or fonts baked ahead of time, which is what the stories use
// (.storybook/public/fonts): they are there on the first frames.
const INTER_BAKED = '/fonts/inter-latin.font.glb'
const SCHEHERAZADE_BAKED = '/fonts/scheherazade-rtl-story.font.glb'

// The props both implementations take with the same meaning
const shared = {
  color: '#EC2D2D',
  fontSize: 12,
  maxWidth: 200,
  lineHeight: 1,
  letterSpacing: 0.02,
  textAlign: 'left',
  font: RALEWAY,
  anchorX: 'center',
  anchorY: 'middle',
} as const

//

function TextScene({ text = LOREM_TEXT, webgpu, ...props }: StoryProps & { text?: string }) {
  // One ref for either implementation: troika's Mesh or glyph's Text object
  const ref = useTurntable<any>()

  return (
    <PlatformSwitch
      legacy={
        <LegacyText ref={ref} {...props} onSync={probe.onSync}>
          {text}
        </LegacyText>
      }
      webgpu={
        <WebGPUText ref={ref} {...(props as WebGPUProps)} font={INTER_BAKED} {...webgpu} onSync={probe.onSync}>
          {text}
        </WebGPUText>
      }
    />
  )
}

export const TextSt = {
  args: { ...shared },
  render: (args) => <TextScene {...args} />,
  name: 'Default',
} satisfies Story

//

// glyph's outline stops where its MSDF atlas runs out of distances: 5% of the font size
export const TextOutlineSt = {
  args: {
    ...shared,
    outlineWidth: 2,
    outlineColor: '#ffffff',
    webgpu: { outlineWidth: '5%' },
  },
  render: (args) => <TextScene {...args} />,
  name: 'Outline',
} satisfies Story

//

// troika strokes the inside of the glyphs. glyph has no stroke: the nearest it draws is an
// outline around glyphs whose fill is transparent.
export const TextStrokeSt = {
  args: {
    ...shared,
    color: undefined,
    fillOpacity: 0,
    strokeWidth: '2.5%',
    strokeColor: '#ffffff',
    webgpu: { strokeWidth: undefined, strokeColor: undefined, outlineWidth: '2.5%', outlineColor: '#ffffff' } as object,
  },
  render: (args) => <TextScene {...args} />,
  name: 'Transparent with stroke',
} satisfies Story

//

// troika blurs the offset outline into a soft shadow. glyph's shadow has a hard edge.
export const TextShadowSt = {
  args: {
    ...shared,
    outlineOffsetX: '10%',
    outlineOffsetY: '10%',
    outlineBlur: '30%',
    outlineOpacity: 0.3,
    outlineColor: '#EC2D2D',
    webgpu: { outlineBlur: undefined } as object,
  },
  render: (args) => <TextScene {...args} />,
  name: 'Text Shadow',
} satisfies Story

//

export const TextRtl = {
  args: {
    ...shared,
    textAlign: 'right',
    direction: 'auto',
    font: SCHEHERAZADE,
    webgpu: { font: SCHEHERAZADE_BAKED },
  },
  render: (args) => <TextScene {...args} text={RTL_TEXT} />,
  name: 'Text Rtl',
} satisfies Story

//

// troika derives its material from any three material given as a child. glyph takes a factory
// that starts from its own node material.
function CustomMaterialTextScene({ color, opacity }: { color: string; opacity: number }) {
  // One ref for either implementation: troika's Mesh or glyph's Text object
  const ref = useTurntable<any>()
  const { color: _, ...textProps } = shared

  const material = React.useMemo(
    () =>
      defineTextMaterial((context) => {
        const material = context.createDefaultMaterial()
        material.side = NodeDoubleSide
        return material
      }),
    []
  )

  return (
    <PlatformSwitch
      legacy={
        <LegacyText ref={ref} {...textProps} onSync={probe.onSync}>
          <meshBasicMaterial side={DoubleSide} color={color} transparent opacity={opacity} />
          {LOREM_TEXT}
        </LegacyText>
      }
      webgpu={
        <WebGPUText
          ref={ref}
          {...textProps}
          font={INTER_BAKED}
          color={color}
          fillOpacity={opacity}
          material={material}
          onSync={probe.onSync}
        >
          {LOREM_TEXT}
        </WebGPUText>
      }
    />
  )
}

export const CustomMaterialTextSt = {
  args: {
    color: '#EC2D2D',
    opacity: 1,
  },
  argTypes: {
    color: { control: 'color' },
    opacity: { control: { type: 'range', min: 0, max: 1, step: 0.1 } },
  },
  render: (args) => <CustomMaterialTextScene {...args} />,
  name: 'Custom Material',
} satisfies StoryObj<React.ComponentProps<typeof CustomMaterialTextScene>>
