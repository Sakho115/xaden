import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { AdaptiveRenderController } from '../src/engine3d/adaptiveController.js';
import { RENDER_PROFILES, RENDER_PROFILE_ORDER, recommendProfileFromCapabilities } from '../src/core/profiles.js';
import { analyzeIntent, selectTechnologyStack } from '../src/core/planner.js';
import { generateAppBlueprint } from '../src/generators/blueprint.js';
import { generateProjectFiles } from '../src/generators/scaffold.js';
import { PerformanceAnalyzer } from '../server/performance.js';

test('Device capability recommender adapts across desktop, mobile, and software GPU', () => {
  const software = recommendProfileFromCapabilities({
    webglSupported: true,
    webgl2Supported: true,
    rendererName: 'Google SwiftShader (Software)',
    hardwareConcurrency: 8,
    deviceMemoryGb: 16,
    viewportWidth: 1440,
    prefersReducedMotion: false,
    saveData: false,
    batteryLevel: 1,
    batteryCharging: true,
  });
  assert.equal(software.profile, 'low');

  const mobile = recommendProfileFromCapabilities({
    webglSupported: true,
    webgl2Supported: true,
    rendererName: 'Adreno 650',
    hardwareConcurrency: 4,
    deviceMemoryGb: 4,
    viewportWidth: 390,
    prefersReducedMotion: false,
    saveData: false,
    batteryLevel: 0.8,
    batteryCharging: false,
  });
  assert.equal(mobile.profile, 'balanced');

  const desktop = recommendProfileFromCapabilities({
    webglSupported: true,
    webgl2Supported: true,
    rendererName: 'NVIDIA RTX 4070',
    hardwareConcurrency: 12,
    deviceMemoryGb: 16,
    viewportWidth: 1920,
    prefersReducedMotion: false,
    saveData: false,
    batteryLevel: 1,
    batteryCharging: true,
  });
  assert.equal(desktop.profile, 'high');
});

test('AdaptiveRenderController downgrades profile on sustained low FPS', () => {
  const ctrl = new AdaptiveRenderController('high', { autoAdapt: true, devicePixelRatio: 2 });
  assert.equal(ctrl.getDpr(), 1.5);

  let downgraded = false;
  for (let i = 0; i < 35; i++) {
    if (ctrl.recordFrame(55, 10_000 + i * 55, 2)) {
      downgraded = true;
    }
  }
  assert.equal(downgraded, true);
  assert.equal(ctrl.getProfileId(), 'balanced');
  assert.equal(ctrl.getDpr(), 1.25);
});

test('PerformanceAnalyzer inspects real dist/ chunks and compares baselines', () => {
  const analyzer = new PerformanceAnalyzer();
  const rootDist = path.resolve(process.cwd());
  const baseline = analyzer.analyzeDist(rootDist, { label: 'neural-core-prod', buildDurationMs: 1400 });
  assert.equal(baseline.initialJsBytes.status, 'measured');
  assert.ok((baseline.initialJsBytes.value ?? 0) > 0);
  assert.ok((baseline.totalJsBytes.value ?? 0) > (baseline.initialJsBytes.value ?? 0));

  const simulatedAfter = {
    ...baseline,
    label: 'optimized',
    initialJsBytes: {
      value: Math.max(1000, (baseline.initialJsBytes.value ?? 2000) - 2048),
      status: 'measured' as const,
      source: 'test',
    },
  };
  const cmp = analyzer.compareBaselines(baseline, simulatedAfter);
  assert.equal(cmp.initialJsDeltaBytes, -2048);
});

test('All 5 render quality profiles and generated adaptive engines scale parameters strictly', () => {
  for (let i = 0; i < RENDER_PROFILE_ORDER.length - 1; i++) {
    const higher = RENDER_PROFILES[RENDER_PROFILE_ORDER[i]];
    const lower = RENDER_PROFILES[RENDER_PROFILE_ORDER[i + 1]];
    assert.ok(higher.dprRange[1] >= lower.dprRange[1]);
    assert.ok(higher.geometryDetail > lower.geometryDetail);
    assert.ok(higher.particleDensity > lower.particleDensity);
  }
  assert.equal(RENDER_PROFILES.ultra.shadows, true);
  assert.equal(RENDER_PROFILES.low.shadows, false);
  assert.equal(RENDER_PROFILES.low.demandRendering, true);

  const analysis = analyzeIntent('Create an interactive city architecture viz');
  const bp = generateAppBlueprint(analysis, selectTechnologyStack(analysis));
  const files = generateProjectFiles(bp);
  const engineSrc = files.find((f) => f.path === 'src/adaptiveEngine.ts')?.content ?? '';
  assert.match(engineSrc, /particleScale: 1/);
  assert.match(engineSrc, /particleScale: 0\.15/);
  assert.match(engineSrc, /cityRadius: 4/);
  assert.match(engineSrc, /cityRadius: 2/);
});
