import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-06-01T10:00:00.000Z');
const ago = (ms, from = NOW) => new Date(from.getTime() - ms).toISOString();

let dir, dataFile, server, base, clock;

function writeLinks(links) {
  const out = {};
  for (const [slug, l] of Object.entries(links)) {
    out[slug] = { url: 'https://example.com/' + slug, visits: 0, lastVisitedAt: null, ...l };
  }
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });
  fs.writeFileSync(dataFile, JSON.stringify({ links: out }));
}
async function start(options = {}) {
  server = createApp({ dataFile, now: () => clock, ...options });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
}
async function stop() {
  if (!server) return;
  await new Promise((r) => { server.close(r); server.closeAllConnections(); });
  server = null;
}
const status = async (p) => (await fetch(base + p, { redirect: 'manual' })).status;
const post = (body) => fetch(`${base}/links`, { method: 'POST', body: JSON.stringify(body) });

beforeEach(() => {
  clock = new Date(NOW);
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cleanup-'));
  dataFile = path.join(dir, 'links.json');
});
afterEach(async () => {
  await stop();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('a never-visited Link created over 90 days ago is gone at start', async () => {
  writeLinks({ old: { createdAt: ago(91 * DAY) } });
  await start();
  assert.equal(await status('/old'), 404);
  assert.equal(await status('/links/old'), 404);
});

test('Links used or created within the days stay, including an old Link with a recent Last Visit', async () => {
  writeLinks({
    fresh: { createdAt: ago(10 * DAY) },
    visited: { createdAt: ago(200 * DAY), visits: 3, lastVisitedAt: ago(5 * DAY) },
  });
  await start();
  assert.equal(await status('/fresh'), 302);
  assert.equal(await status('/links/visited'), 200);
});

test('a Link whose Last Visit is over 90 days ago is removed', async () => {
  writeLinks({ unused: { createdAt: ago(300 * DAY), visits: 1, lastVisitedAt: ago(100 * DAY) } });
  await start();
  assert.equal(await status('/links/unused'), 404);
});

test('boundary: exactly days x 24h ago is kept, 1 ms more is removed', async () => {
  writeLinks({
    exact: { createdAt: ago(90 * DAY) },
    over: { createdAt: ago(90 * DAY + 1) },
  });
  await start();
  assert.equal(await status('/links/exact'), 200);
  assert.equal(await status('/links/over'), 404);
});

test('a removed Slug can be created again', async () => {
  writeLinks({ old: { createdAt: ago(91 * DAY) } });
  await start();
  assert.equal((await post({ url: 'https://example.com/new', slug: 'old' })).status, 201);
});

test('a custom unusedAfterDays is honoured', async () => {
  writeLinks({ a: { createdAt: ago(8 * DAY) }, b: { createdAt: ago(6 * DAY) } });
  await start({ unusedAfterDays: 7 });
  assert.equal(await status('/links/a'), 404);
  assert.equal(await status('/links/b'), 200);
});

test('prints one line per removed Link, and nothing when none are removed', async (t) => {
  const lines = [];
  t.mock.method(console, 'log', (l) => lines.push(l));
  const created = ago(91 * DAY);
  const visited = ago(95 * DAY);
  writeLinks({
    one: { createdAt: created },
    two: { createdAt: ago(300 * DAY), visits: 2, lastVisitedAt: visited },
    keep: { createdAt: ago(1 * DAY) },
  });
  await start();
  assert.deepEqual(lines.sort(), [
    `Removed unused Link one (https://example.com/one): last Visit never, created ${created}`,
    `Removed unused Link two (https://example.com/two): last Visit ${visited}, created ${ago(300 * DAY)}`,
  ]);
  lines.length = 0;
  await stop();
  await start();
  assert.deepEqual(lines, []);
});

test('the timer removes a Link while the server runs', { timeout: 10000 }, async (t) => {
  const lines = [];
  t.mock.method(console, 'log', (l) => lines.push(l));
  writeLinks({ soon: { createdAt: ago(80 * DAY) } });
  await start({ cleanupIntervalMs: 20 });
  assert.equal(await status('/links/soon'), 200);
  clock = new Date(NOW.getTime() + 20 * DAY);
  while ((await status('/links/soon')) !== 404) await new Promise((r) => setTimeout(r, 20));
  assert.equal(lines.length, 1);
});

test('after the server closes the timer no longer runs', { timeout: 10000 }, async (t) => {
  const lines = [];
  t.mock.method(console, 'log', (l) => lines.push(l));
  writeLinks({ later: { createdAt: ago(80 * DAY) } });
  await start({ cleanupIntervalMs: 20 });
  await stop();
  clock = new Date(NOW.getTime() + 20 * DAY); // now the Link is unused, but nobody is cleaning
  await new Promise((r) => setTimeout(r, 150));
  assert.deepEqual(lines, []);
});

test('a failing write during a timer Clean-up leaves the Links and the server running', { timeout: 10000 }, async (t) => {
  if (process.getuid?.() === 0) return t.skip('root ignores directory permissions');
  const errors = [];
  t.mock.method(console, 'error', (e) => errors.push(e));
  writeLinks({ doomed: { createdAt: ago(80 * DAY) } });
  await start({ cleanupIntervalMs: 20 });
  fs.chmodSync(dir, 0o555); // a read-only folder makes every write fail
  try {
    clock = new Date(NOW.getTime() + 20 * DAY);
    while (errors.length === 0) await new Promise((r) => setTimeout(r, 20));
    assert.equal(await status('/links/doomed'), 200);
    assert.equal(await status('/nothing-here'), 404); // server still answers
  } finally {
    fs.chmodSync(dir, 0o755);
  }
});

test('a failing write at start throws a DataFileError naming the data file', (t) => {
  if (process.getuid?.() === 0) return t.skip('root ignores directory permissions');
  writeLinks({ old: { createdAt: ago(91 * DAY) } });
  fs.chmodSync(dir, 0o555);
  try {
    assert.throws(
      () => createApp({ dataFile, now: () => clock }),
      (err) => err.name === 'DataFileError' && err.message.startsWith(`Cannot write data file ${dataFile}: `),
    );
  } finally {
    fs.chmodSync(dir, 0o755);
  }
});
