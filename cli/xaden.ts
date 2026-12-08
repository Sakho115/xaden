import path from 'node:path';
import { createXadenHttpServer } from '../server/httpServer.js';
import { XadenOrchestrator } from '../server/orchestrator.js';
import type { ExecutionMode } from '../src/core/types.js';

function printHelp(): void {
  console.log(`XADEN CLI v2.6.0
Usage:
  node dist-server/cli/xaden.js <command> [options]

Commands:
  status                    Show framework, specialists, and persisted runs
  doctor                    Check Node, tsc, vite, playwright, and agy CLI availability
  server [--port 4242]      Start the Neural Core Control HTTP + SSE server
  run <prompt> [--mode auto|agy|openai-compatible|gemini-rest|deterministic] [--dir <path>] [--browser]
                            Execute a multi-agent DAG run
  resume <runId> [--browser]
                            Resume an interrupted or paused run from persisted state
  verify [--dir <path>] [--browser]
                            Run TypeScript, lint, unit, build, and Playwright checks
  benchmark [--dir <path>]  Analyze production dist bundle sizes and metrics
`);
}

function getFlagValue(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx !== -1 && idx + 1 < args.length) return args[idx + 1];
  const eq = args.find((a) => a.startsWith(`${flag}=`));
  return eq ? eq.slice(flag.length + 1) : undefined;
}

async function main(): Promise<void> {
  const [, , command, ...rest] = process.argv;
  const workspaceRoot = process.cwd();

  if (!command || command === 'help' || command === '--help') {
    printHelp();
    return;
  }

  if (command === 'server') {
    const port = Number(getFlagValue(rest, '--port') ?? process.env.XADEN_PORT ?? 4242);
    const srv = createXadenHttpServer({ workspaceRoot, port });
    const bound = await srv.start();
    console.log(`XADEN Control Server running at http://127.0.0.1:${bound}`);
    return;
  }

  const orchestrator = new XadenOrchestrator({ workspaceRoot });

  if (command === 'status') {
    const snap = orchestrator.getFullStateSnapshot();
    console.log(JSON.stringify({
      version: snap.version,
      workspaceRoot: snap.workspaceRoot,
      agyAvailable: snap.agyAvailable,
      specialists: snap.specialists.map((s) => ({
        id: s.id,
        status: s.stats.status,
        completed: s.stats.completedTasks,
        agentMarkdownPath: s.agentMarkdownPath ?? null,
      })),
      runsCount: snap.runs.length,
      activeRunId: snap.activeRun?.runId ?? null,
    }, null, 2));
    return;
  }

  if (command === 'doctor') {
    const snap = orchestrator.getFullStateSnapshot();
    const hasPlaywright = await import('playwright').then(() => true).catch(() => false);
    console.log(JSON.stringify({
      node: process.version,
      agyCliAvailable: snap.agyAvailable,
      adapters: snap.adapters,
      playwrightAvailable: hasPlaywright,
      specialistsLoaded: snap.specialists.length,
      pluginsLoaded: snap.plugins.plugins.length,
    }, null, 2));
    return;
  }

  if (command === 'run') {
    const prompt = rest.filter((a) => !a.startsWith('--')).join(' ').trim();
    if (!prompt) {
      throw new Error('run requires a prompt argument');
    }
    const mode = (getFlagValue(rest, '--mode') ?? 'auto') as ExecutionMode;
    const dir = getFlagValue(rest, '--dir');
    const browser = rest.includes('--browser');
    const result = await orchestrator.startRun({
      prompt,
      targetProjectDir: dir,
      executionMode: mode,
      runBrowserVerification: browser,
    });
    console.log(JSON.stringify(result, null, 2));
    if (result.status !== 'completed') process.exitCode = 1;
    return;
  }

  if (command === 'resume') {
    const runId = rest[0];
    if (!runId) throw new Error('resume requires <runId>');
    const browser = rest.includes('--browser');
    const result = await orchestrator.resumeRun(runId, { runBrowserVerification: browser });
    console.log(JSON.stringify(result, null, 2));
    if (result.status !== 'completed') process.exitCode = 1;
    return;
  }

  if (command === 'verify') {
    const dir = getFlagValue(rest, '--dir');
    const target = dir ? path.resolve(workspaceRoot, dir) : workspaceRoot;
    const browser = rest.includes('--browser');
    const report = await orchestrator.verifier.verifyWorkspace({
      runId: `cli-verify-${Date.now()}`,
      workspacePath: target,
      toolchainRoot: workspaceRoot,
      runBrowserChecks: browser,
    });
    console.log(JSON.stringify(report, null, 2));
    if (!report.passed) process.exitCode = 1;
    return;
  }

  if (command === 'benchmark') {
    const dir = getFlagValue(rest, '--dir');
    const target = dir ? path.resolve(workspaceRoot, dir) : workspaceRoot;
    const baseline = orchestrator.performance.analyzeDist(target, { label: 'cli-benchmark' });
    console.log(JSON.stringify(baseline, null, 2));
    return;
  }

  throw new Error(`Unknown command: ${command}`);
}

main().catch((err) => {
  console.error('XADEN CLI ERROR:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
