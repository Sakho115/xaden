import type { RiskLevel } from './types.js';

export interface PathCheckResult {
  allowed: boolean;
  resolvedPath: string;
  relativePath: string;
  reason?: string;
}

export interface CommandValidationResult {
  allowed: boolean;
  riskLevel: RiskLevel;
  requiresApproval: boolean;
  reason: string;
}

const SECRET_PATTERNS: readonly RegExp[] = [
  /(GEMINI_API_KEY|GOOGLE_API_KEY|OPENAI_API_KEY|ANTHROPIC_API_KEY|API_KEY|AUTH_TOKEN|ACCESS_TOKEN|SECRET_KEY|PASSWORD|PRIVATE_KEY)\s*[:=]\s*["']?([^\s"'\n\r]+)["']?/gi,
  /(Bearer\s+)[A-Za-z0-9._\-+/=]{12,}/gi,
  /\bAIza[0-9A-Za-z\-_]{25,}\b/g,
  /\bsk-[A-Za-z0-9\-_]{20,}\b/g,
];

const DANGEROUS_COMMAND_PATTERNS: readonly { pattern: RegExp; reason: string }[] = [
  { pattern: /\brm\s+(-[rfRF]+\s+)*(\/|~|\$HOME|\.\.)/, reason: 'Destructive recursive delete outside safe target' },
  { pattern: /\b(mkfs|dd|fdisk|shutdown|reboot|halt|poweroff)\b/, reason: 'System-level destructive command' },
  { pattern: /curl\b[^|]*\|\s*(sh|bash|zsh|python)/i, reason: 'Unverified remote script piping' },
  { pattern: /wget\b[^|]*\|\s*(sh|bash|zsh|python)/i, reason: 'Unverified remote script piping' },
  { pattern: /\bsudo\b/, reason: 'Privilege escalation not permitted' },
  { pattern: /\bchmod\s+777\b/, reason: 'Overly permissive filesystem mode' },
  { pattern: /\bprintenv\b|\benv\b\s*($|\|)/, reason: 'Environment variable dump could expose secrets' },
];

const DESTRUCTIVE_ACTION_PATTERNS: readonly RegExp[] = [
  /\brm\b/,
  /\brmdir\b/,
  /\bgit\s+reset\s+--hard\b/,
  /\bgit\s+push\s+--force\b/,
  /\bgit\s+clean\b/,
  /\bdrop\s+table\b/i,
  /\bdelete\s+workspace\b/i,
];

const NETWORK_EXTERNAL_PATTERNS: readonly RegExp[] = [
  /\bnpm\s+install\b/,
  /\bnpm\s+publish\b/,
  /\bcurl\b/,
  /\bwget\b/,
  /\bgit\s+push\b/,
  /\bgit\s+clone\b/,
  /\bdeploy\b/i,
];

/**
 * Pure lexical workspace containment check usable in both isomorphic and Node contexts.
 * Node runtime controllers perform an additional realpath/symlink check on disk.
 */
export function resolveLexicalWorkspacePath(
  workspaceRoot: string,
  candidatePath: string
): PathCheckResult {
  const normalizedRoot = normalizePosix(workspaceRoot).replace(/\/+$/, '') || '/';
  const raw = candidatePath.trim();
  if (!raw || raw.includes('\0')) {
    return {
      allowed: false,
      resolvedPath: '',
      relativePath: '',
      reason: 'Empty or null-byte path rejected',
    };
  }

  const combined = raw.startsWith('/') ? normalizePosix(raw) : normalizePosix(`${normalizedRoot}/${raw}`);
  const rootPrefix = normalizedRoot === '/' ? '/' : `${normalizedRoot}/`;

  if (combined !== normalizedRoot && !combined.startsWith(rootPrefix)) {
    return {
      allowed: false,
      resolvedPath: combined,
      relativePath: '',
      reason: `Path escapes workspace boundary (${normalizedRoot})`,
    };
  }

  const relativePath =
    combined === normalizedRoot
      ? '.'
      : combined.slice(normalizedRoot === '/' ? 1 : normalizedRoot.length + 1);

  if (relativePath === '.env' || relativePath.endsWith('/.env') || relativePath.includes('.env.')) {
    return {
      allowed: false,
      resolvedPath: combined,
      relativePath,
      reason: 'Direct .env credential file access blocked by environment protection policy',
    };
  }

  return {
    allowed: true,
    resolvedPath: combined,
    relativePath,
  };
}

