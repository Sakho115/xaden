import type { TaskNode, TaskStatus } from './types.js';

export interface DagValidationResult {
  valid: boolean;
  errors: string[];
  topologicalOrder: string[];
  batches: string[][];
}

export class DagEngine {
  /**
   * Validates task uniqueness, missing dependencies, and acyclicity, and computes parallel execution batches.
   */
  static validate(tasks: readonly TaskNode[]): DagValidationResult {
    const errors: string[] = [];
    const byId = new Map<string, TaskNode>();

    for (const task of tasks) {
      if (byId.has(task.id)) {
        errors.push(`Duplicate task id: ${task.id}`);
      } else {
        byId.set(task.id, task);
      }
    }

    for (const task of tasks) {
      for (const dep of task.dependsOn) {
        if (dep === task.id) {
          errors.push(`Task ${task.id} cannot depend on itself`);
        } else if (!byId.has(dep)) {
          errors.push(`Task ${task.id} depends on unknown task ${dep}`);
        }
      }
    }

    if (errors.length > 0) {
      return { valid: false, errors, topologicalOrder: [], batches: [] };
    }

    const inDegree = new Map<string, number>();
    const dependents = new Map<string, string[]>();
    for (const task of tasks) {
      inDegree.set(task.id, task.dependsOn.length);
      dependents.set(task.id, []);
    }
    for (const task of tasks) {
      for (const dep of task.dependsOn) {
        dependents.get(dep)!.push(task.id);
      }
    }

    const batches: string[][] = [];
    const topologicalOrder: string[] = [];
    let currentLayer = tasks
      .filter((t) => (inDegree.get(t.id) ?? 0) === 0)
      .map((t) => t.id);

    while (currentLayer.length > 0) {
      batches.push(currentLayer);
      topologicalOrder.push(...currentLayer);
      const nextLayer: string[] = [];
      for (const id of currentLayer) {
        for (const childId of dependents.get(id) ?? []) {
          const nextDeg = (inDegree.get(childId) ?? 0) - 1;
          inDegree.set(childId, nextDeg);
          if (nextDeg === 0) {
            nextLayer.push(childId);
          }
        }
      }
      currentLayer = nextLayer;
    }

    if (topologicalOrder.length !== tasks.length) {
      const cycleNodes = tasks
        .filter((t) => !topologicalOrder.includes(t.id))
        .map((t) => t.id);
      errors.push(`Cycle detected involving tasks: ${cycleNodes.join(', ')}`);
      return { valid: false, errors, topologicalOrder: [], batches: [] };
    }

    return { valid: true, errors: [], topologicalOrder, batches };
  }

  /**
   * Returns pending/queued tasks whose dependencies are all completed AND whose file scopes
   * do not collide with currently running tasks or earlier selected tasks in the same batch.
   */
  static getReadyTasks(tasks: readonly TaskNode[], maxConcurrency = 4): TaskNode[] {
    const byId = new Map(tasks.map((t) => [t.id, t]));
    const lockedFiles = new Set<string>();

    for (const task of tasks) {
      if (task.status === 'running') {
        for (const file of task.filesScope) {
          lockedFiles.add(file);
        }
      }
    }

    const activeCount = tasks.filter((t) => t.status === 'running').length;
    let remainingSlots = Math.max(0, maxConcurrency - activeCount);
    const ready: TaskNode[] = [];

    for (const task of tasks) {
      if (remainingSlots <= 0) break;
      if (task.status !== 'pending' && task.status !== 'queued') continue;

      const depsComplete = task.dependsOn.every((depId) => {
        const dep = byId.get(depId);
        return dep?.status === 'completed';
      });
      if (!depsComplete) continue;

      if (task.requiresApproval && task.approvalStatus !== 'approved') {
        continue;
      }

      const hasConflict = task.filesScope.some((file) => lockedFiles.has(file));
      if (hasConflict) continue;

      for (const file of task.filesScope) {
        lockedFiles.add(file);
      }
      ready.push(task);
      remainingSlots--;
    }

    return ready;
  }

  /**
   * Marks downstream tasks of failed or cancelled prerequisites as blocked/cancelled cleanly.
   */
  static propagateBlockers(tasks: TaskNode[]): boolean {
    const byId = new Map(tasks.map((t) => [t.id, t]));
    let changed = false;

    for (const task of tasks) {
      if (task.status !== 'pending' && task.status !== 'queued' && task.status !== 'blocked') {
        continue;
      }

      const depStatuses = task.dependsOn.map((id) => byId.get(id)?.status);
      const anyCancelled = depStatuses.some((s) => s === 'cancelled');
      const anyFailedOrBlocked = depStatuses.some((s) => s === 'failed' || s === 'blocked');

      if (anyCancelled) {
        task.status = 'cancelled';
        task.error = 'Cancelled because an upstream dependency was cancelled';
        changed = true;
      } else if (anyFailedOrBlocked && task.status !== 'blocked') {
        task.status = 'blocked';
        task.error = 'Blocked by failed upstream dependency';
        changed = true;
      }
    }

    return changed;
  }

  static hasUnfinishedWork(tasks: readonly TaskNode[]): boolean {
    const terminal: ReadonlySet<TaskStatus> = new Set([
      'completed',
      'failed',
      'cancelled',
      'blocked',
    ]);
    return tasks.some((t) => !terminal.has(t.status));
  }

  static isDeadlocked(tasks: readonly TaskNode[]): boolean {
    const active = tasks.some(
      (t) => t.status === 'running' || t.status === 'awaiting_approval'
    );
    if (active) return false;
    const ready = DagEngine.getReadyTasks(tasks);
    if (ready.length > 0) return false;
    return tasks.some((t) => t.status === 'pending' || t.status === 'queued');
  }
}
