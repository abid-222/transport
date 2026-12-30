import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, ThreeEvent, useFrame, useThree } from '@react-three/fiber'
import { Environment, Html, OrbitControls, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { createAsphaltBumpTexture, createFabricRoughnessTexture } from '../lib/pbrTextures'
import type { SeatNode } from './SeatMap2D'

interface BusSeatScene3DProps {
  seats: SeatNode[]
  selectedIds: string[]
  farePoisha: number
  segmentLabel: string
  busClass?: string
  busTypeName?: string
  onToggleSeat: (seat: SeatNode) => void
  onFallbackTo2D: (reason: string) => void
}

const STATE_HEX: Record<string, string> = {
  AVAILABLE: '#16a34a',
  SELECTED: '#0d9488',
  HELD: '#f59e0b',
  SOLD: '#94a3b8',
  BLOCKED: '#dc2626',
  PARTIAL: '#7c3aed',
}

interface LiveryTheme {
  body: string
  accent: string
  stripe: string
  carpet: string
  badge: string
  twinRearAxle: boolean
  isSleeper: boolean
}

function getLivery(busClass = 'AC'): LiveryTheme {
  if (busClass === 'SLEEPER') {
    return {
      body: '#ea580c',
      accent: '#facc15',
      stripe: '#f97316',
      carpet: '#9a3412',
      badge: 'Sleeper Double-Deck',
      twinRearAxle: true,
      isSleeper: true,
    }
  }
  if (busClass === 'NON_AC') {
    return {
      body: '#f1f5f9',
      accent: '#1d4ed8',
      stripe: '#dc2626',
      carpet: '#334155',
      badge: 'Hino Non-AC Coach',
      twinRearAxle: false,
      isSleeper: false,
    }
  }
  return {
    body: '#ffffff',
    accent: '#0f766e',
    stripe: '#16a34a',
    carpet: '#0f766e',
    badge: 'AC Luxury Coach',
    twinRearAxle: true,
    isSleeper: false,
  }
}

function FpsGuard({ onLowFps }: { onLowFps: () => void }) {
  const frames = useRef(0)
  const lowSeconds = useRef(0)
  const lastCheck = useRef(performance.now())

  useFrame(() => {
    frames.current += 1
    const now = performance.now()
    const elapsed = (now - lastCheck.current) / 1000
    if (elapsed >= 1.0) {
      const fps = frames.current / elapsed
      frames.current = 0
      lastCheck.current = now
      if (fps < 24) {
        lowSeconds.current += 1
        if (lowSeconds.current >= 3) onLowFps()
      } else {
        lowSeconds.current = 0
      }
    }
  })
  return null
}

function CameraCutawayIntro({ lengthZ }: { lengthZ: number }) {
  const { camera } = useThree()
  const progress = useRef(0)
  const startPos = useMemo(() => new THREE.Vector3(-6.8, 3.2, -lengthZ * 0.54), [lengthZ])
  const endPos = useMemo(() => new THREE.Vector3(-5.2, 2.5, -lengthZ * 0.34), [lengthZ])

  useFrame((_, delta) => {
    if (progress.current < 1) {
      progress.current = Math.min(1, progress.current + delta * 0.9)
      const eased = 1 - Math.pow(1 - progress.current, 3)
      camera.position.lerpVectors(startPos, endPos, eased)
      camera.lookAt(0, 1.05, 0.1)
    }
  })
  return null
}

function InstancedCoachSeats({
  seats,
  selectedIds,
  isSleeper,
  onToggleSeat,
  onHover,
}: {
  seats: SeatNode[]
  selectedIds: string[]
  isSleeper: boolean
  onToggleSeat: (seat: SeatNode) => void
  onHover: (seat: SeatNode | null) => void
}) {
  const cushionRef = useRef<THREE.InstancedMesh>(null)
  const backRef = useRef<THREE.InstancedMesh>(null)
  const headrestRef = useRef<THREE.InstancedMesh>(null)
  const armrestRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  const cushionGeo = useMemo(() => new RoundedBoxGeometry(0.50, 0.14, 0.48, 3, 0.045), [])
  const backGeo = useMemo(() => new RoundedBoxGeometry(0.46, 0.58, 0.12, 3, 0.045), [])
  const headrestGeo = useMemo(() => new RoundedBoxGeometry(0.36, 0.18, 0.10, 3, 0.04), [])
  const armrestGeo = useMemo(() => new RoundedBoxGeometry(0.54, 0.05, 0.34, 2, 0.015), [])
  const fabricTex = useMemo(() => createFabricRoughnessTexture(), [])

  useEffect(() => {
    return () => {
      cushionGeo.dispose()
      backGeo.dispose()
      headrestGeo.dispose()
      armrestGeo.dispose()
      fabricTex.dispose()
    }
  }, [cushionGeo, backGeo, headrestGeo, armrestGeo, fabricTex])

  const maxCol = useMemo(() => Math.max(3, ...seats.map((s) => s.col_no)), [seats])
  const maxRow = useMemo(() => Math.max(1, ...seats.map((s) => s.row_no)), [seats])

  const positions = useMemo(() => {
    const aisleAfter = maxCol === 4 ? 2 : 1
    return seats.map((s) => {
      const sideOffset = s.col_no <= aisleAfter ? -0.34 : 0.34
      const centerCol = (maxCol + 1) / 2
      const x = (s.col_no - centerCol) * 0.66 + sideOffset
      const y = s.deck === 'UPPER' ? 1.88 : 0.58
      const z = (s.row_no - (maxRow + 1) / 2) * (isSleeper ? 1.06 : 0.88)
      return new THREE.Vector3(x, y, z)
    })
  }, [seats, maxCol, maxRow, isSleeper])

  useEffect(() => {
    const cMesh = cushionRef.current
    const bMesh = backRef.current
    const hMesh = headrestRef.current
    const aMesh = armrestRef.current
    if (!cMesh || !bMesh || !hMesh || !aMesh) return
    const color = new THREE.Color()
    const pillowWhite = new THREE.Color('#f8fafc')

    seats.forEach((s, idx) => {
      const p = positions[idx]
      const eff = selectedIds.includes(s.seat_id) ? 'SELECTED' : s.state
      color.set(STATE_HEX[eff] || '#94a3b8')

      if (isSleeper || s.deck === 'UPPER') {
        dummy.position.set(p.x, p.y, p.z)
        dummy.rotation.set(0, 0, 0)
        dummy.scale.set(1.06, 0.9, 1.68)
        dummy.updateMatrix()
        cMesh.setMatrixAt(idx, dummy.matrix)
        cMesh.setColorAt(idx, color)

        dummy.position.set(p.x, p.y + 0.14, p.z + 0.36)
        dummy.rotation.set(0.5, 0, 0)
        dummy.scale.set(0.95, 0.5, 0.85)
        dummy.updateMatrix()
        bMesh.setMatrixAt(idx, dummy.matrix)
        bMesh.setColorAt(idx, color)

        dummy.position.set(p.x, p.y + 0.15, p.z + 0.27)
        dummy.rotation.set(0.14, 0, 0)
        dummy.scale.set(0.95, 0.72, 1.2)
        dummy.updateMatrix()
        hMesh.setMatrixAt(idx, dummy.matrix)
        hMesh.setColorAt(idx, pillowWhite)

        dummy.position.set(p.x, p.y + 0.12, p.z)
        dummy.rotation.set(0, 0, 0)
        dummy.scale.set(1.02, 0.4, 1.55)
        dummy.updateMatrix()
        aMesh.setMatrixAt(idx, dummy.matrix)
        aMesh.setColorAt(idx, color)
      } else {
        dummy.position.set(p.x, p.y, p.z)
        dummy.rotation.set(-0.05, 0, 0)
        dummy.scale.set(1, 1, 1)
        dummy.updateMatrix()
        cMesh.setMatrixAt(idx, dummy.matrix)
        cMesh.setColorAt(idx, color)

        dummy.position.set(p.x, p.y + 0.34, p.z + 0.22)
        dummy.rotation.set(0.18, 0, 0)
        dummy.scale.set(1, 1, 1)
        dummy.updateMatrix()
        bMesh.setMatrixAt(idx, dummy.matrix)
        bMesh.setColorAt(idx, color)

        dummy.position.set(p.x, p.y + 0.66, p.z + 0.28)
        dummy.rotation.set(0.12, 0, 0)
        dummy.scale.set(1, 1, 1)
        dummy.updateMatrix()
        hMesh.setMatrixAt(idx, dummy.matrix)
        hMesh.setColorAt(idx, pillowWhite)

        dummy.position.set(p.x, p.y + 0.16, p.z + 0.04)
        dummy.rotation.set(0, 0, 0)
        dummy.scale.set(1, 1, 1)
        dummy.updateMatrix()
        aMesh.setMatrixAt(idx, dummy.matrix)
        aMesh.setColorAt(idx, color)
      }
    })

    for (const m of [cMesh, bMesh, hMesh, aMesh]) {
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
  }, [seats, selectedIds, positions, dummy, isSleeper])

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (e.instanceId === undefined) return
    const seat = seats[e.instanceId]
    if (!seat || seat.state === 'HELD' || seat.state === 'SOLD' || seat.state === 'BLOCKED') return
    onToggleSeat(seat)
  }

  const handleMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    if (e.instanceId === undefined) return
    onHover(seats[e.instanceId] ?? null)
  }

  const count = Math.max(1, seats.length)

  return (
    <group>
      <instancedMesh
        ref={cushionRef}
        geometry={cushionGeo}
        args={[undefined, undefined, count]}
        onClick={handleClick}
        onPointerMove={handleMove}
        onPointerOut={() => onHover(null)}
        castShadow
      >
        <meshPhysicalMaterial roughness={0.42} metalness={0.05} clearcoat={0.25} roughnessMap={fabricTex} bumpMap={fabricTex} bumpScale={0.012} />
      </instancedMesh>

      <instancedMesh
        ref={backRef}
        geometry={backGeo}
        args={[undefined, undefined, count]}
        onClick={handleClick}
        onPointerMove={handleMove}
        onPointerOut={() => onHover(null)}
        castShadow
      >
        <meshPhysicalMaterial roughness={0.42} metalness={0.05} clearcoat={0.2} roughnessMap={fabricTex} bumpMap={fabricTex} bumpScale={0.012} />
      </instancedMesh>

      <instancedMesh ref={headrestRef} geometry={headrestGeo} args={[undefined, undefined, count]}>
        <meshStandardMaterial roughness={0.45} metalness={0.05} />
      </instancedMesh>

      <instancedMesh ref={armrestRef} geometry={armrestGeo} args={[undefined, undefined, count]}>
        <meshStandardMaterial roughness={0.5} metalness={0.2} />
      </instancedMesh>
    </group>
  )
}

