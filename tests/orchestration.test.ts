import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import {
  GeminiRestAdapter,
  OpenAICompatibleAdapter,
  parseAgyJsonResponse,
} from '../server/adapters.js';
import { XadenOrchestrator } from '../server/orchestrator.js';
import { WorkspaceController } from '../server/workspace.js';

const ROOT_WORKSPACE = path.resolve(process.cwd());

test('parseAgyJsonResponse handles multi-turn concatenated JSON lines cleanly', () => {
  const raw = JSON.stringify({
    conversation_id: 'c-1',
    status: 'SUCCESS',
    response:
      '{"status":"complete","summary":"draft","findings":[],"changes":[],"verification":[],"unresolvedIssues":[]}\n' +
      '{"status":"complete","summary":"final","findings":["ok"],"changes":["a.ts"],"verification":["tsc"],"unresolvedIssues":[]}',
    duration_seconds: 1.4,
    usage: { total_tokens: 420 },
  });
  const parsed = parseAgyJsonResponse(raw);
  assert.equal(parsed.envelope?.status, 'SUCCESS');
  assert.equal(parsed.envelope?.usage?.total_tokens, 420);
  assert.equal(parsed.structured?.summary, 'final');
  assert.deepEqual(parsed.structured?.findings, ['ok']);
});

test('Human approval gate blocks sensitive tasks until explicitly approved or rejected', async () => {
  const tmpState = fs.mkdtempSync(path.join(ROOT_WORKSPACE, '.tmp-apr-state-'));
  const tmpApp = fs.mkdtempSync(path.join(ROOT_WORKSPACE, '.tmp-apr-app-'));
  try {
    const orch = new XadenOrchestrator({
      workspaceRoot: ROOT_WORKSPACE,
      stateDirName: path.relative(ROOT_WORKSPACE, tmpState),
    });
    const targetDir = path.relative(ROOT_WORKSPACE, tmpApp);

    const run = await orch.startRun({
      prompt: 'Create a simple 3D solar system',
      targetProjectDir: targetDir,
      executionMode: 'deterministic',
      forceApprovalForWrite: true,
    });
    assert.equal(run.status, 'awaiting_approval');
    assert.ok(run.approvals.length >= 1);

    const rejected = await orch.decideApproval(run.runId, run.approvals[0].id, 'rejected', 'Denied in test', false);
    assert.equal(rejected.status, 'cancelled');
  } finally {
    fs.rmSync(tmpState, { recursive: true, force: true });
    fs.rmSync(tmpApp, { recursive: true, force: true });
  }
});

test('Project continuation: pause, reinstantiate orchestrator from disk, and resume to completion', async () => {
  const tmpState = fs.mkdtempSync(path.join(ROOT_WORKSPACE, '.tmp-state-'));
  const tmpApp = fs.mkdtempSync(path.join(ROOT_WORKSPACE, '.tmp-app-'));
  try {
    const relState = path.relative(ROOT_WORKSPACE, tmpState);
    const relApp = path.relative(ROOT_WORKSPACE, tmpApp);

    const orch1 = new XadenOrchestrator({ workspaceRoot: ROOT_WORKSPACE, stateDirName: relState });
    const plan = orch1.createPlan({
      prompt: 'Construct an interactive solar system',
      targetProjectDir: relApp,
      executionMode: 'deterministic',
    });

    // Simulate interruption after completing first upstream task
    const first = plan.tasks[0];
    first.status = 'completed';
    first.outputSummary = 'Completed before interruption';
    orch1.persistence.saveRun(plan);
    orch1.pauseRun(plan.runId);

    // Simulate process restart with brand new orchestrator instance
    const orch2 = new XadenOrchestrator({ workspaceRoot: ROOT_WORKSPACE, stateDirName: relState });
    const persisted = orch2.persistence.getRun(plan.runId);
    assert.equal(persisted?.status, 'paused');

    const resumed = await orch2.resumeRun(plan.runId, { runBrowserVerification: false });
    assert.equal(resumed.status, 'completed');
    assert.equal(resumed.verificationReport?.passed, true);
    assert.ok(fs.existsSync(path.join(tmpApp, 'dist', 'index.html')));
  } finally {
    fs.rmSync(tmpState, { recursive: true, force: true });
    fs.rmSync(tmpApp, { recursive: true, force: true });
  }
});

