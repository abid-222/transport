import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { createAsphaltBumpTexture } from '../lib/pbrTextures'

/**
 * GPU-accelerated 4-component Gerstner Wave ocean shader with Fresnel & moonlight specular reflection.
 */
function GerstnerOceanShader() {
  const matRef = useRef<THREE.ShaderMaterial>(null)

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uDeepColor: { value: new THREE.Color('#04151b') },
      uShallowColor: { value: new THREE.Color('#0f766e') },
      uSpecColor: { value: new THREE.Color('#fbbf24') },
    }),
    [],
  )

  useFrame(({ clock }) => {
    if (matRef.current) {
      matRef.current.uniforms.uTime.value = clock.getElapsedTime()
    }
  })

  const vertexShader = /* glsl */ `
    uniform float uTime;
    varying vec3 vWorldPos;
    varying vec3 vNormal;

    vec3 gerstner(vec2 pos, vec2 dir, float steepness, float wavelength, float speed, inout vec3 tangent, inout vec3 binormal) {
      float k = 6.2831853 / wavelength;
      float c = sqrt(9.8 / k) * speed;
      vec2 d = normalize(dir);
      float f = k * (dot(d, pos) - c * uTime);
      float a = steepness / k;

      tangent += vec3(
        -d.x * d.x * (steepness * sin(f)),
        d.x * (steepness * cos(f)),
        -d.x * d.y * (steepness * sin(f))
      );
      binormal += vec3(
        -d.x * d.y * (steepness * sin(f)),
        d.y * (steepness * cos(f)),
        -d.y * d.y * (steepness * sin(f))
      );
      return vec3(d.x * (a * cos(f)), a * sin(f), d.y * (a * cos(f)));
    }

    void main() {
      vec3 grid = position;
      vec3 tangent = vec3(1.0, 0.0, 0.0);
      vec3 binormal = vec3(0.0, 0.0, 1.0);
      vec3 p = grid;

      p += gerstner(grid.xz, vec2(1.0, 0.35), 0.14, 7.5, 0.85, tangent, binormal);
      p += gerstner(grid.xz, vec2(-0.6, 0.8), 0.11, 5.0, 1.05, tangent, binormal);
      p += gerstner(grid.xz, vec2(0.3, -0.9), 0.08, 3.2, 1.25, tangent, binormal);

      vNormal = normalize(cross(binormal, tangent));
      vec4 wp = modelMatrix * vec4(p, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `

  const fragmentShader = /* glsl */ `
    uniform vec3 uDeepColor;
    uniform vec3 uShallowColor;
    uniform vec3 uSpecColor;
    varying vec3 vWorldPos;
    varying vec3 vNormal;

    void main() {
      vec3 N = normalize(vNormal);
      vec3 V = normalize(cameraPosition - vWorldPos);
      vec3 L = normalize(vec3(0.35, 0.45, -0.8));
      vec3 H = normalize(L + V);

      float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.5);
      float spec = pow(max(dot(N, H), 0.0), 72.0) * 0.9;
      float crest = smoothstep(-0.15, 0.35, vWorldPos.y + 2.0);

      vec3 col = mix(uDeepColor, uShallowColor, clamp(fresnel * 0.85 + crest * 0.35, 0.0, 1.0));
      col += uSpecColor * spec;

      float distFade = smoothstep(32.0, 8.0, length(vWorldPos.xz));
      gl_FragColor = vec4(col, 0.92 * distFade);
    }
  `

  return (
    <mesh position={[0, -2.05, -10]} rotation={[0, 0, 0]}>
      <planeGeometry args={[56, 36, 72, 48]} />
      <shaderMaterial
        ref={matRef}
        uniforms={uniforms}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        transparent
      />
    </mesh>
  )
}

function HighwayBridgeAndMarks() {
  const bumpTex = useMemo(() => createAsphaltBumpTexture(), [])
  const dashRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const dashCount = 18

  useEffect(() => () => bumpTex.dispose(), [bumpTex])

  useFrame(({ clock }) => {
    const mesh = dashRef.current
    if (!mesh) return
    const t = clock.getElapsedTime()
    for (let i = 0; i < dashCount; i++) {
      const z = ((i * 2.4 + t * 5.2) % 42) - 28
      dummy.position.set(0, -1.69, z)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })

  return (
    <group>
      {/* Wet PBR Highway Bridge Deck */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.72, -8]}>
        <planeGeometry args={[7.2, 44]} />
        <meshPhysicalMaterial
          color="#0f172a"
          roughness={0.35}
          metalness={0.3}
          clearcoat={0.55}
          clearcoatRoughness={0.25}
          bumpMap={bumpTex}
          bumpScale={0.035}
        />
      </mesh>
      {/* Side Bridge Concrete Parapets */}
      {[-3.65, 3.65].map((x, idx) => (
        <mesh key={idx} position={[x, -1.48, -8]}>
          <boxGeometry args={[0.18, 0.48, 44]} />
          <meshStandardMaterial color="#1e293b" roughness={0.75} metalness={0.2} />
        </mesh>
      ))}
      {/* Rushing Instanced Center Lane Dashes */}
      <instancedMesh ref={dashRef} args={[undefined, undefined, dashCount]}>
        <boxGeometry args={[0.12, 0.015, 1.1]} />
        <meshStandardMaterial color="#fbbf24" emissive="#d97706" emissiveIntensity={0.7} />
      </instancedMesh>
    </group>
  )
}

