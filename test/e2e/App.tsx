'use client'

import { Suspense, useEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { Sphere, Environment, CameraControls, Html } from '@react-three/drei' // eslint-disable-line import/no-unresolved

function App() {
  console.log('App')
  if (location.hash === '#html') return <HtmlScene />

  return (
    <Canvas camera={{ position: [1, 1, 1] }} style={{ width: 300, height: 150, background: 'white' }}>
      <Suspense fallback={null}>
        <Scene />
      </Suspense>
    </Canvas>
  )
}

function HtmlScene() {
  const [step, setStep] = useState(0)
  return (
    <>
      <button onClick={() => setStep(step + 1)}>Next</button>
      <Canvas
        onCreated={({ gl }) =>
          Object.assign(gl.domElement.style, { position: 'relative', zIndex: '3', pointerEvents: 'auto' })
        }
      >
        {step > 0 && step < 3 && (
          <Html occlude="blending" zIndexRange={[200, 0]}>
            First
          </Html>
        )}
        {step === 1 && (
          <Html occlude="blending" zIndexRange={[400, 0]}>
            Second
          </Html>
        )}
        {step === 2 && <Html>Regular</Html>}
      </Canvas>
    </>
  )
}

function Scene() {
  useEffect(() => {
    document.dispatchEvent(new Event('playright:r3f'))
  }, [])

  return (
    <>
      <Sphere>
        <meshStandardMaterial roughness={0} metalness={1} />
      </Sphere>
      <Environment preset="city" />
      <CameraControls />
    </>
  )
}

export default App
