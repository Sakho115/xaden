import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { PerformanceAnalyzer } from '../dist-server/server/performance.js';

const ROOT = process.cwd();

async function findFreePort() {
  return await new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 4388;
      srv.close(() => resolve(port));
    });
  });
}

async function waitForHttp(url, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function withServer(cmd, args, cwd, urlBuilder, extraEnv = {}) {
  const port = await findFreePort();
  const child = spawn(cmd, args(port), {
    cwd,
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', ...extraEnv },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const url = urlBuilder(port);
  try {
    await waitForHttp(url, 15_000);
    return { port, url, close: () => child.kill('SIGTERM') };
  } catch (err) {
    child.kill('SIGTERM');
    throw err;
  }
}

async function sampleFrames(page, durationMs = 2000) {
  return await page.evaluate(async (ms) => {
    return await new Promise((resolve) => {
      const deltas = [];
      let last = performance.now();
      const start = last;
      const tick = (now) => {
        const dt = now - last;
        last = now;
        if (dt > 0 && dt < 2000) deltas.push(dt);
        if (now - start < ms) {
          requestAnimationFrame(tick);
        } else {
          const sorted = [...deltas].sort((a, b) => a - b);
          const avgMs = deltas.length ? deltas.reduce((a, b) => a + b, 0) / deltas.length : 0;
          const p95Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
          resolve({
            frames: deltas.length,
            avgFps: avgMs > 0 ? Number((1000 / avgMs).toFixed(1)) : 0,
            p95FrameMs: sorted.length ? Number(sorted[p95Idx].toFixed(2)) : 0,
            maxFrameMs: sorted.length ? Number(sorted[sorted.length - 1].toFixed(2)) : 0,
          });
        }
      };
      requestAnimationFrame(tick);
    });
  }, durationMs);
}

async function probeWebGlRenderer(browser) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const info = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return { webgl: false, renderer: 'unavailable', vendor: 'unavailable' };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      webgl: true,
      renderer: ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER)),
      vendor: ext ? String(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL)) : String(gl.getParameter(gl.VENDOR)),
    };
  });
  await ctx.close();
  return info;
}

function measureCommandMs(cmd, args, cwd = ROOT) {
  const start = Date.now();
  execFileSync(cmd, args, { cwd, stdio: 'pipe' });
  return Date.now() - start;
}

