import React, { ComponentProps } from 'react'
import { BufferGeometry, CatmullRomCurve3, Line, LineBasicMaterial, Vector3 } from 'three'
import { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js'
import { TextGeometry, TextGeometryParameters } from 'three/examples/jsm/geometries/TextGeometry.js'
import { extend, useFrame, useLoader } from '@react-three/fiber'
import { Meta, StoryObj } from '@storybook/react-vite'
import { ThreeElements } from '@react-three/fiber'

import { Setup } from '@sb/Setup'
import { CurveModifier, CurveModifierRef } from 'drei'

extend({ StdText: TextGeometry })

type TextGeometryImpl = ThreeElements['extrudeGeometry'] & {
  args: [string, TextGeometryParameters]
}

declare module '@react-three/fiber' {
  interface ThreeElements {
    stdText: TextGeometryImpl
  }
}

const cameraPosition = new Vector3(0, 10, 20)

export default {
  title: 'Modifiers/CurveModifier',
  component: CurveModifier,
  decorators: [
    (Story, context) => (
      <Setup renderer={context.globals.renderer} cameraPosition={cameraPosition}>
        <Story />
      </Setup>
    ),
  ],
} satisfies Meta<typeof CurveModifier>

type Story = StoryObj<typeof CurveModifier>

function CurvedText(props: ComponentProps<typeof CurveModifier>) {
  const curveRef = React.useRef<CurveModifierRef>(null!)
  const geomRef = React.useRef<TextGeometry>(null!)
  const font = useLoader(FontLoader, '/fonts/helvetiker_regular.typeface.json')

  const handlePos = React.useMemo(
    () =>
      [
        { x: 10, y: 0, z: -10 },
        { x: 10, y: 0, z: 10 },
        { x: -10, y: 0, z: 10 },
        { x: -10, y: 0, z: -10 },
      ].map((hand) => new Vector3(...Object.values(hand))),
    []
  )

  const curve = React.useMemo(() => new CatmullRomCurve3(handlePos, true, 'centripetal'), [handlePos])

  // A closed curve's points end where they start, so a plain Line draws the loop. WebGPURenderer
  // does not support LineLoop.
  const line = React.useMemo(
    () => new Line(new BufferGeometry().setFromPoints(curve.getPoints(50)), new LineBasicMaterial({ color: 0x00ff00 })),
    [curve]
  )

  useFrame(() => {
    if (curveRef.current) {
      curveRef.current?.moveAlongCurve(0.001)
    }
  })

  React.useEffect(() => {
    geomRef.current.rotateX(Math.PI)
  }, [])

  return (
    <>
      <CurveModifier ref={curveRef} curve={curve} {...props}>
        <mesh>
          <stdText
            attach="geometry"
            args={[
              // @ts-ignore
              'hello @react-three/drei',
              {
                font,
                size: 2,
                depth: 0.05,
                curveSegments: 12,
                bevelEnabled: true,
                bevelThickness: 0.02,
                bevelSize: 0.01,
                bevelOffset: 0,
                bevelSegments: 5,
              },
            ]}
            ref={geomRef}
          />
          <meshNormalMaterial attach="material" />
        </mesh>
      </CurveModifier>
      <primitive object={line} />
    </>
  )
}

function CurveModifierScene(props: ComponentProps<typeof CurveModifier>) {
  return (
    <React.Suspense fallback={null}>
      <CurvedText {...props} />
    </React.Suspense>
  )
}

export const CurveModifierSt = {
  render: (args) => <CurveModifierScene {...args} />,
  name: 'Default',
} satisfies Story
