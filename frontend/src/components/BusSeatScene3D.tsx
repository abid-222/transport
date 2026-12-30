import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, ThreeEvent, useFrame, useThree } from '@react-three/fiber'
import { Html, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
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
  AVAILABLE: '#10b981',
  SELECTED: '#0f766e',
  HELD: '#f59e0b',
  SOLD: '#64748b',
  BLOCKED: '#dc2626',
  PARTIAL: '#7c3aed',
}

interface LiveryTheme {
  body: string
  accent: string
  stripe: string
  skirt: string
  carpet: string
  badge: string
  twinRearAxle: boolean
  isSleeper: boolean
}

function getLivery(busClass = 'AC'): LiveryTheme {
  if (busClass === 'SLEEPER') {
    return {
      body: '#f97316', // Bangladeshi Double-Deck Sleeper signature orange
      accent: '#facc15', // Gold window curtains / trim
      stripe: '#ea580c',
      skirt: '#1e293b',
      carpet: '#b45309',
      badge: 'Sleeper Double-Deck',
      twinRearAxle: true,
      isSleeper: true,
    }
  }
  if (busClass === 'NON_AC') {
    return {
      body: '#e2e8f0', // Classic Hino / Hanif silver-white
      accent: '#1d4ed8', // Highway royal blue wave
      stripe: '#dc2626', // Red bumper trim
      skirt: '#0f172a',
      carpet: '#334155',
      badge: 'Hino Non-AC Coach',
      twinRearAxle: false,
      isSleeper: false,
    }
  }
  return {
    body: '#f8fafc', // GreenLine / Scania pearl white
    accent: '#0f766e', // DeshLine emerald-teal livery
    stripe: '#10b981',
    skirt: '#0c1219',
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
  const startPos = useMemo(() => new THREE.Vector3(-6.4, 3.1, -lengthZ * 0.52), [lengthZ])
  const endPos = useMemo(() => new THREE.Vector3(-5.0, 2.35, -lengthZ * 0.32), [lengthZ])

  useFrame((_, delta) => {
    if (progress.current < 1) {
      progress.current = Math.min(1, progress.current + delta * 0.85)
      const eased = 1 - Math.pow(1 - progress.current, 3)
      camera.position.lerpVectors(startPos, endPos, eased)
      camera.lookAt(0, 1.0, 0.2)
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

  const maxCol = useMemo(() => Math.max(3, ...seats.map((s) => s.col_no)), [seats])
  const maxRow = useMemo(() => Math.max(1, ...seats.map((s) => s.row_no)), [seats])

  const positions = useMemo(() => {
    const aisleAfter = maxCol === 4 ? 2 : 1
    return seats.map((s) => {
      const sideOffset = s.col_no <= aisleAfter ? -0.34 : 0.34
      const centerCol = (maxCol + 1) / 2
      const x = (s.col_no - centerCol) * 0.66 + sideOffset
      const y = s.deck === 'UPPER' ? 1.88 : 0.56
      const z = (s.row_no - (maxRow + 1) / 2) * (isSleeper ? 1.05 : 0.88)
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
    const accentWhite = new THREE.Color('#f8fafc')

    seats.forEach((s, idx) => {
      const p = positions[idx]
      const eff = selectedIds.includes(s.seat_id) ? 'SELECTED' : s.state
      color.set(STATE_HEX[eff] || '#94a3b8')

      if (isSleeper || s.deck === 'UPPER') {
        // Sleeper berth mattress
        dummy.position.set(p.x, p.y, p.z)
        dummy.rotation.set(0, 0, 0)
        dummy.scale.set(1.05, 0.85, 1.65)
        dummy.updateMatrix()
        cMesh.setMatrixAt(idx, dummy.matrix)
        cMesh.setColorAt(idx, color)

        // Slight sleeper headrest/backrest incline
        dummy.position.set(p.x, p.y + 0.14, p.z + 0.34)
        dummy.rotation.set(0.45, 0, 0)
        dummy.scale.set(0.95, 0.55, 0.8)
        dummy.updateMatrix()
        bMesh.setMatrixAt(idx, dummy.matrix)
        bMesh.setColorAt(idx, color)

        // White pillow
        dummy.position.set(p.x, p.y + 0.16, p.z + 0.25)
        dummy.rotation.set(0.15, 0, 0)
        dummy.scale.set(0.9, 0.7, 1.2)
        dummy.updateMatrix()
        hMesh.setMatrixAt(idx, dummy.matrix)
        hMesh.setColorAt(idx, accentWhite)

        // Side guard rail
        dummy.position.set(p.x, p.y + 0.12, p.z)
        dummy.rotation.set(0, 0, 0)
        dummy.scale.set(1.0, 0.4, 1.5)
        dummy.updateMatrix()
        aMesh.setMatrixAt(idx, dummy.matrix)
        aMesh.setColorAt(idx, color)
      } else {
        // Reclining AC / Non-AC seat cushion
        dummy.position.set(p.x, p.y, p.z)
        dummy.rotation.set(-0.04, 0, 0)
        dummy.scale.set(1, 1, 1)
        dummy.updateMatrix()
        cMesh.setMatrixAt(idx, dummy.matrix)
        cMesh.setColorAt(idx, color)

        // Contoured reclining backrest
        dummy.position.set(p.x, p.y + 0.34, p.z + 0.22)
        dummy.rotation.set(0.18, 0, 0)
        dummy.scale.set(1, 1, 1)
        dummy.updateMatrix()
        bMesh.setMatrixAt(idx, dummy.matrix)
        bMesh.setColorAt(idx, color)

        // Plush headrest cover
        dummy.position.set(p.x, p.y + 0.65, p.z + 0.28)
        dummy.rotation.set(0.12, 0, 0)
        dummy.scale.set(1, 1, 1)
        dummy.updateMatrix()
        hMesh.setMatrixAt(idx, dummy.matrix)
        hMesh.setColorAt(idx, accentWhite)

        // Armrest base
        dummy.position.set(p.x, p.y + 0.14, p.z + 0.04)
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
        args={[undefined, undefined, count]}
        onClick={handleClick}
        onPointerMove={handleMove}
        onPointerOut={() => onHover(null)}
        castShadow
      >
        <boxGeometry args={[0.50, 0.14, 0.48]} />
        <meshPhysicalMaterial roughness={0.45} metalness={0.08} clearcoat={0.25} />
      </instancedMesh>

      <instancedMesh
        ref={backRef}
        args={[undefined, undefined, count]}
        onClick={handleClick}
        onPointerMove={handleMove}
        onPointerOut={() => onHover(null)}
        castShadow
      >
        <boxGeometry args={[0.48, 0.56, 0.11]} />
        <meshPhysicalMaterial roughness={0.45} metalness={0.08} clearcoat={0.2} />
      </instancedMesh>

      <instancedMesh ref={headrestRef} args={[undefined, undefined, count]}>
        <boxGeometry args={[0.36, 0.16, 0.10]} />
        <meshStandardMaterial roughness={0.5} metalness={0.05} />
      </instancedMesh>

      <instancedMesh ref={armrestRef} args={[undefined, undefined, count]}>
        <boxGeometry args={[0.54, 0.05, 0.36]} />
        <meshStandardMaterial roughness={0.55} metalness={0.2} />
      </instancedMesh>
    </group>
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
  const cabinHeight = livery.isSleeper ? 3.05 : 2.55
  const wheelZPositions = livery.twinRearAxle
    ? [-halfZ + 1.85, halfZ - 2.35, halfZ - 1.35]
    : [-halfZ + 1.85, halfZ - 1.85]

  return (
    <group>
      {/* Highway Asphalt Base */}
      <mesh position={[0, -0.32, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[18, lengthZ + 10]} />
        <meshStandardMaterial color="#1e293b" roughness={0.85} />
      </mesh>
      <mesh position={[0, -0.31, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.14, lengthZ + 8]} />
        <meshStandardMaterial color="#facc15" roughness={0.6} />
      </mesh>

      {/* Main Chassis Floor */}
      <mesh position={[0, 0.32, 0]} receiveShadow>
        <boxGeometry args={[3.44, 0.14, lengthZ]} />
        <meshStandardMaterial color="#1e293b" roughness={0.8} />
      </mesh>

      {/* Aisle Carpet Runner */}
      <mesh position={[0, 0.40, 0]}>
        <boxGeometry args={[0.58, 0.02, lengthZ - 0.8]} />
        <meshStandardMaterial color={livery.carpet} roughness={0.7} />
      </mesh>

      {/* Upper Deck Floor if Sleeper */}
      {livery.isSleeper && (
        <mesh position={[-0.95, 1.72, 0.2]}>
          <boxGeometry args={[1.35, 0.06, lengthZ - 1.8]} />
          <meshStandardMaterial color="#334155" roughness={0.7} />
        </mesh>
      )}
      {livery.isSleeper && (
        <mesh position={[0.95, 1.72, 0.2]}>
          <boxGeometry args={[1.35, 0.06, lengthZ - 1.8]} />
          <meshStandardMaterial color="#334155" roughness={0.7} />
        </mesh>
      )}

      {/* Lower Body Panels & Luggage Bay Skirt (with metallic Bangladeshi livery) */}
      <mesh position={[-1.74, 0.46, 0]} castShadow>
        <boxGeometry args={[0.08, 0.72, lengthZ - 0.2]} />
        <meshPhysicalMaterial color={livery.body} metalness={0.35} roughness={0.25} clearcoat={0.85} />
      </mesh>
      <mesh position={[1.74, 0.46, 0]} castShadow>
        <boxGeometry args={[0.08, 0.72, lengthZ - 0.2]} />
        <meshPhysicalMaterial color={livery.body} metalness={0.35} roughness={0.25} clearcoat={0.85} />
      </mesh>

      {/* Signature Accent Livery Wave Stripe */}
      <mesh position={[-1.76, 0.54, 0.2]}>
        <boxGeometry args={[0.06, 0.22, lengthZ - 1.2]} />
        <meshPhysicalMaterial color={livery.accent} metalness={0.45} roughness={0.22} clearcoat={0.9} />
      </mesh>
      <mesh position={[1.76, 0.54, 0.2]}>
        <boxGeometry args={[0.06, 0.22, lengthZ - 1.2]} />
        <meshPhysicalMaterial color={livery.accent} metalness={0.45} roughness={0.22} clearcoat={0.9} />
      </mesh>

      {/* Cutaway Ultra-Clear Side Glass (lets counter staff clearly click seats inside!) */}
      <mesh position={[-1.74, cabinHeight * 0.62, 0.1]}>
        <boxGeometry args={[0.03, cabinHeight * 0.55, lengthZ - 0.9]} />
        <meshPhysicalMaterial color="#cffafe" transparent opacity={0.14} roughness={0.05} metalness={0.2} />
      </mesh>
      <mesh position={[1.74, cabinHeight * 0.62, 0.1]}>
        <boxGeometry args={[0.03, cabinHeight * 0.55, lengthZ - 0.9]} />
        <meshPhysicalMaterial color="#cffafe" transparent opacity={0.14} roughness={0.05} metalness={0.2} />
      </mesh>

      {/* Roof & Roof AC Pod */}
      <mesh position={[0, cabinHeight, 0]}>
        <boxGeometry args={[3.52, 0.10, lengthZ]} />
        <meshPhysicalMaterial color={livery.body} metalness={0.3} roughness={0.3} clearcoat={0.7} />
      </mesh>
      {!livery.isSleeper && (
        <mesh position={[0, cabinHeight + 0.15, -0.3]} castShadow>
          <boxGeometry args={[1.9, 0.20, lengthZ * 0.38]} />
          <meshPhysicalMaterial color="#e2e8f0" metalness={0.35} roughness={0.25} clearcoat={0.8} />
        </mesh>
      )}

      {/* Rear Engine Bulkhead & LED Tail Lights */}
      <mesh position={[0, cabinHeight * 0.52, halfZ]}>
        <boxGeometry args={[3.48, cabinHeight * 0.95, 0.14]} />
        <meshPhysicalMaterial color={livery.body} metalness={0.3} roughness={0.35} clearcoat={0.6} />
      </mesh>
      {[-1.35, 1.35].map((x, i) => (
        <mesh key={`tail-${i}`} position={[x, 0.65, halfZ + 0.08]}>
          <boxGeometry args={[0.38, 0.18, 0.04]} />
          <meshStandardMaterial color="#fecaca" emissive="#ef4444" emissiveIntensity={2.0} />
        </mesh>
      ))}

      {/* Sculpted Front Bumper, Grille & Curved Panoramic Windshield */}
      <mesh position={[0, 0.45, -halfZ - 0.06]} castShadow>
        <boxGeometry args={[3.46, 0.62, 0.36]} />
        <meshPhysicalMaterial color={livery.body} metalness={0.35} roughness={0.25} clearcoat={0.9} />
      </mesh>
      <mesh position={[0, 0.42, -halfZ - 0.25]}>
        <boxGeometry args={[1.4, 0.28, 0.04]} />
        <meshStandardMaterial color="#0f172a" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.64, -halfZ - 0.24]}>
        <boxGeometry args={[3.38, 0.07, 0.05]} />
        <meshStandardMaterial color={livery.stripe} emissive={livery.stripe} emissiveIntensity={0.25} />
      </mesh>

      {/* Glowing Headlights */}
      {[-1.32, 1.32].map((x, i) => (
        <mesh key={`head-${i}`} position={[x, 0.42, -halfZ - 0.25]}>
          <boxGeometry args={[0.42, 0.16, 0.05]} />
          <meshStandardMaterial color="#fef3c7" emissive="#fbbf24" emissiveIntensity={3.0} />
        </mesh>
      ))}

      {/* Front Windshield + Destination Header */}
      <mesh position={[0, cabinHeight * 0.62, -halfZ + 0.02]} rotation={[0.12, 0, 0]}>
        <boxGeometry args={[3.38, cabinHeight * 0.56, 0.05]} />
        <meshPhysicalMaterial color="#bae6fd" transparent opacity={0.24} roughness={0.05} metalness={0.3} />
      </mesh>
      <mesh position={[0, cabinHeight - 0.22, -halfZ - 0.04]}>
        <boxGeometry args={[1.9, 0.22, 0.06]} />
        <meshStandardMaterial color="#0f172a" />
      </mesh>

      {/* RHD Driver Cockpit & Steering Wheel */}
      <group position={[1.05, 0.62, -halfZ + 1.05]}>
        <mesh position={[0, 0, 0]}>
          <boxGeometry args={[0.50, 0.15, 0.48]} />
          <meshStandardMaterial color="#334155" />
        </mesh>
        <mesh position={[0, 0.36, 0.2]}>
          <boxGeometry args={[0.48, 0.62, 0.11]} />
          <meshStandardMaterial color="#334155" />
        </mesh>
        <mesh position={[0, 0.50, -0.42]} rotation={[0.55, 0, 0]}>
          <torusGeometry args={[0.20, 0.025, 10, 24]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.7} />
        </mesh>
      </group>

      {/* Front Left Passenger Entry Door */}
      <mesh position={[-1.72, 1.15, -halfZ + 0.85]}>
        <boxGeometry args={[0.07, 1.75, 0.92]} />
        <meshPhysicalMaterial color={livery.accent} transparent opacity={0.75} clearcoat={0.8} />
      </mesh>

      {/* Chrome-Alloy Wheels & Tires */}
      {wheelZPositions.map((wz, idx) => (
        <group key={`axle-${idx}`}>
          {[-1.68, 1.68].map((wx, side) => (
            <group key={`wheel-${idx}-${side}`} position={[wx, 0.08, wz]}>
              <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.40, 0.40, 0.26, 24]} />
                <meshStandardMaterial color="#111827" roughness={0.8} />
              </mesh>
              <mesh rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.22, 0.22, 0.28, 16]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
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
    <div className="relative w-full h-[400px] sm:h-[480px] rounded-2xl overflow-hidden border border-stone-300 bg-gradient-to-b from-slate-900 via-[#0f1c24] to-[#0c1219] shadow-sm">
      {/* Top-Left Coach Badge & Controls Hint */}
      <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2 pointer-events-none">
        <span className="px-2.5 py-1 rounded-lg bg-teal-700/90 text-white text-xs font-bold shadow-sm border border-teal-500/40">
          {busTypeName || livery.badge}
        </span>
        <span className="hidden sm:inline bg-slate-950/75 text-slate-200 text-[11px] font-mono px-2.5 py-1 rounded-lg border border-white/10">
          Drag to orbit · Scroll to zoom · Click seat
        </span>
      </div>

      {/* Bottom Legend HUD */}
      <div className="absolute bottom-3 left-3 right-3 z-10 flex flex-wrap items-center justify-center sm:justify-start gap-2 sm:gap-3 bg-slate-950/80 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/10 text-[11px] text-slate-200 pointer-events-none">
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#10b981]" /> Available</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#0f766e]" /> Selected</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#f59e0b]" /> Held</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#64748b]" /> Sold</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#7c3aed]" /> Partial</span>
      </div>

      <Canvas
        dpr={[1, 2]}
        shadows
        camera={{ position: [-6.4, 3.1, -lengthZ * 0.52], fov: 46 }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener('webglcontextlost', (ev) => {
            ev.preventDefault()
            onFallbackTo2D('WebGL context lost')
          })
        }}
      >
        <ambientLight intensity={0.9} />
        <directionalLight position={[6, 10, -4]} intensity={1.35} castShadow />
        <directionalLight position={[-6, 6, 4]} intensity={0.75} color="#ccfbf1" />
        <pointLight position={[0, 2.4, 0]} intensity={0.8} color="#f8fafc" />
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
            <div className="bg-slate-950/95 text-white text-xs px-3 py-1.5 rounded-lg border border-teal-500/40 shadow-xl whitespace-nowrap pointer-events-none font-mono">
              Seat {hovered.seat_label} · {hovered.state} · ৳{(farePoisha / 100).toFixed(0)} ({segmentLabel})
            </div>
          </Html>
        )}

        <OrbitControls enablePan maxPolarAngle={Math.PI / 2.02} minDistance={2.2} maxDistance={16} />
      </Canvas>
    </div>
  )
}
