import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mainFile = path.join(root, 'src', 'main.js');
const tempDirs = [];
const readOnlyDirs = [];
const children = [];

afterEach(async () => {
  const closing = [];
  for (const run of children.splice(0)) {
    if (run.child.exitCode === null && run.child.signalCode === null) run.child.kill('SIGKILL');
    closing.push(run.exit);
  }
  await Promise.all(closing);
  for (const dir of readOnlyDirs.splice(0)) fs.chmodSync(dir, 0o755);
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// Starts the real program. `port` undefined = PORT unset.
// `opts.content` is written to DATA_FILE first; `opts.dataFileIsDir` makes DATA_FILE a directory.
function start(port, opts = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'main-test-'));
  tempDirs.push(dir);
  if (opts.content !== undefined) fs.writeFileSync(path.join(dir, 'links.json'), opts.content);
  if (opts.dataFileIsDir) fs.mkdirSync(path.join(dir, 'links.json'));
  if (opts.readOnlyDir) {
    readOnlyDirs.push(dir);
    fs.chmodSync(dir, 0o555);
  }
  const env = { ...process.env };
  delete env.PORT;
  delete env.UNUSED_AFTER_DAYS;
  if (opts.unusedAfterDays !== undefined) env.UNUSED_AFTER_DAYS = opts.unusedAfterDays;
  if (port !== undefined) env.PORT = port;
  env.HOST = '127.0.0.1';
  env.DATA_FILE = path.join(dir, 'links.json');
  const child = spawn(process.execPath, [mainFile], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  const run = { child, stdout: '', stderr: '', dataFile: env.DATA_FILE };
  children.push(run);
  child.stdout.on('data', (d) => { run.stdout += d; });
  child.stderr.on('data', (d) => { run.stderr += d; });
  run.exit = new Promise((resolve) => child.on("close", (code) => resolve(code)));
  return run;
}

function waitForPort(run, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setInterval(check, 20);
    run.exit.then((code) => {
      if (/Listening on http:\/\/[^\s:]+:(\d+) /.test(run.stdout)) return;
      clearInterval(timer);
      reject(new Error(`program exited with code ${code} before \"Listening on\"; stdout: ${JSON.stringify(run.stdout)}; stderr: ${JSON.stringify(run.stderr)}`));
    });
    const deadline = Date.now() + timeoutMs;
    function check() {
      const m = /Listening on http:\/\/[^\s:]+:(\d+) /.exec(run.stdout);
      if (m) { clearInterval(timer); resolve(Number(m[1])); return; }
      if (Date.now() > deadline) {
        clearInterval(timer);
        reject(new Error(`no "Listening on" line within ${timeoutMs} ms; stdout: ${JSON.stringify(run.stdout)}; stderr: ${JSON.stringify(run.stderr)}`));
      }
    }
  });
}

async function startGood(port) {
  const run = start(port);
  const actual = await waitForPort(run);
  const res = await fetch(`http://127.0.0.1:${actual}/links/no-such-slug`);
  assert.equal(res.status, 404);
  run.child.kill('SIGTERM');
  await run.exit;
  return actual;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

async function assertPort3000Free() {
  await new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', (err) => reject(err.code === 'EADDRINUSE'
      ? new Error('port 3000 is already in use on this machine; this test needs it free')
      : err));
    s.listen(3000, '127.0.0.1', () => s.close(resolve));
  });
}

for (const value of ['abc', '65536', '-1', '3000.5', '0x50', '1e3', ' 3000', '   ']) {
  test(`PORT=${JSON.stringify(value)} stops the start with one clear line`, { timeout: 10000 }, async () => {
    const run = start(value);
    const code = await run.exit;
    assert.equal(code, 1);
    assert.equal(
      run.stderr,
      `Invalid PORT ${JSON.stringify(value)}: use a whole number from 0 to 65535, or leave PORT unset for 3000.\n`,
    );
    assert.ok(!run.stderr.includes('    at '), 'no stack trace');
    assert.equal(run.stdout, '', 'nothing on stdout, in particular no Listening line');
    assert.equal(fs.existsSync(run.dataFile), false, 'data file must not be created');
  });
}

test('PORT unset listens on 3000', { timeout: 10000 }, async () => {
  await assertPort3000Free();
  assert.equal(await startGood(undefined), 3000);
});

test('PORT="" counts as unset and listens on 3000', { timeout: 10000 }, async () => {
  await assertPort3000Free();
  assert.equal(await startGood(''), 3000);
});

test('PORT=0 lets the system pick a free port', { timeout: 10000 }, async () => {
  assert.notEqual(await startGood('0'), 0);
});

test('an explicit free port is used', { timeout: 10000 }, async () => {
  const port = await freePort();
  assert.equal(await startGood(String(port)), port);
});

