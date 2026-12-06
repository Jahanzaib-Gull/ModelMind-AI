"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Float, Line, Sparkles } from "@react-three/drei";
import * as THREE from "three";

interface PointerRef {
  x: number;
  y: number;
}

const INPUT_NODES: [number, number, number][] = [
  [-4.2, 1.5, -0.8],
  [-4.4, 0.4, 0.9],
  [-4.1, -0.7, -0.4],
  [-4.3, -1.6, 0.7],
];

const SENSOR_NODES: [number, number, number][] = [
  [-2.1, 1.1, 0.4],
  [-2.2, 0.0, -0.6],
  [-2.1, -1.1, 0.3],
];

const AGENT_CORE: [number, number, number] = [0, 0, 0];

const SEARCH_NODES: [number, number, number][] = [
  [2.1, 1.15, -0.3],
  [2.2, 0.0, 0.7],
  [2.1, -1.15, -0.4],
];

const OUTPUT_MODELS: [number, number, number][] = [
  [4.1, 1.25, 0.2],
  [4.3, 0.0, -0.35],
  [4.0, -1.25, 0.4],
];

function buildCurves(): THREE.CatmullRomCurve3[] {
  const curves: THREE.CatmullRomCurve3[] = [];
  INPUT_NODES.forEach((inp, i) => {
    const sensor = SENSOR_NODES[i % SENSOR_NODES.length];
    const mid1: [number, number, number] = [
      (inp[0] + sensor[0]) * 0.5,
      (inp[1] + sensor[1]) * 0.5 + (i % 2 === 0 ? 0.3 : -0.3),
      (inp[2] + sensor[2]) * 0.5,
    ];
    curves.push(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(...inp),
        new THREE.Vector3(...mid1),
        new THREE.Vector3(...sensor),
        new THREE.Vector3(...AGENT_CORE),
      ])
    );
  });

  SEARCH_NODES.forEach((search, i) => {
    const out = OUTPUT_MODELS[i % OUTPUT_MODELS.length];
    const mid2: [number, number, number] = [
      (search[0] + out[0]) * 0.5,
      (search[1] + out[1]) * 0.5 + (i % 2 === 0 ? -0.25 : 0.25),
      (search[2] + out[2]) * 0.5,
    ];
    curves.push(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(...AGENT_CORE),
        new THREE.Vector3(...search),
        new THREE.Vector3(...mid2),
        new THREE.Vector3(...out),
      ])
    );
  });

  return curves;
}

