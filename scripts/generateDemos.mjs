import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { chromium } from 'playwright';
import { XadenOrchestrator } from '../dist-server/server/orchestrator.js';

const ROOT = process.cwd();
const DEMO_STATE_DIR = '.tmp-demo-state';

const FLAGSHIP_DEMOS = [
  {
    id: 'architectural-world',
    dir: 'demos/architectural-world',
    prompt:
      'Create an architectural visualization of a city with procedural terrain, instanced district buildings, civic landmarks, sun shadow azimuth and elevation controls, and adaptive quality profiles.',
  },
  {
    id: 'spatial-desktop',
    dir: 'demos/spatial-desktop',
    prompt:
      'Create an interactive operating-system-inspired desktop with draggable spatial windows, working terminal, persistent notes, live telemetry monitor, and adaptive 3D kernel workspace.',
  },
  {
    id: 'commerce-3d',
    dir: 'demos/commerce-3d',
    prompt:
      'Build a complete 3D e-commerce experience with procedural showcase products, finish customization, category search filter, live cart, backend order API persistence, and checkout.',
  },
];

async function findFreePort() {
  return await new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 4399;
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
      // retry until timeout
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function withPreviewServer(demoAbsDir, fn) {
  const port = await findFreePort();
  const viteBin = path.join(ROOT, 'node_modules', '.bin', 'vite');
  const child = spawn(viteBin, ['preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: demoAbsDir,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const url = `http://127.0.0.1:${port}/`;
  try {
    await waitForHttp(url, 15_000);
    return await fn(url);
  } finally {
    child.kill('SIGTERM');
  }
}

async function withCommerceServer(demoAbsDir, fn) {
  const port = await findFreePort();
  const dataFile = path.join(demoAbsDir, '.data', 'store.json');
  fs.rmSync(dataFile, { force: true });
  const child = spawn('node', [path.join(demoAbsDir, 'server', 'appServer.mjs')], {
    cwd: demoAbsDir,
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const url = `http://127.0.0.1:${port}/`;
  try {
    await waitForHttp(`${url}api/health`, 15_000);
    return await fn(url);
  } finally {
    child.kill('SIGTERM');
  }
}

async function verifyDemo1Architecture(browser, demoAbsDir) {
  return await withPreviewServer(demoAbsDir, async (url) => {
    const errors = [];
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 840 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });

    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    const canvas = await page.locator('canvas').first().boundingBox();
    assert.ok(canvas && canvas.width > 400 && canvas.height > 300, 'Demo 1 canvas missing');

    // Switch quality tiers and verify telemetry reflects change
    await page.getByRole('button', { name: 'Low', exact: true }).click();
    await page.waitForTimeout(600);
    let telText = await page.getByTestId('telemetry-bar').innerText();
    assert.match(telText, /PROFILE:\s*low/i);

    await page.getByRole('button', { name: 'Ultra', exact: true }).click();
    await page.waitForTimeout(600);
    telText = await page.getByTestId('telemetry-bar').innerText();
    assert.match(telText, /PROFILE:\s*ultra/i);

    // Focus landmark district and check inspector
    await page.getByRole('button', { name: 'Helios Civic Pavilion' }).click();
    await page.waitForTimeout(300);
    const insp = await page.getByTestId('entity-inspector').innerText();
    assert.match(insp, /Civic Plaza/);

    await ctx.close();

    // Mobile check
    const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
    const mPage = await mCtx.newPage();
    mPage.on('pageerror', (e) => errors.push(`mobile: ${e.message}`));
    await mPage.goto(url, { waitUntil: 'networkidle' });
    await mPage.waitForTimeout(500);
    const overflow = await mPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 24);
    assert.equal(overflow, false, 'Demo 1 mobile overflow');
    await mCtx.close();

    assert.deepEqual(errors, [], `Demo 1 runtime errors: ${errors.join(' | ')}`);
    return { canvas: `${Math.round(canvas.width)}x${Math.round(canvas.height)}`, mobileOverflow: false };
  });
}

async function verifyDemo2SpatialDesktop(browser, demoAbsDir) {
  return await withPreviewServer(demoAbsDir, async (url) => {
    const errors = [];
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 840 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });

    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    const canvas = await page.locator('canvas').first().boundingBox();
    assert.ok(canvas && canvas.width > 400 && canvas.height > 300, 'Demo 2 canvas missing');

    // Interactive Terminal command execution including whitespace split & profile change
    const termWin = page.getByTestId('os-window-terminal');
    await termWin.locator('input').fill('profile low');
    await termWin.getByRole('button', { name: 'Run' }).click();
    await page.waitForTimeout(600);
    const termLog = await page.getByTestId('os-terminal-log').innerText();
    assert.match(termLog, /Switched render profile to low/);
    assert.match(await page.getByTestId('telemetry-bar').innerText(), /PROFILE:\s*low/i);

    // LocalStorage-backed Notes persistence across page reload
    const notesWin = page.getByTestId('os-window-notes');
    const noteText = 'Verified spatial kernel note #42';
    await notesWin.locator('textarea').fill(noteText);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    const reloadedNote = await page.getByTestId('os-window-notes').locator('textarea').inputValue();
    assert.equal(reloadedNote, noteText, 'Notes did not persist across reload');

    // Minimize & restore window via OS Dock
    await page.getByLabel('Minimize Spatial Notes (LocalStorage)').click();
    assert.equal(await page.getByTestId('os-window-notes').count(), 0);
    await page.getByRole('navigation', { name: 'Spatial OS Taskbar' }).getByRole('button', { name: 'Notes' }).click();
    assert.equal(await page.getByTestId('os-window-notes').count(), 1);

    await ctx.close();

    // Mobile responsive check
    const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
    const mPage = await mCtx.newPage();
    mPage.on('pageerror', (e) => errors.push(`mobile: ${e.message}`));
    await mPage.goto(url, { waitUntil: 'networkidle' });
    await mPage.waitForTimeout(500);
    const overflow = await mPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 24);
    assert.equal(overflow, false, 'Demo 2 mobile overflow');
    await mCtx.close();

    assert.deepEqual(errors, [], `Demo 2 runtime errors: ${errors.join(' | ')}`);
    return { canvas: `${Math.round(canvas.width)}x${Math.round(canvas.height)}`, localStoragePersisted: true, mobileOverflow: false };
  });
}

