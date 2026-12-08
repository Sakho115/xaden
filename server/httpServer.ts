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

const VALID_EXECUTION_MODES = new Set<ExecutionMode>([
  'auto',
  'agy',
  'openai-compatible',
  'gemini-rest',
  'deterministic',
]);

const VALID_PROFILES = new Set<RenderProfileId>([
  'ultra',
  'high',
  'balanced',
  'performance',
  'low',
]);

const SPECIALIST_ID_RE = /^[a-z][a-z0-9_-]{1,31}$/;

class HttpRequestError extends Error {
  readonly statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function isOriginAllowed(origin: string | undefined): boolean {
  if (!origin) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(origin)) {
    return true;
  }
  const extra = (process.env.XADEN_ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return extra.includes(origin);
}

function applyCorsHeaders(req: http.IncomingMessage, res: http.ServerResponse): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  if (!isOriginAllowed(origin)) return false;
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  return true;
}

function sendJson(res: http.ServerResponse, status: number, data: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

async function readJsonBody<T>(req: http.IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > 1024 * 1024) {
      throw new HttpRequestError(413, 'Request payload exceeds 1 MB limit');
    }
    chunks.push(buf);
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) return {} as T;
  try {
    const parsed = JSON.parse(text);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new HttpRequestError(400, 'Request body must be a JSON object');
    }
    return parsed as T;
  } catch (err) {
    if (err instanceof HttpRequestError) throw err;
    throw new HttpRequestError(400, 'Invalid JSON request body');
  }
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
    const originAllowed = applyCorsHeaders(req, res);

    if (method === 'OPTIONS') {
      if (!originAllowed) {
        sendJson(res, 403, { error: 'Origin not allowed' });
        return;
      }
      res.statusCode = 204;
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.end();
      return;
    }

    if (!originAllowed) {
      sendJson(res, 403, { error: 'Cross-origin access denied by local origin policy' });
      return;
    }

    try {
      if (pathname === '/api/health' && method === 'GET') {
        sendJson(res, 200, {
          ok: true,
          version: '2.6.0',
          agyAvailable: orchestrator.agyAdapter.isAvailable(),
          adapters: orchestrator.adapters.listStatus(),
          workspaceRoot: orchestrator.workspaceRoot,
        });
        return;
      }

      if (pathname === '/api/state' && method === 'GET') {
        sendJson(res, 200, orchestrator.getFullStateSnapshot());
        return;
      }

      if (pathname === '/api/demos' && method === 'GET') {
        sendJson(res, 200, { demos: orchestrator.listDemos() });
        return;
      }

      if (pathname === '/api/benchmarks' && method === 'GET') {
        sendJson(res, 200, orchestrator.getBenchmarksReport());
        return;
      }

      if (pathname === '/api/events' && method === 'GET') {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.write(`event: state\ndata: ${JSON.stringify(orchestrator.getFullStateSnapshot())}\n\n`);
        sseClients.add(res);
        req.on('close', () => {
          sseClients.delete(res);
        });
        return;
      }

      if (pathname === '/api/runs' && method === 'POST') {
        const body = await readJsonBody<{
          prompt?: unknown;
          targetProjectDir?: unknown;
          executionMode?: unknown;
          runBrowserVerification?: unknown;
          forceApprovalForWrite?: unknown;
        }>(req);

        if (typeof body.prompt !== 'string' || body.prompt.trim().length < 3 || body.prompt.trim().length > 4000) {
          throw new HttpRequestError(400, 'prompt must be a string between 3 and 4000 characters');
        }
        if (body.targetProjectDir !== undefined) {
          if (typeof body.targetProjectDir !== 'string' || body.targetProjectDir.includes('\0')) {
            throw new HttpRequestError(400, 'targetProjectDir must be a safe relative path string');
          }
          orchestrator.rootWorkspace.resolveSafePath(body.targetProjectDir);
        }
        const executionMode: ExecutionMode =
          body.executionMode === undefined
            ? 'auto'
            : VALID_EXECUTION_MODES.has(body.executionMode as ExecutionMode)
              ? (body.executionMode as ExecutionMode)
              : (() => {
                  throw new HttpRequestError(400, 'Invalid executionMode');
                })();

        const run = orchestrator.launchRunInBackground({
          prompt: body.prompt,
          targetProjectDir: typeof body.targetProjectDir === 'string' ? body.targetProjectDir : undefined,
          executionMode,
          runBrowserVerification:
            typeof body.runBrowserVerification === 'boolean' ? body.runBrowserVerification : true,
          forceApprovalForWrite:
            typeof body.forceApprovalForWrite === 'boolean' ? body.forceApprovalForWrite : false,
        });
        sendJson(res, 202, { run });
        return;
      }

      const runMatch = pathname.match(/^\/api\/runs\/([^/]+)\/(pause|resume|cancel|rollback|checkpoints)$/);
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
          const body = await readJsonBody<{ checkpointId?: unknown }>(req);
          if (typeof body.checkpointId !== 'string' || !body.checkpointId.trim()) {
            throw new HttpRequestError(400, 'checkpointId must be a non-empty string');
          }
          sendJson(res, 200, { run: orchestrator.rollbackRun(runId, body.checkpointId.trim()) });
        } else if (action === 'checkpoints') {
          const body = await readJsonBody<{ label?: unknown }>(req);
          const label =
            typeof body.label === 'string' && body.label.trim()
              ? body.label.trim().slice(0, 80)
              : `manual-${Date.now()}`;
          sendJson(res, 201, { checkpoint: orchestrator.createCheckpoint(runId, label) });
        }
        return;
      }

      const retryMatch = pathname.match(/^\/api\/runs\/([^/]+)\/tasks\/([^/]+)\/retry$/);
      if (retryMatch && method === 'POST') {
        const [, runId, taskId] = retryMatch;
        const body = await readJsonBody<{ runBrowserVerification?: unknown }>(req);
        const run = await orchestrator.retryTask(runId, taskId, {
          runBrowserVerification:
            typeof body.runBrowserVerification === 'boolean' ? body.runBrowserVerification : false,
        });
        sendJson(res, 200, { run });
        return;
      }

      const approvalMatch = pathname.match(/^\/api\/runs\/([^/]+)\/approvals\/([^/]+)$/);
      if (approvalMatch && method === 'POST') {
        const [, runId, approvalId] = approvalMatch;
        const body = await readJsonBody<{ decision?: unknown; note?: unknown }>(req);
        if (body.decision !== 'approved' && body.decision !== 'rejected') {
          throw new HttpRequestError(400, "decision must be 'approved' or 'rejected'");
        }
        const note = typeof body.note === 'string' ? body.note.slice(0, 300) : undefined;
        const run = await orchestrator.decideApproval(runId, approvalId, body.decision, note, true);
        sendJson(res, 200, { run });
        return;
      }

      if (pathname === '/api/projects/verify' && method === 'POST') {
        const body = await readJsonBody<{
          targetProjectDir?: unknown;
          runBrowserChecks?: unknown;
        }>(req);
        if (body.targetProjectDir !== undefined && typeof body.targetProjectDir !== 'string') {
          throw new HttpRequestError(400, 'targetProjectDir must be a string');
        }
        const target = body.targetProjectDir
          ? orchestrator.rootWorkspace.resolveSafePath(body.targetProjectDir).absolutePath
          : orchestrator.workspaceRoot;
        const report = await orchestrator.verifier.verifyWorkspace({
          runId: `verify-${Date.now()}`,
          workspacePath: target,
          toolchainRoot: orchestrator.workspaceRoot,
          runBrowserChecks:
            typeof body.runBrowserChecks === 'boolean' ? body.runBrowserChecks : true,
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
        const body = await readJsonBody<{ profile?: unknown }>(req);
        if (typeof body.profile !== 'string' || !VALID_PROFILES.has(body.profile as RenderProfileId)) {
          throw new HttpRequestError(
            400,
            'profile must be one of ultra, high, balanced, performance, low'
          );
        }
        const profile = body.profile as RenderProfileId;
        orchestrator.setActiveProfile(profile);
        orchestrator.log('damon', `Adaptive render profile updated to ${profile.toUpperCase()}`, 'info');
        sendJson(res, 200, { profile, telemetry: orchestrator.getTelemetry() });
        return;
      }

      if (pathname === '/api/plugins/specialists' && method === 'POST') {
        const body = await readJsonBody<Partial<SpecialistDefinition>>(req);
        if (typeof body.id !== 'string' || !SPECIALIST_ID_RE.test(body.id) || body.id === 'xaden') {
          throw new HttpRequestError(
            400,
            'Specialist id must match /^[a-z][a-z0-9_-]{1,31}$/ and cannot override orchestrator xaden'
          );
        }
        if (
          typeof body.name !== 'string' ||
          !body.name.trim() ||
          typeof body.title !== 'string' ||
          !body.title.trim() ||
          typeof body.role !== 'string' ||
          !body.role.trim()
        ) {
          throw new HttpRequestError(400, 'Specialist name, title, and role are required strings');
        }
        if (!Array.isArray(body.domains) || !Array.isArray(body.tools)) {
          throw new HttpRequestError(400, 'Specialist domains and tools must be string arrays');
        }
        orchestrator.plugins.registerCustomSpecialist(body as SpecialistDefinition);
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
      const status =
        err instanceof HttpRequestError
          ? err.statusCode
          : /^Unknown (runId|taskId|checkpoint|approval)/.test(msg)
            ? 404
            : /Security boundary|traversal|escape/i.test(msg)
              ? 403
              : 400;
      sendJson(res, status, { error: redactSecrets(msg) });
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
