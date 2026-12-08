import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { parseAgyJsonResponse } from '../server/adapters.js';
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