async function verifyDemo3Commerce(browser, demoAbsDir) {
  return await withCommerceServer(demoAbsDir, async (url) => {
    const errors = [];
    // Verify API products, validation, and CORS policy directly
    const prodRes = await fetch(`${url}api/products`);
    assert.equal(prodRes.status, 200);
    const prodData = await prodRes.json();
    assert.ok(prodData.products.length >= 4);

    const badOriginRes = await fetch(`${url}api/orders`, {
      method: 'POST',
      headers: { Origin: 'https://untrusted.example.com', 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: [], total: 0 }),
    });
    assert.equal(badOriginRes.status, 403);

    const badOrderRes = await fetch(`${url}api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: [], total: 0 }),
    });
    assert.equal(badOrderRes.status, 400);

    // Full browser checkout & reload persistence
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 840 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });

    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    const canvas = await page.locator('canvas').first().boundingBox();
    assert.ok(canvas && canvas.width > 400 && canvas.height > 300, 'Demo 3 canvas missing');

    // Select category & customize finish
    await page.getByRole('button', { name: 'Violet Carbon' }).click();
    await page.getByRole('button', { name: '+ Add ($349)' }).click();
    await page.getByPlaceholder('Buyer name for order receipt...').fill('Ada Lovelace');
    await page.getByRole('button', { name: /Place Order \(\$349\)/ }).click();
    await page.waitForTimeout(400);

    const cartText = await page.getByTestId('cart-panel').innerText();
    assert.match(cartText, /Order confirmed: ord-/);

    // Reload page and confirm backend store persisted the order
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    const persisted = await page.getByTestId('persisted-orders').innerText();
    assert.match(persisted, /ord-/);
    assert.match(persisted, /\$349/);
    await ctx.close();

    // Mobile responsive check
    const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
    const mPage = await mCtx.newPage();
    mPage.on('pageerror', (e) => errors.push(`mobile: ${e.message}`));
    await mPage.goto(url, { waitUntil: 'networkidle' });
    await mPage.waitForTimeout(500);
    const overflow = await mPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 24);
    assert.equal(overflow, false, 'Demo 3 mobile overflow');
    await mCtx.close();

    assert.deepEqual(errors, [], `Demo 3 runtime errors: ${errors.join(' | ')}`);
    return { canvas: `${Math.round(canvas.width)}x${Math.round(canvas.height)}`, orderPersisted: true, mobileOverflow: false };
  });
}

async function main() {
  const mode = process.argv.includes('--mode=auto') ? 'auto' : 'deterministic';
  fs.rmSync(path.join(ROOT, DEMO_STATE_DIR), { recursive: true, force: true });
  for (const spec of FLAGSHIP_DEMOS) {
    fs.rmSync(path.join(ROOT, spec.dir), { recursive: true, force: true });
  }
  const orchestrator = new XadenOrchestrator({
    workspaceRoot: ROOT,
    stateDirName: DEMO_STATE_DIR,
  });

  const summary = {};
  for (const spec of FLAGSHIP_DEMOS) {
    console.log(`[XADEN] Generating & verifying demo: ${spec.id} -> ${spec.dir} (mode=${mode})`);
    const run = await orchestrator.startRun({
      prompt: spec.prompt,
      targetProjectDir: spec.dir,
      executionMode: mode,
      runBrowserVerification: true,
    });
    assert.equal(run.status, 'completed', `Demo ${spec.id} orchestration failed: ${run.error}`);
    assert.equal(run.verificationReport?.passed, true, `Demo ${spec.id} verification gate failed`);
    summary[spec.id] = {
      domain: run.analysis.domain,
      tasksCompleted: run.tasks.filter((t) => t.status === 'completed').length,
      initialJsBytes: run.performanceBaseline?.initialJsBytes.value,
      totalJsBytes: run.performanceBaseline?.totalJsBytes.value,
      avgFps: run.performanceBaseline?.browserAvgFps.value,
    };
  }

  const browser = await chromium.launch({ headless: true });
  try {
    summary['architectural-world'].e2e = await verifyDemo1Architecture(
      browser,
      path.join(ROOT, 'demos/architectural-world')
    );
    summary['spatial-desktop'].e2e = await verifyDemo2SpatialDesktop(
      browser,
      path.join(ROOT, 'demos/spatial-desktop')
    );
    summary['commerce-3d'].e2e = await verifyDemo3Commerce(
      browser,
      path.join(ROOT, 'demos/commerce-3d')
    );
  } finally {
    await browser.close();
    fs.rmSync(path.join(ROOT, DEMO_STATE_DIR), { recursive: true, force: true });
  }

  console.log('FLAGSHIP_DEMOS_VERIFIED:');
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error('DEMO GENERATION FAILED:', err);
  process.exit(1);
});
