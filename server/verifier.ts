import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { promisify } from 'node:util';
import { redactSecrets } from '../src/core/security.js';
import type { VerificationCheckResult, VerificationReport } from '../src/core/types.js';

const execFileAsync = promisify(execFile);

export interface VerificationOptions {
  runId: string;
  workspacePath: string;
  toolchainRoot: string;
  runBrowserChecks?: boolean;
  browserKind?: 'chromium' | 'firefox';
  interactiveSteps?: {
    clickButtonTexts?: string[];
    expectedSelectors?: string[];
  };
}

function resolveBin(workspacePath: string, toolchainRoot: string, binName: string): string | null {
  const candidates = [
    path.join(workspacePath, 'node_modules', '.bin', binName),
    path.join(toolchainRoot, 'node_modules', '.bin', binName),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

async function findFreePort(): Promise<number> {
  return await new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 4179;
      srv.close(() => resolve(port));
    });
  });
}

async function runCommandCheck(params: {
  name: string;
  category: VerificationCheckResult['category'];
  command: string;
  args: string[];
  cwd: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
}): Promise<VerificationCheckResult> {
  const started = Date.now();
  try {
    const { stdout, stderr } = await execFileAsync(params.command, params.args, {
      cwd: params.cwd,
      env: { ...process.env, ...params.env },
      timeout: params.timeoutMs ?? 60_000,
      maxBuffer: 4 * 1024 * 1024,
    });
    return {
      name: params.name,
      category: params.category,
      passed: true,
      durationMs: Date.now() - started,
      details: redactSecrets((stdout || stderr || 'Passed').trim().slice(0, 1000)),
      command: `${path.basename(params.command)} ${params.args.join(' ')}`,
    };
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string; message?: string };
    const combined = redactSecrets(
      [e.stdout ?? '', e.stderr ?? '', e.message ?? 'Command failed']
        .filter(Boolean)
        .join('\n')
        .trim()
    );
    return {
      name: params.name,
      category: params.category,
      passed: false,
      durationMs: Date.now() - started,
      details: combined.slice(0, 1600),
      command: `${path.basename(params.command)} ${params.args.join(' ')}`,
      errors: combined.split('\n').slice(0, 12),
    };
  }
}

export class VerificationRunner {
  async verifyWorkspace(options: VerificationOptions): Promise<VerificationReport> {
    const workspace = path.resolve(options.workspacePath);
    const toolchain = path.resolve(options.toolchainRoot);
    const checks: VerificationCheckResult[] = [];
    const pkgPath = path.join(workspace, 'package.json');
    const pkg = fs.existsSync(pkgPath)
      ? (JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
          scripts?: Record<string, string>;
        })
      : {};

    // 1. TypeScript Check
    const tscBin = resolveBin(workspace, toolchain, 'tsc');
    if (tscBin) {
      const tscArgs = fs.existsSync(path.join(workspace, 'tsconfig.app.json'))
        ? ['-b']
        : ['--noEmit'];
      checks.push(
        await runCommandCheck({
          name: 'TypeScript Type Check',
          category: 'typecheck',
          command: tscBin,
          args: tscArgs,
          cwd: workspace,
        })
      );
    }

    // 2. ESLint Check (when configured in target workspace)
    const eslintBin = resolveBin(workspace, toolchain, 'eslint');
    if (eslintBin && pkg.scripts?.lint) {
      checks.push(
        await runCommandCheck({
          name: 'ESLint Static Analysis',
          category: 'lint',
          command: eslintBin,
          args: ['.'],
          cwd: workspace,
        })
      );
    }

    // 3. Unit Tests (when tests/*.test.* exists)
    const testsDir = path.join(workspace, 'tests');
    if (fs.existsSync(testsDir)) {
      const testFiles = fs
        .readdirSync(testsDir)
        .filter((f) => f.endsWith('.test.ts') || f.endsWith('.test.mjs') || f.endsWith('.test.js'))
        .map((f) => path.join(testsDir, f));
      if (testFiles.length > 0) {
        checks.push(
          await runCommandCheck({
            name: 'Unit & Integration Tests',
            category: 'unit',
            command: process.execPath,
            args: ['--test', ...testFiles],
            cwd: workspace,
          })
        );
      }
    }

