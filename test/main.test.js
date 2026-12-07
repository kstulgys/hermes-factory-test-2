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
const children = [];

afterEach(async () => {
  const closing = [];
  for (const run of children.splice(0)) {
    if (run.child.exitCode === null && run.child.signalCode === null) run.child.kill('SIGKILL');
    closing.push(run.exit);
  }
  await Promise.all(closing);
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

// Starts the real program. `port` undefined = PORT unset.
function start(port) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'main-test-'));
  tempDirs.push(dir);
  const env = { ...process.env };
  delete env.PORT;
  if (port !== undefined) env.PORT = port;
  env.HOST = '127.0.0.1';
  env.DATA_FILE = path.join(dir, 'links.json');
  const child = spawn(process.execPath, [mainFile], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  const run = { child, stdout: '', stderr: '', dataFile: env.DATA_FILE, closed: false };
  children.push(run);
  child.stdout.on('data', (d) => { run.stdout += d; });
  child.stderr.on('data', (d) => { run.stderr += d; });
  run.exit = new Promise((resolve) => child.on('close', (code) => { run.closed = true; resolve(code); }));
  return run;
}

function waitForPort(run, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setInterval(check, 20);
    run.exit.then((code) => {
      if (/Listening on /.test(run.stdout)) return;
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