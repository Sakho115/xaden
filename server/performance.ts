import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import type { BundleChunkMetric, PerformanceBaseline } from '../src/core/types.js';

export interface BaselineComparison {
  beforeLabel: string;
  afterLabel: string;
  initialJsDeltaBytes: number;
  totalJsDeltaBytes: number;
  buildDurationDeltaMs: number | null;
  fpsDelta: number | null;
  summary: string[];
}

export class PerformanceAnalyzer {
  analyzeDist(
    workspacePath: string,
    options: {
      label: string;
      buildDurationMs?: number;
      browserAvgFps?: number | null;
      browserMaxFrameTimeMs?: number | null;
      drawCalls?: number | null;
      triangles?: number | null;
    }
  ): PerformanceBaseline {
    const resolved = path.resolve(workspacePath);
    const distDir = path.join(resolved, 'dist');
    const assetsDir = path.join(distDir, 'assets');
    const indexHtmlPath = path.join(distDir, 'index.html');

    const initialAssets = new Set<string>();
    if (fs.existsSync(indexHtmlPath)) {
      const html = fs.readFileSync(indexHtmlPath, 'utf8');
      const matches = html.matchAll(/(?:src|href)=["']\/?assets\/([^"']+)["']/g);
      for (const m of matches) {
        initialAssets.add(m[1]);
      }
    }

    const chunks: BundleChunkMetric[] = [];
    let totalAssetBytes = 0;

    if (fs.existsSync(assetsDir)) {
      const entries = fs.readdirSync(assetsDir).sort();
      // Also follow static imports from initial JS entry chunks
      const visited = new Set<string>();
      const queue = [...initialAssets];
      while (queue.length > 0) {
        const file = queue.shift()!;
        if (visited.has(file)) continue;
        visited.add(file);
        if (!file.endsWith('.js')) continue;
        const full = path.join(assetsDir, file);
        if (!fs.existsSync(full)) continue;
        const text = fs.readFileSync(full, 'utf8');
        // Static top-level imports indicate eagerly fetched initial chunks
        const staticImports = text.matchAll(/import\s*(?:\{[^}]*\}|\*\s*as\s+\w+|\w+)?\s*from\s*["']\.\/([^"']+\.js)["']/g);
        for (const m of staticImports) {
          initialAssets.add(m[1]);
          queue.push(m[1]);
        }
      }

      for (const file of entries) {
        const full = path.join(assetsDir, file);
        const stat = fs.statSync(full);
        if (!stat.isFile()) continue;
        totalAssetBytes += stat.size;
        if (file.endsWith('.js') || file.endsWith('.css')) {
          const buf = fs.readFileSync(full);
          const gz = zlib.gzipSync(buf).length;
          chunks.push({
            file,
            bytes: stat.size,
            gzipEstimateBytes: gz,
            isInitial: initialAssets.has(file),
          });
        }
      }
    }

    const jsChunks = chunks.filter((c) => c.file.endsWith('.js'));
    const initialJsBytes = jsChunks
      .filter((c) => c.isInitial)
      .reduce((acc, c) => acc + c.bytes, 0);
    const totalJsBytes = jsChunks.reduce((acc, c) => acc + c.bytes, 0);
    const oversizedChunks = jsChunks
      .filter((c) => c.bytes > 500 * 1024)
      .map((c) => `${c.file} (${(c.bytes / 1024).toFixed(1)} KB)`);

    const recommendations: string[] = [];
    if (initialJsBytes > 320 * 1024) {
      recommendations.push(
        `Initial JS (${(initialJsBytes / 1024).toFixed(1)} KB) exceeds 320 KB target; defer heavy 3D/editor modules via dynamic import().`
      );
    }
    if (oversizedChunks.length > 0) {
      recommendations.push(
        `Oversized chunks >500 KB detected: ${oversizedChunks.join(', ')}. Consider splitting vendor groups or dynamic loaders.`
      );
    }
    if (
      typeof options.browserAvgFps === 'number' &&
      options.browserAvgFps < 30
    ) {
      recommendations.push(
        `Measured FPS (${options.browserAvgFps.toFixed(1)}) is below 30 FPS; switch default profile to performance/low or enable demand rendering.`
      );
    }
    if (recommendations.length === 0) {
      recommendations.push('Bundle budget and measured rendering metrics are within healthy thresholds.');
    }

    const memMb = Number((process.memoryUsage().heapUsed / (1024 * 1024)).toFixed(2));

