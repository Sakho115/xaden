import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { URL } from 'node:url';
import { redactSecrets } from '../src/core/security.js';
import type { ExecutionMode, RenderProfileId, SpecialistDefinition } from '../src/core/types.js';
import { XadenOrchestrator, type OrchestratorEvent } from './orchestrator.js';

export interface HttpServerOptions {
  workspaceRoot: string;
  port?: number;
  host?: string;
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function sendJson(res: http.ServerResponse, status: number, data: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.end(JSON.stringify(data));
}

async function readJsonBody<T>(req: http.IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > 1024 * 1024) {
      throw new Error('Request payload exceeds 1 MB limit');
    }
    chunks.push(buf);
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) return {} as T;
  return JSON.parse(text) as T;
}

export function createXadenHttpServer(options: HttpServerOptions) {
  const orchestrator = new XadenOrchestrator({ workspaceRoot: options.workspaceRoot });
  const sseClients = new Set<http.ServerResponse>();
  const distDir = path.join(path.resolve(options.workspaceRoot), 'dist');

  const broadcast = (evt: OrchestratorEvent): void => {
    const line = `event: ${evt.type}\ndata: ${JSON.stringify(evt.payload)}\n\n`;
    for (const client of sseClients) {
      if (!client.writableEnded) {
        client.write(line);
      }
    }
  };
  orchestrator.on('event', broadcast);

  const telemetryInterval = setInterval(() => {
    if (sseClients.size > 0) {
      broadcast({ type: 'telemetry', payload: orchestrator.getTelemetry() });
    }
  }, 2500);
  telemetryInterval.unref();

  const server = http.createServer(async (req, res) => {
    const method = req.method ?? 'GET';
    const urlObj = new URL(req.url ?? '/', 'http://127.0.0.1');
    const pathname = urlObj.pathname;

    if (method === 'OPTIONS') {
      res.statusCode = 204;
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.end();
      return;
    }

    try {
      if (pathname === '/api/health' && method === 'GET') {
        sendJson(res, 200, {
          ok: true,
          version: '2.6.0',
          agyAvailable: orchestrator.agyAdapter.isAvailable(),
          workspaceRoot: orchestrator.workspaceRoot,
        });
        return;
      }

      if (pathname === '/api/state' && method === 'GET') {
        sendJson(res, 200, orchestrator.getFullStateSnapshot());
        return;
      }

      if (pathname === '/api/events' && method === 'GET') {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.write(`event: state\ndata: ${JSON.stringify(orchestrator.getFullStateSnapshot())}\n\n`);
        sseClients.add(res);
        req.on('close', () => {
          sseClients.delete(res);
        });
        return;
      }

      if (pathname === '/api/runs' && method === 'POST') {
        const body = await readJsonBody<{
          prompt: string;
          targetProjectDir?: string;
          executionMode?: ExecutionMode;
          runBrowserVerification?: boolean;
          forceApprovalForWrite?: boolean;
        }>(req);
        const run = orchestrator.launchRunInBackground({
          prompt: body.prompt,
          targetProjectDir: body.targetProjectDir,
          executionMode: body.executionMode ?? 'auto',
          runBrowserVerification: body.runBrowserVerification ?? true,
          forceApprovalForWrite: body.forceApprovalForWrite ?? false,
        });
        sendJson(res, 202, { run });
        return;
      }

      const runMatch = pathname.match(/^\/api\/runs\/([^/]+)\/(pause|resume|cancel|rollback)$/);
      if (runMatch && method === 'POST') {
        const [, runId, action] = runMatch;
        if (action === 'pause') {
          sendJson(res, 200, { run: orchestrator.pauseRun(runId) });
        } else if (action === 'cancel') {
          sendJson(res, 200, { run: orchestrator.cancelRun(runId) });
        } else if (action === 'resume') {
          const run = await orchestrator.resumeRun(runId, { runBrowserVerification: true });
          sendJson(res, 200, { run });
        } else if (action === 'rollback') {
          const body = await readJsonBody<{ checkpointId: string }>(req);
          sendJson(res, 200, { run: orchestrator.rollbackRun(runId, body.checkpointId) });
        }
        return;
      }

      const approvalMatch = pathname.match(/^\/api\/runs\/([^/]+)\/approvals\/([^/]+)$/);
      if (approvalMatch && method === 'POST') {
        const [, runId, approvalId] = approvalMatch;
        const body = await readJsonBody<{ decision: 'approved' | 'rejected'; note?: string }>(req);
        const run = await orchestrator.decideApproval(runId, approvalId, body.decision, body.note, true);
        sendJson(res, 200, { run });
        return;
      }

      if (pathname === '/api/projects/verify' && method === 'POST') {
        const body = await readJsonBody<{
          targetProjectDir?: string;
          runBrowserChecks?: boolean;
        }>(req);
        const target = body.targetProjectDir
          ? orchestrator.rootWorkspace.resolveSafePath(body.targetProjectDir).absolutePath
          : orchestrator.workspaceRoot;
        const report = await orchestrator.verifier.verifyWorkspace({
          runId: `verify-${Date.now()}`,
          workspacePath: target,
          toolchainRoot: orchestrator.workspaceRoot,
          runBrowserChecks: body.runBrowserChecks ?? true,
        });
        const baseline = orchestrator.performance.analyzeDist(target, {
          label: 'manual-verify',
          buildDurationMs: report.checks.find((c) => c.category === 'build')?.durationMs,
        });
        orchestrator.persistence.recordVerification(target, report);
        orchestrator.persistence.recordBaseline(target, baseline);
        orchestrator.log(
          'ronan',
          `Verification ${report.passed ? 'PASSED' : 'FAILED'} on ${path.basename(target)} (${report.checks.length} checks)`,
          report.passed ? 'success' : 'error'
        );
        sendJson(res, 200, { report, baseline });
        return;
      }

      if (pathname === '/api/projects/inspect' && method === 'GET') {
        const dirParam = urlObj.searchParams.get('dir');
        const target = dirParam
          ? orchestrator.rootWorkspace.resolveSafePath(dirParam).absolutePath
          : orchestrator.workspaceRoot;
        sendJson(res, 200, orchestrator.inspectProject(target));
        return;
      }

      if (pathname === '/api/profile' && method === 'POST') {
        const body = await readJsonBody<{ profile: RenderProfileId }>(req);
        orchestrator.setActiveProfile(body.profile);
        orchestrator.log('damon', `Adaptive render profile updated to ${body.profile.toUpperCase()}`, 'info');
        sendJson(res, 200, { profile: body.profile, telemetry: orchestrator.getTelemetry() });
        return;
      }

      if (pathname === '/api/plugins/specialists' && method === 'POST') {
        const body = await readJsonBody<SpecialistDefinition>(req);
        orchestrator.plugins.registerCustomSpecialist(body);
        orchestrator.log('ORCHESTRATOR', `Registered custom specialist ${body.name} (${body.id})`, 'success');
        sendJson(res, 201, { specialists: orchestrator.getSpecialists() });
        return;
      }

      // Serve built static frontend if present
      if (fs.existsSync(distDir) && method === 'GET' && !pathname.startsWith('/api/')) {
        const reqPath = pathname === '/' ? '/index.html' : pathname;
        const resolvedStatic = path.resolve(distDir, '.' + reqPath);
        const prefix = distDir.endsWith(path.sep) ? distDir : `${distDir}${path.sep}`;
        const filePath =
          resolvedStatic.startsWith(prefix) && fs.existsSync(resolvedStatic) && fs.statSync(resolvedStatic).isFile()
            ? resolvedStatic
            : path.join(distDir, 'index.html');
        const ext = path.extname(filePath);
        res.statusCode = 200;
        res.setHeader('Content-Type', MIME_TYPES[ext] ?? 'application/octet-stream');
        fs.createReadStream(filePath).pipe(res);
        return;
      }

      sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      sendJson(res, 400, { error: redactSecrets(msg) });
    }
  });

  const listenPort = options.port ?? Number(process.env.XADEN_PORT || 4242);
  const listenHost = options.host ?? '127.0.0.1';

  return {
    orchestrator,
    server,
    start: async (): Promise<number> =>
      await new Promise((resolve) => {
        server.listen(listenPort, listenHost, () => {
          const addr = server.address();
          const boundPort = typeof addr === 'object' && addr ? addr.port : listenPort;
          resolve(boundPort);
        });
      }),
    stop: async (): Promise<void> => {
      clearInterval(telemetryInterval);
      for (const client of sseClients) {
        client.end();
      }
      sseClients.clear();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = process.cwd();
  const instance = createXadenHttpServer({ workspaceRoot: root });
  void instance.start().then((port) => {
    console.log(`XADEN Control Server listening on http://127.0.0.1:${port}`);
  });
}
