import { useState } from 'react'
import { Points, OrbitControls } from '@react-three/drei/core'
import { ExampleCard } from '../../../components/ExampleCard'
import { CanvasWithToggle } from '@ex/components/PlatformSwitch'

//* Points Demo ==============================

function Scene() {
  // Created once: a new array on every render would rebuild the buffers and reshuffle the points.
  const [pointsArray] = useState(() => {
    const array = new Float32Array(1000 * 3)
    for (let i = 0; i < array.length; i++) array[i] = (Math.random() - 0.5) * 5
    return array
  })

  return (
    <>
      <OrbitControls makeDefault />

      {/* Lighting */}
      <ambientLight intensity={0.5} />
      <directionalLight position={[10, 10, 5]} intensity={1} />

      {/* Point cloud */}
      <Points positions={pointsArray} stride={3}>
        <pointsMaterial size={0.05} color="hotpink" sizeAttenuation />
      </Points>

      <gridHelper args={[10, 10, '#444', '#333']} position={[0, -3, 0]} />
    </>
  )
}

export default function PointsDemo() {
  return (
    <div className="demo-container">
      <ExampleCard demoName="Points" />

      <div className="demo-canvas">
        <CanvasWithToggle camera={{ position: [0, 0, 5], fov: 50 }}>
          <Scene />
        </CanvasWithToggle>
      </div>
    </div>
  )
}
