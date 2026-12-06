import * as React from 'react'
import * as THREE from 'three'
import { Meta, StoryObj } from '@storybook/react-vite'

import { Setup } from '@sb/Setup'
import { createRenderStateProbe } from '@sb/renderStateProbe'

import { RenderCubeTexture, type RenderCubeTextureApi } from 'drei'

export default {
  title: 'Portals/RenderCubeTexture',
  component: RenderCubeTexture,
  decorators: [
    (Story, context) => (
      <Setup
        renderer={context.globals.renderer}
        cameraPosition={new THREE.Vector3(0, 0, 4)}
        controls={false}
        lights={false}
        frameloop={context.parameters.frameloop}
      >
        <Story />
      </Setup>
    ),
  ],
} satisfies Meta<typeof RenderCubeTexture>

type Story = StoryObj<typeof RenderCubeTexture>

//* Render state ==============================
// A cube capture keeps the caller's render target, and the material shows the buffer the capture
// just wrote, also with `frames={1}` or `frameloop="demand"` (#2876, #2884). A red background in
// the captured scene makes every face red; the sphere reflects it.

function capturedSphere(frames?: number) {
  const probe = createRenderStateProbe()
  let mesh: THREE.Mesh | null = null
  let api: RenderCubeTextureApi | null = null
  return {
    render: () => (
      <mesh ref={(m) => void (mesh = m)}>
        <sphereGeometry args={[1, 32, 16]} />
        <meshBasicMaterial>
          <RenderCubeTexture ref={(a) => void (api = a)} attach="envMap" resolution={16} frames={frames}>
            <color attach="background" args={['red']} />
          </RenderCubeTexture>
        </meshBasicMaterial>
        <probe.Probe />
      </mesh>
    ),
    // `frameCount` more frames after the first (none in demand mode: nothing asks for another)
    check: async (frameCount: number) => {
      await probe.frame(frameCount)
      // Cube textures have no link back to their target; the API exposes the displayed one
      const fbo = api?.fbo
      if (!fbo || fbo.texture !== (mesh?.material as THREE.MeshBasicMaterial | undefined)?.envMap)
        throw new Error('The API fbo is not the one on display')
      await probe.expectRed(fbo, 'RenderCubeTexture')
    },
  }
}

const finite = capturedSphere(1)
export const RenderStateFrames = {
  name: 'Render state: frames={1}',
  render: finite.render,
  play: () => finite.check(3),
} satisfies Story

const demand = capturedSphere()
export const RenderStateDemand = {
  name: 'Render state: frameloop="demand"',
  parameters: { frameloop: 'demand' },
  render: demand.render,
  play: () => demand.check(0),
} satisfies Story
