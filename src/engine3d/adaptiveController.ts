import type { RenderProfileId, RenderQualityProfile } from '../core/types.js';
import { RENDER_PROFILES, RENDER_PROFILE_ORDER } from '../core/profiles.js';

export interface FrameBudgetSnapshot {
  fps: number | null;
  frameTimeP95Ms: number | null;
  profileId: RenderProfileId;
  dpr: number;
  autoAdaptEnabled: boolean;
  reason: string;
}

export class AdaptiveRenderController {
  private profileId: RenderProfileId;
  private autoAdapt: boolean;
  private dpr: number;
  private readonly frameTimesMs: number[] = [];
  private lastAdaptationAt = 0;
  private lastReason = 'Initialized';
  private readonly onProfileChange?: (profile: RenderQualityProfile, reason: string) => void;

  constructor(
    initialProfile: RenderProfileId = 'balanced',
    options: {
      autoAdapt?: boolean;
      devicePixelRatio?: number;
      onProfileChange?: (profile: RenderQualityProfile, reason: string) => void;
    } = {}
  ) {
    this.profileId = initialProfile;
    this.autoAdapt = options.autoAdapt ?? true;
    this.onProfileChange = options.onProfileChange;
    this.dpr = this.clampDpr(options.devicePixelRatio ?? 1);
  }

  getProfile(): RenderQualityProfile {
    return RENDER_PROFILES[this.profileId];
  }

  getProfileId(): RenderProfileId {
    return this.profileId;
  }

  getDpr(): number {
    return this.dpr;
  }

  setAutoAdapt(enabled: boolean): void {
    this.autoAdapt = enabled;
  }

  setProfile(profileId: RenderProfileId, reason = 'Manual override', devicePixelRatio = 1): void {
    this.profileId = profileId;
    this.dpr = this.clampDpr(devicePixelRatio);
    this.lastReason = reason;
    this.frameTimesMs.length = 0;
    this.onProfileChange?.(RENDER_PROFILES[profileId], reason);
  }

  private clampDpr(devicePixelRatio: number): number {
    const [minDpr, maxDpr] = RENDER_PROFILES[this.profileId].dprRange;
    return Math.min(maxDpr, Math.max(minDpr, devicePixelRatio));
  }

  recordFrame(deltaMs: number, nowMs = Date.now(), devicePixelRatio = 1): boolean {
    if (!Number.isFinite(deltaMs) || deltaMs <= 0 || deltaMs > 2000) {
      return false;
    }

    this.frameTimesMs.push(deltaMs);
    if (this.frameTimesMs.length > 90) {
      this.frameTimesMs.shift();
    }

    if (!this.autoAdapt || this.frameTimesMs.length < 30) {
      return false;
    }
    if (nowMs - this.lastAdaptationAt < 4000) {
      return false;
    }

    const avgMs =
      this.frameTimesMs.reduce((acc, v) => acc + v, 0) / this.frameTimesMs.length;
    const avgFps = 1000 / Math.max(1, avgMs);
    const currentIdx = RENDER_PROFILE_ORDER.indexOf(this.profileId);

    // Step down if frame rate falls below 28 FPS (frame time > 35.7ms)
    if (avgFps < 28 && currentIdx < RENDER_PROFILE_ORDER.length - 1) {
      const nextId = RENDER_PROFILE_ORDER[currentIdx + 1];
      this.lastAdaptationAt = nowMs;
      this.setProfile(
        nextId,
        `Auto-downgraded to ${nextId} (${avgFps.toFixed(1)} FPS measured)`,
        devicePixelRatio
      );
      return true;
    }

    // Step up cautiously only if sustained >= 57 FPS and not already at Ultra
    if (avgFps >= 57 && currentIdx > 1) {
      const nextId = RENDER_PROFILE_ORDER[currentIdx - 1];
      this.lastAdaptationAt = nowMs;
      this.setProfile(
        nextId,
        `Auto-upgraded to ${nextId} (${avgFps.toFixed(1)} FPS headroom)`,
        devicePixelRatio
      );
      return true;
    }

    return false;
  }

  getSnapshot(): FrameBudgetSnapshot {
    if (this.frameTimesMs.length === 0) {
      return {
        fps: null,
        frameTimeP95Ms: null,
        profileId: this.profileId,
        dpr: this.dpr,
        autoAdaptEnabled: this.autoAdapt,
        reason: this.lastReason,
      };
    }

    const sorted = [...this.frameTimesMs].sort((a, b) => a - b);
    const avgMs = sorted.reduce((a, b) => a + b, 0) / sorted.length;
    const p95Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));

    return {
      fps: Number((1000 / Math.max(1, avgMs)).toFixed(1)),
      frameTimeP95Ms: Number(sorted[p95Idx].toFixed(2)),
      profileId: this.profileId,
      dpr: this.dpr,
      autoAdaptEnabled: this.autoAdapt,
      reason: this.lastReason,
    };
  }
}
