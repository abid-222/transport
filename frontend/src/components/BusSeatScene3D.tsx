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
        if (lowSeconds.current >= 3) {
          onLowFps()
        }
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
      progress.current = Math.min(1, progress.current + delta * 1.2)
      camera.position.lerpVectors(new THREE.Vector3(0, 4.5, 8), new THREE.Vector3(0, 2.2, 4.8), progress.current)
      camera.lookAt(0, 0.7, -1)
    }
  })
  return null
}

function InstancedSeats({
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
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  const positions = useMemo(() => {
    return seats.map((s) => {
      const x = (s.col_no - 2.5) * 0.75 + (s.col_no > 2 ? 0.35 : -0.35)
      const y = s.deck === 'UPPER' ? 1.85 : 0.45
      const z = (s.row_no - 5) * 0.85
      return new THREE.Vector3(x, y, z)
    })
  }, [seats])

  useEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    const color = new THREE.Color()
    seats.forEach((s, idx) => {
      const p = positions[idx]
      dummy.position.copy(p)
      dummy.updateMatrix()
      mesh.setMatrixAt(idx, dummy.matrix)
      const eff = selectedIds.includes(s.seat_id) ? 'SELECTED' : s.state
      color.set(STATE_HEX[eff] || '#94a3b8')
      mesh.setColorAt(idx, color)
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [seats, selectedIds, positions, dummy])

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (e.instanceId === undefined) return
    const seat = seats[e.instanceId]
    if (!seat) return
    if (seat.state === 'HELD' || seat.state === 'SOLD' || seat.state === 'BLOCKED') return
    onToggleSeat(seat)
  }

  const handleMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    if (e.instanceId === undefined) return
    onHover(seats[e.instanceId] ?? null)
  }

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, Math.max(1, seats.length)]}
      onClick={handleClick}
      onPointerMove={handleMove}
      onPointerOut={() => onHover(null)}
    >
      <boxGeometry args={[0.52, 0.55, 0.52]} />
      <meshStandardMaterial roughness={0.6} metalness={0.1} />
    </instancedMesh>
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

  return (
    <div className="relative w-full h-[360px] sm:h-[440px] rounded-xl overflow-hidden border border-slate-200 bg-slate-900">
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0, 4.5, 8], fov: 50 }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener('webglcontextlost', (ev) => {
            ev.preventDefault()
            onFallbackTo2D('WebGL context lost')
          })
        }}
      >
        <ambientLight intensity={0.75} />
        <directionalLight position={[4, 8, 5]} intensity={0.9} />
        <CameraInteriorIntro />
        <FpsGuard onLowFps={() => onFallbackTo2D('Low FPS (<24 fps for 3s)')} />

        {/* Bus floor */}
        <mesh position={[0, 0.05, 0]} receiveShadow>
          <boxGeometry args={[3.4, 0.1, 11]} />
          <meshStandardMaterial color="#334155" />
        </mesh>

        {/* Driver seat (front right in Bangladesh RHD) */}
        <mesh position={[1.1, 0.45, -4.6]}>
          <boxGeometry args={[0.55, 0.7, 0.55]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>

        {/* Passenger entry door (front left) */}
        <mesh position={[-1.65, 0.9, -4.5]}>
          <boxGeometry args={[0.1, 1.7, 0.9]} />
          <meshStandardMaterial color="#0f766e" />
        </mesh>

        <InstancedSeats
          seats={seats}
          selectedIds={selectedIds}
          onToggleSeat={onToggleSeat}
          onHover={setHovered}
        />

        {hovered && (
          <Html position={[0, 2.5, 0]} center>
            <div className="bg-slate-950/90 text-white text-xs px-3 py-1.5 rounded-lg shadow whitespace-nowrap pointer-events-none">
              Seat {hovered.seat_label} · {hovered.state} · ৳{(farePoisha / 100).toFixed(0)} ({segmentLabel})
            </div>
          </Html>
        )}

        <OrbitControls enablePan maxPolarAngle={Math.PI / 2} minDistance={2.5} maxDistance={11} />
      </Canvas>
    </div>
  )
}
