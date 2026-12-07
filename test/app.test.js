import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';

let dir, dataFile, server, base;
let clock = new Date('2026-03-01T10:00:00.000Z');

async function start() {
  server = createApp({ dataFile, now: () => clock });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
}
async function stop() {
  if (!server) return;
  await new Promise((r) => { server.close(r); server.closeAllConnections(); });
  server = null;
}
const post = (body, opts = {}) =>
  fetch(`${base}/links`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), ...opts });

beforeEach(async () => {
  clock = new Date('2026-03-01T10:00:00.000Z');
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'links-'));
  dataFile = path.join(dir, 'sub', 'links.json');
  await start();
});
afterEach(async () => {
  await stop();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('POST /links without slug creates a Link with a generated Slug', async () => {
  const res = await post({ url: 'https://example.com/a' });
  assert.equal(res.status, 201);
  assert.equal(res.headers.get('content-type'), 'application/json; charset=utf-8');
  const body = await res.json();
  assert.match(body.slug, /^[A-Za-z0-9]{6}$/);
  assert.equal(body.url, 'https://example.com/a');
  assert.equal(body.shortUrl, `http://127.0.0.1:${server.address().port}/${body.slug}`);
  assert.equal(body.visits, 0);
  assert.equal(new Date(body.createdAt).toISOString(), body.createdAt);
});

test('GET /links/<slug> returns the Link; unknown Slug is 404; Slugs are case-sensitive', async () => {
  const created = await (await post({ url: 'https://example.com/a', slug: 'Abc' })).json();
  const res = await fetch(`${base}/links/Abc`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), {
    slug: 'Abc', url: 'https://example.com/a', visits: 0, createdAt: created.createdAt, lastVisitedAt: null,
  });
  const missing = await fetch(`${base}/links/abc`);
  assert.equal(missing.status, 404);
  assert.equal(missing.headers.get('content-type'), 'application/json; charset=utf-8');
  assert.equal(typeof (await missing.json()).error, 'string');
});

test('POST /links with a taken Slug is 409 and keeps the original', async () => {
  await post({ url: 'https://example.com/a', slug: 'mine' });
  const res = await post({ url: 'https://example.com/b', slug: 'mine' });
  assert.equal(res.status, 409);
  assert.equal(typeof (await res.json()).error, 'string');
  const got = await (await fetch(`${base}/links/mine`)).json();
  assert.equal(got.url, 'https://example.com/a');
});

test('POST /links with an invalid Slug is 400', async () => {
  for (const slug of ['has space', 'a/b', 'é', '', 'x'.repeat(65), 'links', 5]) {
    const res = await post({ url: 'https://example.com/a', slug });
    assert.equal(res.status, 400, `slug ${JSON.stringify(slug)}`);
    assert.equal(typeof (await res.json()).error, 'string');
  }
  const ok = await post({ url: 'https://example.com/a', slug: 'x'.repeat(64) });
  assert.equal(ok.status, 201);
  assert.equal((await post({ url: 'https://example.com/a', slug: 'a_B-9' })).status, 201);
});

test('POST /links with an invalid url is 400', async () => {
  const long = 'https://example.com/' + 'a'.repeat(2048 - 20 + 1);
  for (const url of [undefined, 5, null, '', 'not a url', '/relative', 'javascript:alert(1)', 'ftp://example.com/', long]) {
    const res = await post({ url });
    assert.equal(res.status, 400, `url ${JSON.stringify(url)}`);
    assert.equal(typeof (await res.json()).error, 'string');
  }
  const exact = 'http://example.com/' + 'a'.repeat(2048 - 19);
  assert.equal(exact.length, 2048);
  assert.equal((await post({ url: exact })).status, 201);
});

test('POST /links with a body that is not a JSON object is 400', async () => {
  for (const body of ['not json', '', '[1]', '"str"', '5', 'null']) {
    const res = await post(body);
    assert.equal(res.status, 400, `body ${body}`);
    assert.equal(typeof (await res.json()).error, 'string');
  }
});

test('POST /links with a body over 8 KB is 413; exactly 8 KB is accepted', async () => {
  const pad = (n) => JSON.stringify({ url: 'https://example.com/', pad: 'x'.repeat(n) });
  const emptyPadLength = pad(0).length;
  const over = await post(pad(8 * 1024 - emptyPadLength + 1));
  assert.equal(over.status, 413);
  assert.equal(typeof (await over.json()).error, 'string');
  const exact = await post(pad(8 * 1024 - emptyPadLength));
  assert.equal(exact.status, 201);
});

test('wrong method on a known path is 405 with Allow; unknown paths are 404', async () => {
  const cases = [
    ['GET', '/links', 404],
    ['GET', '/', 404],
    ['GET', '/nope/deeper', 404],
  ];
  for (const [method, p, status] of cases) {
    const res = await fetch(base + p, { method });
    assert.equal(res.status, status, `${method} ${p}`);
    assert.equal(res.headers.get('content-type'), 'application/json; charset=utf-8');
    assert.equal(typeof (await res.json()).error, 'string');
  }
  const a = await fetch(`${base}/links`, { method: 'DELETE' });
  assert.equal(a.status, 405);
  assert.equal(a.headers.get('allow'), 'POST');
  assert.equal(a.headers.get('content-type'), 'application/json; charset=utf-8');
  const b = await fetch(`${base}/links/abc`, { method: 'POST', body: '{}' });
  assert.equal(b.status, 405);
  assert.equal(b.headers.get('allow'), 'GET, HEAD');
  assert.equal((await b.json()).error.length > 0, true);
});

test('a Link survives a restart, and the data folder is created on first write', async () => {
  assert.equal(fs.existsSync(path.dirname(dataFile)), false);
  const created = await (await post({ url: 'https://example.com/a', slug: 'keep' })).json();
  const generated = await (await post({ url: 'https://example.com/g' })).json();
  await stop();
  await start();
  const got = await (await fetch(`${base}/links/keep`)).json();
  assert.deepEqual(got, { slug: 'keep', url: 'https://example.com/a', visits: 0, createdAt: created.createdAt, lastVisitedAt: null });
  assert.equal((await fetch(`${base}/links/${generated.slug}`)).status, 200);
});

test('starting on a data file that is not valid Link data throws an error naming the file', async () => {
  await stop();
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });
  for (const content of ['{ broken', '[]', '{"links": []}', '{"links": {"a": {"url": 1}}}', '']) {
    fs.writeFileSync(dataFile, content);
    assert.throws(() => createApp({ dataFile }), (err) => err.message.includes(dataFile), content);
  }
});

