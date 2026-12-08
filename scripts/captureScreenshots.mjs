import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { chromium } from 'playwright';
import { createXadenHttpServer } from '../dist-server/server/httpServer.js';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'docs', 'screenshots');

async function findFreePort() {
  return await new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 4377;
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

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: true });

  // 1. Capture Neural Core Control Center views
  const stateTmp = '.tmp-shot-state';
  const appTmp = '.tmp-shot-state/demo-preview';
  fs.rmSync(path.join(ROOT, stateTmp), { recursive: true, force: true });

  const srv = createXadenHttpServer({ workspaceRoot: ROOT, port: 0 });
  const ncPort = await srv.start();
  const ncUrl = `http://127.0.0.1:${ncPort}`;

  try {
    // Run one real deterministic project with browser QA so DAG + Delivery + Telemetry are rich
    await srv.orchestrator.startRun({
      prompt: 'Create an interactive solar system with orbital telemetry',
      targetProjectDir: appTmp,
      executionMode: 'deterministic',
      runBrowserVerification: true,
    });

    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(ncUrl, { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);

    // 3D Core Mesh screenshot
    await page.getByRole('button', { name: /INITIALIZE 3D SYNAPSE MATRIX/i }).click();
    await page.waitForTimeout(1600);
    await page.screenshot({ path: path.join(OUT_DIR, 'neural-core.png') });

    // DAG Execution Graph screenshot
    await page.getByRole('button', { name: 'DAG GRAPH' }).click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT_DIR, 'execution-graph.png') });

    // Delivery & Verification Inspector screenshot
    await page.getByRole('button', { name: 'DELIVERY' }).click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT_DIR, 'delivery-inspector.png') });

    // Adaptive 3D Studio screenshot
    await page.getByRole('button', { name: '3D STUDIO' }).click();
    await page.waitForTimeout(900);
    await page.getByRole('button', { name: 'Balanced', exact: true }).click();
    await page.getByRole('button', { name: 'CITY', exact: true }).click();
    await page.waitForTimeout(400);
    await page.getByRole('button', { name: 'SOLAR', exact: true }).click();
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(OUT_DIR, 'adaptive-studio.png') });

    await ctx.close();
  } finally {
    await srv.stop();
    fs.rmSync(path.join(ROOT, stateTmp), { recursive: true, force: true });
    fs.rmSync(path.join(ROOT, '.xaden-state'), { recursive: true, force: true });
  }

  // 2. Capture Flagship Demos
  const viteBin = path.join(ROOT, 'node_modules', '.bin', 'vite');

  // Demo 1 & Demo 2 via vite preview
  for (const [demoName, shotName] of [
    ['architectural-world', 'demo-architectural-world.png'],
    ['spatial-desktop', 'demo-spatial-desktop.png'],
  ]) {
    const demoDir = path.join(ROOT, 'demos', demoName);
    const port = await findFreePort();
    const proc = spawn(viteBin, ['preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
      cwd: demoDir,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const url = `http://127.0.0.1:${port}/`;
    try {
      await waitForHttp(url, 15_000);
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1200);
      if (demoName === 'spatial-desktop') {
        const term = page.getByTestId('os-window-terminal');
        await term.locator('input').fill('status');
        await term.getByRole('button', { name: 'Run' }).click();
        await page.waitForTimeout(400);
      }
      await page.screenshot({ path: path.join(OUT_DIR, shotName) });
      await ctx.close();
    } finally {
      proc.kill('SIGTERM');
    }
  }

  // Demo 3 (Full-Stack Commerce) via bundled server/appServer.mjs
  const demo3Dir = path.join(ROOT, 'demos', 'commerce-3d');
  const d3Port = await findFreePort();
  const d3Proc = spawn(process.execPath, [path.join(demo3Dir, 'server', 'appServer.mjs')], {
    cwd: demo3Dir,
    env: { ...process.env, PORT: String(d3Port), HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const d3Url = `http://127.0.0.1:${d3Port}/`;
  try {
    await waitForHttp(`${d3Url}api/health`, 15_000);
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(d3Url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    await page.getByRole('button', { name: '+ Add ($349)' }).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT_DIR, 'demo-commerce-3d.png') });
    await ctx.close();
  } finally {
    d3Proc.kill('SIGTERM');
    await browser.close();
  }

  console.log('SCREENSHOTS_CAPTURED:', fs.readdirSync(OUT_DIR));
}

main().catch((err) => {
  console.error('SCREENSHOT CAPTURE FAILED:', err);
  process.exit(1);
});
