import assert from 'node:assert/strict';
import test from 'node:test';
import { createXadenHttpServer } from '../server/httpServer.js';
import { analyzeIntent, selectTechnologyStack } from '../src/core/planner.js';
import { generateAppBlueprint } from '../src/generators/blueprint.js';
import { generateProjectFiles } from '../src/generators/scaffold.js';

test('generateAppBlueprint & generateProjectFiles cover all 13 interactive 3D application domains', () => {
  const prompts = [
    'Build a futuristic portfolio website',
    'Create a realistic 3D car configurator',
    'Construct an interactive solar system',
    'Build a complete 3D e-commerce store with cart and checkout',
    'Create an architectural visualization of a city',
    'Build a 3D multiplayer game environment with collisions',
    'Create an interactive operating-system-inspired desktop',
    'Build a scientific wave simulation',
    'Create a 3D virtual laboratory for chemistry',
    'Construct an immersive 3D data visualization dashboard',
    'Build a fully interactive digital twin with sensors',
    'Create a complex 3D educational environment',
    'Build a general 3D interactive showcase',
  ];

  for (const prompt of prompts) {
    const analysis = analyzeIntent(prompt);
    const stack = selectTechnologyStack(analysis);
    const blueprint = generateAppBlueprint(analysis, stack);
    const files = generateProjectFiles(blueprint);

    assert.ok(blueprint.entities.length >= 1, `Expected entities for "${prompt}"`);
    assert.ok(files.some((f) => f.path === 'src/App.tsx'));
    assert.ok(files.some((f) => f.path === 'src/adaptiveEngine.ts'));
    assert.ok(files.some((f) => f.path === 'src/blueprint.ts'));
    assert.ok(files.some((f) => f.path === 'package.json'));
  }
});

test('HTTP + SSE Control Server exposes health, state, inspect, profile, and custom specialist plugin APIs', async () => {
  const srv = createXadenHttpServer({
    workspaceRoot: process.cwd(),
    port: 0,
  });
  const port = await srv.start();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const health = await fetch(`${baseUrl}/api/health`).then((r) => r.json() as Promise<{ ok: boolean }>);
    assert.equal(health.ok, true);

    const state = await fetch(`${baseUrl}/api/state`).then((r) => r.json() as Promise<{ specialists: unknown[]; plugins: { templates: unknown[] } }>);
    assert.ok(state.specialists.length >= 7);
    assert.ok(state.plugins.templates.length >= 13);

    const profRes = await fetch(`${baseUrl}/api/profile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile: 'performance' }),
    }).then((r) => r.json() as Promise<{ profile: string }>);
    assert.equal(profRes.profile, 'performance');

    const pluginRes = await fetch(`${baseUrl}/api/plugins/specialists`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'xr-audio',
        name: 'XRAUDIO',
        title: 'SPATIAL AUDIO',
        role: 'WebAudio 3D audio engine',
        domains: ['audio'],
        tools: ['webaudio'],
        color: '#22d3ee',
        secondaryColor: '#0e7490',
        glowColor: 'rgba(34,211,238,0.3)',
        iconName: 'Activity',
        position: [0, 3, 0],
        heuristics: 'Audio tasks',
        operatingLoopRole: 'Audio',
        description: 'Custom plugin specialist',
        directives: ['Stay lightweight'],
        capabilities: [{ name: 'WebAudio', level: 95 }],
        costTier: 'low',
        maxConcurrentTasks: 2,
      }),
    });
    assert.equal(pluginRes.status, 201);

    // Reject path escape on inspect API with 403 Forbidden
    const badInspect = await fetch(`${baseUrl}/api/projects/inspect?dir=../../etc`);
    assert.equal(badInspect.status, 403);

    // Verify local CORS whitelist & cross-origin rejection
    const allowedCors = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'http://localhost:5173' },
    });
    assert.equal(allowedCors.status, 200);
    assert.equal(allowedCors.headers.get('access-control-allow-origin'), 'http://localhost:5173');

    const deniedCors = await fetch(`${baseUrl}/api/profile`, {
      method: 'POST',
      headers: { Origin: 'https://untrusted.example.com', 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile: 'low' }),
    });
    assert.equal(deniedCors.status, 403);

    // Reject invalid profile & orchestrator override attempts
    const badProfile = await fetch(`${baseUrl}/api/profile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile: 'potato' }),
    });
    assert.equal(badProfile.status, 400);

    const badOverride = await fetch(`${baseUrl}/api/plugins/specialists`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'xaden', name: 'Fake', title: 'Fake', role: 'Fake', domains: [], tools: [] }),
    });
    assert.equal(badOverride.status, 400);

    // Verify /api/demos and /api/benchmarks routes respond cleanly
    const demosRes = await fetch(`${baseUrl}/api/demos`);
    assert.equal(demosRes.status, 200);
    const demosJson = (await demosRes.json()) as { demos: { id: string }[] };
    assert.ok(demosJson.demos.some((d) => d.id === 'architectural-world'));
    assert.ok(demosJson.demos.some((d) => d.id === 'spatial-desktop'));
    assert.ok(demosJson.demos.some((d) => d.id === 'commerce-3d'));

    const benchRes = await fetch(`${baseUrl}/api/benchmarks`);
    assert.equal(benchRes.status, 200);
  } finally {
    await srv.stop();
  }
});