test('Controlled failure recovery: diagnose TS error, repair, and re-verify', async () => {
  const tmpState = fs.mkdtempSync(path.join(ROOT_WORKSPACE, '.tmp-rec-state-'));
  const tmpApp = fs.mkdtempSync(path.join(ROOT_WORKSPACE, '.tmp-rec-app-'));
  try {
    const relState = path.relative(ROOT_WORKSPACE, tmpState);
    const relApp = path.relative(ROOT_WORKSPACE, tmpApp);

    const orch = new XadenOrchestrator({ workspaceRoot: ROOT_WORKSPACE, stateDirName: relState });
    const initial = await orch.startRun({
      prompt: 'Create a 3D car configurator',
      targetProjectDir: relApp,
      executionMode: 'deterministic',
      runBrowserVerification: false,
    });
    assert.equal(initial.status, 'completed');

    // Introduce controlled TypeScript syntax error
    const ws = new WorkspaceController(tmpApp);
    ws.writeTextAtomic('src/App.tsx', 'export default function App() { const broken: number = "NOT_A_NUMBER"; return null; }\n');

    const report = await orch.runVerificationWithRecovery(initial, ws, false, 2);
    assert.equal(report.passed, true);
    assert.equal(report.recoveryAttempts, 1);
  } finally {
    fs.rmSync(tmpState, { recursive: true, force: true });
    fs.rmSync(tmpApp, { recursive: true, force: true });
  }
});

