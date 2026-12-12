/**
 * Development-only load baseline for the read endpoints the dashboard uses.
 *
 * It is deliberately dependency-free: Node's built-in `fetch` and
 * `perf_hooks` are enough to answer "what does this machine do today?". A
 * dedicated tool such as autocannon would add a dependency and its own
 * measurement quirks before there is a reason to need them.
 *
 * What it measures is a *baseline*, not a capacity promise: one process, one
 * machine, the development database. Compare runs on the same machine after a
 * change; do not quote the number as production throughput.
 *
 * Usage:
 *   npm run perf:seed -w backend
 *   npm run perf:load -w backend -- --duration 10 --concurrency 10
 *
 * Flags:
 *   --base-url     default http://localhost:3000
 *   --duration     measured seconds, default 10
 *   --concurrency  parallel workers, default 10
 *   --warmup       warmup seconds before measuring, default 3
 *   --email        default perf-owner@worknest.local
 *   --password     default worknest-perf-owner
 *   --workspace    workspace slug, default perf-lab
 */

import { performance } from 'node:perf_hooks';

function parseArgs(argv) {
  const args = {
    baseUrl: 'http://localhost:3000',
    duration: 10,
    concurrency: 10,
    warmup: 3,
    email: 'perf-owner@worknest.local',
    password: 'worknest-perf-owner',
    workspace: 'perf-lab',
  };

  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    const value = argv[index + 1];

    switch (flag) {
      case '--base-url':
        args.baseUrl = value;
        index += 1;
        break;
      case '--duration':
        args.duration = Number(value);
        index += 1;
        break;
      case '--concurrency':
        args.concurrency = Number(value);
        index += 1;
        break;
      case '--warmup':
        args.warmup = Number(value);
        index += 1;
        break;
      case '--email':
        args.email = value;
        index += 1;
        break;
      case '--password':
        args.password = value;
        index += 1;
        break;
      case '--workspace':
        args.workspace = value;
        index += 1;
        break;
      default:
        throw new Error(`Unknown argument: ${flag}`);
    }
  }

  if (!Number.isFinite(args.duration) || args.duration <= 0) {
    throw new Error('--duration must be a positive number of seconds.');
  }

  if (!Number.isInteger(args.concurrency) || args.concurrency < 1) {
    throw new Error('--concurrency must be a positive integer.');
  }

  if (!Number.isFinite(args.warmup) || args.warmup < 0) {
    throw new Error('--warmup must be zero or a positive number of seconds.');
  }

  return args;
}

function joinUrl(baseUrl, path) {
  return `${baseUrl.replace(/\/$/, '')}${path}`;
}

/**
 * Extracts the `name=value` pair from the login response.
 *
 * The session token is HttpOnly, so `fetch` never exposes it to page scripts;
 * the load test reads it the way a browser would, from the cookie jar. Only the
 * first segment is sent back: attributes such as `Path` and `SameSite` are
 * instructions to the browser, not part of the cookie value.
 */
function readSessionCookie(response) {
  const setCookies = response.headers.getSetCookie?.() ?? [];

  for (const header of setCookies) {
    const [pair] = header.split(';');

    if (pair !== undefined && pair.includes('=')) {
      return pair.trim();
    }
  }

  return undefined;
}

async function requestJson(url, options = {}) {
  const startedAt = performance.now();
  const response = await fetch(url, options);
  const body = await response.text();
  const durationMs = performance.now() - startedAt;

  let parsed;
  try {
    parsed = body === '' ? undefined : JSON.parse(body);
  } catch {
    parsed = undefined;
  }

  return { status: response.status, body: parsed, durationMs, response };
}

async function login(args) {
  const result = await requestJson(joinUrl(args.baseUrl, '/api/auth/login'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: args.email, password: args.password }),
  });

  if (result.status !== 200) {
    throw new Error(
      `Login failed with ${result.status}: ${JSON.stringify(result.body ?? 'no body')}. Did you run perf:seed?`,
    );
  }

  const cookie = readSessionCookie(result.response);

  if (cookie === undefined) {
    throw new Error('Login succeeded but no session cookie was returned.');
  }

  return cookie;
}

