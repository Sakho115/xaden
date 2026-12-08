import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { redactSecrets } from '../src/core/security.js';
import type {
  ExecutionMode,
  IntentAnalysis,
  SpecialistDefinition,
  SpecialistId,
  StructuredHandoff,
  TaskNode,
  TechnologyStackDecision,
} from '../src/core/types.js';

export interface ProposedFileWrite {
  path: string;
  content: string;
}

export interface StructuredSpecialistPayload {
  status?: string;
  summary?: string;
  findings?: string[];
  changes?: string[];
  verification?: string[];
  unresolvedIssues?: string[];
  proposedFiles?: ProposedFileWrite[];
}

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
  engine: 'agy-cli' | 'openai-compatible' | 'gemini-rest' | 'deterministic';
  advisoryOnly?: boolean;
  conversationId?: string;
  tokensUsed: number;
  durationMs: number;
  findings: string[];
  changes: string[];
  verification: string[];
  errors: string[];
  unresolvedIssues: string[];
  summary: string;
  proposedFiles?: ProposedFileWrite[];
}

export interface ExecutionAdapter {
  readonly id: string;
  isAvailable(): boolean;
  execute(request: ExecutionRequest): Promise<ExecutionAdapterResult>;
}

export type ModelProviderAdapter = ExecutionAdapter;

export const SPECIALIST_HANDOFF_SCHEMA = JSON.stringify({
  type: 'object',
  properties: {
    status: { type: 'string', enum: ['complete', 'partial', 'blocked', 'failed'] },
    summary: { type: 'string' },
    findings: { type: 'array', items: { type: 'string' } },
    changes: { type: 'array', items: { type: 'string' } },
    verification: { type: 'array', items: { type: 'string' } },
    unresolvedIssues: { type: 'array', items: { type: 'string' } },
    proposedFiles: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          content: { type: 'string' },
        },
        required: ['path', 'content'],
      },
    },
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
 * Extracts a structured specialist JSON payload from raw or markdown-fenced model output.
 */
export function parseStructuredJsonFromText(rawText: string): StructuredSpecialistPayload | undefined {
  const trimmed = rawText.trim();
  if (!trimmed) return undefined;

  // Prefer explicit ```json fenced blocks if present
  const fenceMatches = [...trimmed.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)];
  for (let i = fenceMatches.length - 1; i >= 0; i--) {
    try {
      const parsed = JSON.parse(fenceMatches[i][1].trim()) as StructuredSpecialistPayload;
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {
      // Try next block
    }
  }

  // Scan line-by-line backwards for single-line JSON responses
  const lines = trimmed
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('{') && l.endsWith('}'));
  for (let i = lines.length - 1; i >= 0; i--) {
    try {
      const parsed = JSON.parse(lines[i]) as StructuredSpecialistPayload;
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {
      // Keep scanning backwards
    }
  }

  // Fallback to outermost braces
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start !== -1 && end > start) {
    try {
      const parsed = JSON.parse(trimmed.slice(start, end + 1)) as StructuredSpecialistPayload;
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {
      // Ignore malformed JSON
    }
  }

  const lastStart = trimmed.lastIndexOf('{');
  if (lastStart !== -1 && end > lastStart && lastStart !== start) {
    try {
      const parsed = JSON.parse(trimmed.slice(lastStart, end + 1)) as StructuredSpecialistPayload;
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {
      // Ignore malformed JSON
    }
  }

  return undefined;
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
  structured?: StructuredSpecialistPayload;
} {
  const trimmed = rawStdout.trim();
  if (!trimmed) return {};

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

  const structured =
    typeof typedEnvelope.response === 'string'
      ? parseStructuredJsonFromText(typedEnvelope.response)
      : undefined;

  return { envelope: typedEnvelope, structured };
}

function sanitizeStringList(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => redactSecrets(item));
}

