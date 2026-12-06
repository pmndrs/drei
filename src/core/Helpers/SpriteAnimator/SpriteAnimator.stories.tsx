import * as React from 'react'
import { Vector3 } from 'three'
import { Meta, StoryObj } from '@storybook/react-vite'
import { Setup } from '@sb/Setup'
import { SpriteAnimator, useSpriteLoader } from 'drei'

const SPRITE_IMAGE = 'story.png'
const SPRITE_DATA = 'story.json'
const CYCLOPS_IMAGE = 'cyclops.png'
const CYCLOPS_JSON = 'cyclops.json'

const meta: Meta<typeof SpriteAnimator> = {
  title: 'Helpers/SpriteAnimator',
  component: SpriteAnimator,
  decorators: [
    (Story, context) => (
      <Setup renderer={context.globals.renderer} cameraPosition={new Vector3(0, 0, 5)}>
        <Story />
      </Setup>
    ),
  ],
  args: {
    autoPlay: true,
    loop: true,
    flipX: false,
    startFrame: 0,
    asSprite: false,
    alphaTest: 0.01,
  },
}

export default meta

type Story = StoryObj<typeof SpriteAnimator>

//

function SpriteAnimatorScene1(props: React.ComponentProps<typeof SpriteAnimator>) {
  const { spriteObj } = useSpriteLoader(SPRITE_IMAGE, SPRITE_DATA, [props.frameName!], null)

  return <SpriteAnimator {...props} spriteDataset={spriteObj} />
}
export const SpriteAnimatorSt1: Story = {
  args: {
    frameName: 'Fly',
    fps: 18,
    scale: 1.5,
  },
  render: (args) => <SpriteAnimatorScene1 {...args} />,
  name: 'Animated',
}

//

function SpriteAnimatorScene2(props: React.ComponentProps<typeof SpriteAnimator>) {
  const { spriteObj } = useSpriteLoader(SPRITE_IMAGE, SPRITE_DATA, [props.frameName!], null)

  return <SpriteAnimator {...props} spriteDataset={spriteObj} />
}
export const SpriteAnimatorSt2: Story = {
  args: {
    frameName: 'sword',
    fps: 0,
  },
  render: (args) => <SpriteAnimatorScene2 {...args} />,
  name: 'Static',
}

//

function SpriteAnimatorScene3(props: React.ComponentProps<typeof SpriteAnimator>) {
  const { spriteObj } = useSpriteLoader(SPRITE_IMAGE, SPRITE_DATA, ['Fly', 'heart', 'sword', 'skull'], null)

  return (
    <>
      <SpriteAnimator {...props} position={[-2, 0, 0.01]} spriteDataset={spriteObj} frameName={'Fly'} fps={18} />
      <SpriteAnimator {...props} position={[-3, 0, 0.01]} spriteDataset={spriteObj} frameName={'sword'} fps={0} />
      <SpriteAnimator {...props} position={[-1, 0, 0.01]} spriteDataset={spriteObj} frameName={'heart'} fps={0} />
      <SpriteAnimator {...props} position={[0, 0, 0.01]} spriteDataset={spriteObj} frameName={'skull'} fps={0} />
    </>
  )
}

export const SpriteAnimatorSt3: Story = {
  args: {},
  render: (args) => <SpriteAnimatorScene3 {...args} />,
  name: 'Multiple',
}

function SpriteAnimatorScene4(props: React.ComponentProps<typeof SpriteAnimator>) {
  const commonProps = {
    textureImageURL: CYCLOPS_IMAGE,
    textureDataURL: CYCLOPS_JSON,
    animationNames: ['idle', 'attacking', 'hurt'],
  }

  return (
    <>
      <SpriteAnimator {...props} position={[-2, 0, 0.01]} {...commonProps} fps={18} scale={2.5} frameName={'idle'} />
    </>
  )
}

export const SpriteAnimatorSt4: Story = {
  args: {},
  render: (args) => <SpriteAnimatorScene4 {...args} />,
  name: 'Image & JSON',
}

//

/** A plain 4 x 2 sprite sheet with no JSON: a numbered disc per frame. */
function makeNumberedSheet() {
  const frame = 128
  const canvas = document.createElement('canvas')
  canvas.width = frame * 4
  canvas.height = frame * 2
  const ctx = canvas.getContext('2d')!
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `bold ${frame / 2}px sans-serif`
  for (let i = 0; i < 8; i++) {
    const x = (i % 4) * frame + frame / 2
    const y = Math.floor(i / 4) * frame + frame / 2
    ctx.fillStyle = `hsl(${i * 45}, 80%, 55%)`
    ctx.beginPath()
    ctx.arc(x, y, frame * 0.45, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'white'
    ctx.fillText(String(i + 1), x, y)
  }
  return canvas.toDataURL('image/png')
}

function SpriteAnimatorScene5(props: React.ComponentProps<typeof SpriteAnimator>) {
  const sheet = React.useMemo(makeNumberedSheet, [])
  return <SpriteAnimator {...props} textureImageURL={sheet} numberOfFrames={8} />
}

export const SpriteAnimatorSt5: Story = {
  args: {
    fps: 4,
    scale: 2,
  },
  render: (args) => <SpriteAnimatorScene5 {...args} />,
  name: 'Image only',
}
