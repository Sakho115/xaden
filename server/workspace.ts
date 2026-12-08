import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { resolveLexicalWorkspacePath } from '../src/core/security.js';
import type { SpecialistId } from '../src/core/types.js';

export interface FileSnapshotEntry {
  relativePath: string;
  existed: boolean;
  sha256: string;
  contentBase64?: string;
}

export interface WorkspaceSnapshot {
  snapshotId: string;
  workspaceRoot: string;
  createdAt: string;
  entries: FileSnapshotEntry[];
  gitHead?: string;
}

export class FileOwnershipError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FileOwnershipError';
  }
}

export class WorkspaceBoundaryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WorkspaceBoundaryError';
  }
}

export class WorkspaceController {
  readonly root: string;
  private readonly snapshotsDir: string;
  private readonly fileLocks = new Map<string, { taskId: string; agentId: SpecialistId }>();

  constructor(workspaceRoot: string, snapshotsDir?: string) {
    this.root = path.resolve(workspaceRoot);
    fs.mkdirSync(this.root, { recursive: true });
    this.snapshotsDir = snapshotsDir ?? path.join(this.root, '.xaden', 'snapshots');
    fs.mkdirSync(this.snapshotsDir, { recursive: true });
  }

  /**
   * Resolves a target path strictly inside workspace root, checking both lexical and realpath boundaries.
   */
  resolveSafePath(candidatePath: string): { absolutePath: string; relativePath: string } {
    const lexical = resolveLexicalWorkspacePath(this.root, candidatePath);
    if (!lexical.allowed) {
      throw new WorkspaceBoundaryError(lexical.reason ?? `Unsafe path: ${candidatePath}`);
    }

    const rootReal = fs.realpathSync(this.root);
    const abs = path.resolve(this.root, lexical.relativePath);

    // Walk up until an existing parent exists to verify no symlink escapes the workspace.
    let probe = abs;
    while (!fs.existsSync(probe)) {
      const parent = path.dirname(probe);
      if (parent === probe) break;
      probe = parent;
    }
    if (fs.existsSync(probe)) {
      const realProbe = fs.realpathSync(probe);
      const prefix = rootReal.endsWith(path.sep) ? rootReal : `${rootReal}${path.sep}`;
      if (realProbe !== rootReal && !realProbe.startsWith(prefix)) {
        throw new WorkspaceBoundaryError(`Symlink boundary escape blocked: ${candidatePath}`);
      }
    }

    return {
      absolutePath: abs,
      relativePath: lexical.relativePath.replace(/\\/g, '/'),
    };
  }

  acquireLocks(taskId: string, agentId: SpecialistId, paths: readonly string[]): void {
    const resolvedList = paths.map((p) => this.resolveSafePath(p).relativePath);
    for (const rel of resolvedList) {
      const owner = this.fileLocks.get(rel);
      if (owner && owner.taskId !== taskId) {
        throw new FileOwnershipError(
          `File "${rel}" is locked by task ${owner.taskId} (${owner.agentId}); cannot assign to ${taskId} (${agentId})`
        );
      }
    }
    for (const rel of resolvedList) {
      this.fileLocks.set(rel, { taskId, agentId });
    }
  }

  releaseLocks(taskId: string): void {
    for (const [rel, owner] of this.fileLocks.entries()) {
      if (owner.taskId === taskId) {
        this.fileLocks.delete(rel);
      }
    }
  }

  getActiveLocks(): { path: string; taskId: string; agentId: SpecialistId }[] {
    return Array.from(this.fileLocks.entries()).map(([p, info]) => ({
      path: p,
      taskId: info.taskId,
      agentId: info.agentId,
    }));
  }

  readText(relativeOrAbsPath: string): string {
    const { absolutePath } = this.resolveSafePath(relativeOrAbsPath);
    return fs.readFileSync(absolutePath, 'utf8');
  }