test('a Link whose Slug is __proto__ survives a restart', async () => {
  assert.equal((await post({ url: 'https://example.com/p', slug: '__proto__' })).status, 201);
  await stop();
  await start();
  const res = await fetch(`${base}/links/__proto__`);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).url, 'https://example.com/p');
});

test('a malformed percent-escape in the path is 404, not a hang', async () => {
  const res = await fetch(`${base}/links/%E0%A4%A`, { signal: AbortSignal.timeout(2000) });
  assert.equal(res.status, 404);
});

const follow = (slug, method = 'GET') => fetch(`${base}/${slug}`, { method, redirect: 'manual' });
const visitsOf = async (slug) => (await (await fetch(`${base}/links/${slug}`)).json()).visits;

test('GET /<slug> redirects with 302 to the Target URL and an empty body', async () => {
  await post({ url: 'https://example.com/a?x=1', slug: 'go' });
  const res = await follow('go');
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), 'https://example.com/a?x=1');
  assert.equal(await res.text(), '');
});

test('each GET /<slug> counts one Visit, including repeats; HEAD and lookup do not', async () => {
  await post({ url: 'https://example.com/a', slug: 'go' });
  assert.equal(await visitsOf('go'), 0);
  await follow('go');
  assert.equal(await visitsOf('go'), 1);
  await follow('go');
  await follow('go');
  assert.equal(await visitsOf('go'), 3);
  const head = await follow('go', 'HEAD');
  assert.equal(head.status, 302);
  assert.equal(head.headers.get('location'), 'https://example.com/a');
  assert.equal(await visitsOf('go'), 3);
});

test('unknown Slug on GET and HEAD /<slug> is a JSON 404; other methods are 405 with Allow', async () => {
  for (const method of ['GET', 'HEAD']) {
    const res = await follow('nope', method);
    assert.equal(res.status, 404, method);
  }
  const body = await (await follow('nope')).json();
  assert.equal(typeof body.error, 'string');
  const res = await fetch(`${base}/go`, { method: 'POST', body: '{}' });
  assert.equal(res.status, 405);
  assert.equal(res.headers.get('allow'), 'GET, HEAD');
  assert.equal(typeof (await res.json()).error, 'string');
});