function sanitizeProposedFiles(raw: unknown): ProposedFileWrite[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const files: ProposedFileWrite[] = [];
  for (const item of raw) {
    if (
      item &&
      typeof item === 'object' &&
      typeof (item as { path?: unknown }).path === 'string' &&
      typeof (item as { content?: unknown }).content === 'string'
    ) {
      const p = (item as { path: string }).path.trim();
      const c = (item as { content: string }).content;
      if (p && !p.startsWith('/') && !p.includes('..')) {
        files.push({ path: p, content: c });
      }
    }
  }
  return files.length > 0 ? files : undefined;
}

function buildAdapterErrorResult(
  engine: ExecutionAdapterResult['engine'],
  startedAt: number,
  errorMessage: string,
  unresolvedIssue: string,
  summary: string
): ExecutionAdapterResult {
  return {
    success: false,
    engine,
    advisoryOnly: true,
    tokensUsed: 0,
    durationMs: Date.now() - startedAt,
    findings: [],
    changes: [],
    verification: [],
    errors: [redactSecrets(errorMessage)],
    unresolvedIssues: [redactSecrets(unresolvedIssue)],
    summary: redactSecrets(summary),
  };
}

function buildSpecialistPromptEnvelope(request: ExecutionRequest): string {
  const upstreamBlock =
    request.upstreamHandoffs.length > 0
      ? [
          '',
          'UPSTREAM_HANDOFFS:',
          ...request.upstreamHandoffs.map(
            (h) =>
              `- [${h.fromAgent} -> ${h.toAgent}] (${h.status}) findings=${h.findings.slice(0, 3).join('; ')} | changes=${h.changes.slice(0, 3).join('; ')}`
          ),
        ].join('\n')
      : '';

  return [
    request.task.promptPacket ?? request.task.objective,
    upstreamBlock,
    '',
    'RESPONSE_FORMAT: Respond strictly as valid JSON matching this schema:',
    SPECIALIST_HANDOFF_SCHEMA,
  ]
    .filter(Boolean)
    .join('\n');
}