async function main() {
  const viteBin = path.join(ROOT, 'node_modules', '.bin', 'vite');
  const tscBin = path.join(ROOT, 'node_modules', '.bin', 'tsc');

  console.log('[BENCH] Measuring Neural Core production build & unit tests...');
  const buildDurationMs = measureCommandMs('npm', ['run', 'build'], ROOT);
  const unitTestDurationMs = measureCommandMs(
    process.execPath,
    ['--test', ...fs.readdirSync(path.join(ROOT, 'dist-server/tests')).filter((f) => f.endsWith('.test.js')).map((f) => `dist-server/tests/${f}`)],
    ROOT
  );

  // Ensure each demo has an up-to-date production dist build
  const demoNames = ['architectural-world', 'spatial-desktop', 'commerce-3d'];
  const demoBuilds = {};
  const analyzer = new PerformanceAnalyzer();

  for (const name of demoNames) {
    const dir = path.join(ROOT, 'demos', name);
    const ms = measureCommandMs(tscBin, ['--noEmit'], dir) + measureCommandMs(viteBin, ['build'], dir);
    const baseline = analyzer.analyzeDist(dir, { label: `demo-${name}`, buildDurationMs: ms });
    demoBuilds[name] = {
      buildDurationMs: ms,
      initialJsBytes: baseline.initialJsBytes.value ?? 0,
      totalJsBytes: baseline.totalJsBytes.value ?? 0,
      savedDeferredBytes: (baseline.totalJsBytes.value ?? 0) - (baseline.initialJsBytes.value ?? 0),
      totalAssetBytes: baseline.totalAssetBytes.value ?? 0,
    };
  }

  const neuralCoreDist = analyzer.analyzeDist(ROOT, {
    label: 'neural-core-prod',
    buildDurationMs,
  });

  const browser = await chromium.launch({ headless: true });
  const glInfo = await probeWebGlRenderer(browser);
  const isSoftwareGl = /swiftshader|llvmpipe|softpipe/i.test(glInfo.renderer);

  // 1. Measure Neural Core Control Center cold vs deferred JS and 3D Studio profile matrix
  const neuralSrv = await withServer(
    viteBin,
    (port) => ['preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    ROOT,
    (port) => `http://127.0.0.1:${port}/`
  );

  let neuralMetrics;
  try {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 840 } });
    const page = await ctx.newPage();
    let coldJsBytes = 0;
    let deferredJsBytes = 0;
    let phase = 'cold';

    page.on('response', async (res) => {
      if (!res.url().endsWith('.js')) return;
      const body = await res.body().catch(() => null);
      if (!body) return;
      if (phase === 'cold') coldJsBytes += body.length;
      else deferredJsBytes += body.length;
    });

    await page.goto(neuralSrv.url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
    const navTiming = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      return nav
        ? {
            domContentLoadedMs: Math.round(nav.domContentLoadedEventEnd),
            loadEventMs: Math.round(nav.loadEventEnd),
          }
        : { domContentLoadedMs: 0, loadEventMs: 0 };
    });

    phase = 'deferred';
    await page.getByRole('button', { name: '3D STUDIO' }).click();
    await page.waitForTimeout(1200);

    const studioProfiles = {};
    for (const label of ['Ultra', 'Balanced', 'Low']) {
      await page.getByRole('button', { name: label, exact: true }).click();
      await page.waitForTimeout(500);
      studioProfiles[label.toLowerCase()] = await sampleFrames(page, 1800);
    }
    await ctx.close();

    // Mobile check on Neural Core
    const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
    const mPage = await mCtx.newPage();
    await mPage.goto(neuralSrv.url, { waitUntil: 'networkidle' });
    await mPage.waitForTimeout(400);
    await mPage.getByRole('button', { name: '3D STUDIO' }).click();
    await mPage.waitForTimeout(900);
    const mobileFrames = await sampleFrames(mPage, 1500);
    const mobileOverflow = await mPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 24);
    await mCtx.close();

    neuralMetrics = {
      coldJsBytes,
      deferredStudioJsBytes: deferredJsBytes,
      domContentLoadedMs: navTiming.domContentLoadedMs,
      loadEventMs: navTiming.loadEventMs,
      studioProfilesDesktop: studioProfiles,
      mobileStudio: { ...mobileFrames, mobileOverflow },
    };
  } finally {
    neuralSrv.close();
  }

  // 2. Measure Flagship Demos across desktop & mobile
  const demoRuntime = {};
  for (const name of demoNames) {
    const dir = path.join(ROOT, 'demos', name);
    const isCommerce = name === 'commerce-3d';
    const srv = isCommerce
      ? await withServer(process.execPath, () => [path.join(dir, 'server/appServer.mjs')], dir, (p) => `http://127.0.0.1:${p}/`)
      : await withServer(viteBin, (p) => ['preview', '--host', '127.0.0.1', '--port', String(p), '--strictPort'], dir, (p) => `http://127.0.0.1:${p}/`);

    try {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 840 } });
      const page = await ctx.newPage();
      await page.goto(srv.url, { waitUntil: 'networkidle' });
      await page.waitForTimeout(800);

      const profiles = {};
      for (const label of ['Ultra', 'Balanced', 'Low']) {
        await page.getByRole('button', { name: label, exact: true }).click();
        await page.waitForTimeout(450);
        profiles[label.toLowerCase()] = await sampleFrames(page, 1600);
      }
      await ctx.close();

      const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
      const mPage = await mCtx.newPage();
      await mPage.goto(srv.url, { waitUntil: 'networkidle' });
      await mPage.waitForTimeout(700);
      const mobileSample = await sampleFrames(mPage, 1400);
      const mobileOverflow = await mPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 24);
      await mCtx.close();

      demoRuntime[name] = {
        ...demoBuilds[name],
        desktopProfiles: profiles,
        mobileBalanced: { ...mobileSample, mobileOverflow },
      };
    } finally {
      srv.close();
    }
  }

  await browser.close();

  const report = {
    generatedAt: new Date().toISOString(),
    environment: {
      os: `${os.type()} ${os.release()} (${os.arch()})`,
      node: process.version,
      cpuModel: os.cpus()[0]?.model ?? 'unknown',
      cpuCores: os.cpus().length,
      totalMemMb: Math.round(os.totalmem() / (1024 * 1024)),
      playwrightBrowser: 'chromium-headless',
      webglRenderer: glInfo.renderer,
      webglVendor: glInfo.vendor,
      softwareRasterized: isSoftwareGl,
    },
    neuralCore: {
      buildDurationMs,
      unitTestDurationMs,
      initialJsBytes: neuralCoreDist.initialJsBytes.value ?? 0,
      totalJsBytes: neuralCoreDist.totalJsBytes.value ?? 0,
      savedDeferredJsBytes: (neuralCoreDist.totalJsBytes.value ?? 0) - (neuralCoreDist.initialJsBytes.value ?? 0),
      totalAssetBytes: neuralCoreDist.totalAssetBytes.value ?? 0,
      oversizedChunks: neuralCoreDist.oversizedChunks,
      ...neuralMetrics,
    },
    demos: demoRuntime,
  };

  fs.writeFileSync(path.join(ROOT, 'BENCHMARKS.json'), JSON.stringify(report, null, 2) + '\n');

  const md = [
    '# XADEN Reproducible Performance Benchmarks',
    '',
    `Generated: \`${report.generatedAt}\` via \`npm run benchmark\``,
    '',
    '## Environment',
    `- **OS**: ${report.environment.os}`,
    `- **CPU**: ${report.environment.cpuModel} (${report.environment.cpuCores} cores, ${report.environment.totalMemMb} MB RAM)`,
    `- **Runtime**: Node ${report.environment.node}, Playwright Chromium Headless`,
    `- **WebGL Renderer**: \`${report.environment.webglRenderer}\` (Software Rasterized: ${report.environment.softwareRasterized})`,
    '',
    '> [!NOTE]',
    '> Browser FPS and P95 frame times below were measured on headless Chromium. In CI / headless Linux environments without GPU passthrough, Chromium uses software WebGL rasterization (`SwiftShader`); physical discrete/integrated GPU hardware achieves substantially higher absolute throughput, while relative profile deltas (`Ultra` vs `Low`) demonstrate adaptive throttling and workload reduction.',
    '',
    '## Neural Core Control Center (`dist/`)',
    '- **Full Build (`tsc -b && tsc server && vite build`)**: ' + `${report.neuralCore.buildDurationMs} ms`,
    `- **Unit & Integration Test Suite**: ${report.neuralCore.unitTestDurationMs} ms`,
    `- **Cold Initial JS Transferred (before clicking 3D)**: ${(report.neuralCore.coldJsBytes / 1024).toFixed(1)} KB`,
    `- **Deferred 3D JS Chunk Transfer (on Studio activation)**: ${(report.neuralCore.deferredStudioJsBytes / 1024).toFixed(1)} KB`,
    `- **Total Static Dist JS**: ${(report.neuralCore.totalJsBytes / 1024).toFixed(1)} KB (Total Assets: ${(report.neuralCore.totalAssetBytes / 1024).toFixed(1)} KB)`,
    `- **Chunks > 500 KB**: ${report.neuralCore.oversizedChunks.join(', ') || 'None'}`,
    '',
    '| Profile | Desktop FPS | P95 Frame (ms) |',
    '| --- | ---: | ---: |',
    `| Ultra | ${report.neuralCore.studioProfilesDesktop.ultra.avgFps} | ${report.neuralCore.studioProfilesDesktop.ultra.p95FrameMs} |`,
    `| Balanced | ${report.neuralCore.studioProfilesDesktop.balanced.avgFps} | ${report.neuralCore.studioProfilesDesktop.balanced.p95FrameMs} |`,
    `| Low | ${report.neuralCore.studioProfilesDesktop.low.avgFps} | ${report.neuralCore.studioProfilesDesktop.low.p95FrameMs} |`,
    `| Mobile (390x844, Auto) | ${report.neuralCore.mobileStudio.avgFps} | ${report.neuralCore.mobileStudio.p95FrameMs} |`,
    '',
    '## Flagship Demos (`demos/*`)',
    '',
    '| Demo | Build (ms) | Initial JS (KB) | Total JS (KB) | Ultra FPS | Balanced FPS | Low FPS | Mobile FPS | Mobile Overflow |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |',
    ...demoNames.map((n) => {
      const d = report.demos[n];
      return `| \`${n}\` | ${d.buildDurationMs} | ${(d.initialJsBytes / 1024).toFixed(1)} | ${(d.totalJsBytes / 1024).toFixed(1)} | ${d.desktopProfiles.ultra.avgFps} | ${d.desktopProfiles.balanced.avgFps} | ${d.desktopProfiles.low.avgFps} | ${d.mobileBalanced.avgFps} | ${d.mobileBalanced.mobileOverflow} |`;
    }),
    '',
    '## Reproduce Locally',
    '```bash',
    'npm run demos',
    'npm run benchmark',
    '```',
    '',
  ].join('\n');

  fs.writeFileSync(path.join(ROOT, 'BENCHMARKS.md'), md);
  console.log('[BENCH] Wrote BENCHMARKS.json and BENCHMARKS.md successfully.');
}

main().catch((err) => {
  console.error('BENCHMARK FAILED:', err);
  process.exit(1);
});
