import type { DeviceCapabilities, MeasuredValue } from '../core/types.js';
import {
  RENDER_PROFILES,
  RENDER_PROFILE_ORDER,
  recommendProfileFromCapabilities,
} from '../core/profiles.js';

export { RENDER_PROFILES, RENDER_PROFILE_ORDER, recommendProfileFromCapabilities };

interface NavigatorWithExtras extends Navigator {
  deviceMemory?: number;
  connection?: {
    effectiveType?: string;
    saveData?: boolean;
  };
  getBattery?: () => Promise<{ level: number; charging: boolean }>;
}

function unavail<T>(source: string): MeasuredValue<T> {
  return { value: null, status: 'unavailable', source };
}

export async function detectDeviceCapabilities(): Promise<DeviceCapabilities> {
  const now = new Date().toISOString();
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return {
      detectedAt: now,
      webglSupported: false,
      webgl2Supported: false,
      webgpuSupported: false,
      rendererName: unavail('non-browser'),
      vendorName: unavail('non-browser'),
      maxTextureSize: unavail('non-browser'),
      hardwareConcurrency: unavail('non-browser'),
      deviceMemoryGb: unavail('non-browser'),
      devicePixelRatio: 1,
      viewportWidth: 0,
      viewportHeight: 0,
      prefersReducedMotion: false,
      networkEffectiveType: unavail('non-browser'),
      saveData: unavail('non-browser'),
      batteryLevel: unavail('non-browser'),
      batteryCharging: unavail('non-browser'),
      recommendedProfile: 'low',
      tierReason: 'Headless/non-DOM runtime detected',
    };
  }

  const nav = navigator as NavigatorWithExtras;
  const canvas = document.createElement('canvas');
  let webgl2: WebGL2RenderingContext | null;
  let webgl1: WebGLRenderingContext | null = null;

  try {
    webgl2 = canvas.getContext('webgl2') as WebGL2RenderingContext | null;
    if (!webgl2) {
      webgl1 = (canvas.getContext('webgl') ||
        canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    }
  } catch {
    webgl2 = null;
    webgl1 = null;
  }

  const gl = webgl2 || webgl1;
  const webglSupported = Boolean(gl);
  const webgl2Supported = Boolean(webgl2);

  let rendererName: MeasuredValue<string> = unavail('webgl-context');
  let vendorName: MeasuredValue<string> = unavail('webgl-context');
  let maxTextureSize: MeasuredValue<number> = unavail('webgl-context');

  if (gl) {
    try {
      const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number | null;
      if (typeof maxTex === 'number') {
        maxTextureSize = { value: maxTex, status: 'measured', source: 'gl.MAX_TEXTURE_SIZE' };
      }
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) {
        const r = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) as string | null;
        const v = gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) as string | null;
        if (r) rendererName = { value: r, status: 'measured', source: 'WEBGL_debug_renderer_info' };
        if (v) vendorName = { value: v, status: 'measured', source: 'WEBGL_debug_renderer_info' };
      } else {
        const r = gl.getParameter(gl.RENDERER) as string | null;
        const v = gl.getParameter(gl.VENDOR) as string | null;
        if (r) rendererName = { value: r, status: 'measured', source: 'gl.RENDERER' };
        if (v) vendorName = { value: v, status: 'measured', source: 'gl.VENDOR' };
      }
    } catch {
      // Browser privacy settings may restrict parameter inspection
    }
  }

  let webgpuSupported = false;
  const navGpu = (nav as { gpu?: { requestAdapter?: () => Promise<unknown | null> } }).gpu;
  if (navGpu && typeof navGpu.requestAdapter === 'function') {
    try {
      const adapter = await navGpu.requestAdapter();
      webgpuSupported = Boolean(adapter);
    } catch {
      webgpuSupported = false;
    }
  }

  const hardwareConcurrency: MeasuredValue<number> =
    typeof nav.hardwareConcurrency === 'number'
      ? { value: nav.hardwareConcurrency, status: 'measured', source: 'navigator.hardwareConcurrency' }
      : unavail('navigator.hardwareConcurrency');

  const deviceMemoryGb: MeasuredValue<number> =
    typeof nav.deviceMemory === 'number'
      ? { value: nav.deviceMemory, status: 'measured', source: 'navigator.deviceMemory' }
      : unavail('navigator.deviceMemory');

  const networkEffectiveType: MeasuredValue<string> = nav.connection?.effectiveType
    ? { value: nav.connection.effectiveType, status: 'measured', source: 'navigator.connection' }
    : unavail('navigator.connection');

  const saveData: MeasuredValue<boolean> =
    typeof nav.connection?.saveData === 'boolean'
      ? { value: nav.connection.saveData, status: 'measured', source: 'navigator.connection' }
      : unavail('navigator.connection');

  let batteryLevel: MeasuredValue<number> = unavail('navigator.getBattery');
  let batteryCharging: MeasuredValue<boolean> = unavail('navigator.getBattery');
  if (typeof nav.getBattery === 'function') {
    try {
      const battery = await nav.getBattery();
      batteryLevel = { value: battery.level, status: 'measured', source: 'navigator.getBattery' };
      batteryCharging = { value: battery.charging, status: 'measured', source: 'navigator.getBattery' };
    } catch {
      // Battery API denied or unsupported
    }
  }

  const prefersReducedMotion =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;

  const viewportWidth = window.innerWidth || 0;
  const viewportHeight = window.innerHeight || 0;

  const rec = recommendProfileFromCapabilities({
    webglSupported,
    webgl2Supported,
    rendererName: rendererName.value,
    hardwareConcurrency: hardwareConcurrency.value,
    deviceMemoryGb: deviceMemoryGb.value,
    viewportWidth,
    prefersReducedMotion,
    saveData: saveData.value,
    batteryLevel: batteryLevel.value,
    batteryCharging: batteryCharging.value,
  });

  return {
    detectedAt: now,
    webglSupported,
    webgl2Supported,
    webgpuSupported,
    rendererName,
    vendorName,
    maxTextureSize,
    hardwareConcurrency,
    deviceMemoryGb,
    devicePixelRatio: window.devicePixelRatio || 1,
    viewportWidth,
    viewportHeight,
    prefersReducedMotion,
    networkEffectiveType,
    saveData,
    batteryLevel,
    batteryCharging,
    recommendedProfile: rec.profile,
    tierReason: rec.reason,
  };
}
