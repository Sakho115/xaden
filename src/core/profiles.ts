import type { RenderProfileId, RenderQualityProfile } from './types.js';

export const RENDER_PROFILES: Record<RenderProfileId, RenderQualityProfile> = {
  ultra: {
    id: 'ultra',
    label: 'Ultra',
    dprRange: [1, 2],
    shadows: true,
    shadowMapSize: 2048,
    antialias: true,
    postProcessing: true,
    bloom: true,
    particleDensity: 1.0,
    geometryDetail: 1.0,
    textureScale: 1.0,
    maxPointLights: 6,
    animationRateHz: 60,
    demandRendering: false,
    preferWebGPU: true,
    toneMappingExposure: 1.05,
  },
  high: {
    id: 'high',
    label: 'High',
    dprRange: [1, 1.5],
    shadows: true,
    shadowMapSize: 1024,
    antialias: true,
    postProcessing: true,
    bloom: true,
    particleDensity: 0.75,
    geometryDetail: 0.85,
    textureScale: 1.0,
    maxPointLights: 4,
    animationRateHz: 60,
    demandRendering: false,
    preferWebGPU: true,
    toneMappingExposure: 1.0,
  },
  balanced: {
    id: 'balanced',
    label: 'Balanced',
    dprRange: [1, 1.25],
    shadows: true,
    shadowMapSize: 512,
    antialias: true,
    postProcessing: false,
    bloom: false,
    particleDensity: 0.5,
    geometryDetail: 0.65,
    textureScale: 0.75,
    maxPointLights: 3,
    animationRateHz: 60,
    demandRendering: false,
    preferWebGPU: false,
    toneMappingExposure: 1.0,
  },
  performance: {
    id: 'performance',
    label: 'Performance',
    dprRange: [0.85, 1.0],
    shadows: false,
    shadowMapSize: 0,
    antialias: false,
    postProcessing: false,
    bloom: false,
    particleDensity: 0.3,
    geometryDetail: 0.45,
    textureScale: 0.5,
    maxPointLights: 2,
    animationRateHz: 30,
    demandRendering: false,
    preferWebGPU: false,
    toneMappingExposure: 1.0,
  },
  low: {
    id: 'low',
    label: 'Low',
    dprRange: [0.75, 1.0],
    shadows: false,
    shadowMapSize: 0,
    antialias: false,
    postProcessing: false,
    bloom: false,
    particleDensity: 0.15,
    geometryDetail: 0.25,
    textureScale: 0.25,
    maxPointLights: 1,
    animationRateHz: 24,
    demandRendering: true,
    preferWebGPU: false,
    toneMappingExposure: 1.0,
  },
};

export const RENDER_PROFILE_ORDER: readonly RenderProfileId[] = [
  'ultra',
  'high',
  'balanced',
  'performance',
  'low',
] as const;

export function recommendProfileFromCapabilities(cap: {
  webglSupported: boolean;
  webgl2Supported: boolean;
  rendererName: string | null;
  hardwareConcurrency: number | null;
  deviceMemoryGb: number | null;
  viewportWidth: number;
  prefersReducedMotion: boolean;
  saveData: boolean | null;
  batteryLevel: number | null;
  batteryCharging: boolean | null;
}): { profile: RenderProfileId; reason: string } {
  if (!cap.webglSupported) {
    return { profile: 'low', reason: 'WebGL unavailable; forcing minimal fallback profile' };
  }

  const rendererLower = (cap.rendererName ?? '').toLowerCase();
  const isSoftwareGpu =
    /swiftshader|llvmpipe|software|mesa offscreen|microsoft basic render/.test(rendererLower);

  if (isSoftwareGpu) {
    return {
      profile: 'low',
      reason: `Software WebGL rasterizer detected (${cap.rendererName}); using Low profile for responsiveness`,
    };
  }

  if (cap.saveData) {
    return { profile: 'low', reason: 'Browser Save-Data mode active; minimizing GPU & asset budget' };
  }

  if (cap.batteryLevel !== null && cap.batteryLevel < 0.2 && cap.batteryCharging === false) {
    return {
      profile: 'performance',
      reason: `Low battery (${Math.round(cap.batteryLevel * 100)}%, unplugged); selecting Performance profile`,
    };
  }

  if (cap.prefersReducedMotion) {
    return {
      profile: 'balanced',
      reason: 'prefers-reduced-motion active; capping post-processing and animation density',
    };
  }

  const mem = cap.deviceMemoryGb;
  const cores = cap.hardwareConcurrency;
  const isMobileViewport = cap.viewportWidth > 0 && cap.viewportWidth < 768;

  if ((mem !== null && mem <= 2) || (cores !== null && cores <= 2)) {
    return {
      profile: 'low',
      reason: `Constrained device hardware (mem=${mem ?? 'n/a'}GB, cores=${cores ?? 'n/a'})`,
    };
  }

  if (isMobileViewport || (mem !== null && mem <= 4) || !cap.webgl2Supported) {
    return {
      profile: 'balanced',
      reason: `Mobile or mid-tier hardware profile (viewport=${cap.viewportWidth}px, mem=${mem ?? 'n/a'}GB)`,
    };
  }

  if ((cores !== null && cores >= 8) && (mem === null || mem >= 8)) {
    return {
      profile: 'high',
      reason: `Capable multi-core WebGL2 hardware (${cores} cores); defaulting to High profile`,
    };
  }

  return {
    profile: 'balanced',
    reason: 'Defaulting to Balanced cross-device profile',
  };
}
