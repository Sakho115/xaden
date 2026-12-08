import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { redactSecrets } from '../src/core/security.js';
import type {
  IntentAnalysis,
  SpecialistDefinition,
  SpecialistId,
  StructuredHandoff,
  TaskNode,
  TechnologyStackDecision,
} from '../src/core/types.js';

export interface ExecutionRequest {
  runId: string;
  task: TaskNode;
  analysis: IntentAnalysis;
  techStack: TechnologyStackDecision;
  targetProjectPath: string;
  upstreamHandoffs: StructuredHandoff[];
  timeoutMs: number;
  signal?: AbortSignal;
}

export interface ExecutionAdapterResult {
  success: boolean;
  engine: 'agy-cli' | 'deterministic';
  conversationId?: string;
  tokensUsed: number;
  durationMs: number;
  findings: string[];
  changes: string[];
  verification: string[];
  errors: string[];
  unresolvedIssues: string[];
  summary: string;
  proposedFiles?: { path: string; content: string }[];
}

export interface ExecutionAdapter {
  readonly id: string;
  isAvailable(): boolean;
  execute(request: ExecutionRequest): Promise<ExecutionAdapterResult>;
}

const SPECIALIST_HANDOFF_SCHEMA = JSON.stringify({
  type: 'object',
  properties: {
    status: { type: 'string', enum: ['complete', 'partial', 'blocked', 'failed'] },
    summary: { type: 'string' },
    findings: { type: 'array', items: { type: 'string' } },
    changes: { type: 'array', items: { type: 'string' } },
    verification: { type: 'array', items: { type: 'string' } },
    unresolvedIssues: { type: 'array', items: { type: 'string' } },
  },
  required: ['status', 'summary', 'findings', 'changes', 'verification', 'unresolvedIssues'],
});

/**
 * Discovers global Antigravity specialist definitions read-only from ~/.gemini/config/agents.
 */
export function discoverGlobalSpecialistPaths(): Record<string, string> {
  const dir = path.join(os.homedir(), '.gemini', 'config', 'agents');
  const map: Record<string, string> = {};
  if (!fs.existsSync(dir)) return map;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const md = path.join(dir, entry.name, 'agent.md');
    if (fs.existsSync(md)) {
      map[entry.name] = md;
    }
  }
  return map;
}

export function attachAgentMarkdownPaths(definitions: SpecialistDefinition[]): SpecialistDefinition[] {
  const paths = discoverGlobalSpecialistPaths();
  return definitions.map((d) => ({
    ...d,
    agentMarkdownPath: paths[d.id] ?? d.agentMarkdownPath,
  }));
}

/**
 * Extracts the final valid JSON object from agy CLI responses, including multi-turn concatenated JSON lines.
 */
export function parseAgyJsonResponse(rawStdout: string): {
  envelope?: {
    conversation_id?: string;
    status?: string;
    response?: string;
    duration_seconds?: number;
    error?: string;
    usage?: { total_tokens?: number; input_tokens?: number; output_tokens?: number };
  };
  structured?: {
    status?: string;
    summary?: string;
    findings?: string[];
    changes?: string[];
    verification?: string[];
    unresolvedIssues?: string[];
  };
} {
  const trimmed = rawStdout.trim();
  if (!trimmed) return {};

  // Find the last JSON object line/block for the outer envelope
  const lines = trimmed.split('\n').map((l) => l.trim()).filter(Boolean);
  let envelope: Record<string, unknown> | undefined;
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i].startsWith('{') && lines[i].endsWith('}')) {
      try {
        envelope = JSON.parse(lines[i]) as Record<string, unknown>;
        break;
      } catch {
        // Keep scanning backwards
      }
    }
  }
  if (!envelope) {
    try {
      envelope = JSON.parse(trimmed) as Record<string, unknown>;
    } catch {
      return {};
    }
  }

  const typedEnvelope = envelope as {
    conversation_id?: string;
    status?: string;
    response?: string;
    duration_seconds?: number;
    error?: string;
    usage?: { total_tokens?: number; input_tokens?: number; output_tokens?: number };
  };

  let structured: {
    status?: string;
    summary?: string;
    findings?: string[];
    changes?: string[];
    verification?: string[];
    unresolvedIssues?: string[];
  } | undefined;

  if (typeof typedEnvelope.response === 'string') {
    const respLines = typedEnvelope.response
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.startsWith('{') && l.endsWith('}'));
    for (let i = respLines.length - 1; i >= 0; i--) {
      try {
        structured = JSON.parse(respLines[i]);
        break;
      } catch {
        // Ignore malformed intermediate line
      }
    }
    if (!structured) {
      const start = typedEnvelope.response.lastIndexOf('{');
      const end = typedEnvelope.response.lastIndexOf('}');
      if (start !== -1 && end > start) {
        try {
          structured = JSON.parse(typedEnvelope.response.slice(start, end + 1));
        } catch {
          // Leave undefined and fall back to plain response text
        }
      }
    }
  }

  return { envelope: typedEnvelope, structured };
}

/**
 * Real Antigravity CLI execution adapter using the documented `agy --print --agent <name>` surface.
 * Uses read-only `--mode plan` + `--json-schema` for safe structured specialist analysis and planning,
 * never bypassing system security boundaries or prompting interactively.
 */
export class AgyCliExecutionAdapter implements ExecutionAdapter {
  readonly id = 'agy-cli';
  private availableCache: boolean | null = null;
  private readonly effort: 'low' | 'medium' | 'high';

  constructor(options: { effort?: 'low' | 'medium' | 'high' } = {}) {
    this.effort = options.effort ?? 'low';
  }