test('Visit counts survive a restart and keep counting from there', async () => {
  await post({ url: 'https://example.com/a', slug: 'go' });
  await follow('go');
  await follow('go');
  await stop();
  await start();
  assert.equal(await visitsOf('go'), 2);
  await follow('go');
  assert.equal(await visitsOf('go'), 3);
  await stop();
  await start();
  assert.equal(await visitsOf('go'), 3);
});

test('a failed disk write on create is 500, leaves no Link, and the server keeps serving', async () => {
  await stop();
  const file = path.join(dir, 'a-file');
  fs.writeFileSync(file, 'x');
  dataFile = path.join(file, 'links.json');
  await start();
  const res = await post({ url: 'https://example.com/a', slug: 'nope' });
  assert.equal(res.status, 500);
  assert.equal(res.headers.get('content-type'), 'application/json; charset=utf-8');
  assert.equal(typeof (await res.json()).error, 'string');
  assert.equal((await fetch(`${base}/links/nope`)).status, 404);
  assert.equal((await post({ url: 'https://example.com/a', slug: 'nope' })).status, 500);
});

test('a failed disk write on a Visit is 500 and the count is not raised', async () => {
  await post({ url: 'https://example.com/a', slug: 'go' });
  const folder = path.dirname(dataFile);
  fs.renameSync(folder, `${folder}-moved`);
  fs.writeFileSync(folder, 'blocker');
  const res = await follow('go');
  assert.equal(res.status, 500);
  assert.equal(typeof (await res.json()).error, 'string');
  fs.rmSync(folder);
  fs.renameSync(`${folder}-moved`, folder);
  assert.equal(await visitsOf('go'), 0);
  assert.equal((await follow('go')).status, 302);
  assert.equal(await visitsOf('go'), 1);
});

test('a client that disconnects mid-upload does not crash the server', async () => {
  const sock = net.connect(server.address().port, '127.0.0.1');
  await new Promise((r) => sock.once('connect', r));
  sock.write('POST /links HTTP/1.1\r\nHost: x\r\nContent-Length: 100\r\n\r\n{"url": "https');
  await new Promise((r) => setTimeout(r, 50));
  sock.destroy();
  await new Promise((r) => setTimeout(r, 100));
  assert.equal((await post({ url: 'https://example.com/ok' })).status, 201);
});

test('a body far over 8 KB reliably gets the JSON 413', async () => {
  for (let i = 0; i < 5; i++) {
    const res = await post(JSON.stringify({ url: 'https://example.com/', pad: 'x'.repeat(5 * 1024 * 1024) }));
    assert.equal(res.status, 413);
    assert.equal(typeof (await res.json()).error, 'string');
  }
});

test('starting on a data file with a bad Slug key, visits or createdAt throws an error naming the file', async () => {
  await stop();
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });
  const good = { url: 'https://example.com/', visits: 0, createdAt: '2026-01-01T00:00:00.000Z' };
  const bad = [
    { 'has space': good }, { links: good }, { '': good }, { ['x'.repeat(65)]: good },
    { ok: { ...good, visits: -1 } }, { ok: { ...good, visits: 1.5 } }, { ok: { ...good, visits: '1' } },
    { ok: { ...good, createdAt: 'yesterday' } }, { ok: { ...good, createdAt: 5 } },
  ];
  for (const links of bad) {
    fs.writeFileSync(dataFile, JSON.stringify({ links }));
    assert.throws(() => createApp({ dataFile }), (err) => err.message.includes(dataFile), JSON.stringify(links));
  }
  fs.writeFileSync(dataFile, JSON.stringify({ links: { ok: good, 'a_B-9': good } }));
  createApp({ dataFile });
});