async function fetchJsonWithAbort(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  externalSignal?: AbortSignal,
  fetchImpl: typeof fetch = fetch
): Promise<{ status: number; ok: boolean; json: unknown; text: string }> {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, Math.max(1000, timeoutMs));

  const onExternalAbort = (): void => {
    controller.abort();
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      throw new Error('Request cancelled via AbortSignal');
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const response = await fetchImpl(url, {
      ...init,
      signal: controller.signal,
    });
    const text = await response.text();
    let json: unknown = undefined;
    try {
      json = JSON.parse(text);
    } catch {
      // Leave json undefined for non-JSON error diagnostics
    }
    return { status: response.status, ok: response.ok, json, text };
  } catch (err) {
    if (timedOut) {
      throw new Error(`HTTP request timed out after ${Math.ceil(timeoutMs / 1000)}s`, { cause: err });
    }
    if (externalSignal?.aborted) {
      throw new Error('Request cancelled via AbortSignal', { cause: err });
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

/**
 * Antigravity CLI execution adapter using the documented `agy --mode plan --agent <name>` surface.
 * Plan mode performs read-only specialist analysis and handoff generation (`advisoryOnly: true`)
 * while verified workspace generation and repairs are mediated by Xaden's WorkspaceController.
 */
export class AgyCliExecutionAdapter implements ExecutionAdapter {
  readonly id = 'agy-cli' as const;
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
      return buildAdapterErrorResult(
        'agy-cli',
        started,
        'agy CLI binary not found on PATH',
        'agy CLI unavailable',
        'agy CLI unavailable'
      );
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
        finish(
          buildAdapterErrorResult(
            'agy-cli',
            started,
            'Task execution cancelled via AbortSignal',
            'Cancelled before completion',
            'Cancelled'
          )
        );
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
        finish(
          buildAdapterErrorResult(
            'agy-cli',
            started,
            `Execution timeout exceeded (${timeoutSeconds}s)`,
            'Timed out waiting for specialist agent',
            'Execution timed out'
          )
        );
      }, request.timeoutMs + 2500);

      child.stdout.on('data', (chunk: Buffer) => {
        stdout += chunk.toString('utf8');
      });
      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString('utf8');
      });

      child.on('error', (err) => {
        finish(
          buildAdapterErrorResult(
            'agy-cli',
            started,
            err.message,
            'Process spawn failure',
            'Failed to launch agy CLI'
          )
        );
      });

      child.on('close', (code) => {
        const elapsed = Date.now() - started;
        const parsed = parseAgyJsonResponse(stdout);
        const tokensUsed = parsed.envelope?.usage?.total_tokens ?? 0;
        const envStatus = parsed.envelope?.status;
        const ok = code === 0 && envStatus === 'SUCCESS';

        if (!parsed.envelope) {
          finish(
            buildAdapterErrorResult(
              'agy-cli',
              started,
              stderr.trim() || stdout.trim() || `agy exited with code ${code}`,
              'Unparseable specialist CLI response',
              'agy CLI returned non-JSON output'
            )
          );
          return;
        }

        const structured = parsed.structured;
        const fallbackSummary = redactSecrets(
          (structured?.summary || parsed.envelope.response || 'Completed').slice(0, 600)
        );
        const finalSuccess = ok && structured?.status !== 'failed';

        finish({
          success: finalSuccess,
          engine: 'agy-cli',
          advisoryOnly: true,
          conversationId: parsed.envelope.conversation_id,
          tokensUsed,
          durationMs: Math.round((parsed.envelope.duration_seconds ?? elapsed / 1000) * 1000),
          findings: structured?.findings
            ? sanitizeStringList(structured.findings)
            : [fallbackSummary],
          changes: sanitizeStringList(structured?.changes),
          verification: sanitizeStringList(structured?.verification),
          errors: finalSuccess
            ? []
            : [redactSecrets(parsed.envelope.error || `agy status=${envStatus ?? code}`)],
          unresolvedIssues: sanitizeStringList(structured?.unresolvedIssues),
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

export interface OpenAICompatibleAdapterOptions {
  baseUrl?: string;
  apiKey?: string;
  model?: string;
  fetchImpl?: typeof fetch;
}

/**
 * OpenAI-compatible HTTP chat-completions adapter (supports OpenAI, Ollama, vLLM, LMStudio, OpenRouter).
 */
export class OpenAICompatibleAdapter implements ExecutionAdapter {
  readonly id = 'openai-compatible' as const;
  private readonly explicitBaseUrl?: string;
  private readonly explicitApiKey?: string;
  private readonly explicitModel?: string;
  private readonly fetchImpl?: typeof fetch;

  constructor(options: OpenAICompatibleAdapterOptions = {}) {
    this.explicitBaseUrl = options.baseUrl;
    this.explicitApiKey = options.apiKey;
    this.explicitModel = options.model;
    this.fetchImpl = options.fetchImpl;
  }

  private resolveConfig(): { baseUrl: string; apiKey: string; model: string } {
    const envBase = process.env.XADEN_OPENAI_BASE_URL?.trim();
    const apiKey = (this.explicitApiKey ?? process.env.XADEN_OPENAI_API_KEY ?? '').trim();
    const baseUrl = (this.explicitBaseUrl ?? (envBase || 'https://api.openai.com/v1')).replace(/\/+$/, '');
    const model = (this.explicitModel ?? process.env.XADEN_OPENAI_MODEL ?? 'gpt-4.1-mini').trim();
    return { baseUrl, apiKey, model };
  }

  isAvailable(): boolean {
    const { apiKey } = this.resolveConfig();
    return Boolean(apiKey || this.explicitBaseUrl || process.env.XADEN_OPENAI_BASE_URL?.trim());
  }

  async execute(request: ExecutionRequest): Promise<ExecutionAdapterResult> {
    const started = Date.now();
    if (!this.isAvailable()) {
      return buildAdapterErrorResult(
        'openai-compatible',
        started,
        'OpenAI-compatible endpoint requires XADEN_OPENAI_API_KEY or XADEN_OPENAI_BASE_URL',
        'Provider credentials not configured',
        'OpenAI-compatible provider unconfigured'
      );
    }

    const { baseUrl, apiKey, model } = this.resolveConfig();
    const endpoint = `${baseUrl}/chat/completions`;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    try {
      const res = await fetchJsonWithAbort(
        endpoint,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model,
            temperature: 0.2,
            response_format: { type: 'json_object' },
            messages: [
              {
                role: 'system',
                content:
                  'You are a Xaden specialist agent. Return strictly valid JSON matching the schema with findings, changes, verification, unresolvedIssues, and optional proposedFiles.',
              },
              {
                role: 'user',
                content: buildSpecialistPromptEnvelope(request),
              },
            ],
          }),
        },
        request.timeoutMs,
        request.signal,
        this.fetchImpl
      );

      if (!res.ok) {
        return buildAdapterErrorResult(
          'openai-compatible',
          started,
          `OpenAI-compatible HTTP ${res.status}: ${res.text.slice(0, 300)}`,
          `Remote provider returned HTTP ${res.status}`,
          `Provider error (${res.status})`
        );
      }

      const payload = res.json as {
        choices?: { message?: { content?: string } }[];
        usage?: { total_tokens?: number };
      };
      const content = payload?.choices?.[0]?.message?.content ?? '';
      const structured = parseStructuredJsonFromText(content);
      const proposedFiles = sanitizeProposedFiles(structured?.proposedFiles);
      const summary = redactSecrets((structured?.summary || content || 'Completed').slice(0, 600));
      const success = structured?.status !== 'failed';

      return {
        success,
        engine: 'openai-compatible',
        advisoryOnly: !proposedFiles,
        tokensUsed: payload?.usage?.total_tokens ?? 0,
        durationMs: Date.now() - started,
        findings: structured?.findings ? sanitizeStringList(structured.findings) : [summary],
        changes: sanitizeStringList(structured?.changes),
        verification: sanitizeStringList(structured?.verification),
        errors: success ? [] : [redactSecrets(summary)],
        unresolvedIssues: sanitizeStringList(structured?.unresolvedIssues),
        summary,
        proposedFiles,
      };
    } catch (err) {
      return buildAdapterErrorResult(
        'openai-compatible',
        started,
        err instanceof Error ? err.message : String(err),
        'OpenAI-compatible request failed',
        'Provider request failed'
      );
    }
  }
}

export interface GeminiRestAdapterOptions {
  baseUrl?: string;
  apiKey?: string;
  model?: string;
  fetchImpl?: typeof fetch;
}

/**
 * Native Gemini REST API adapter using `x-goog-api-key` header (never leaks keys in query logs).
 */
export class GeminiRestAdapter implements ExecutionAdapter {
  readonly id = 'gemini-rest' as const;
  private readonly explicitBaseUrl?: string;
  private readonly explicitApiKey?: string;
  private readonly explicitModel?: string;
  private readonly fetchImpl?: typeof fetch;

  constructor(options: GeminiRestAdapterOptions = {}) {
    this.explicitBaseUrl = options.baseUrl;
    this.explicitApiKey = options.apiKey;
    this.explicitModel = options.model;
    this.fetchImpl = options.fetchImpl;
  }

  private resolveConfig(): { baseUrl: string; apiKey: string; model: string } {
    const baseUrl = (
      this.explicitBaseUrl ??
      process.env.XADEN_GEMINI_BASE_URL ??
      'https://generativelanguage.googleapis.com/v1beta'
    ).replace(/\/+$/, '');
    const apiKey = (this.explicitApiKey ?? process.env.GEMINI_API_KEY ?? '').trim();
    const model = (this.explicitModel ?? process.env.XADEN_GEMINI_MODEL ?? 'gemini-2.5-flash').trim();
    return { baseUrl, apiKey, model };
  }

  isAvailable(): boolean {
    return Boolean(this.resolveConfig().apiKey);
  }

  async execute(request: ExecutionRequest): Promise<ExecutionAdapterResult> {
    const started = Date.now();
    if (!this.isAvailable()) {
      return buildAdapterErrorResult(
        'gemini-rest',
        started,
        'Gemini REST adapter requires GEMINI_API_KEY',
        'GEMINI_API_KEY not configured',
        'Gemini REST unconfigured'
      );
    }

    const { baseUrl, apiKey, model } = this.resolveConfig();
    const endpoint = `${baseUrl}/models/${encodeURIComponent(model)}:generateContent`;

    try {
      const res = await fetchJsonWithAbort(
        endpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            generationConfig: {
              temperature: 0.2,
              responseMimeType: 'application/json',
            },
            contents: [
              {
                role: 'user',
                parts: [{ text: buildSpecialistPromptEnvelope(request) }],
              },
            ],
          }),
        },
        request.timeoutMs,
        request.signal,
        this.fetchImpl
      );

      if (!res.ok) {
        return buildAdapterErrorResult(
          'gemini-rest',
          started,
          `Gemini HTTP ${res.status}: ${res.text.slice(0, 300)}`,
          `Gemini API returned HTTP ${res.status}`,
          `Gemini error (${res.status})`
        );
      }

      const payload = res.json as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
        usageMetadata?: { totalTokenCount?: number };
      };
      const text = payload?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('\n') ?? '';
      const structured = parseStructuredJsonFromText(text);
      const proposedFiles = sanitizeProposedFiles(structured?.proposedFiles);
      const summary = redactSecrets((structured?.summary || text || 'Completed').slice(0, 600));
      const success = structured?.status !== 'failed';

      return {
        success,
        engine: 'gemini-rest',
        advisoryOnly: !proposedFiles,
        tokensUsed: payload?.usageMetadata?.totalTokenCount ?? 0,
        durationMs: Date.now() - started,
        findings: structured?.findings ? sanitizeStringList(structured.findings) : [summary],
        changes: sanitizeStringList(structured?.changes),
        verification: sanitizeStringList(structured?.verification),
        errors: success ? [] : [redactSecrets(summary)],
        unresolvedIssues: sanitizeStringList(structured?.unresolvedIssues),
        summary,
        proposedFiles,
      };
    } catch (err) {
      return buildAdapterErrorResult(
        'gemini-rest',
        started,
        err instanceof Error ? err.message : String(err),
        'Gemini REST request failed',
        'Gemini request failed'
      );
    }
  }
}