function normalizePosix(input: string): string {
  const isAbs = input.startsWith('/');
  const segments = input.split('/').filter((s) => s.length > 0 && s !== '.');
  const stack: string[] = [];
  for (const seg of segments) {
    if (seg === '..') {
      if (stack.length > 0 && stack[stack.length - 1] !== '..') {
        stack.pop();
      } else if (!isAbs) {
        stack.push('..');
      }
    } else {
      stack.push(seg);
    }
  }
  return (isAbs ? '/' : '') + stack.join('/');
}

export function classifyActionRisk(actionDescription: string, command?: string): RiskLevel {
  const text = `${actionDescription} ${command ?? ''}`.trim();
  if (DESTRUCTIVE_ACTION_PATTERNS.some((re) => re.test(text))) {
    return 'DESTRUCTIVE';
  }
  if (NETWORK_EXTERNAL_PATTERNS.some((re) => re.test(text))) {
    return 'EXTERNAL';
  }
  if (command && command.trim().length > 0) {
    return 'EXECUTE';
  }
  if (/\b(write|create|edit|modify|scaffold|patch|apply|generate)\b/i.test(text)) {
    return 'WRITE';
  }
  return 'READ';
}

export function validateCommandPolicy(
  command: string,
  options: { allowExternal?: boolean; allowDestructive?: boolean } = {}
): CommandValidationResult {
  const trimmed = command.trim();
  if (!trimmed) {
    return {
      allowed: false,
      riskLevel: 'EXECUTE',
      requiresApproval: false,
      reason: 'Empty command rejected',
    };
  }

  for (const rule of DANGEROUS_COMMAND_PATTERNS) {
    if (rule.pattern.test(trimmed)) {
      return {
        allowed: false,
        riskLevel: 'DESTRUCTIVE',
        requiresApproval: true,
        reason: `Blocked by security policy: ${rule.reason}`,
      };
    }
  }

  const riskLevel = classifyActionRisk(trimmed, trimmed);

  if (riskLevel === 'DESTRUCTIVE' && !options.allowDestructive) {
    return {
      allowed: false,
      riskLevel,
      requiresApproval: true,
      reason: 'Destructive command requires explicit human approval',
    };
  }

  if ((riskLevel === 'EXTERNAL' || riskLevel === 'NETWORK') && !options.allowExternal) {
    return {
      allowed: false,
      riskLevel,
      requiresApproval: true,
      reason: 'External network/package/deployment command requires explicit human approval',
    };
  }

  return {
    allowed: true,
    riskLevel,
    requiresApproval: false,
    reason: 'Command conforms to workspace sandbox policy',
  };
}

export function redactSecrets(input: string): string {
  let output = input;
  for (const pattern of SECRET_PATTERNS) {
    output = output.replace(pattern, (match, prefix) => {
      if (typeof prefix === 'string' && prefix.length > 0 && match.startsWith(prefix)) {
        return `${prefix}=[REDACTED]`;
      }
      return '[REDACTED]';
    });
  }
  return output;
}

export function sanitizeUserPrompt(rawPrompt: string, maxLength = 8000): string {
  const cleaned = rawPrompt.replace(/\0/g, '').trim();
  if (!cleaned) {
    throw new Error('Directive prompt cannot be empty');
  }
  return cleaned.slice(0, maxLength);
}