  isAvailable(): boolean {
    if (this.availableCache !== null) return this.availableCache;
    const probe = spawnSync('which', ['agy'], { encoding: 'utf8' });
    this.availableCache = probe.status === 0 && Boolean(probe.stdout.trim());
    return this.availableCache;
  }

  async execute(request: ExecutionRequest): Promise<ExecutionAdapterResult> {
    const started = Date.now();
    if (!this.isAvailable()) {
      return {
        success: false,
        engine: 'agy-cli',
        tokensUsed: 0,
        durationMs: Date.now() - started,
        findings: [],
        changes: [],
        verification: [],
        errors: ['agy CLI binary not found on PATH'],
        unresolvedIssues: ['agy CLI unavailable'],
        summary: 'agy CLI unavailable',
      };
    }

    const timeoutSeconds = Math.max(10, Math.ceil(request.timeoutMs / 1000));
    const agentArg = this.resolveCliAgentName(request.task.assignedAgent);
    const promptText = [
      request.task.promptPacket ?? request.task.objective,
      '',
      'Do not run destructive commands, do not spawn subagents, and do not perform broad repository scans.',
      'Respond directly in a single turn as strict JSON matching the required schema.',
    ].join('\n');

    const args = [
      '--agent',
      agentArg,
      '--mode',
      'plan',
      '--disable-slash-commands',
      '--output-format',
      'json',
      '--effort',
      this.effort,
      '--json-schema',
      SPECIALIST_HANDOFF_SCHEMA,
      '--print-timeout',
      `${timeoutSeconds}s`,
      '--add-dir',
      request.targetProjectPath,
      `-p=${promptText}`,
    ];

    return await new Promise<ExecutionAdapterResult>((resolve) => {
      const child = spawn('agy', args, {
        cwd: request.targetProjectPath,
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      let stdout = '';
      let stderr = '';
      let settled = false;

      const finish = (res: ExecutionAdapterResult): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (request.signal) {
          request.signal.removeEventListener('abort', onAbort);
        }
        resolve(res);
      };

      const onAbort = (): void => {
        child.kill('SIGTERM');
        finish({
          success: false,
          engine: 'agy-cli',
          tokensUsed: 0,
          durationMs: Date.now() - started,
          findings: [],
          changes: [],
          verification: [],
          errors: ['Task execution cancelled via AbortSignal'],
          unresolvedIssues: ['Cancelled before completion'],
          summary: 'Cancelled',
        });
      };

      if (request.signal) {
        if (request.signal.aborted) {
          onAbort();
          return;
        }
        request.signal.addEventListener('abort', onAbort, { once: true });
      }

      const timer = setTimeout(() => {
        child.kill('SIGTERM');
        finish({
          success: false,
          engine: 'agy-cli',
          tokensUsed: 0,
          durationMs: Date.now() - started,
          findings: [],
          changes: [],
          verification: [],
          errors: [`Execution timeout exceeded (${timeoutSeconds}s)`],
          unresolvedIssues: ['Timed out waiting for specialist agent'],
          summary: 'Execution timed out',
        });
      }, request.timeoutMs + 2500);

      child.stdout.on('data', (chunk: Buffer) => {
        stdout += chunk.toString('utf8');
      });
      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString('utf8');
      });

      child.on('error', (err) => {
        finish({
          success: false,
          engine: 'agy-cli',
          tokensUsed: 0,
          durationMs: Date.now() - started,
          findings: [],
          changes: [],
          verification: [],
          errors: [redactSecrets(err.message)],
          unresolvedIssues: ['Process spawn failure'],
          summary: 'Failed to launch agy CLI',
        });
      });

      child.on('close', (code) => {
        const elapsed = Date.now() - started;
        const parsed = parseAgyJsonResponse(stdout);
        const tokensUsed = parsed.envelope?.usage?.total_tokens ?? 0;
        const envStatus = parsed.envelope?.status;
        const ok = code === 0 && envStatus === 'SUCCESS';

        if (!parsed.envelope) {
          finish({
            success: false,
            engine: 'agy-cli',
            tokensUsed,
            durationMs: elapsed,
            findings: [],
            changes: [],
            verification: [],
            errors: [
              redactSecrets(
                stderr.trim() || stdout.trim() || `agy exited with code ${code}`
              ),
            ],
            unresolvedIssues: ['Unparseable specialist CLI response'],
            summary: 'agy CLI returned non-JSON output',
          });
          return;
        }

        const structured = parsed.structured;
        const fallbackSummary = redactSecrets(
          (structured?.summary || parsed.envelope.response || 'Completed').slice(0, 600)
        );
        const structStatus = structured?.status;
        const finalSuccess = ok && structStatus !== 'failed';

        finish({
          success: finalSuccess,
          engine: 'agy-cli',
          conversationId: parsed.envelope.conversation_id,
          tokensUsed,
          durationMs: Math.round((parsed.envelope.duration_seconds ?? elapsed / 1000) * 1000),
          findings: (structured?.findings ?? [fallbackSummary]).map((s) => redactSecrets(s)),
          changes: (structured?.changes ?? []).map((s) => redactSecrets(s)),
          verification: (structured?.verification ?? []).map((s) => redactSecrets(s)),
          errors: finalSuccess
            ? []
            : [redactSecrets(parsed.envelope.error || `agy status=${envStatus ?? code}`)],
          unresolvedIssues: (structured?.unresolvedIssues ?? []).map((s) => redactSecrets(s)),
          summary: fallbackSummary,
        });
      });
    });
  }

  private resolveCliAgentName(agentId: SpecialistId): string {
    const builtin = new Set([
      'xaden',
      'zade',
      'warner',
      'michael',
      'damon',
      'ronan',
      'christian',
    ]);
    return builtin.has(agentId) ? agentId : 'xaden';
  }
}