test('HEAD /links/<slug> is 200 with no body; 405 on that path says Allow: GET, HEAD', async () => {
  await post({ url: 'https://example.com/a', slug: 'abc' });
  const get = await fetch(`${base}/links/abc`);
  const head = await fetch(`${base}/links/abc`, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  assert.equal(head.headers.get('content-type'), get.headers.get('content-type'));
  assert.equal((await fetch(`${base}/links/nope`, { method: 'HEAD' })).status, 404);
  const res = await fetch(`${base}/links/abc`, { method: 'POST', body: '{}' });
  assert.equal(res.status, 405);
  assert.equal(res.headers.get('allow'), 'GET, HEAD');
});

function rawPost(port, host, body, headLines = '') {
  return new Promise((resolve) => {
    const sock = net.connect(port, host);
    let data = '';
    sock.on('data', (d) => { data += d; });
    sock.on('close', () => resolve(data));
    sock.write(`POST /links HTTP/1.0\r\n${headLines}Content-Length: ${body.length}\r\n\r\n${body}`);
  });
}

test('shortUrl falls back to the server address when there is no Host header', async () => {
  const raw = await rawPost(server.address().port, '127.0.0.1', JSON.stringify({ url: 'https://example.com/', slug: 'nh' }));
  assert.match(raw, /^HTTP\/1\.1 201/);
  assert.equal(JSON.parse(raw.split('\r\n\r\n')[1]).shortUrl, `http://127.0.0.1:${server.address().port}/nh`);
});

test('shortUrl fallback puts an IPv6 address in brackets', async (t) => {
  await stop();
  server = createApp({ dataFile });
  try {
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '::1', resolve); });
  } catch {
    return t.skip('no IPv6 loopback');
  }
  const raw = await rawPost(server.address().port, '::1', JSON.stringify({ url: 'https://example.com/', slug: 'v6' }));
  assert.equal(JSON.parse(raw.split('\r\n\r\n')[1]).shortUrl, `http://[::1]:${server.address().port}/v6`);
});

test('posting the same Target URL twice makes two Links with different Slugs', async () => {
  const a = await (await post({ url: 'https://example.com/same' })).json();
  const b = await (await post({ url: 'https://example.com/same' })).json();
  assert.notEqual(a.slug, b.slug);
  assert.equal((await fetch(`${base}/links/${a.slug}`)).status, 200);
  assert.equal((await fetch(`${base}/links/${b.slug}`)).status, 200);
});

test('with no data file the server starts with no Links', async () => {
  assert.equal(fs.existsSync(dataFile), false);
  assert.equal((await fetch(`${base}/links/anything`)).status, 404);
  assert.equal((await follow('anything')).status, 404);
  assert.equal(fs.existsSync(path.dirname(dataFile)), false);
});

test('a Target URL with non-ASCII in the path redirects with the encoded Location and counts one Visit', async () => {
  const url = 'https://lt.wikipedia.org/wiki/Žemė';
  await post({ url, slug: 'zeme' });
  const res = await follow('zeme');
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), 'https://lt.wikipedia.org/wiki/%C5%BDem%C4%97');
  const link = await (await fetch(`${base}/links/zeme`)).json();
  assert.equal(link.visits, 1);
  assert.equal(link.url, url);
});

test('a non-ASCII host is redirected in punycode, on GET and HEAD', async () => {
  await post({ url: 'https://žemė.lt/', slug: 'host' });
  for (const method of ['GET', 'HEAD']) {
    const res = await follow('host', method);
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('location'), 'https://xn--em-9ma32b.lt/');
  }
  assert.equal(await visitsOf('host'), 1);
});

test('a space or non-ASCII in the query is percent-encoded in Location', async () => {
  await post({ url: 'https://example.com/a?q=a b&n=ž#frag ž', slug: 'q' });
  const res = await follow('q');
  assert.equal(res.headers.get('location'), 'https://example.com/a?q=a%20b&n=%C5%BE#frag%20%C5%BE');
});

test('a redirect that cannot be built answers 500 and counts no Visit', async () => {
  await stop();
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });
  fs.writeFileSync(dataFile, JSON.stringify({ links: { bad: { url: 'not a url', visits: 0, createdAt: new Date().toISOString() } } }));
  await start();
  assert.equal((await follow('bad', 'HEAD')).status, 500);
  const res = await follow('bad');
  assert.equal(res.status, 500);
  assert.deepEqual(await res.json(), { error: 'Internal server error' });
  assert.equal(await visitsOf('bad'), 0);
});

test('a new Link shows lastVisitedAt null on create and on look-up', async () => {
  const created = await (await post({ url: 'https://example.com/a', slug: 'lv' })).json();
  assert.equal(created.lastVisitedAt, null);
  assert.equal((await (await fetch(`${base}/links/lv`)).json()).lastVisitedAt, null);
});

test('GET /<slug> sets lastVisitedAt to the clock; HEAD and look-up leave it', async () => {
  await post({ url: 'https://example.com/a', slug: 'lv' });
  const lookup = async () => (await (await fetch(`${base}/links/lv`)).json()).lastVisitedAt;
  clock = new Date('2026-03-02T00:00:00.000Z');
  await follow('lv', 'HEAD');
  assert.equal(await lookup(), null);
  await follow('lv');
  assert.equal(await lookup(), '2026-03-02T00:00:00.000Z');
  clock = new Date('2026-03-05T00:00:00.000Z');
  await follow('lv', 'HEAD');
  assert.equal(await lookup(), '2026-03-02T00:00:00.000Z');
  await follow('lv');
  assert.equal(await lookup(), '2026-03-05T00:00:00.000Z');
});