  writeTextAtomic(
    relativeOrAbsPath: string,
    content: string,
    ownerTaskId?: string
  ): { relativePath: string; sha256: string; bytes: number } {
    const { absolutePath, relativePath } = this.resolveSafePath(relativeOrAbsPath);
    if (ownerTaskId) {
      const lock = this.fileLocks.get(relativePath);
      if (lock && lock.taskId !== ownerTaskId) {
        throw new FileOwnershipError(`Write denied: ${relativePath} is owned by ${lock.taskId}`);
      }
    }

    fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
    const tmp = `${absolutePath}.${process.pid}.${Date.now()}.tmp`;
    const buf = Buffer.from(content, 'utf8');
    fs.writeFileSync(tmp, buf);
    fs.renameSync(tmp, absolutePath);

    return {
      relativePath,
      sha256: crypto.createHash('sha256').update(buf).digest('hex'),
      bytes: buf.length,
    };
  }

  createSnapshot(paths: readonly string[], snapshotId?: string): WorkspaceSnapshot {
    const id = snapshotId ?? `snap-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const uniqueRel = Array.from(new Set(paths.map((p) => this.resolveSafePath(p).relativePath)));
    const entries: FileSnapshotEntry[] = uniqueRel.map((rel) => {
      const abs = path.join(this.root, rel);
      if (!fs.existsSync(abs)) {
        return { relativePath: rel, existed: false, sha256: '' };
      }
      const buf = fs.readFileSync(abs);
      return {
        relativePath: rel,
        existed: true,
        sha256: crypto.createHash('sha256').update(buf).digest('hex'),
        contentBase64: buf.toString('base64'),
      };
    });

    const snapshot: WorkspaceSnapshot = {
      snapshotId: id,
      workspaceRoot: this.root,
      createdAt: new Date().toISOString(),
      entries,
      gitHead: this.tryGetGitHead(),
    };

    const file = path.join(this.snapshotsDir, `${id}.json`);
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(snapshot, null, 2) + '\n', 'utf8');
    fs.renameSync(tmp, file);
    return snapshot;
  }

  rollbackSnapshot(snapshotId: string): { restored: string[]; deleted: string[] } {
    const file = path.join(this.snapshotsDir, `${snapshotId}.json`);
    if (!fs.existsSync(file)) {
      throw new Error(`Snapshot not found: ${snapshotId}`);
    }
    const snapshot = JSON.parse(fs.readFileSync(file, 'utf8')) as WorkspaceSnapshot;
    const restored: string[] = [];
    const deleted: string[] = [];

    for (const entry of snapshot.entries) {
      const { absolutePath, relativePath } = this.resolveSafePath(entry.relativePath);
      if (!entry.existed) {
        if (fs.existsSync(absolutePath)) {
          fs.unlinkSync(absolutePath);
          deleted.push(relativePath);
        }
      } else {
        const buf = Buffer.from(entry.contentBase64 ?? '', 'base64');
        fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
        const tmp = `${absolutePath}.rollback.tmp`;
        fs.writeFileSync(tmp, buf);
        fs.renameSync(tmp, absolutePath);
        restored.push(relativePath);
      }
    }

    return { restored, deleted };
  }

  listProjectFiles(maxFiles = 250): string[] {
    const results: string[] = [];
    const walk = (dir: string): void => {
      if (results.length >= maxFiles) return;
      const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
        a.name.localeCompare(b.name)
      );
      for (const entry of entries) {
        if (results.length >= maxFiles) break;
        if (
          entry.name === 'node_modules' ||
          entry.name === 'dist' ||
          entry.name === 'dist-server' ||
          entry.name === '.git' ||
          entry.name === '.xaden-state'
        ) {
          continue;
        }
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (entry.isFile()) {
          results.push(path.relative(this.root, full).replace(/\\/g, '/'));
        }
      }
    };
    if (fs.existsSync(this.root)) walk(this.root);
    return results;
  }

  tryGetGitHead(): string | undefined {
    try {
      return execFileSync('git', ['-C', this.root, 'rev-parse', 'HEAD'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
    } catch {
      return undefined;
    }
  }
}
