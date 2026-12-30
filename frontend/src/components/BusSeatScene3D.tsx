import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, ThreeEvent, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Html } from '@react-three/drei'
import * as THREE from 'three'
import type { SeatNode } from './SeatMap2D'

interface BusSeatScene3DProps {
  seats: SeatNode[]
  selectedIds: string[]
  farePoisha: number
  segmentLabel: string
  onToggleSeat: (seat: SeatNode) => void
  onFallbackTo2D: (reason: string) => void
}

const STATE_HEX: Record<string, string> = {
  AVAILABLE: '#10b981',
  SELECTED: '#0f766e',
  HELD: '#f59e0b',
  SOLD: '#2563eb',
  BLOCKED: '#dc2626',
  PARTIAL: '#7c3aed',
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

function CameraInteriorIntro() {
  const { camera } = useThree()
  const progress = useRef(0)
  useFrame((_, delta) => {
    if (progress.current < 1) {
      progress.current = Math.min(1, progress.current + delta * 0.9)
      camera.position.lerpVectors(new THREE.Vector3(0, 3.8, 8.2), new THREE.Vector3(0, 2.0, 4.9), progress.current)
      camera.lookAt(0, 0.9, -2.0)
    }
  })
  return null
}

function InstancedCoachSeats({
  seats,
  selectedIds,
  onToggleSeat,
  onHover,
}: {
  seats: SeatNode[]
  selectedIds: string[]
  onToggleSeat: (seat: SeatNode) => void
  onHover: (seat: SeatNode | null) => void
}) {
  const cushionRef = useRef<THREE.InstancedMesh>(null)
  const backRef = useRef<THREE.InstancedMesh>(null)
  const headrestRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  const maxCol = useMemo(() => Math.max(3, ...seats.map((s) => s.col_no)), [seats])
  const maxRow = useMemo(() => Math.max(1, ...seats.map((s) => s.row_no)), [seats])

  const positions = useMemo(() => {
    const aisleAfter = maxCol === 4 ? 2 : 1
    return seats.map((s) => {
      const sideOffset = s.col_no <= aisleAfter ? -0.32 : 0.32
      const centerCol = (maxCol + 1) / 2
      const x = (s.col_no - centerCol) * 0.68 + sideOffset
      const y = s.deck === 'UPPER' ? 1.82 : 0.42
      const z = (s.row_no - (maxRow + 1) / 2) * 0.88
      return new THREE.Vector3(x, y, z)
    })
  }, [seats, maxCol, maxRow])

  useEffect(() => {
    const cMesh = cushionRef.current
    const bMesh = backRef.current
    const hMesh = headrestRef.current
    if (!cMesh || !bMesh || !hMesh) return
    const color = new THREE.Color()

    seats.forEach((s, idx) => {
      const p = positions[idx]
      const eff = selectedIds.includes(s.seat_id) ? 'SELECTED' : s.state
      color.set(STATE_HEX[eff] || '#94a3b8')

      // Seat base cushion
      dummy.position.set(p.x, p.y, p.z)
      dummy.rotation.set(0, 0, 0)
      dummy.updateMatrix()
      cMesh.setMatrixAt(idx, dummy.matrix)
      cMesh.setColorAt(idx, color)

      // Angled backrest
      dummy.position.set(p.x, p.y + 0.34, p.z + 0.21)
      dummy.rotation.set(0.14, 0, 0)
      dummy.updateMatrix()
      bMesh.setMatrixAt(idx, dummy.matrix)
      bMesh.setColorAt(idx, color)

      // Headrest pillow
      dummy.position.set(p.x, p.y + 0.66, p.z + 0.25)
      dummy.rotation.set(0.1, 0, 0)
      dummy.updateMatrix()
      hMesh.setMatrixAt(idx, dummy.matrix)
      hMesh.setColorAt(idx, color)
    })

    for (const m of [cMesh, bMesh, hMesh]) {
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
  }, [seats, selectedIds, positions, dummy])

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
      >
        <boxGeometry args={[0.50, 0.14, 0.48]} />
        <meshStandardMaterial roughness={0.55} metalness={0.1} />
      </instancedMesh>

      <instancedMesh
        ref={backRef}
        args={[undefined, undefined, count]}
        onClick={handleClick}
        onPointerMove={handleMove}
        onPointerOut={() => onHover(null)}
      >
        <boxGeometry args={[0.48, 0.56, 0.11]} />
        <meshStandardMaterial roughness={0.55} metalness={0.1} />
      </instancedMesh>

      <instancedMesh ref={headrestRef} args={[undefined, undefined, count]}>
        <boxGeometry args={[0.36, 0.16, 0.11]} />
        <meshStandardMaterial roughness={0.4} metalness={0.15} />
      </instancedMesh>
    </group>
  )
}

function BusCoachShell({ lengthZ }: { lengthZ: number }) {
  const halfZ = lengthZ / 2
  return (
    <group>
      {/* Main cabin floor */}
      <mesh position={[0, 0.06, 0]}>
        <boxGeometry args={[3.5, 0.12, lengthZ]} />
        <meshStandardMaterial color="#1e293b" roughness={0.85} />
      </mesh>
      {/* Center aisle runner */}
      <mesh position={[0, 0.13, 0]}>
        <boxGeometry args={[0.56, 0.02, lengthZ - 0.6]} />
        <meshStandardMaterial color="#0f766e" roughness={0.7} />
      </mesh>

      {/* Lower side skirts */}
      <mesh position={[-1.78, 0.45, 0]}>
        <boxGeometry args={[0.08, 0.85, lengthZ]} />
        <meshStandardMaterial color="#0f172a" metalness={0.35} roughness={0.5} />
      </mesh>
      <mesh position={[1.78, 0.45, 0]}>
        <boxGeometry args={[0.08, 0.85, lengthZ]} />
        <meshStandardMaterial color="#0f172a" metalness={0.35} roughness={0.5} />
      </mesh>

      {/* Panoramic tinted glass windows */}
      <mesh position={[-1.78, 1.4, 0]}>
        <boxGeometry args={[0.04, 1.05, lengthZ - 0.4]} />
        <meshStandardMaterial color="#bae6fd" transparent opacity={0.22} roughness={0.1} metalness={0.4} />
      </mesh>
      <mesh position={[1.78, 1.4, 0]}>
        <boxGeometry args={[0.04, 1.05, lengthZ - 0.4]} />
        <meshStandardMaterial color="#bae6fd" transparent opacity={0.22} roughness={0.1} metalness={0.4} />
      </mesh>

      {/* Overhead luggage racks */}
      <mesh position={[-1.32, 2.05, 0.3]}>
        <boxGeometry args={[0.75, 0.06, lengthZ - 1.8]} />
        <meshStandardMaterial color="#475569" roughness={0.6} />
      </mesh>
      <mesh position={[1.32, 2.05, 0.3]}>
        <boxGeometry args={[0.75, 0.06, lengthZ - 1.8]} />
        <meshStandardMaterial color="#475569" roughness={0.6} />
      </mesh>

      {/* Roof & Rear bulkhead */}
      <mesh position={[0, 2.45, 0]}>
        <boxGeometry args={[3.6, 0.1, lengthZ]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.7} />
      </mesh>
      <mesh position={[0, 1.25, halfZ]}>
        <boxGeometry args={[3.56, 2.4, 0.12]} />
        <meshStandardMaterial color="#1e293b" roughness={0.6} />
      </mesh>

      {/* Front windshield & dashboard */}
      <mesh position={[0, 1.45, -halfZ]}>
        <boxGeometry args={[3.5, 1.35, 0.06]} />
        <meshStandardMaterial color="#bae6fd" transparent opacity={0.25} roughness={0.1} />
      </mesh>
      <mesh position={[0, 0.55, -halfZ + 0.32]}>
        <boxGeometry args={[3.4, 0.72, 0.55]} />
        <meshStandardMaterial color="#0f172a" roughness={0.65} />
      </mesh>

      {/* RHD Driver seat + Steering wheel */}
      <group position={[1.05, 0.45, -halfZ + 1.05]}>
        <mesh position={[0, 0, 0]}>
          <boxGeometry args={[0.52, 0.16, 0.5]} />
          <meshStandardMaterial color="#334155" />
        </mesh>
        <mesh position={[0, 0.38, 0.2]}>
          <boxGeometry args={[0.5, 0.65, 0.12]} />
          <meshStandardMaterial color="#334155" />
        </mesh>
        <mesh position={[0, 0.52, -0.45]} rotation={[0.55, 0, 0]}>
          <torusGeometry args={[0.2, 0.025, 10, 24]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.5} />
        </mesh>
      </group>

      {/* Passenger Entry Door (front left) */}
      <mesh position={[-1.72, 1.05, -halfZ + 0.9]}>
        <boxGeometry args={[0.08, 1.9, 0.95]} />
        <meshStandardMaterial color="#0f766e" transparent opacity={0.7} />
      </mesh>
    </group>
  )
}

export default function BusSeatScene3D({
  seats,
  selectedIds,
  farePoisha,
  segmentLabel,
  onToggleSeat,
  onFallbackTo2D,
}: BusSeatScene3DProps) {
  const [hovered, setHovered] = useState<SeatNode | null>(null)
  const maxRow = Math.max(8, ...seats.map((s) => s.row_no))
  const lengthZ = maxRow * 0.92 + 2.6

  return (
    <div className="relative w-full h-[380px] sm:h-[460px] rounded-xl overflow-hidden border border-stone-300 bg-[#0C1219]">
      <div className="absolute top-3 left-3 z-10 bg-slate-950/80 text-slate-200 text-[11px] font-mono px-2.5 py-1 rounded-md border border-slate-700 pointer-events-none">
        Drag to orbit · Scroll to zoom · Tap seat to select
      </div>
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0, 3.8, 8.2], fov: 50 }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener('webglcontextlost', (ev) => {
            ev.preventDefault()
            onFallbackTo2D('WebGL context lost')
          })
        }}
      >
        <ambientLight intensity={0.85} />
        <directionalLight position={[5, 9, 6]} intensity={1.0} />
        <pointLight position={[0, 2.2, 0]} intensity={0.7} color="#f8fafc" />
        <CameraInteriorIntro />
        <FpsGuard onLowFps={() => onFallbackTo2D('Low FPS (<24 fps for 3s)')} />

        <BusCoachShell lengthZ={lengthZ} />
        <InstancedCoachSeats
          seats={seats}
          selectedIds={selectedIds}
          onToggleSeat={onToggleSeat}
          onHover={setHovered}
        />

        {hovered && (
          <Html position={[0, 2.6, 0]} center>
            <div className="bg-slate-950/95 text-white text-xs px-3 py-1.5 rounded-lg border border-teal-500/40 shadow-lg whitespace-nowrap pointer-events-none font-mono">
              Seat {hovered.seat_label} · {hovered.state} · ৳{(farePoisha / 100).toFixed(0)} ({segmentLabel})
            </div>
          </Html>
        )}

        <OrbitControls enablePan maxPolarAngle={Math.PI / 2} minDistance={2.0} maxDistance={14} />
      </Canvas>
    </div>
  )
}