test('lastVisitedAt survives a restart', async () => {
  await post({ url: 'https://example.com/a', slug: 'lv' });
  await follow('lv');
  await stop();
  clock = new Date('2026-04-01T00:00:00.000Z');
  await start();
  assert.equal((await (await fetch(`${base}/links/lv`)).json()).lastVisitedAt, '2026-03-01T10:00:00.000Z');
});

// Dates are recent enough not to be removed by the default 90-day Clean-up at start.
test('an old data file without lastVisitedAt is upgraded and the upgrade is kept', async () => {
  await stop();
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });
  const old = { url: 'https://example.com/', createdAt: '2026-02-01T00:00:00.000Z' };
  fs.writeFileSync(dataFile, JSON.stringify({ links: { used: { ...old, visits: 3 }, fresh: { ...old, visits: 0 } } }));
  const lookup = async (slug) => (await (await fetch(`${base}/links/${slug}`)).json()).lastVisitedAt;
  await start();
  assert.equal(await lookup('used'), '2026-03-01T10:00:00.000Z');
  assert.equal(await lookup('fresh'), null);
  await stop();
  clock = new Date('2026-03-15T00:00:00.000Z');
  await start();
  assert.equal(await lookup('used'), '2026-03-01T10:00:00.000Z');
  assert.equal(await lookup('fresh'), null);
});

test('an old data file without lastVisitedAt keeps a visited Link and removes an old never-visited one', async () => {
  await stop();
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });
  const old = { url: 'https://example.com/', createdAt: '2020-01-01T00:00:00.000Z' };
  fs.writeFileSync(dataFile, JSON.stringify({ links: { visited: { ...old, visits: 2 }, never: { ...old, visits: 0 } } }));
  await start();
  assert.equal((await fetch(`${base}/links/visited`)).status, 200);
  assert.equal((await fetch(`${base}/links/never`)).status, 404);
});

test('an old data file that cannot be rewritten fails to open with an error naming the file', async (t) => {
  if (process.getuid?.() === 0) return t.skip('root ignores directory permissions');
  await stop();
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });
  fs.writeFileSync(dataFile, JSON.stringify({ links: { used: { url: 'https://example.com/', createdAt: '2020-01-01T00:00:00.000Z', visits: 1 } } }));
  fs.chmodSync(path.dirname(dataFile), 0o555);
  try {
    assert.throws(() => createApp({ dataFile }), (err) => err.name === 'DataFileError' && err.message.includes(dataFile));
  } finally {
    fs.chmodSync(path.dirname(dataFile), 0o755);
  }
});

test('a data file with a bad lastVisitedAt throws; null, missing and a date string are accepted', async () => {
  await stop();
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });
  const validLink = { url: 'https://example.com/', visits: 0, createdAt: '2026-01-01T00:00:00.000Z' };
  for (const lastVisitedAt of [42, 'not a date', {}, true]) {
    fs.writeFileSync(dataFile, JSON.stringify({ links: { ok: { ...validLink, lastVisitedAt } } }));
    assert.throws(() => createApp({ dataFile, now: () => clock }), (err) => err.message.includes(dataFile) && err.message.includes('does not contain Link data'), String(lastVisitedAt));
  }
  for (const lastVisitedAt of [null, '2026-02-01T00:00:00.000Z']) {
    fs.writeFileSync(dataFile, JSON.stringify({ links: { ok: { ...validLink, lastVisitedAt } } }));
    createApp({ dataFile, now: () => clock });
  }
});

test('a Visit whose write fails puts back lastVisitedAt as well as the count', async (t) => {
  if (process.getuid?.() === 0) return t.skip('root ignores directory permissions');
  await post({ url: 'https://example.com/a', slug: 'lv' });
  clock = new Date('2026-03-02T00:00:00.000Z');
  fs.chmodSync(path.dirname(dataFile), 0o555);
  try {
    const res = await follow('lv');
    assert.equal(res.status, 500);
  } finally {
    fs.chmodSync(path.dirname(dataFile), 0o755);
  }
  const got = await (await fetch(`${base}/links/lv`)).json();
  assert.equal(got.visits, 0);
  assert.equal(got.lastVisitedAt, null);
});
