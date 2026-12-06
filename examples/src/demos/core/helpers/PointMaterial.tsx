import { useState } from 'react'
import { Points, PointMaterial, OrbitControls } from '@react-three/drei/core'
import { CanvasWithToggle } from '@ex/components/PlatformSwitch'
import { ExampleCard } from '../../../components/ExampleCard'

//* PointMaterial Demo ==============================

function Scene() {
  // Created once: a new array on every render would rebuild the buffers and reshuffle the points.
  const [positions] = useState(() => {
    const array = new Float32Array(500 * 3)
    for (let i = 0; i < array.length; i++) array[i] = (Math.random() - 0.5) * 5
    return array
  })

  return (
    <>
      <OrbitControls makeDefault />

      {/* Lighting */}
      <ambientLight intensity={0.5} />
      <directionalLight position={[10, 10, 5]} intensity={1} />

      {/* Antialiased round points: on WebGPU <Points> draws instanced sprites for the mask to cut */}
      <Points positions={positions}>
        <PointMaterial size={0.1} color="hotpink" sizeAttenuation transparent depthWrite={false} />
      </Points>

      <gridHelper args={[10, 10, '#444', '#333']} position={[0, -3, 0]} />
    </>
  )
}

export default function PointMaterialDemo() {
  return (
    <div className="demo-container">
      <ExampleCard demoName="PointMaterial" />

      <div className="demo-canvas">
        <CanvasWithToggle camera={{ position: [0, 0, 5], fov: 50 }}>
          <Scene />
        </CanvasWithToggle>
      </div>
    </div>
  )
}
