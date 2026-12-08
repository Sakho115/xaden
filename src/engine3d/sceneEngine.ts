import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { MeasuredValue, RenderProfileId, RenderQualityProfile } from '../core/types.js';
import { AdaptiveRenderController } from './adaptiveController.js';
import { AnimationPhysicsSystem } from './animationPhysics.js';
import { AssetRegistry } from './assets.js';
import { detectDeviceCapabilities } from './capabilities.js';
import { InteractionRig, type CameraPreset } from './interaction.js';
import { createProceduralEnvironment } from './procedural.js';

export interface EngineTelemetrySnapshot {
  fps: MeasuredValue<number>;
  frameTimeP95Ms: MeasuredValue<number>;
  drawCalls: MeasuredValue<number>;
  triangles: MeasuredValue<number>;
  geometries: MeasuredValue<number>;
  textures: MeasuredValue<number>;
  activeProfile: RenderProfileId;
  dpr: number;
  backend: 'webgpu' | 'webgl2' | 'webgl1' | 'unavailable';
  contextLost: boolean;
}

export class UniversalSceneEngine {
  readonly container: HTMLElement;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly controls: OrbitControls;
  readonly adaptive: AdaptiveRenderController;
  readonly interaction: InteractionRig;
  readonly physics: AnimationPhysicsSystem;
  readonly assets: AssetRegistry;

  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly resizeObserver: ResizeObserver | null = null;
  private readonly intersectionObserver: IntersectionObserver | null = null;
  private readonly envTexture: THREE.Texture;

  private rafId: number | null = null;
  private lastFrameMs = 0;
  private lastRenderMs = 0;
  private renderDirty = true;
  private isVisible = true;
  private contextLost = false;
  private disposed = false;
  private backendKind: 'webgpu' | 'webgl2' | 'webgl1' | 'unavailable' = 'webgl2';
  private frameHooks: ((dt: number, elapsed: number) => void)[] = [];
  private elapsedSeconds = 0;

  constructor(
    container: HTMLElement,
    options: {
      initialProfile?: RenderProfileId;
      autoAdapt?: boolean;
      cameraPosition?: [number, number, number];
      cameraTarget?: [number, number, number];
      presets?: CameraPreset[];
      backgroundHex?: string;
      fogHex?: string;
      onProfileChange?: (profile: RenderQualityProfile, reason: string) => void;
    } = {}
  ) {
    this.container = container;
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.adaptive = new AdaptiveRenderController(options.initialProfile ?? 'balanced', {
      autoAdapt: options.autoAdapt ?? true,
      devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
      onProfileChange: (profile, reason) => {
        this.applyProfile(profile);
        options.onProfileChange?.(profile, reason);
      },
    });

    const profile = this.adaptive.getProfile();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(options.backgroundHex ?? '#050814');
    if (options.fogHex) {
      this.scene.fog = new THREE.FogExp2(options.fogHex, 0.025);
    }

    this.camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 200);
    const camPos = options.cameraPosition ?? [0, 4.5, 9.5];
    this.camera.position.set(...camPos);

    this.renderer = new THREE.WebGLRenderer({
      antialias: profile.antialias,
      powerPreference: profile.id === 'low' ? 'low-power' : 'high-performance',
      alpha: false,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.adaptive.getDpr());
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = profile.toneMappingExposure;
    this.renderer.shadowMap.enabled = profile.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.backendKind = this.renderer.capabilities.isWebGL2 ? 'webgl2' : 'webgl1';

    container.appendChild(this.renderer.domElement);

    this.envTexture = createProceduralEnvironment(this.renderer);
    this.scene.environment = this.envTexture;

    this.hemiLight = new THREE.HemisphereLight('#7dd3fc', '#0f172a', 0.65);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#ffffff', 1.65);
    this.sunLight.position.set(8, 14, 10);
    this.sunLight.castShadow = profile.shadows;
    if (profile.shadowMapSize > 0) {
      this.sunLight.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
    }
    this.scene.add(this.sunLight);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.maxDistance = 60;
    this.controls.minDistance = 1.5;
    if (options.cameraTarget) {
      this.controls.target.set(...options.cameraTarget);
    }
    this.controls.addEventListener('change', () => {
      this.requestRender();
    });

    this.assets = new AssetRegistry();
    this.physics = new AnimationPhysicsSystem();
    this.interaction = new InteractionRig({
      container,
      camera: this.camera,
      presets: options.presets,
      onRequestRender: () => this.requestRender(),
      onEnableOrbit: (enabled) => {
        this.controls.enabled = enabled;
      },
    });

    this.interaction.subscribe((evt) => {
      if (evt.type === 'camera-preset') {
        this.setCameraView(evt.payload.position, evt.payload.target);
      }
    });

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(container);
    }