function GerstnerBridgeWater({ lengthZ }: { lengthZ: number }) {
  const geo = useMemo(() => new THREE.PlaneGeometry(34, lengthZ + 18, 36, 24), [lengthZ])
  const basePos = useMemo(() => new Float32Array(geo.attributes.position.array), [geo])

  useEffect(() => () => geo.dispose(), [geo])

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    const pos = geo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const x = basePos[i * 3]
      const y = basePos[i * 3 + 1]
      const zWave = Math.sin(x * 0.55 + t * 1.4) * 0.09 + Math.cos(y * 0.45 - t * 1.1) * 0.07
      const dx = Math.cos(x * 0.55 + t * 1.4) * 0.05
      pos.setXYZ(i, x + dx, y, zWave)
    }
    pos.needsUpdate = true
    geo.computeVertexNormals()
  })

  return (
    <mesh geometry={geo} position={[0, -0.58, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <meshPhysicalMaterial color="#0d9488" metalness={0.55} roughness={0.18} clearcoat={0.9} transparent opacity={0.86} />
    </mesh>
  )
}

function InstancedHighwayBollards({ lengthZ }: { lengthZ: number }) {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const count = 16

  useEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    const span = lengthZ + 8
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -3.05 : 3.05
      const step = Math.floor(i / 2)
      const z = -span / 2 + (step * span) / 7
      dummy.position.set(side, -0.1, z)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }, [lengthZ, dummy])

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <cylinderGeometry args={[0.04, 0.05, 0.48, 8]} />
      <meshStandardMaterial color="#f59e0b" emissive="#d97706" emissiveIntensity={0.45} metalness={0.6} roughness={0.3} />
    </instancedMesh>
  )
}

