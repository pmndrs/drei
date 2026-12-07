import * as React from 'react'
import { Canvas } from '@react-three/fiber'
import { Meta, StoryObj } from '@storybook/react-vite'

import { OrbitControls, Box, useContextBridge } from 'drei'
import { PlatformSwitch } from '@sb/components/PlatformSwitch'
import { createTextProbe } from '@sb/textProbe'
import { Text as LegacyText } from '../../../legacy/UI/Text/Text'
import { Text as WebGPUText } from '../../../webgpu/UI/Text/Text'

function ContextBridge({
  contexts,
  children,
}: { contexts: Parameters<typeof useContextBridge> } & { children?: React.ReactNode }) {
  useContextBridge(...contexts)

  return <>{children}</>
}

export default {
  title: 'Helpers/useContextBridge',
  component: ContextBridge,
} satisfies Meta<typeof ContextBridge>

type Story = StoryObj<typeof ContextBridge>

type ThemeContext = { colors: { red: string; green: string; blue: string } }
type GreetingContext = {
  name: string
  setName: React.Dispatch<React.SetStateAction<string>>
}

const ThemeContext = React.createContext<ThemeContext>(null!)
const GreetingContext = React.createContext<GreetingContext>(null!)

// Baked ahead of time (.storybook/public/fonts), so the label is there on the first frames
const INTER_BAKED = '/fonts/inter-latin.font.glb'
// Keeps the story's test alive until the label is laid out and drawn
const label = createTextProbe()

function Scene() {
  // we can now use the context within the canvas via the regular hook
  const theme = React.useContext(ThemeContext)
  const greeting = React.useContext(GreetingContext)
  return (
    <>
      <Box
        position-x={-4}
        args={[3, 2]}
        material-color={theme.colors.red}
        onClick={() => greeting.setName(theme.colors.red)}
      />
      <Box
        position-x={0}
        args={[3, 2]}
        material-color={theme.colors.green}
        onClick={() => greeting.setName(theme.colors.green)}
      />
      <Box
        position-x={4}
        args={[3, 2]}
        material-color={theme.colors.blue}
        onClick={() => greeting.setName(theme.colors.blue)}
      />

      <React.Suspense fallback={null}>
        <PlatformSwitch
          legacy={
            <LegacyText fontSize={0.3} position-z={2} onSync={label.onSync}>
              {greeting.name ? `Hello ${greeting.name}!` : 'Click a color'}
            </LegacyText>
          }
          webgpu={
            <WebGPUText font={INTER_BAKED} fontSize={0.3} position-z={2} onSync={label.onSync}>
              {greeting.name ? `Hello ${greeting.name}!` : 'Click a color'}
            </WebGPUText>
          }
        />
      </React.Suspense>
    </>
  )
}

function SceneWrapper() {
  return (
    <Canvas>
      {/* create the bridge inside the Canvas and forward the context */}
      <ContextBridge contexts={[ThemeContext, GreetingContext]}>
        <Scene />
        <OrbitControls enablePan={false} zoomSpeed={0.5} />
      </ContextBridge>
    </Canvas>
  )
}

function UseContextBridgeStory() {
  const [name, setName] = React.useState('')
  return (
    // Provide several contexts from above the Canvas
    // This mimics the standard behavior of composing them
    // in the `App.tsx` or `index.tsx` files
    <ThemeContext.Provider value={{ colors: { red: '#ff0000', green: '#00ff00', blue: '#0000ff' } }}>
      <GreetingContext.Provider value={{ name, setName }}>
        <SceneWrapper />
      </GreetingContext.Provider>
    </ThemeContext.Provider>
  )
}

export const UseContextBridgeSt = {
  render: () => <UseContextBridgeStory />,
  beforeEach: () => label.reset(),
  play: () => label.ready(),
  name: 'Default',
} satisfies Story
