import * as React from 'react'
import { useRef, useState } from 'react'
import * as THREE from 'three'
import { Vector3 } from 'three'
import { ThreeElements, useFrame } from '@react-three/fiber'
import { Meta, StoryObj } from '@storybook/react-vite'

import { Setup } from '@sb/Setup'
import { createRenderStateProbe } from '@sb/renderStateProbe'

import { RenderTexture, OrbitControls, PerspectiveCamera } from 'drei'

export default {
  title: 'Portals/RenderTexture',
  component: RenderTexture,
  decorators: [
    (Story, context) => (
      <Setup
        renderer={context.globals.renderer}
        cameraPosition={new Vector3(0, 0, 5)}
        controls={false}
        lights={false}
        frameloop={context.parameters.frameloop}
      >
        <Story />
      </Setup>
    ),
  ],
} satisfies Meta<typeof RenderTexture>

type Story = StoryObj<typeof RenderTexture>

//* Helper Components ==============================

// Dodecahedron with hover/click interaction ---------------------------------
function Dodecahedron(props: ThreeElements['group']) {
  const meshRef = useRef<THREE.Mesh>(null)
  const [hovered, hover] = useState(false)
  const [clicked, click] = useState(false)

  useFrame(() => {
    if (meshRef.current) {
      meshRef.current.rotation.x += 0.01
    }
  })

  return (
    <group {...props}>
      <mesh
        ref={meshRef}
        scale={clicked ? 1.5 : 1}
        onClick={() => click(!clicked)}
        onPointerOver={() => hover(true)}
        onPointerOut={() => hover(false)}
      >
        <dodecahedronGeometry args={[0.75]} />
        <meshStandardMaterial color={hovered ? 'hotpink' : '#5de4c7'} />
      </mesh>
    </group>
  )
}

// Cube with RenderTexture as its map ---------------------------------
function Cube() {
  return (
    <mesh>
      <boxGeometry />
      <meshStandardMaterial>
        <RenderTexture attach="map" anisotropy={16}>
          <PerspectiveCamera makeDefault manual aspect={1 / 1} position={[0, 0, 5]} />
          <color attach="background" args={['orange']} />
          <ambientLight intensity={0.5} />
          <directionalLight position={[10, 10, 5]} />

          <Dodecahedron />
        </RenderTexture>
      </meshStandardMaterial>
    </mesh>
  )
}

//* RenderTexture Scene ==============================

function RenderTextureScene() {
  return (
    <>
      <OrbitControls makeDefault />

      {/* Lighting */}
      <ambientLight intensity={0.5} />
      <directionalLight position={[10, 10, 5]} intensity={5} />

      <Cube />
      <Dodecahedron position={[0, 1, 0]} scale={0.2} />
      <gridHelper args={[10, 10, '#444', '#333']} position={[0, -2, 0]} />
    </>
  )
}

//* Stories ==============================

export const RenderTextureSt = {
  render: () => <RenderTextureScene />,
  name: 'Default',
} satisfies Story

//* Render state ==============================
// A capture keeps the caller's render target (#2876), and the texture on display is the one the
// capture wrote, also with `frames={1}` or `frameloop="demand"` (#2884).

type Captured = { mesh?: THREE.Mesh | null; ref?: THREE.Texture | null }

function capturedPlane(frames?: number) {
  const probe = createRenderStateProbe()
  const captured: Captured = {}
  return {
    render: () => (
      <mesh ref={(mesh) => void (captured.mesh = mesh)}>
        <planeGeometry args={[2, 2]} />
        <meshBasicMaterial>
          <RenderTexture ref={(texture) => void (captured.ref = texture)} attach="map" frames={frames}>
            <color attach="background" args={['red']} />
          </RenderTexture>
        </meshBasicMaterial>
        <probe.Probe />
      </mesh>
    ),
    // `frameCount` more frames after the first (none in demand mode: nothing asks for another)
    check: async (frameCount: number) => {
      await probe.frame(frameCount)
      const map = (captured.mesh?.material as THREE.MeshBasicMaterial | undefined)?.map
      if (!map || map !== captured.ref) throw new Error('The forwarded ref is not the texture the material samples')
      await probe.expectRed(map, 'RenderTexture')
    },
  }
}

const finite = capturedPlane(1)
export const RenderStateFrames = {
  name: 'Render state: frames={1}',
  render: finite.render,
  play: () => finite.check(3),
} satisfies Story

const demand = capturedPlane()
export const RenderStateDemand = {
  name: 'Render state: frameloop="demand"',
  parameters: { frameloop: 'demand' },
  render: demand.render,
  play: () => demand.check(0),
} satisfies Story