function BangladeshiCoachExterior({
  lengthZ,
  livery,
}: {
  lengthZ: number
  livery: LiveryTheme
}) {
  const halfZ = lengthZ / 2
  const cabinHeight = livery.isSleeper ? 3.1 : 2.6
  const asphaltTex = useMemo(() => createAsphaltBumpTexture(), [])
  useEffect(() => () => asphaltTex.dispose(), [asphaltTex])
  const wheelZPositions = livery.twinRearAxle
    ? [-halfZ + 1.9, halfZ - 2.4, halfZ - 1.35]
    : [-halfZ + 1.9, halfZ - 1.9]

  return (
    <group>
      {/* Layer 1: Animated Gerstner Coastal Water Horizon */}
      <GerstnerBridgeWater lengthZ={lengthZ} />

      {/* Layer 2: PBR Highway Bridge Asphalt Deck & Instanced Bollards */}
      <mesh position={[0, -0.33, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[6.4, lengthZ + 10]} />
        <meshStandardMaterial color="#334155" roughness={0.78} metalness={0.15} bumpMap={asphaltTex} bumpScale={0.03} />
      </mesh>
      <InstancedHighwayBollards lengthZ={lengthZ} />

      {/* Main Cabin Floor & Carpet Aisle */}
      <RoundedBox args={[3.44, 0.14, lengthZ]} radius={0.06} position={[0, 0.34, 0]} receiveShadow>
        <meshStandardMaterial color="#334155" roughness={0.8} />
      </RoundedBox>
      <mesh position={[0, 0.42, 0]}>
        <boxGeometry args={[0.56, 0.02, lengthZ - 0.9]} />
        <meshStandardMaterial color={livery.carpet} roughness={0.7} />
      </mesh>

      {/* Upper Deck Floor if Sleeper */}
      {livery.isSleeper && (
        <>
          <RoundedBox args={[1.36, 0.07, lengthZ - 1.8]} radius={0.03} position={[-0.95, 1.72, 0.2]}>
            <meshStandardMaterial color="#475569" roughness={0.7} />
          </RoundedBox>
          <RoundedBox args={[1.36, 0.07, lengthZ - 1.8]} radius={0.03} position={[0.95, 1.72, 0.2]}>
            <meshStandardMaterial color="#475569" roughness={0.7} />
          </RoundedBox>
        </>
      )}

      {/* Rounded Lower Body Panels & Livery */}
      <RoundedBox args={[0.10, 0.72, lengthZ - 0.1]} radius={0.04} position={[-1.74, 0.48, 0]} castShadow>
        <meshPhysicalMaterial color={livery.body} metalness={0.25} roughness={0.22} clearcoat={0.95} />
      </RoundedBox>
      <RoundedBox args={[0.10, 0.72, lengthZ - 0.1]} radius={0.04} position={[1.74, 0.48, 0]} castShadow>
        <meshPhysicalMaterial color={livery.body} metalness={0.25} roughness={0.22} clearcoat={0.95} />
      </RoundedBox>

      {/* Signature Bangladeshi Livery Wave Accent */}
      <RoundedBox args={[0.06, 0.20, lengthZ - 0.9]} radius={0.02} position={[-1.77, 0.54, 0.15]}>
        <meshPhysicalMaterial color={livery.accent} metalness={0.35} roughness={0.2} clearcoat={0.95} />
      </RoundedBox>
      <RoundedBox args={[0.06, 0.20, lengthZ - 0.9]} radius={0.02} position={[1.77, 0.54, 0.15]}>
        <meshPhysicalMaterial color={livery.accent} metalness={0.35} roughness={0.2} clearcoat={0.95} />
      </RoundedBox>

      {/* Cutaway Ultra-Clear Side Glass (near-invisible on camera side so seats pop) */}
      <mesh position={[-1.74, cabinHeight * 0.62, 0.1]}>
        <boxGeometry args={[0.02, cabinHeight * 0.52, lengthZ - 0.9]} />
        <meshPhysicalMaterial color="#e0f2fe" transparent opacity={0.10} roughness={0.05} />
      </mesh>
      <mesh position={[1.74, cabinHeight * 0.62, 0.1]}>
        <boxGeometry args={[0.02, cabinHeight * 0.52, lengthZ - 0.9]} />
        <meshPhysicalMaterial color="#e0f2fe" transparent opacity={0.18} roughness={0.05} />
      </mesh>

      {/* Smooth Rounded Roof & AC Pod */}
      <RoundedBox args={[3.52, 0.14, lengthZ + 0.1]} radius={0.06} position={[0, cabinHeight, 0]}>
        <meshPhysicalMaterial color={livery.body} metalness={0.25} roughness={0.25} clearcoat={0.85} />
      </RoundedBox>
      {!livery.isSleeper && (
        <RoundedBox args={[1.85, 0.22, lengthZ * 0.36]} radius={0.08} position={[0, cabinHeight + 0.16, -0.25]} castShadow>
          <meshPhysicalMaterial color="#f8fafc" metalness={0.25} roughness={0.22} clearcoat={0.85} />
        </RoundedBox>
      )}

      {/* Rear Rounded Bulkhead & Tail Lights */}
      <RoundedBox args={[3.48, cabinHeight * 0.94, 0.18]} radius={0.08} position={[0, cabinHeight * 0.52, halfZ]}>
        <meshPhysicalMaterial color={livery.body} metalness={0.25} roughness={0.3} clearcoat={0.75} />
      </RoundedBox>
      {[-1.32, 1.32].map((x, i) => (
        <RoundedBox key={`tail-${i}`} args={[0.38, 0.18, 0.05]} radius={0.02} position={[x, 0.68, halfZ + 0.10]}>
          <meshStandardMaterial color="#fecaca" emissive="#ef4444" emissiveIntensity={2.0} />
        </RoundedBox>
      ))}

      {/* Sculpted Rounded Front Nose, Bumper & Grille */}
      <RoundedBox args={[3.48, 0.68, 0.44]} radius={0.14} position={[0, 0.46, -halfZ - 0.08]} castShadow>
        <meshPhysicalMaterial color={livery.body} metalness={0.25} roughness={0.22} clearcoat={0.95} />
      </RoundedBox>
      <RoundedBox args={[1.38, 0.26, 0.06]} radius={0.04} position={[0, 0.40, -halfZ - 0.29]}>
        <meshStandardMaterial color="#0f172a" metalness={0.65} roughness={0.3} />
      </RoundedBox>
      <RoundedBox args={[3.32, 0.06, 0.06]} radius={0.02} position={[0, 0.64, -halfZ - 0.28]}>
        <meshStandardMaterial color={livery.stripe} />
      </RoundedBox>

      {/* Headlights */}
      {[-1.28, 1.28].map((x, i) => (
        <RoundedBox key={`head-${i}`} args={[0.42, 0.15, 0.06]} radius={0.03} position={[x, 0.42, -halfZ - 0.28]}>
          <meshStandardMaterial color="#fef9c3" emissive="#fbbf24" emissiveIntensity={2.6} />
        </RoundedBox>
      ))}

      {/* Front Windshield + Destination Board + Side Mirrors */}
      <mesh position={[0, cabinHeight * 0.62, -halfZ - 0.02]} rotation={[0.14, 0, 0]}>
        <boxGeometry args={[3.34, cabinHeight * 0.56, 0.04]} />
        <meshPhysicalMaterial color="#bae6fd" transparent opacity={0.24} roughness={0.05} />
      </mesh>
      <RoundedBox args={[1.95, 0.22, 0.08]} radius={0.03} position={[0, cabinHeight - 0.22, -halfZ - 0.08]}>
        <meshStandardMaterial color="#0f172a" />
      </RoundedBox>
      {[-1.85, 1.85].map((mx, i) => (
        <RoundedBox key={`mir-${i}`} args={[0.12, 0.36, 0.16]} radius={0.03} position={[mx, 1.65, -halfZ - 0.16]}>
          <meshStandardMaterial color={livery.accent} metalness={0.4} roughness={0.25} />
        </RoundedBox>
      ))}

      {/* RHD Driver Cockpit & Steering Wheel */}
      <group position={[1.05, 0.62, -halfZ + 1.05]}>
        <RoundedBox args={[0.48, 0.14, 0.46]} radius={0.04}>
          <meshStandardMaterial color="#334155" />
        </RoundedBox>
        <RoundedBox args={[0.46, 0.60, 0.11]} radius={0.04} position={[0, 0.35, 0.2]}>
          <meshStandardMaterial color="#334155" />
        </RoundedBox>
        <mesh position={[0, 0.50, -0.42]} rotation={[0.55, 0, 0]}>
          <torusGeometry args={[0.20, 0.025, 10, 24]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.7} />
        </mesh>
      </group>

      {/* Front Left Passenger Entry Door */}
      <RoundedBox args={[0.07, 1.75, 0.90]} radius={0.02} position={[-1.73, 1.15, -halfZ + 0.85]}>
        <meshPhysicalMaterial color={livery.accent} transparent opacity={0.75} clearcoat={0.85} />
      </RoundedBox>

      {/* Chrome-Alloy Wheels & Tires */}
      {wheelZPositions.map((wz, idx) => (
        <group key={`axle-${idx}`}>
          {[-1.68, 1.68].map((wx, side) => (
            <group key={`wheel-${idx}-${side}`} position={[wx, 0.08, wz]}>
              <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.40, 0.40, 0.26, 28]} />
                <meshStandardMaterial color="#111827" roughness={0.85} />
              </mesh>
              <mesh rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.22, 0.22, 0.28, 18]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.16} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  )
}

export default function BusSeatScene3D({
  seats,
  selectedIds,
  farePoisha,
  segmentLabel,
  busClass = 'AC',
  busTypeName,
  onToggleSeat,
  onFallbackTo2D,
}: BusSeatScene3DProps) {
  const [hovered, setHovered] = useState<SeatNode | null>(null)
  const livery = useMemo(() => getLivery(busClass), [busClass])
  const maxRow = Math.max(8, ...seats.map((s) => s.row_no))
  const lengthZ = maxRow * (livery.isSleeper ? 1.08 : 0.92) + 2.8

  return (
    <div className="relative w-full h-[400px] sm:h-[480px] rounded-2xl overflow-hidden border border-stone-300 bg-gradient-to-b from-sky-100 via-stone-100 to-stone-200 shadow-sm">
      {/* Top-Left Coach Badge & Controls Hint */}
      <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2 pointer-events-none">
        <span className="px-2.5 py-1 rounded-lg bg-teal-700 text-white text-xs font-bold shadow-sm">
          {busTypeName || livery.badge}
        </span>
        <span className="hidden sm:inline bg-white/90 text-slate-700 text-[11px] font-mono px-2.5 py-1 rounded-lg border border-stone-300 shadow-xs">
          Drag to orbit · Scroll to zoom · Click seat
        </span>
      </div>

      {/* Bottom Legend HUD */}
      <div className="absolute bottom-3 left-3 right-3 z-10 flex flex-wrap items-center justify-center sm:justify-start gap-2 sm:gap-3 bg-white/90 backdrop-blur-md px-3 py-1.5 rounded-xl border border-stone-200 text-[11px] text-slate-800 font-medium pointer-events-none shadow-xs">
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#16a34a]" /> Available</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#0d9488]" /> Selected</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#f59e0b]" /> Held</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#94a3b8]" /> Sold</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#7c3aed]" /> Partial</span>
      </div>

      <Canvas
        dpr={[1, 2]}
        shadows
        camera={{ position: [-6.8, 3.2, -lengthZ * 0.54], fov: 44 }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener('webglcontextlost', (ev) => {
            ev.preventDefault()
            onFallbackTo2D('WebGL context lost')
          })
        }}
      >
        <ambientLight intensity={1.05} />
        <directionalLight position={[7, 12, -5]} intensity={1.6} castShadow />
        <directionalLight position={[-7, 6, 5]} intensity={0.8} color="#e0f2fe" />
        <Environment preset="city" />
        <CameraCutawayIntro lengthZ={lengthZ} />
        <FpsGuard onLowFps={() => onFallbackTo2D('Low FPS (<24 fps for 3s)')} />

        <BangladeshiCoachExterior lengthZ={lengthZ} livery={livery} />
        <InstancedCoachSeats
          seats={seats}
          selectedIds={selectedIds}
          isSleeper={livery.isSleeper}
          onToggleSeat={onToggleSeat}
          onHover={setHovered}
        />

        {hovered && (
          <Html position={[0, livery.isSleeper ? 3.3 : 2.8, 0]} center>
            <div className="bg-slate-900/95 text-white text-xs px-3 py-1.5 rounded-lg border border-teal-500/40 shadow-xl whitespace-nowrap pointer-events-none font-mono">
              Seat {hovered.seat_label} · {hovered.state} · ৳{(farePoisha / 100).toFixed(0)} ({segmentLabel})
            </div>
          </Html>
        )}

        <OrbitControls enablePan maxPolarAngle={Math.PI / 2.04} minDistance={2.4} maxDistance={16} />
      </Canvas>
    </div>
  )
}