    return {
      id: `perf-${Date.now()}`,
      workspacePath: resolved,
      label: options.label,
      timestamp: new Date().toISOString(),
      buildDurationMs:
        typeof options.buildDurationMs === 'number'
          ? { value: options.buildDurationMs, status: 'measured', source: 'vite-build' }
          : { value: null, status: 'unavailable', source: 'vite-build' },
      initialJsBytes: {
        value: jsChunks.length > 0 ? initialJsBytes : null,
        status: jsChunks.length > 0 ? 'measured' : 'unavailable',
        source: 'dist/index.html + static-imports',
      },
      totalJsBytes: {
        value: jsChunks.length > 0 ? totalJsBytes : null,
        status: jsChunks.length > 0 ? 'measured' : 'unavailable',
        source: 'dist/assets/*.js',
      },
      totalAssetBytes: {
        value: fs.existsSync(assetsDir) ? totalAssetBytes : null,
        status: fs.existsSync(assetsDir) ? 'measured' : 'unavailable',
        source: 'dist/assets/*',
      },
      chunkCount: {
        value: jsChunks.length,
        status: fs.existsSync(assetsDir) ? 'measured' : 'unavailable',
        source: 'dist/assets/*.js',
      },
      oversizedChunks,
      chunks,
      browserAvgFps:
        typeof options.browserAvgFps === 'number'
          ? { value: options.browserAvgFps, status: 'measured', source: 'playwright-raf' }
          : { value: null, status: 'unavailable', source: 'playwright-raf' },
      browserMaxFrameTimeMs:
        typeof options.browserMaxFrameTimeMs === 'number'
          ? { value: options.browserMaxFrameTimeMs, status: 'measured', source: 'playwright-raf' }
          : { value: null, status: 'unavailable', source: 'playwright-raf' },
      drawCalls:
        typeof options.drawCalls === 'number'
          ? { value: options.drawCalls, status: 'measured', source: 'WebGLRenderer.info' }
          : { value: null, status: 'unavailable', source: 'WebGLRenderer.info' },
      triangles:
        typeof options.triangles === 'number'
          ? { value: options.triangles, status: 'measured', source: 'WebGLRenderer.info' }
          : { value: null, status: 'unavailable', source: 'WebGLRenderer.info' },
      heapUsedMb: {
        value: memMb,
        status: 'measured',
        source: 'process.memoryUsage().heapUsed',
      },
      recommendations,
    };
  }

  compareBaselines(before: PerformanceBaseline, after: PerformanceBaseline): BaselineComparison {
    const initBefore = before.initialJsBytes.value ?? 0;
    const initAfter = after.initialJsBytes.value ?? 0;
    const totBefore = before.totalJsBytes.value ?? 0;
    const totAfter = after.totalJsBytes.value ?? 0;

    const initialJsDeltaBytes = initAfter - initBefore;
    const totalJsDeltaBytes = totAfter - totBefore;
    const buildDurationDeltaMs =
      before.buildDurationMs.value !== null && after.buildDurationMs.value !== null
        ? after.buildDurationMs.value - before.buildDurationMs.value
        : null;
    const fpsDelta =
      before.browserAvgFps.value !== null && after.browserAvgFps.value !== null
        ? Number((after.browserAvgFps.value - before.browserAvgFps.value).toFixed(2))
        : null;

    const summary: string[] = [
      `Initial JS delta: ${(initialJsDeltaBytes / 1024).toFixed(2)} KB (${(initBefore / 1024).toFixed(1)} KB -> ${(initAfter / 1024).toFixed(1)} KB)`,
      `Total JS delta: ${(totalJsDeltaBytes / 1024).toFixed(2)} KB (${(totBefore / 1024).toFixed(1)} KB -> ${(totAfter / 1024).toFixed(1)} KB)`,
    ];
    if (buildDurationDeltaMs !== null) {
      summary.push(`Build time delta: ${buildDurationDeltaMs >= 0 ? '+' : ''}${buildDurationDeltaMs} ms`);
    }
    if (fpsDelta !== null) {
      summary.push(`FPS delta: ${fpsDelta >= 0 ? '+' : ''}${fpsDelta} FPS`);
    }

    return {
      beforeLabel: before.label,
      afterLabel: after.label,
      initialJsDeltaBytes,
      totalJsDeltaBytes,
      buildDurationDeltaMs,
      fpsDelta,
      summary,
    };
  }
}
