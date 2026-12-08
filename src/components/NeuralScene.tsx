import React, { useRef, useMemo, useEffect, useState, useCallback, Suspense, lazy } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Html, PerformanceMonitor, AdaptiveDpr } from '@react-three/drei';
import * as THREE from 'three';
import { SPECIALISTS, SPECIALIST_ORDER } from '../data/specialists';
import { RENDER_PROFILES } from '../engine3d/capabilities';
import { createSeededRng } from '../engine3d/procedural';
import type { RenderProfileId, SpecialistId } from '../types';

const LazyBloomEffects = lazy(() => import('./BloomEffects'));

export interface NeuralSceneProps {
  selectedId: SpecialistId;
  onSelectNode: (id: SpecialistId) => void;
  autoRotate: boolean;
  activePulseNode?: SpecialistId | null;
  workingAgents?: SpecialistId[];
  reducedMotion?: boolean;
  performanceTier?: 'HIGH' | 'ECO';
  activeProfile?: RenderProfileId;
  onTierChange?: (tier: 'HIGH' | 'ECO') => void;
  onRenderTelemetry?: (metrics: { fps: number; drawCalls: number; triangles: number }) => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

const ORBITING_SPECIALISTS: readonly SpecialistId[] = SPECIALIST_ORDER.filter(
  (id) => id !== 'xaden'
);

const PARTICLES_PER_CURVE = 12;

function createCurvedPath(
  start: [number, number, number],
  end: [number, number, number]
): THREE.QuadraticBezierCurve3 {
  const vStart = new THREE.Vector3(...start);
  const vEnd = new THREE.Vector3(...end);
  const mid = new THREE.Vector3().addVectors(vStart, vEnd).multiplyScalar(0.5);
  mid.y += 0.65;
  return new THREE.QuadraticBezierCurve3(vStart, mid, vEnd);
}

// Custom Fresnel + Energy Band Core Shader (Zade)
const coreVertexShader = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vObjPos;
  void main() {
    vObjPos = position;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const coreFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uIntensity;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vObjPos;

  void main() {
    float fresnel = pow(1.0 - max(dot(normalize(vNormalView), normalize(vViewDir)), 0.0), 2.6);
    float band = smoothstep(0.55, 1.0, 0.5 + 0.5 * sin(vObjPos.y * 12.0 - uTime * 3.0 + sin(vObjPos.x * 5.0 + uTime) * 0.5));
    vec3 base = vec3(0.015, 0.035, 0.085);
    vec3 glow = uColor * (fresnel * 1.9 + band * 0.65) * uIntensity;
    gl_FragColor = vec4(base + glow, 1.0);
  }
`;

// Anti-Banding Dithered Space Backdrop Shader (Zade)
const backdropVertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const backdropFragmentShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    float radial = clamp(length(vUv - vec2(0.5)) * 1.4, 0.0, 1.0);
    vec3 centerCol = vec3(0.031, 0.062, 0.125);
    vec3 edgeCol = vec3(0.012, 0.018, 0.035);
    vec3 col = mix(centerCol, edgeCol, radial);
    // Interleaved gradient noise dither to eliminate 8-bit dark-gradient banding
    float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    col += (ign - 0.5) * (1.5 / 255.0);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const DitheredBackdrop = React.memo(() => {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: backdropVertexShader,
        fragmentShader: backdropFragmentShader,
        side: THREE.BackSide,
        depthWrite: false,
        toneMapped: false,
      }),
    []
  );

  useEffect(() => {
    return () => material.dispose();
  }, [material]);

  return (
    <mesh material={material}>
      <sphereGeometry args={[34, 24, 24]} />
    </mesh>
  );
});

// Background Particle Field with clamped delta (Damon)
const ParticleField = React.memo(({
  count = 450,
  reducedMotion = false,
}: {
  count?: number;
  reducedMotion?: boolean;
}) => {
  const pointsRef = useRef<THREE.Points | null>(null);

  const [positions, colors] = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const colorChoices = [
      new THREE.Color('#00f3ff'),
      new THREE.Color('#a855f7'),
      new THREE.Color('#10b981'),
      new THREE.Color('#3b82f6'),
      new THREE.Color('#ec4899'),
    ];

    const rng = createSeededRng(1337);
    for (let i = 0; i < count; i++) {
      const radius = 4.5 + rng() * 8.0;
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(2 * rng() - 1);

      pos[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
      pos[i * 3 + 2] = radius * Math.cos(phi);

      const c = colorChoices[Math.floor(rng() * colorChoices.length)];
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    return [pos, col];
  }, [count]);

  useFrame((_, delta) => {
    if (!pointsRef.current) return;
    const dt = Math.min(delta, 0.05);
    const speed = reducedMotion ? 0.1 : 1.0;
    pointsRef.current.rotation.y += dt * 0.025 * speed;
    pointsRef.current.rotation.x += dt * 0.008 * speed;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.045}
        vertexColors
        transparent
        opacity={0.5}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  );
});

// Xaden Central Core Sphere with Custom Fresnel GLSL Shader (Zade + Damon)
const CentralCore = React.memo(({
  isSelected,
  activeColor,
  reducedMotion,
  onClick,
}: {
  isSelected: boolean;
  activeColor: string;
  reducedMotion: boolean;
  onClick: () => void;
}) => {
  const outerRef = useRef<THREE.Mesh | null>(null);
  const innerRef = useRef<THREE.Mesh | null>(null);
  const ringRef = useRef<THREE.Mesh | null>(null);
  const groupRef = useRef<THREE.Group | null>(null);
  const shaderMatRef = useRef<THREE.ShaderMaterial | null>(null);

  const targetColor = useMemo(() => new THREE.Color(activeColor), [activeColor]);
  const initialUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#00f3ff') },
      uIntensity: { value: 1.2 },
    }),
    []
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const speed = reducedMotion ? 0.15 : 1.0;

    if (shaderMatRef.current) {
      shaderMatRef.current.uniforms.uTime.value = t * speed;
      shaderMatRef.current.uniforms.uColor.value.lerp(targetColor, 1 - Math.exp(-6 * dt));
      shaderMatRef.current.uniforms.uIntensity.value = THREE.MathUtils.damp(
        shaderMatRef.current.uniforms.uIntensity.value,
        isSelected ? 1.85 : 1.25,
        6,
        dt
      );
    }

    if (groupRef.current) {
      groupRef.current.position.y = reducedMotion ? 0 : Math.sin(t * 1.5) * 0.08;
    }
    if (outerRef.current) {
      outerRef.current.rotation.y += dt * 0.35 * speed;
      outerRef.current.rotation.x += dt * 0.15 * speed;
    }
    if (innerRef.current) {
      innerRef.current.rotation.y -= dt * 0.45 * speed;
      const s = 1 + Math.sin(t * 2.5 * speed) * (reducedMotion ? 0.015 : 0.06);
      innerRef.current.scale.setScalar(s);
    }
    if (ringRef.current) {
      ringRef.current.rotation.z += dt * 0.4 * speed;
      ringRef.current.rotation.x = Math.sin(t * 0.8 * speed) * 0.25;
    }
  });

  return (
    <group ref={groupRef} onClick={(e) => { e.stopPropagation(); onClick(); }}>
      <mesh ref={outerRef}>
        <icosahedronGeometry args={[0.98, 2]} />
        <meshStandardMaterial
          color={activeColor}
          emissive={activeColor}
          emissiveIntensity={isSelected ? 1.7 : 0.85}
          toneMapped={false}
          wireframe
          transparent
          opacity={isSelected ? 0.9 : 0.65}
        />
      </mesh>

      <mesh ref={innerRef}>
        <icosahedronGeometry args={[0.58, 3]} />
        <shaderMaterial
          ref={shaderMatRef}
          vertexShader={coreVertexShader}
          fragmentShader={coreFragmentShader}
          uniforms={initialUniforms}
          toneMapped={false}
        />
      </mesh>

      <mesh ref={ringRef}>
        <torusGeometry args={[1.3, 0.016, 12, 48]} />
        <meshBasicMaterial color={activeColor} transparent opacity={0.55} toneMapped={false} />
      </mesh>

      <Html position={[0, 1.45, 0]} center distanceFactor={8} style={{ pointerEvents: 'none' }}>
        <div className="font-mono text-center pointer-events-none select-none" style={{ whiteSpace: 'nowrap' }}>
          <span className="text-cyan font-bold text-xs tracking-wider" style={{ textShadow: '0 0 8px #00f3ff' }}>
            XADEN // ARCHITECT
          </span>
        </div>
      </Html>
    </group>
  );
});

// Single-Draw-Call Instanced Conduit Particles + Curved Bezier Lines (Damon + Zade)
const ConduitsAndParticles: React.FC<{
  selectedId: SpecialistId;
  activePulseNode?: SpecialistId | null;
  reducedMotion: boolean;
}> = React.memo(({ selectedId, activePulseNode, reducedMotion }) => {
  const instancedRef = useRef<THREE.InstancedMesh | null>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tempVec = useMemo(() => new THREE.Vector3(), []);
  const tempColor = useMemo(() => new THREE.Color(), []);

  const conduits = useMemo(
    () =>
      ORBITING_SPECIALISTS.map((id) => {
        const spec = SPECIALISTS[id];
        return {
          id,
          color: spec.color,
          curve: createCurvedPath([0, 0, 0], spec.position),
        };
      }),
    []
  );

  const lineObjects = useMemo(
    () =>
      conduits.map((c) => {
        const geo = new THREE.BufferGeometry().setFromPoints(c.curve.getPoints(28));
        const mat = new THREE.LineBasicMaterial({
          color: c.color,
          transparent: true,
          opacity: 0.26,
        });
        return new THREE.Line(geo, mat);
      }),
    [conduits]
  );

  useEffect(() => {
    return () => {
      lineObjects.forEach((lineObj) => {
        lineObj.geometry.dispose();
        (lineObj.material as THREE.Material).dispose();
      });
    };
  }, [lineObjects]);

  useEffect(() => {
    lineObjects.forEach((lineObj, i) => {
      const c = conduits[i];
      const isAct = selectedId === c.id || selectedId === 'xaden' || activePulseNode === c.id;
      (lineObj.material as THREE.LineBasicMaterial).opacity = isAct ? 0.85 : 0.26;
    });
  }, [lineObjects, conduits, selectedId, activePulseNode]);

  useEffect(() => {
    if (!instancedRef.current) return;
    let idx = 0;
    conduits.forEach((c) => {
      const isActive = selectedId === c.id || selectedId === 'xaden' || activePulseNode === c.id;
      tempColor.set(c.color).multiplyScalar(isActive ? 1.85 : 1.15);
      for (let i = 0; i < PARTICLES_PER_CURVE; i++) {
        instancedRef.current!.setColorAt(idx++, tempColor);
      }
    });
    if (instancedRef.current.instanceColor) {
      instancedRef.current.instanceColor.needsUpdate = true;
    }
  }, [conduits, selectedId, activePulseNode, tempColor]);

  const totalParticles = conduits.length * PARTICLES_PER_CURVE;

  useFrame((state) => {
    if (!instancedRef.current) return;
    const t = state.clock.elapsedTime;
    const motionScale = reducedMotion ? 0.2 : 1.0;

    let idx = 0;
    conduits.forEach((c) => {
      const isAct = selectedId === c.id || selectedId === 'xaden' || activePulseNode === c.id;
      const speed = (isAct ? 0.68 : 0.28) * motionScale;

      for (let i = 0; i < PARTICLES_PER_CURVE; i++) {
        const progress = (t * speed + i / PARTICLES_PER_CURVE) % 1.0;
        c.curve.getPoint(progress, tempVec);
        dummy.position.copy(tempVec);
        const envelope = Math.sin(progress * Math.PI);
        const scale = (isAct ? 0.055 : 0.032) * envelope;
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        instancedRef.current!.setMatrixAt(idx++, dummy.matrix);
      }
    });

    instancedRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      {lineObjects.map((lineObj, i) => (
        <primitive key={conduits[i].id} object={lineObj} />
      ))}

      <instancedMesh ref={instancedRef} args={[undefined, undefined, totalParticles]}>
        <sphereGeometry args={[1, 8, 8]} />
        <meshBasicMaterial
          color="#ffffff"
          toneMapped={false}
          blending={THREE.AdditiveBlending}
          transparent
          opacity={0.92}
          depthWrite={false}
        />
      </instancedMesh>
    </group>
  );
});

// Single Specialist Node with damped scale & emissive bloom (Damon + Zade)
const SpecialistNode = React.memo(({
  id,
  selectedId,
  onSelect,
  activePulseNode,
  reducedMotion,
}: {
  id: SpecialistId;
  selectedId: SpecialistId;
  onSelect: (id: SpecialistId) => void;
  activePulseNode?: SpecialistId | null;
  reducedMotion: boolean;
}) => {
  const specialist = SPECIALISTS[id];
  const meshRef = useRef<THREE.Mesh | null>(null);
  const innerMeshRef = useRef<THREE.Mesh | null>(null);
  const groupRef = useRef<THREE.Group | null>(null);
  const hoveredRef = useRef(false);
  const [hovered, setHovered] = useState(false);

  const isSelected = selectedId === id;
  const isPulsing = activePulseNode === id;

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const speed = reducedMotion ? 0.1 : 1.0;

    if (groupRef.current) {
      groupRef.current.position.y = reducedMotion
        ? 0
        : Math.sin(state.clock.elapsedTime * 1.5 + specialist.position[0]) * 0.07;

      const targetScale = isSelected ? 1.25 : hoveredRef.current ? 1.15 : 1.0;
      const nextScale = THREE.MathUtils.damp(groupRef.current.scale.x, targetScale, 8, dt);
      groupRef.current.scale.setScalar(nextScale);
    }

    if (meshRef.current) {
      meshRef.current.rotation.y += dt * 0.7 * speed;
      meshRef.current.rotation.z += dt * 0.35 * speed;
    }

    if (innerMeshRef.current) {
      const targetInnerScale =
        hoveredRef.current || isSelected || isPulsing
          ? 1 + Math.sin(state.clock.elapsedTime * (isPulsing ? 6 : 3.5)) * (reducedMotion ? 0.03 : 0.12)
          : 1.0;
      const nextInnerScale = THREE.MathUtils.damp(innerMeshRef.current.scale.x, targetInnerScale, 10, dt);
      innerMeshRef.current.scale.setScalar(nextInnerScale);
    }
  });

  return (
    <group
      position={specialist.position}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(id);
      }}
    >
      <group ref={groupRef}>
        <mesh
          ref={meshRef}
          onPointerOver={(e) => {
            e.stopPropagation();
            hoveredRef.current = true;
            setHovered(true);
            document.body.style.cursor = 'pointer';
          }}
          onPointerOut={() => {
            hoveredRef.current = false;
            setHovered(false);
            document.body.style.cursor = 'auto';
          }}
        >
          <octahedronGeometry args={[0.42, 1]} />
          <meshBasicMaterial
            color={specialist.color}
            wireframe
            transparent
            opacity={isSelected || hovered || isPulsing ? 0.95 : 0.5}
          />
        </mesh>

        <mesh ref={innerMeshRef}>
          <sphereGeometry args={[0.22, 14, 14]} />
          <meshStandardMaterial
            color={specialist.color}
            emissive={specialist.color}
            emissiveIntensity={isSelected || isPulsing ? 2.4 : hovered ? 1.6 : 1.1}
            toneMapped={false}
            roughness={0.2}
          />
        </mesh>

        <Html position={[0, -0.56, 0]} center distanceFactor={8} style={{ pointerEvents: 'none' }}>
          <div
            className="font-mono"
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
              userSelect: 'none',
            }}
          >
            <span
              className="font-bold text-xs"
              style={{
                color: isSelected || hovered ? '#ffffff' : specialist.color,
                textShadow: `0 0 6px ${specialist.color}`,
              }}
            >
              {specialist.name}
            </span>
            <span style={{ color: '#94a3b8', fontSize: '10px', marginTop: '1px' }}>
              {specialist.title}
            </span>
          </div>
        </Html>
      </group>
    </group>
  );
});

const RenderTelemetryReporter: React.FC<{
  onReport?: (metrics: { fps: number; drawCalls: number; triangles: number }) => void;
}> = ({ onReport }) => {
  const { gl } = useThree();
  const framesRef = useRef(0);
  const lastReportRef = useRef(0);

  useFrame((state) => {
    framesRef.current += 1;
    const now = state.clock.elapsedTime;
    if (lastReportRef.current === 0) {
      lastReportRef.current = now;
      return;
    }
    const elapsed = now - lastReportRef.current;
    if (elapsed >= 1.0 && onReport) {
      const fps = Number((framesRef.current / elapsed).toFixed(1));
      onReport({
        fps,
        drawCalls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
      });
      framesRef.current = 0;
      lastReportRef.current = now;
    }
  });

  return null;
};

export const NeuralScene: React.FC<NeuralSceneProps> = React.memo(({
  selectedId,
  onSelectNode,
  autoRotate,
  activePulseNode,
  workingAgents = [],
  reducedMotion = false,
  performanceTier = 'HIGH',
  activeProfile = 'high',
  onTierChange,
  onRenderTelemetry,
  onContextLost,
  onContextRestored,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [bloomEnabled, setBloomEnabled] = useState(true);
  const [contextLost, setContextLost] = useState(false);
  const [canvasMountKey, setCanvasMountKey] = useState(0);
  const [isVisible, setIsVisible] = useState(true);

  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const invalidateRef = useRef<(() => void) | null>(null);

  // Offscreen + tab visibility throttling (Damon)
  useEffect(() => {
    const updateVisibility = () => {
      setIsVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', updateVisibility);

    let observer: IntersectionObserver | null = null;
    if (containerRef.current && 'IntersectionObserver' in window) {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (entry) {
            setIsVisible(entry.isIntersecting && document.visibilityState === 'visible');
          }
        },
        { threshold: 0.05 }
      );
      observer.observe(containerRef.current);
    }

    return () => {
      document.removeEventListener('visibilitychange', updateVisibility);
      observer?.disconnect();
    };
  }, []);

  // WebGL context loss & restoration listeners (Warner + Ronan)
  useEffect(() => {
    const el = canvasElRef.current;
    if (!el) return;

    const handleLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
      onContextLost?.();
    };
    const handleRestored = () => {
      setContextLost(false);
      invalidateRef.current?.();
      onContextRestored?.();
    };

    el.addEventListener('webglcontextlost', handleLost);
    el.addEventListener('webglcontextrestored', handleRestored);
    return () => {
      el.removeEventListener('webglcontextlost', handleLost);
      el.removeEventListener('webglcontextrestored', handleRestored);
    };
  }, [canvasMountKey, onContextLost, onContextRestored]);

  const handleDecline = useCallback(() => {
    setBloomEnabled(false);
    onTierChange?.('ECO');
  }, [onTierChange]);

  const handleIncline = useCallback(() => {
    setBloomEnabled(true);
    onTierChange?.('HIGH');
  }, [onTierChange]);

  const profile = RENDER_PROFILES[activeProfile] ?? RENDER_PROFILES.high;
  const shouldRenderBloom =
    bloomEnabled && !reducedMotion && performanceTier === 'HIGH' && profile.bloom;
  const activeColor = SPECIALISTS[selectedId]?.color || '#00f3ff';
  const effectiveDpr: [number, number] =
    performanceTier === 'ECO' ? [1, 1] : profile.dprRange;
  const particleCount = Math.max(
    40,
    Math.round((performanceTier === 'ECO' ? 200 : 450) * profile.particleDensity)
  );

  return (
    <div
      ref={containerRef}
      className="neural-scene-container"
      style={{ width: '100%', height: '100%', position: 'relative' }}
    >
      <Canvas
        key={canvasMountKey}
        camera={{ position: [0, 0.35, 8.6], fov: 48 }}
        dpr={effectiveDpr}
        frameloop={isVisible ? 'always' : 'never'}
        gl={{
          antialias: profile.antialias && !shouldRenderBloom,
          alpha: false,
          powerPreference: activeProfile === 'low' ? 'low-power' : 'high-performance',
          preserveDrawingBuffer: false,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: profile.toneMappingExposure,
        }}
        onCreated={({ gl, scene, camera, invalidate }) => {
          canvasElRef.current = gl.domElement;
          invalidateRef.current = invalidate;
          // Pre-compile shaders to eliminate first-interaction stutter (Ronan + Damon)
          gl.compile(scene, camera);
        }}
      >
        <RenderTelemetryReporter onReport={onRenderTelemetry} />
        <PerformanceMonitor
          flipflops={3}
          onDecline={handleDecline}
          onIncline={handleIncline}
          onFallback={handleDecline}
        />
        <AdaptiveDpr pixelated={false} />

        <DitheredBackdrop />

        <ambientLight intensity={0.45} />
        <pointLight position={[10, 10, 10]} intensity={1.4} color="#00f3ff" />
        <pointLight position={[-10, -10, -10]} intensity={1.0} color="#a855f7" />
        <pointLight position={[0, 0, 0]} intensity={2.2} color={activeColor} />

        <ParticleField count={particleCount} reducedMotion={reducedMotion} />

        <CentralCore
          isSelected={selectedId === 'xaden'}
          activeColor={activeColor}
          reducedMotion={reducedMotion}
          onClick={() => onSelectNode('xaden')}
        />

        <ConduitsAndParticles
          selectedId={selectedId}
          activePulseNode={activePulseNode ?? workingAgents[0] ?? null}
          reducedMotion={reducedMotion}
        />

        {ORBITING_SPECIALISTS.map((id) => (
          <SpecialistNode
            key={id}
            id={id}
            selectedId={selectedId}
            onSelect={onSelectNode}
            activePulseNode={workingAgents.includes(id) ? id : activePulseNode}
            reducedMotion={reducedMotion}
          />
        ))}

        {shouldRenderBloom && (
          <Suspense fallback={null}>
            <LazyBloomEffects intensity={0.75} />
          </Suspense>
        )}

        <OrbitControls
          enablePan={false}
          enableDamping
          dampingFactor={0.05}
          rotateSpeed={0.65}
          zoomSpeed={0.8}
          maxDistance={12}
          minDistance={3.5}
          autoRotate={autoRotate && !reducedMotion}
          autoRotateSpeed={0.7}
        />
      </Canvas>

      {contextLost && (
        <div
          className="font-mono"
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 30,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '12px',
            background: 'rgba(5, 7, 13, 0.88)',
            backdropFilter: 'blur(8px)',
            textAlign: 'center',
            padding: '20px',
          }}
        >
          <span style={{ color: '#f59e0b', fontWeight: 700, fontSize: '0.9rem' }}>
            WEBGL CONTEXT LOST — ATTEMPTING RECOVERY
          </span>
          <button
            className="hud-btn primary"
            onClick={() => {
              setContextLost(false);
              setCanvasMountKey((k) => k + 1);
            }}
          >
            REINITIALIZE VIEWPORT
          </button>
        </div>
      )}
    </div>
  );
});

export default NeuralScene;