test('leading zeros are allowed', { timeout: 10000 }, async () => {
  const port = await freePort();
  assert.equal(await startGood(`00${port}`), port);
});

async function assertStartStopped(run, expectStderr) {
  const code = await run.exit;
  assert.equal(code, 1);
  expectStderr(run.stderr);
  assert.ok(run.stderr.endsWith('\n') && run.stderr.indexOf('\n') === run.stderr.length - 1, 'one line');
  assert.ok(!run.stderr.includes('    at '), 'no stack trace');
  assert.equal(run.stdout, '', 'nothing on stdout');
}

test('broken JSON in the data file stops the start with the store message', { timeout: 10000 }, async () => {
  const content = '{"links": ';
  const run = start('0', { content });
  await assertStartStopped(run, (err) => assert.ok(
    err.startsWith(`Data file ${run.dataFile} is not valid JSON: `), err));
  assert.equal(fs.readFileSync(run.dataFile, 'utf8'), content);
});

test('valid JSON that is not Link data stops the start', { timeout: 10000 }, async () => {
  const content = '{"links": []}';
  const run = start('0', { content });
  await assertStartStopped(run, (err) => assert.equal(
    err, `Data file ${run.dataFile} does not contain Link data\n`));
  assert.equal(fs.readFileSync(run.dataFile, 'utf8'), content);
});

test('a directory as data file stops the start', { timeout: 10000 }, async () => {
  const run = start('0', { dataFileIsDir: true });
  await assertStartStopped(run, (err) => assert.ok(
    err.startsWith(`Cannot read data file ${run.dataFile}: `), err));
});

for (const value of ['0', 'abc', '1.5', '-1', '36501', ' 30']) {
  test(`UNUSED_AFTER_DAYS=${JSON.stringify(value)} stops the start with one clear line`, { timeout: 10000 }, async () => {
    const run = start('0', { unusedAfterDays: value });
    await assertStartStopped(run, (err) => assert.equal(
      err,
      `Invalid UNUSED_AFTER_DAYS ${JSON.stringify(value)}: use a whole number of days from 1 to 36500, or leave UNUSED_AFTER_DAYS unset for 90.\n`,
    ));
    assert.equal(fs.existsSync(run.dataFile), false, 'data file must not be created');
  });
}

for (const value of ['', '30', '007', '36500']) {
  test(`UNUSED_AFTER_DAYS=${JSON.stringify(value)} starts normally`, { timeout: 10000 }, async () => {
    const run = start('0', { unusedAfterDays: value });
    await waitForPort(run);
    run.child.kill('SIGTERM');
    await run.exit;
  });
}

const oldLink = { url: 'https://example.com/old', visits: 0, createdAt: '2000-01-01T00:00:00.000Z', lastVisitedAt: null };

test('start-up Clean-up removes an Unused Link and prints the line before Listening', { timeout: 10000 }, async () => {
  const run = start('0', { content: JSON.stringify({ links: { old: oldLink, fresh: { ...oldLink, url: 'https://example.com/f', createdAt: new Date().toISOString() } } }) });
  const port = await waitForPort(run);
  const line = 'Removed unused Link old (https://example.com/old): last Visit never, created 2000-01-01T00:00:00.000Z';
  assert.ok(run.stdout.indexOf(line) !== -1 && run.stdout.indexOf(line) < run.stdout.indexOf('Listening on'), run.stdout);
  assert.equal((await fetch(`http://127.0.0.1:${port}/links/old`)).status, 404);
  assert.equal((await fetch(`http://127.0.0.1:${port}/links/fresh`)).status, 200);
  run.child.kill('SIGTERM');
  await run.exit;
});

test('UNUSED_AFTER_DAYS is passed on: a Link a few days old goes with 1, stays with the default', { timeout: 10000 }, async () => {
  const content = JSON.stringify({ links: { mid: { ...oldLink, createdAt: new Date(Date.now() - 5 * 86400000).toISOString() } } });
  const kept = start('0', { content });
  const keptPort = await waitForPort(kept);
  assert.equal((await fetch(`http://127.0.0.1:${keptPort}/links/mid`)).status, 200);
  kept.child.kill('SIGTERM');
  await kept.exit;
  const gone = start('0', { content, unusedAfterDays: '1' });
  const gonePort = await waitForPort(gone);
  assert.equal((await fetch(`http://127.0.0.1:${gonePort}/links/mid`)).status, 404);
  gone.child.kill('SIGTERM');
  await gone.exit;
});

test('a start-up Clean-up that cannot write stops the start with the store message', { timeout: 10000 }, async (t) => {
  if (process.getuid?.() === 0) return t.skip('root ignores directory permissions');
  const run = start('0', { content: JSON.stringify({ links: { old: oldLink } }), readOnlyDir: true });
  await assertStartStopped(run, (err) => assert.ok(err.startsWith(`Cannot write data file ${run.dataFile}: `), err));
});
