import * as React from 'react'
import * as THREE from 'three'
import { extend, useThree, useFrame, ThreeElements } from '@react-three/fiber'
import { Meta, StoryObj } from '@storybook/react-vite'

import { MeshBasicNodeMaterial } from 'three/webgpu'
import { abs, mix, positionGeometry, sin, uniform, vec3, vec4 } from 'three/tsl'

import { Setup } from '@sb/Setup'
import { PlatformSwitch } from '@sb/components/PlatformSwitch'

import { ScreenQuad } from 'drei'
import { shaderMaterial } from '../../../legacy/Materials/shaderMaterial/shaderMaterial'

export default {
  title: 'Shapes/ScreenQuad',
  component: ScreenQuad,
  decorators: [
    (Story, context) => (
      <Setup renderer={context.globals.renderer}>
        <Story />
      </Setup>
    ),
  ],
} satisfies Meta<typeof ScreenQuad>

type Story = StoryObj<typeof ScreenQuad>

const ColorShiftMaterial = shaderMaterial(
  { time: 0, resolution: new THREE.Vector2() },
  `
  void main() {
    gl_Position = vec4(position, 1.0);
  }
  `,
  `
  uniform float time;
  uniform vec2 resolution;
  vec3 colorA = vec3(0.149,0.141,0.912);
  vec3 colorB = vec3(1.000,0.833,0.224);
  void main() {
    vec3 color = vec3(0.0);
    float pct = abs(sin(time));
    color = mix(colorA, colorB, pct);
    gl_FragColor = vec4(color,1.0);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
  `
)

extend({ ColorShiftMaterial })

declare module '@react-three/fiber' {
  interface ThreeElements {
    colorShiftMaterial: ThreeElements['shaderMaterial'] & {
      time: number
      resolution: number[]
    }
  }
}

// ScreenQuad is renderer-agnostic; a full-screen shader is not. WebGLRenderer gets the GLSL
// material above, WebGPURenderer the same shader in TSL.
function GLSLColorShift() {
  const size = useThree((state) => state.size)
  const ref = React.useRef<ThreeElements['colorShiftMaterial']>(null!)

  useFrame((state) => {
    if (ref.current.uniforms) {
      ref.current.uniforms.time.value = state.elapsed
    }
  })

  // @ts-expect-error - custom extended material
  return <colorShiftMaterial ref={ref} time={0} resolution={[size.width, size.height]} />
}

function TSLColorShift() {
  const [{ material, time }] = React.useState(() => {
    const time = uniform(0)
    const material = new MeshBasicNodeMaterial()
    // The triangle's positions are already in clip space
    material.vertexNode = vec4(positionGeometry.xy, 0, 1)
    material.colorNode = mix(vec3(0.149, 0.141, 0.912), vec3(1.0, 0.833, 0.224), abs(sin(time)))
    return { material, time }
  })
  React.useEffect(() => () => material.dispose(), [material])

  useFrame((state) => {
    time.value = state.elapsed
  })

  return <primitive object={material} attach="material" />
}

function ScreenQuadScene(props: React.ComponentProps<typeof ScreenQuad>) {
  return (
    <ScreenQuad {...props}>
      <PlatformSwitch legacy={<GLSLColorShift />} webgpu={<TSLColorShift />} />
    </ScreenQuad>
  )
}

export const ScreenQuadSt = {
  render: (args) => <ScreenQuadScene {...args} />,
  name: 'Default',
} satisfies Story