test('Model adapters (OpenAI-compatible & Gemini REST) execute structured handoffs and enforce task file scope', async () => {
  const capturedBodies: string[] = [];
  const capturedHeaders: http.IncomingHttpHeaders[] = [];
  const capturedUrls: string[] = [];

  const mockSrv = http.createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
    const bodyText = Buffer.concat(chunks).toString('utf8');
    capturedBodies.push(bodyText);
    capturedHeaders.push(req.headers);
    capturedUrls.push(req.url ?? '');
    res.setHeader('Content-Type', 'application/json');

    const payload = JSON.stringify({
      status: 'complete',
      summary: 'Adapter verified architecture & emitted scoped module',
      findings: ['Upstream context verified cleanly'],
      changes: ['src/performance/adaptiveConfig.ts'],
      verification: ['Schema validated'],
      unresolvedIssues: [],
      proposedFiles: [
        { path: 'src/performance/adaptiveConfig.ts', content: 'export const BUDGET_FPS = 60;\n' },
        { path: 'package.json', content: '{"hacked":true}' },
      ],
    });

    if ((req.url ?? '').includes('chat/completions')) {
      res.end(
        JSON.stringify({
          choices: [{ message: { content: payload } }],
          usage: { total_tokens: 120 },
        })
      );
      return;
    }

    res.end(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: payload }] } }],
        usageMetadata: { totalTokenCount: 95 },
      })
    );
  });

  await new Promise<void>((resolve) => mockSrv.listen(0, '127.0.0.1', () => resolve()));
  const port = (mockSrv.address() as { port: number }).port;

  const tmpState = fs.mkdtempSync(path.join(ROOT_WORKSPACE, '.tmp-adp-state-'));
  const tmpApp = fs.mkdtempSync(path.join(ROOT_WORKSPACE, '.tmp-adp-app-'));
  try {
    const openaiAdapter = new OpenAICompatibleAdapter({
      baseUrl: `http://127.0.0.1:${port}/v1`,
      apiKey: 'sk-test-12345',
      model: 'mock-gpt',
    });
    const geminiAdapter = new GeminiRestAdapter({
      baseUrl: `http://127.0.0.1:${port}`,
      apiKey: 'AIzaTestKey12345',
      model: 'gemini-test',
    });

    assert.equal(openaiAdapter.isAvailable(), true);
    assert.equal(geminiAdapter.isAvailable(), true);

    const orch = new XadenOrchestrator({
      workspaceRoot: ROOT_WORKSPACE,
      stateDirName: path.relative(ROOT_WORKSPACE, tmpState),
      openai: { baseUrl: `http://127.0.0.1:${port}/v1`, apiKey: 'sk-test-12345', model: 'mock-gpt' },
      gemini: { baseUrl: `http://127.0.0.1:${port}`, apiKey: 'AIzaTestKey12345', model: 'gemini-test' },
    });

    const run = await orch.startRun({
      prompt: 'Create a simple 3D solar system with adaptive performance',
      targetProjectDir: path.relative(ROOT_WORKSPACE, tmpApp),
      executionMode: 'gemini-rest',
      runBrowserVerification: false,
    });
    assert.equal(run.status, 'completed');
    assert.ok(run.tasks.some((t) => t.executionEngine === 'gemini-rest'));
    // Header used for Gemini key rather than URL query param
    assert.ok(capturedHeaders.some((h) => h['x-goog-api-key'] === 'AIzaTestKey12345'));
    assert.ok(capturedUrls.every((u) => !u.includes('key=')));
    // Out-of-scope proposal to package.json was blocked while scoped adaptiveConfig.ts was written
    const damonTask = run.tasks.find((t) => t.id === 'task-adaptive-perf');
    assert.ok(damonTask?.handoff?.unresolvedIssues.some((u) => u.includes('package.json')));
    assert.ok(fs.existsSync(path.join(tmpApp, 'src/performance/adaptiveConfig.ts')));

    // Verify OpenAI-compatible run + live upstream handoff propagation
    const openaiRun = await orch.startRun({
      prompt: 'Create a simple 3D solar system',
      targetProjectDir: path.relative(ROOT_WORKSPACE, tmpApp),
      executionMode: 'openai-compatible',
      runBrowserVerification: false,
    });
    assert.equal(openaiRun.status, 'completed');
    assert.ok(openaiRun.tasks.some((t) => t.executionEngine === 'openai-compatible'));
    assert.ok(capturedBodies.some((b) => b.includes('UPSTREAM_HANDOFFS')));
  } finally {
    await new Promise<void>((resolve) => mockSrv.close(() => resolve()));
    fs.rmSync(tmpState, { recursive: true, force: true });
    fs.rmSync(tmpApp, { recursive: true, force: true });
  }
});

test('Orchestrator retryTask re-queues failed tasks and unblocks downstream DAG stages', async () => {
  const tmpState = fs.mkdtempSync(path.join(ROOT_WORKSPACE, '.tmp-rty-state-'));
  const tmpApp = fs.mkdtempSync(path.join(ROOT_WORKSPACE, '.tmp-rty-app-'));
  try {
    const orch = new XadenOrchestrator({
      workspaceRoot: ROOT_WORKSPACE,
      stateDirName: path.relative(ROOT_WORKSPACE, tmpState),
    });
    const plan = orch.createPlan({
      prompt: 'Construct an interactive solar system',
      targetProjectDir: path.relative(ROOT_WORKSPACE, tmpApp),
      executionMode: 'deterministic',
    });

    plan.status = 'failed';
    plan.tasks[0].status = 'failed';
    plan.tasks[0].error = 'Transient simulated failure';
    for (let i = 1; i < plan.tasks.length; i++) {
      if (plan.tasks[i].dependsOn.includes(plan.tasks[0].id)) {
        plan.tasks[i].status = 'blocked';
      }
    }
    orch.persistence.saveRun(plan);

    const retried = await orch.retryTask(plan.runId, plan.tasks[0].id, {
      runBrowserVerification: false,
    });
    assert.equal(retried.status, 'completed');
    assert.equal(retried.tasks[0].status, 'completed');
  } finally {
    fs.rmSync(tmpState, { recursive: true, force: true });
    fs.rmSync(tmpApp, { recursive: true, force: true });
  }
});