    // 4. Production Vite Build
    const viteBin = resolveBin(workspace, toolchain, 'vite');
    let buildCheck: VerificationCheckResult | null = null;
    if (viteBin && fs.existsSync(path.join(workspace, 'vite.config.ts'))) {
      buildCheck = await runCommandCheck({
        name: 'Vite Production Build',
        category: 'build',
        command: viteBin,
        args: ['build'],
        cwd: workspace,
      });
      checks.push(buildCheck);
    }

    // 5. Playwright Browser, 3D, Responsive & Performance Verification
    if (options.runBrowserChecks && viteBin && buildCheck?.passed && fs.existsSync(path.join(workspace, 'dist', 'index.html'))) {
      const browserChecks = await this.runPlaywrightVerification(
        workspace,
        viteBin,
        options
      );
      checks.push(...browserChecks);
    }

    const unresolvedFailures = checks
      .filter((c) => !c.passed)
      .map((c) => `${c.name}: ${(c.errors?.[0] ?? c.details).slice(0, 220)}`);

    return {
      runId: options.runId,
      workspacePath: workspace,
      passed: unresolvedFailures.length === 0,
      timestamp: new Date().toISOString(),
      checks,
      unresolvedFailures,
      recoveryAttempts: 0,
    };
  }

  private async runPlaywrightVerification(
    workspace: string,
    viteBin: string,
    options: VerificationOptions
  ): Promise<VerificationCheckResult[]> {
    const port = await findFreePort();
    const url = `http://127.0.0.1:${port}/`;
    const appServerPath = path.join(workspace, 'server', 'appServer.mjs');
    const preview = fs.existsSync(appServerPath)
      ? spawn('node', [appServerPath], {
          cwd: workspace,
          env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' },
          stdio: ['ignore', 'pipe', 'pipe'],
        })
      : spawn(viteBin, ['preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
          cwd: workspace,
          stdio: ['ignore', 'pipe', 'pipe'],
        });

    const results: VerificationCheckResult[] = [];
    const started = Date.now();

    try {
      await waitForHttpReady(url, 12_000);
      const pw = await import('playwright');
      const launcher = options.browserKind === 'firefox' ? pw.firefox : pw.chromium;
      const browser = await launcher.launch({ headless: true });

      try {
        const pageErrors: string[] = [];
        const consoleErrors: string[] = [];

        // Desktop verification
        const desktopContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        const page = await desktopContext.newPage();
        page.on('pageerror', (err) => pageErrors.push(err.message));
        page.on('console', (msg) => {
          if (msg.type() === 'error') consoleErrors.push(msg.text());
        });

        await page.goto(url, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(1000);

        for (const text of options.interactiveSteps?.clickButtonTexts ?? []) {
          const btn = page.locator(`button:has-text("${text}")`).first();
          if (await btn.count()) {
            await btn.click();
            await page.waitForTimeout(250);
          }
        }

        const canvasBox = await page.locator('canvas').first().boundingBox().catch(() => null);
        const bodyTextLen = await page.evaluate(`document.body.innerText.trim().length`) as number;
        const hasHorizontalOverflowDesktop = await page.evaluate(
          `document.documentElement.scrollWidth > window.innerWidth + 24`
        ) as boolean;

        const fpsStats = await page.evaluate(`(() => new Promise((resolve) => {
          let frames = 0;
          let last = performance.now();
          const start = last;
          let maxFrame = 0;
          const step = (now) => {
            frames++;
            const delta = now - last;
            if (delta > maxFrame) maxFrame = delta;
            last = now;
            if (now - start < 1000) {
              requestAnimationFrame(step);
            } else {
              const dur = Math.max(1, now - start);
              resolve({
                avgFps: Number(((frames / dur) * 1000).toFixed(1)),
                maxFrameMs: Number(maxFrame.toFixed(2)),
                frames,
              });
            }
          };
          requestAnimationFrame(step);
        }))()`) as { avgFps: number; maxFrameMs: number; frames: number };

        await desktopContext.close();

        // Mobile responsive check (390x844)
        const mobileContext = await browser.newContext({
          viewport: { width: 390, height: 844 },
          isMobile: true,
        });
        const mobilePage = await mobileContext.newPage();
        mobilePage.on('pageerror', (err) => pageErrors.push(`mobile: ${err.message}`));
        await mobilePage.goto(url, { waitUntil: 'domcontentloaded' });
        await mobilePage.waitForTimeout(700);
        const hasHorizontalOverflowMobile = await mobilePage.evaluate(
          `document.documentElement.scrollWidth > window.innerWidth + 24`
        ) as boolean;
        await mobileContext.close();

        const runtimeOk = pageErrors.length === 0 && consoleErrors.length === 0 && bodyTextLen > 0;
        results.push({
          name: 'Playwright Runtime & Console Audit',
          category: 'browser',
          passed: runtimeOk,
          durationMs: Date.now() - started,
          details: runtimeOk
            ? `Zero page errors and zero console errors on ${options.browserKind ?? 'chromium'}`
            : `Errors: ${[...pageErrors, ...consoleErrors].join(' | ')}`,
          errors: runtimeOk ? undefined : [...pageErrors, ...consoleErrors],
        });

        const canvasOk = Boolean(canvasBox && canvasBox.width > 100 && canvasBox.height > 100);
        results.push({
          name: '3D Canvas & Viewport Render Check',
          category: '3d',
          passed: canvasOk,
          durationMs: Date.now() - started,
          details: canvasOk
            ? `Canvas mounted (${Math.round(canvasBox!.width)}x${Math.round(canvasBox!.height)}px)`
            : 'Canvas not mounted or zero-sized',
          metrics: {
            canvasWidth: canvasBox ? Math.round(canvasBox.width) : 0,
            canvasHeight: canvasBox ? Math.round(canvasBox.height) : 0,
          },
          errors: canvasOk ? undefined : ['Expected live 3D canvas element with non-zero dimensions'],
        });

        const responsiveOk = !hasHorizontalOverflowDesktop && !hasHorizontalOverflowMobile;
        results.push({
          name: 'Responsive Desktop & Mobile Layout Check',
          category: 'responsive',
          passed: responsiveOk,
          durationMs: Date.now() - started,
          details: responsiveOk
            ? 'Zero horizontal overflow across 1280x800 and 390x844'
            : `Horizontal overflow detected (desktop=${hasHorizontalOverflowDesktop}, mobile=${hasHorizontalOverflowMobile})`,
          errors: responsiveOk ? undefined : ['Responsive viewport horizontal overflow detected'],
        });

        results.push({
          name: 'Browser Frame-Rate Measurement',
          category: 'performance',
          passed: fpsStats.frames > 0,
          durationMs: Date.now() - started,
          details: `Measured ${fpsStats.avgFps} FPS (max frame ${fpsStats.maxFrameMs} ms over ${fpsStats.frames} frames)`,
          metrics: {
            avgFps: fpsStats.avgFps,
            maxFrameMs: fpsStats.maxFrameMs,
            frames: fpsStats.frames,
          },
        });
      } finally {
        await browser.close();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      results.push({
        name: 'Playwright Verification Runner',
        category: 'browser',
        passed: false,
        durationMs: Date.now() - started,
        details: redactSecrets(msg),
        errors: [redactSecrets(msg)],
      });
    } finally {
      preview.kill('SIGTERM');
    }

    return results;
  }
}

async function waitForHttpReady(url: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server still booting
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for preview server at ${url}`);
}
