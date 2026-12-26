import { Canvas } from '@react-three/fiber'
import { OrbitControls, RoundedBox, ContactShadows, Environment } from '@react-three/drei'

export default function App() {
  return (
    <Canvas camera={{ position: [0, 0, 6], fov: 45 }}>
      <ambientLight intensity={0.6} />
      <directionalLight position={[4, 6, 4]} intensity={1.2} />
      <RoundedBox args={[2, 2, 2]} radius={0.18} smoothness={8} bevelSegments={6} position={[-1.4, 0, 0]}>
        <meshStandardMaterial color="#e8b04b" roughness={0.35} />
      </RoundedBox>
      <RoundedBox args={[2, 1.2, 1.2]} radius={0.35} smoothness={8} bevelSegments={6} position={[1.6, -0.4, 0]} rotation={[0.4, 0.6, 0]}>
        <meshStandardMaterial color="#4b7fe8" roughness={0.25} />
      </RoundedBox>
      <ContactShadows position={[0, -1.6, 0]} opacity={0.45} scale={10} blur={2.4} />
      <Environment preset="city" />
      <OrbitControls makeDefault />
    </Canvas>
  )
}