async function discoverTargets(args, cookie) {
  const headers = { cookie };

  const workspaceList = await requestJson(joinUrl(args.baseUrl, '/api/workspaces'), { headers });

  if (workspaceList.status !== 200) {
    throw new Error(`Workspace list failed with ${workspaceList.status}.`);
  }

  const workspaces = workspaceList.body?.data?.workspaces ?? [];
  const workspace = workspaces.find((candidate) => candidate.slug === args.workspace);

  if (workspace === undefined) {
    throw new Error(
      `Workspace "${args.workspace}" was not found. Run npm run perf:seed -w backend first.`,
    );
  }

  const projectList = await requestJson(
    joinUrl(args.baseUrl, `/api/workspaces/${workspace.id}/projects?limit=20&status=active`),
    { headers },
  );

  if (projectList.status !== 200) {
    throw new Error(`Project list failed with ${projectList.status}.`);
  }

  const project = projectList.body?.data?.projects?.[0];

  if (project === undefined) {
    throw new Error(`Workspace "${args.workspace}" has no active projects.`);
  }

  return { workspaceId: workspace.id, projectId: project.id };
}

function buildEndpoints(workspaceId, projectId) {
  return [
    { name: 'auth/me', path: '/api/auth/me' },
    { name: 'dashboard', path: `/api/workspaces/${workspaceId}/dashboard` },
    { name: 'projects', path: `/api/workspaces/${workspaceId}/projects?limit=20&status=active` },
    {
      name: 'tasks',
      path: `/api/workspaces/${workspaceId}/projects/${projectId}/tasks?limit=20`,
    },
  ];
}

function percentile(sorted, value) {
  if (sorted.length === 0) {
    return 0;
  }

  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((value / 100) * sorted.length) - 1),
  );
  return sorted[index];
}

function round(value) {
  return Math.round(value * 100) / 100;
}

/**
 * Runs one worker loop until the deadline, cycling through the endpoints.
 *
 * A worker awaits each request, so `concurrency` is the number of in-flight
 * requests, not a queue depth. Errors are recorded, not thrown: one failed
 * request should not stop the measurement.
 */
