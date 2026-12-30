import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { createAsphaltBumpTexture } from '../lib/pbrTextures'

/**
 * Procedural Gerstner-wave water plane + instanced highway light pylons
 * for the Landing/Login page atmospheric backdrop.
 */
function GerstnerOceanPlane() {
  const meshRef = useRef<THREE.Mesh>(null)
  const geo = useMemo(() => new THREE.PlaneGeometry(42, 26, 48, 32), [])
  const basePos = useMemo(() => new Float32Array(geo.attributes.position.array), [geo])

  useEffect(() => () => geo.dispose(), [geo])

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    const pos = geo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const x = basePos[i * 3]
      const y = basePos[i * 3 + 1]
      // Dual-component Gerstner wave displacement
      const w1 = Math.sin(x * 0.45 + t * 1.35) * 0.14
      const w2 = Math.cos(y * 0.55 - t * 1.1) * 0.10
      const dx = Math.cos(x * 0.45 + t * 1.35) * 0.08
      pos.setXYZ(i, x + dx, y, w1 + w2)
    }
    pos.needsUpdate = true
    geo.computeVertexNormals()
  })

  return (
    <mesh ref={meshRef} geometry={geo} rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.1, -6]}>
      <meshPhysicalMaterial
        color="#0b3b3c"
        emissive="#072226"
        metalness={0.65}
        roughness={0.22}
        clearcoat={0.85}
        clearcoatRoughness={0.12}
        wireframe={false}
      />
    </mesh>
  )
}

function InstancedHighwayPylons() {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const count = 28

  useFrame(({ clock }) => {
    const mesh = meshRef.current
    if (!mesh) return
    const t = clock.getElapsedTime()
    for (let i = 0; i < count; i++) {
      const lane = i % 2 === 0 ? -3.4 : 3.4
      const idx = Math.floor(i / 2)
      const z = ((idx * 2.6 + t * 1.6) % 36) - 24
      dummy.position.set(lane, -1.05, z)
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <cylinderGeometry args={[0.04, 0.06, 1.4, 10]} />
      <meshStandardMaterial color="#f59e0b" emissive="#d97706" emissiveIntensity={1.3} metalness={0.7} roughness={0.25} />
    </instancedMesh>
  )
}

function HighwayDeckLayer() {
  const bumpTex = useMemo(() => createAsphaltBumpTexture(), [])
  useEffect(() => () => bumpTex.dispose(), [bumpTex])
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.72, -6]}>
      <planeGeometry args={[6.4, 38]} />
      <meshStandardMaterial color="#111827" roughness={0.75} metalness={0.2} bumpMap={bumpTex} bumpScale={0.04} />
    </mesh>
  )
}

export default function HeroLanding3D() {
  return (
    <div className="absolute inset-0 pointer-events-none opacity-80">
      <Canvas dpr={[1, 1.5]} camera={{ position: [0, 1.4, 7.5], fov: 48 }}>
        <fog attach="fog" args={['#070b10', 8, 26]} />
        <ambientLight intensity={0.55} />
        <directionalLight position={[4, 8, 4]} intensity={1.3} color="#14b8a6" />
        <pointLight position={[-3, 2, 2]} intensity={1.8} color="#f59e0b" distance={14} />
        <GerstnerOceanPlane />
        <HighwayDeckLayer />
        <InstancedHighwayPylons />
      </Canvas>
    </div>
  )
}