function InstancedBridgeLamps() {
  const poleRef = useRef<THREE.InstancedMesh>(null)
  const bulbRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const count = 20

  useFrame(({ clock }) => {
    const pMesh = poleRef.current
    const bMesh = bulbRef.current
    if (!pMesh || !bMesh) return
    const t = clock.getElapsedTime()
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -3.55 : 3.55
      const pairIdx = Math.floor(i / 2)
      const z = ((pairIdx * 4.2 + t * 5.2) % 42) - 28
      dummy.position.set(side, -0.3, z)
      dummy.updateMatrix()
      pMesh.setMatrixAt(i, dummy.matrix)

      dummy.position.set(side * 0.92, 1.05, z)
      dummy.updateMatrix()
      bMesh.setMatrixAt(i, dummy.matrix)
    }
    pMesh.instanceMatrix.needsUpdate = true
    bMesh.instanceMatrix.needsUpdate = true
  })

  return (
    <group>
      <instancedMesh ref={poleRef} args={[undefined, undefined, count]}>
        <cylinderGeometry args={[0.04, 0.06, 2.7, 8]} />
        <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.3} />
      </instancedMesh>
      <instancedMesh ref={bulbRef} args={[undefined, undefined, count]}>
        <sphereGeometry args={[0.11, 10, 10]} />
        <meshStandardMaterial color="#fef3c7" emissive="#fbbf24" emissiveIntensity={2.8} />
      </instancedMesh>
    </group>
  )
}

function CruisingNightCoach() {
  const coachRef = useRef<THREE.Group>(null)

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    if (coachRef.current) {
      // Gentle suspension sway + highway cruise weave
      coachRef.current.position.y = -1.16 + Math.sin(t * 3.2) * 0.015
      coachRef.current.position.x = -1.4 + Math.sin(t * 0.5) * 0.12
      coachRef.current.rotation.z = Math.sin(t * 0.5) * 0.012
    }
  })

  return (
    <group ref={coachRef} position={[-1.4, -1.16, -6.5]} rotation={[0, 0.08, 0]}>
      {/* Reflective Metallic Coach Body */}
      <RoundedBox args={[1.38, 1.15, 4.3]} radius={0.14}>
        <meshPhysicalMaterial color="#0f766e" metalness={0.65} roughness={0.18} clearcoat={1} clearcoatRoughness={0.08} />
      </RoundedBox>
      {/* Tinted Window Band */}
      <RoundedBox args={[1.41, 0.44, 3.95]} radius={0.06} position={[0, 0.22, 0]}>
        <meshPhysicalMaterial color="#091520" metalness={0.9} roughness={0.06} clearcoat={1} />
      </RoundedBox>
      {/* Gold Accent Stripe */}
      <mesh position={[0, -0.1, 0]}>
        <boxGeometry args={[1.42, 0.05, 4.2]} />
        <meshStandardMaterial color="#f59e0b" emissive="#d97706" emissiveIntensity={0.4} />
      </mesh>
      {/* Glowing Headlights + Volumetric Cone Beams */}
      {[-0.45, 0.45].map((x, i) => (
        <group key={i} position={[x, -0.28, 2.16]}>
          <mesh>
            <boxGeometry args={[0.24, 0.11, 0.05]} />
            <meshStandardMaterial color="#fef9c3" emissive="#fbbf24" emissiveIntensity={3.5} />
          </mesh>
          <mesh position={[0, -0.05, 2.1]} rotation={[-Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.65, 4.2, 16, 1, true]} />
            <meshBasicMaterial color="#fde68a" transparent opacity={0.07} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
        </group>
      ))}
      {/* Red LED Tail Lights */}
      {[-0.45, 0.45].map((x, i) => (
        <mesh key={`tl-${i}`} position={[x, -0.2, -2.16]}>
          <boxGeometry args={[0.24, 0.12, 0.05]} />
          <meshStandardMaterial color="#fecaca" emissive="#ef4444" emissiveIntensity={2.8} />
        </mesh>
      ))}
    </group>
  )
}

function ParallaxCamera() {
  const { camera } = useThree()
  useFrame(({ pointer }) => {
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, pointer.x * 0.65, 0.04)
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, 1.3 + pointer.y * 0.35, 0.04)
    camera.lookAt(0, -0.9, -8)
  })
  return null
}

export default function HeroLanding3D() {
  return (
    <div className="absolute inset-0 pointer-events-none opacity-85">
      <Canvas dpr={[1, 1.75]} camera={{ position: [0, 1.3, 6.8], fov: 46 }}>
        <fog attach="fog" args={['#060a0f', 7, 29]} />
        <ambientLight intensity={0.45} />
        <hemisphereLight args={['#14b8a6', '#090e14', 0.65]} />
        <directionalLight position={[6, 10, 4]} intensity={1.4} color="#ccfbf1" />
        <pointLight position={[-2.2, 0.5, -2]} intensity={2.2} color="#f59e0b" distance={14} />
        <Environment preset="night" />
        <ParallaxCamera />
        <GerstnerOceanShader />
        <HighwayBridgeAndMarks />
        <InstancedBridgeLamps />
        <CruisingNightCoach />
      </Canvas>
    </div>
  )
}