function NeuralNetworkScene({ pointer, isDark }: { pointer: React.MutableRefObject<PointerRef>; isDark: boolean }) {
  const groupRef = useRef<THREE.Group>(null);
  const coreOuterRef = useRef<THREE.Mesh>(null);
  const coreInnerRef = useRef<THREE.Mesh>(null);
  const ringARef = useRef<THREE.Mesh>(null);
  const ringBRef = useRef<THREE.Mesh>(null);
  const pulsesRef = useRef<THREE.InstancedMesh>(null);
  const floatParticlesRef = useRef<THREE.InstancedMesh>(null);

  const { camera } = useThree();
  const curves = useMemo(() => buildCurves(), []);
  const curveLines = useMemo(() => curves.map((c) => c.getPoints(36).map((p) => [p.x, p.y, p.z] as [number, number, number])), [curves]);

  const pulseSeeds = useMemo(
    () =>
      Array.from({ length: 28 }, (_, idx) => ({
        curveIndex: idx % curves.length,
        offset: (idx / 28) * 1.0,
        speed: 0.16 + (idx % 5) * 0.035,
        scale: 0.045 + (idx % 3) * 0.015,
      })),
    [curves.length]
  );

  const rawDataSeeds = useMemo(
    () =>
      Array.from({ length: 36 }, (_, idx) => ({
        x: -6.0 + (idx % 9) * 0.35,
        y: ((idx % 7) - 3) * 0.65,
        z: ((idx % 5) - 2) * 0.55,
        phase: idx * 0.45,
        speed: 0.4 + (idx % 4) * 0.12,
      })),
    []
  );

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tempPos = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;

    const targetCamX = pointer.current.x * 0.75 + Math.sin(t * 0.18) * 0.35;
    const targetCamY = pointer.current.y * 0.45 + Math.cos(t * 0.22) * 0.2;
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetCamX, Math.min(1, delta * 2.5));
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetCamY, Math.min(1, delta * 2.5));
    camera.lookAt(0, 0, 0);

    if (groupRef.current) {
      groupRef.current.rotation.y = THREE.MathUtils.lerp(
        groupRef.current.rotation.y,
        pointer.current.x * 0.14 + Math.sin(t * 0.14) * 0.06,
        Math.min(1, delta * 2.0)
      );
      groupRef.current.rotation.x = THREE.MathUtils.lerp(
        groupRef.current.rotation.x,
        -pointer.current.y * 0.08,
        Math.min(1, delta * 2.0)
      );
    }

    if (coreOuterRef.current) {
      coreOuterRef.current.rotation.y += delta * 0.28;
      coreOuterRef.current.rotation.x += delta * 0.14;
    }
    if (coreInnerRef.current) {
      coreInnerRef.current.rotation.y -= delta * 0.42;
      const pulse = 1 + Math.sin(t * 2.2) * 0.08;
      coreInnerRef.current.scale.setScalar(pulse);
    }
    if (ringARef.current) {
      ringARef.current.rotation.z += delta * 0.35;
      ringARef.current.rotation.x = Math.PI / 3 + Math.sin(t * 0.4) * 0.12;
    }
    if (ringBRef.current) {
      ringBRef.current.rotation.z -= delta * 0.28;
      ringBRef.current.rotation.y = Math.PI / 4 + Math.cos(t * 0.35) * 0.12;
    }

    if (pulsesRef.current) {
      pulseSeeds.forEach((seed, idx) => {
        const u = (seed.offset + t * seed.speed) % 1;
        curves[seed.curveIndex].getPointAt(u, tempPos);
        dummy.position.copy(tempPos);
        const edgeFade = Math.sin(u * Math.PI);
        dummy.scale.setScalar(seed.scale * (0.65 + edgeFade * 0.7));
        dummy.updateMatrix();
        pulsesRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      pulsesRef.current.instanceMatrix.needsUpdate = true;
    }

    if (floatParticlesRef.current) {
      rawDataSeeds.forEach((p, idx) => {
        const drift = ((t * p.speed + p.phase) % 2.4) / 2.4;
        dummy.position.set(
          p.x + drift * 1.4,
          p.y + Math.sin(t * 0.8 + p.phase) * 0.18,
          p.z + Math.cos(t * 0.7 + p.phase) * 0.16
        );
        dummy.rotation.set(t * 0.6 + p.phase, t * 0.4, 0);
        dummy.scale.setScalar(0.055 * (1 - drift * 0.35));
        dummy.updateMatrix();
        floatParticlesRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      floatParticlesRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  const bgHex = isDark ? "#050811" : "#f2f5fc";

  return (
    <>
      <color attach="background" args={[bgHex]} />
      <fog attach="fog" args={[bgHex, 8, 20]} />
      <ambientLight intensity={isDark ? 0.45 : 0.9} />
      <pointLight position={[0, 2.5, 4]} intensity={2.6} color="#6366f1" />
      <pointLight position={[-4, -2, 3]} intensity={1.8} color="#22d3ee" />
      <pointLight position={[4, 1.5, 3]} intensity={2.0} color="#8b5cf6" />

      <Sparkles
        count={45}
        scale={[12, 6, 6]}
        size={1.6}
        speed={0.25}
        opacity={isDark ? 0.35 : 0.25}
        color={isDark ? "#22d3ee" : "#4f46e5"}
      />

      <group ref={groupRef}>
        {curveLines.map((pts, i) => (
          <Line
            key={i}
            points={pts}
            color={i < INPUT_NODES.length ? (isDark ? "#22d3ee" : "#0891b2") : isDark ? "#818cf8" : "#4f46e5"}
            transparent
            opacity={isDark ? 0.3 : 0.38}
            lineWidth={1.15}
          />
        ))}

        {INPUT_NODES.map((pos, idx) => (
          <Float key={`in-${idx}`} speed={1.5} rotationIntensity={0.2} floatIntensity={0.35}>
            <mesh position={pos}>
              <boxGeometry args={[0.16, 0.16, 0.16]} />
              <meshStandardMaterial color="#22d3ee" emissive="#0891b2" emissiveIntensity={0.9} roughness={0.2} />
            </mesh>
          </Float>
        ))}

        {SENSOR_NODES.map((pos, idx) => (
          <mesh key={`sens-${idx}`} position={pos}>
            <sphereGeometry args={[0.13, 18, 18]} />
            <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={1.1} />
          </mesh>
        ))}

        <group position={AGENT_CORE}>
          <mesh ref={coreOuterRef}>
            <icosahedronGeometry args={[0.92, 1]} />
            <meshStandardMaterial
              color="#6366f1"
              emissive="#4f46e5"
              emissiveIntensity={0.85}
              wireframe
              transparent
              opacity={0.75}
            />
          </mesh>
          <mesh ref={coreInnerRef}>
            <octahedronGeometry args={[0.45, 0]} />
            <meshStandardMaterial
              color="#22d3ee"
              emissive="#22d3ee"
              emissiveIntensity={1.5}
              roughness={0.15}
              metalness={0.4}
            />
          </mesh>
          <mesh ref={ringARef}>
            <torusGeometry args={[1.32, 0.015, 12, 64]} />
            <meshBasicMaterial color="#6366f1" transparent opacity={0.55} />
          </mesh>
          <mesh ref={ringBRef}>
            <torusGeometry args={[1.56, 0.012, 12, 64]} />
            <meshBasicMaterial color="#06b6d4" transparent opacity={0.42} />
          </mesh>
        </group>

        {SEARCH_NODES.map((pos, idx) => (
          <mesh key={`srch-${idx}`} position={pos}>
            <dodecahedronGeometry args={[0.15, 0]} />
            <meshStandardMaterial color="#a78bfa" emissive="#7c3aed" emissiveIntensity={1.0} />
          </mesh>
        ))}

        {OUTPUT_MODELS.map((pos, idx) => (
          <Float key={`out-${idx}`} speed={1.8} rotationIntensity={0.4} floatIntensity={0.4}>
            <group position={pos}>
              <mesh>
                <octahedronGeometry args={[idx === 0 ? 0.28 : 0.21, 0]} />
                <meshStandardMaterial
                  color={idx === 0 ? "#10b981" : "#6366f1"}
                  emissive={idx === 0 ? "#059669" : "#4f46e5"}
                  emissiveIntensity={1.25}
                  metalness={0.5}
                  roughness={0.2}
                />
              </mesh>
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.34, 0.37, 32]} />
                <meshBasicMaterial
                  color={idx === 0 ? "#10b981" : "#6366f1"}
                  side={THREE.DoubleSide}
                  transparent
                  opacity={0.5}
                />
              </mesh>
            </group>
          </Float>
        ))}

        <instancedMesh ref={pulsesRef} args={[undefined, undefined, pulseSeeds.length]}>
          <sphereGeometry args={[1, 12, 12]} />
          <meshBasicMaterial color={isDark ? "#67e8f9" : "#0891b2"} />
        </instancedMesh>

        <instancedMesh ref={floatParticlesRef} args={[undefined, undefined, rawDataSeeds.length]}>
          <boxGeometry args={[1, 1, 1]} />
          <meshBasicMaterial color={isDark ? "#818cf8" : "#4f46e5"} transparent opacity={0.7} />
        </instancedMesh>
      </group>
    </>
  );
}

export default function HeroScene3D({ inView }: { inView: boolean }) {
  const pointer = useRef<PointerRef>({ x: 0, y: 0 });
  const isDarkRef = useRef(true);
  const [isDark, setIsDark] = useState(true);

  useEffect(() => {
    const syncTheme = () => {
      const dark = document.documentElement.dataset.theme !== "light";
      isDarkRef.current = dark;
      setIsDark(dark);
    };
    syncTheme();
    const obs = new MutationObserver(syncTheme);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    const onPointerMove = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => {
      obs.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
    };
  }, []);

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <Canvas
        dpr={[1, 1.75]}
        camera={{ position: [0, 0, 7.6], fov: 46 }}
        frameloop={inView ? "always" : "never"}
        gl={{ antialias: true, powerPreference: "high-performance", alpha: false }}
      >
        <NeuralNetworkScene pointer={pointer} isDark={isDark} />
      </Canvas>
      <div className="absolute inset-0 bg-gradient-to-b from-[var(--bg-canvas)]/45 via-transparent to-[var(--bg-canvas)]" />
      <div className="absolute inset-0 bg-gradient-to-r from-[var(--bg-canvas)]/90 via-[var(--bg-canvas)]/35 to-[var(--bg-canvas)]/65" />
    </div>
  );
}