export interface AdapterStatusEntry {
  id: 'agy-cli' | 'openai-compatible' | 'gemini-rest' | 'deterministic';
  available: boolean;
  label: string;
}

/**
 * Model-agnostic provider registry choosing the active specialist adapter from ExecutionMode.
 */
export class ModelAdapterRegistry {
  readonly agy: AgyCliExecutionAdapter;
  readonly openai: OpenAICompatibleAdapter;
  readonly gemini: GeminiRestAdapter;

  constructor(options?: {
    agyEffort?: 'low' | 'medium' | 'high';
    openai?: OpenAICompatibleAdapterOptions;
    gemini?: GeminiRestAdapterOptions;
  }) {
    this.agy = new AgyCliExecutionAdapter({ effort: options?.agyEffort ?? 'low' });
    this.openai = new OpenAICompatibleAdapter(options?.openai);
    this.gemini = new GeminiRestAdapter(options?.gemini);
  }

  resolve(mode: ExecutionMode): ExecutionAdapter | null {
    if (mode === 'deterministic') return null;
    if (mode === 'agy') return this.agy;
    if (mode === 'openai-compatible') return this.openai;
    if (mode === 'gemini-rest') return this.gemini;

    const envPref = process.env.XADEN_MODEL_PROVIDER?.trim();
    if (envPref === 'deterministic') return null;
    if (envPref === 'openai-compatible' && this.openai.isAvailable()) return this.openai;
    if (envPref === 'gemini-rest' && this.gemini.isAvailable()) return this.gemini;
    if (envPref === 'agy' && this.agy.isAvailable()) return this.agy;

    if (this.agy.isAvailable()) return this.agy;
    if (this.gemini.isAvailable()) return this.gemini;
    if (this.openai.isAvailable()) return this.openai;
    return null;
  }

  listStatus(): AdapterStatusEntry[] {
    return [
      { id: 'agy-cli', available: this.agy.isAvailable(), label: 'Antigravity CLI (agy)' },
      { id: 'openai-compatible', available: this.openai.isAvailable(), label: 'OpenAI-Compatible REST' },
      { id: 'gemini-rest', available: this.gemini.isAvailable(), label: 'Gemini REST API' },
      { id: 'deterministic', available: true, label: 'Deterministic Generator' },
    ];
  }
}