    if (typeof IntersectionObserver !== 'undefined') {
      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (entry) {
            this.isVisible =
              entry.isIntersecting && document.visibilityState === 'visible';
            if (this.isVisible) this.requestRender();
          }
        },
        { threshold: 0.05 }
      );
      this.intersectionObserver.observe(container);
    }

    document.addEventListener('visibilitychange', this.handleVisibility);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    if (!options.initialProfile) {
      void detectDeviceCapabilities().then((caps) => {
        if (!this.disposed) {
          this.adaptive.setProfile(
            caps.recommendedProfile,
            caps.tierReason,
            caps.devicePixelRatio
          );
        }
      });
    }

    this.startLoop();
  }

  onFrame(cb: (dt: number, elapsed: number) => void): () => void {
    this.frameHooks.push(cb);
    return () => {
      this.frameHooks = this.frameHooks.filter((fn) => fn !== cb);
    };
  }

  setCameraView(position: [number, number, number], target: [number, number, number]): void {
    this.camera.position.set(...position);
    this.controls.target.set(...target);
    this.controls.update();
    this.requestRender();
  }

  requestRender(): void {
    this.renderDirty = true;
  }

  applyProfile(profile: RenderQualityProfile): void {
    this.renderer.setPixelRatio(this.adaptive.getDpr());
    this.renderer.shadowMap.enabled = profile.shadows;
    this.sunLight.castShadow = profile.shadows;
    this.renderer.toneMappingExposure = profile.toneMappingExposure;
    this.requestRender();
  }

  getTelemetrySnapshot(): EngineTelemetrySnapshot {
    const budget = this.adaptive.getSnapshot();
    const info = this.renderer.info;

    return {
      fps:
        budget.fps !== null
          ? { value: budget.fps, status: 'measured', source: 'requestAnimationFrame' }
          : { value: null, status: 'unavailable', source: 'requestAnimationFrame' },
      frameTimeP95Ms:
        budget.frameTimeP95Ms !== null
          ? { value: budget.frameTimeP95Ms, status: 'measured', source: 'requestAnimationFrame' }
          : { value: null, status: 'unavailable', source: 'requestAnimationFrame' },
      drawCalls: {
        value: info.render.calls,
        status: 'measured',
        source: 'WebGLRenderer.info.render.calls',
      },
      triangles: {
        value: info.render.triangles,
        status: 'measured',
        source: 'WebGLRenderer.info.render.triangles',
      },
      geometries: {
        value: info.memory.geometries,
        status: 'measured',
        source: 'WebGLRenderer.info.memory.geometries',
      },
      textures: {
        value: info.memory.textures,
        status: 'measured',
        source: 'WebGLRenderer.info.memory.textures',
      },
      activeProfile: budget.profileId,
      dpr: budget.dpr,
      backend: this.backendKind,
      contextLost: this.contextLost,
    };
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.requestRender();
  }

  private readonly handleVisibility = (): void => {
    this.isVisible = document.visibilityState === 'visible';
    if (this.isVisible) {
      this.lastFrameMs = performance.now();
      this.requestRender();
    }
  };

  private readonly handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
  };

  private readonly handleContextRestored = (): void => {
    this.contextLost = false;
    this.requestRender();
  };

  private startLoop(): void {
    this.lastFrameMs = performance.now();
    this.lastRenderMs = this.lastFrameMs;

    const tick = (now: number): void => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);

      if (!this.isVisible || this.contextLost) {
        this.lastFrameMs = now;
        return;
      }

      const rawDeltaMs = now - this.lastFrameMs;
      this.lastFrameMs = now;
      const profile = this.adaptive.getProfile();
      const minIntervalMs = 1000 / Math.max(1, profile.animationRateHz);

      if (now - this.lastRenderMs < minIntervalMs * 0.85) {
        return;
      }

      if (profile.demandRendering && !this.renderDirty && this.physics.isPaused()) {
        return;
      }

      this.lastRenderMs = now;
      const dt = Math.min(rawDeltaMs / 1000, 0.05);
      this.elapsedSeconds += dt;

      this.physics.step(dt);
      for (const hook of this.frameHooks) {
        hook(dt, this.elapsedSeconds);
      }

      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      this.renderDirty = false;

      const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
      this.adaptive.recordFrame(rawDeltaMs, now, dpr);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
    }

    this.resizeObserver?.disconnect();
    this.intersectionObserver?.disconnect();
    document.removeEventListener('visibilitychange', this.handleVisibility);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.interaction.dispose();
    this.controls.dispose();
    this.assets.dispose();
    this.envTexture.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          mat?.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