async function runWorker(baseUrl, endpoints, cookie, deadline, samples) {
  let cursor = 0;

  while (performance.now() < deadline) {
    const endpoint = endpoints[cursor % endpoints.length];
    cursor += 1;

    try {
      const result = await requestJson(joinUrl(baseUrl, endpoint.path), {
        headers: { cookie },
      });

      const sample = {
        endpoint: endpoint.name,
        status: result.status,
        durationMs: result.durationMs,
        ok: result.status >= 200 && result.status < 300,
      };

      samples.push(sample);
    } catch (error) {
      samples.push({
        endpoint: endpoint.name,
        status: 0,
        durationMs: 0,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}

function summarize(samples) {
  const durations = samples.map((sample) => sample.durationMs).sort((a, b) => a - b);
  const errors = samples.filter((sample) => !sample.ok);
  const statuses = {};

  for (const sample of samples) {
    statuses[sample.status] = (statuses[sample.status] ?? 0) + 1;
  }

  return {
    requests: samples.length,
    errors: errors.length,
    errorRate: samples.length === 0 ? 0 : errors.length / samples.length,
    statuses,
    min: durations[0] ?? 0,
    p50: percentile(durations, 50),
    p95: percentile(durations, 95),
    p99: percentile(durations, 99),
    max: durations[durations.length - 1] ?? 0,
    mean:
      durations.length === 0
        ? 0
        : durations.reduce((sum, value) => sum + value, 0) / durations.length,
  };
}

function formatStatuses(statuses) {
  return Object.entries(statuses)
    .sort(([left], [right]) => Number(left) - Number(right))
    .map(([status, count]) => `${status}:${count}`)
    .join(' ');
}

function printTable(rows) {
  const header = [
    'endpoint',
    'requests',
    'errors',
    'req/s',
    'min ms',
    'p50 ms',
    'p95 ms',
    'p99 ms',
    'max ms',
    'statuses',
  ];
  const widths = header.map((title) => title.length);

  for (const row of rows) {
    row.forEach((cell, index) => {
      widths[index] = Math.max(widths[index], String(cell).length);
    });
  }

  const line = (cells) => cells.map((cell, index) => String(cell).padEnd(widths[index])).join('  ');

  console.log(line(header));
  console.log(widths.map((width) => '-'.repeat(width)).join('  '));

  for (const row of rows) {
    console.log(line(row));
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  console.log(`Target:       ${args.baseUrl}`);
  console.log(`Login:        ${args.email}`);
  console.log(`Warmup:       ${args.warmup}s`);
  console.log(`Measured:     ${args.duration}s at concurrency ${args.concurrency}`);
  console.log('');

  const cookie = await login(args);
  const { workspaceId, projectId } = await discoverTargets(args, cookie);
  const endpoints = buildEndpoints(workspaceId, projectId);

  console.log(`Workspace:    ${workspaceId}`);
  console.log(`Project:      ${projectId}`);
  console.log(`Endpoints:    ${endpoints.map((endpoint) => endpoint.name).join(', ')}`);
  console.log('');

  if (args.warmup > 0) {
    console.log('Warming up...');
    const warmupSamples = [];
    const warmupDeadline = performance.now() + args.warmup * 1000;
    await Promise.all(
      Array.from({ length: args.concurrency }, () =>
        runWorker(args.baseUrl, endpoints, cookie, warmupDeadline, warmupSamples),
      ),
    );
    const warmupErrors = warmupSamples.filter((sample) => !sample.ok).length;

    if (warmupErrors > 0) {
      console.warn(
        `Warmup had ${warmupErrors}/${warmupSamples.length} failed requests; measuring anyway.`,
      );
    }
  }

  console.log('Measuring...');
  const samples = [];
  const startedAt = performance.now();
  const deadline = startedAt + args.duration * 1000;

  await Promise.all(
    Array.from({ length: args.concurrency }, () =>
      runWorker(args.baseUrl, endpoints, cookie, deadline, samples),
    ),
  );

  const elapsedSeconds = (performance.now() - startedAt) / 1000;
  const overall = summarize(samples);

  console.log('');
  console.log(`Elapsed:      ${round(elapsedSeconds)}s`);
  console.log(`Throughput:   ${round(overall.requests / elapsedSeconds)} req/s`);
  console.log(`Requests:     ${overall.requests}`);
  console.log(`Errors:       ${overall.errors} (${round(overall.errorRate * 100)}%)`);
  console.log(`Statuses:     ${JSON.stringify(overall.statuses)}`);
  console.log(
    `Latency:      p50 ${round(overall.p50)}ms  p95 ${round(overall.p95)}ms  ` +
      `p99 ${round(overall.p99)}ms  max ${round(overall.max)}ms  mean ${round(overall.mean)}ms`,
  );
  console.log('');

  const rows = ['overall', ...endpoints.map((endpoint) => endpoint.name)].map((name) => {
    const selected =
      name === 'overall' ? samples : samples.filter((sample) => sample.endpoint === name);
    const summary = summarize(selected);

    return [
      name,
      summary.requests,
      summary.errors,
      round(summary.requests / elapsedSeconds),
      round(summary.min),
      round(summary.p50),
      round(summary.p95),
      round(summary.p99),
      round(summary.max),
      formatStatuses(summary.statuses),
    ];
  });

  printTable(rows);

  const failure = overall.requests === 0 || overall.errors > 0;

  if (overall.requests === 0) {
    console.error('\nNo requests completed.');
  } else if (overall.errors > 0) {
    console.error('\nThe run had failed requests; see the status counts above.');
  }

  process.exitCode = failure ? 1 : 0;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
