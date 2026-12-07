import http from 'node:http';
import { openStore, RESERVED_SLUG } from './link-store.js';

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

const MAX_BODY_BYTES = 8 * 1024;

// Resolves with the body text, or null as soon as it exceeds the limit (the rest is not read).
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    const done = (value) => {
      req.off('data', onData);
      req.off('end', onEnd);
      req.off('error', reject);
      req.off('aborted', onAbort);
      req.pause();
      resolve(value);
    };
    const onData = (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) return done(null);
      chunks.push(chunk);
    };
    const onEnd = () => done(Buffer.concat(chunks).toString('utf8'));
    const onAbort = () => reject(Object.assign(new Error('aborted'), { code: 'ECONNRESET' }));
    req.on('data', onData);
    req.on('end', onEnd);
    req.on('error', reject);
    req.on('aborted', onAbort);
  });
}

const FAILURES = {
  'slug-taken': { status: 409, message: 'Slug is already taken' },
  'invalid-url': { status: 400, message: 'url must be an absolute http or https URL of at most 2048 characters' },
  'invalid-slug': { status: 400, message: 'Slug must be 1-64 characters of A-Z, a-z, 0-9, - or _, and not "links"' },
};

function methodNotAllowed(res, allow) {
  res.setHeader('Allow', allow);
  return send(res, 405, { error: 'Method not allowed' });
}

// Decodes a Slug taken from the path; undefined when the escape is malformed.
function decodeSlug(raw) {
  try {
    return decodeURIComponent(raw);
  } catch {
    return undefined;
  }
}

function shortUrlFor(req, slug) {
  const { localAddress, localPort } = req.socket;
  const own = `${localAddress?.includes(':') ? `[${localAddress}]` : localAddress}:${localPort}`;
  return `http://${req.headers.host ?? own}/${slug}`;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function createApp({
  dataFile,
  now = () => new Date(),
  unusedAfterDays = 90,
  cleanupIntervalMs = DAY_MS,
}) {
  const store = openStore(dataFile, { now });
  function cleanup() {
    for (const l of store.removeUnused(unusedAfterDays)) {
      console.log(
        `Removed unused Link ${l.slug} (${l.url}): last Visit ${l.lastVisitedAt ?? 'never'}, created ${l.createdAt}`,
      );
    }
  }
  cleanup();
  const server = http.createServer((req, res) => {
    handle(req, res).catch((err) => {
      if (!res.headersSent) send(res, 500, { error: 'Internal server error' });
      else res.destroy();
      if (!(err && err.code === 'ECONNRESET')) console.error(err);
    });
  });
  const timer = setInterval(() => {
    try {
      cleanup();
    } catch (err) {
      console.error(err);
    }
  }, cleanupIntervalMs);
  timer.unref();
  server.on('close', () => clearInterval(timer));
  return server;

  async function handle(req, res) {
    const path = new URL(req.url, 'http://x').pathname;
    const lookupMatch = /^\/links\/([^/]+)$/.exec(path);
    if (lookupMatch) {
      if (req.method !== 'GET' && req.method !== 'HEAD') return methodNotAllowed(res, 'GET, HEAD');
      const slug = decodeSlug(lookupMatch[1]);
      const link = slug === undefined ? undefined : store.get(slug);
      if (!link) return send(res, 404, { error: 'Link not found' });
      const { url, visits, createdAt, lastVisitedAt } = link;
      return send(res, 200, { slug, url, visits, createdAt, lastVisitedAt });
    }
    if (path === '/links' && req.method !== 'POST') {
      if (req.method === 'GET') return send(res, 404, { error: 'Not found' });
      return methodNotAllowed(res, 'POST');
    }
    if (path === '/links' && req.method === 'POST') {
      const body = await readBody(req);
      if (body === null) {
        res.setHeader('Connection', 'close');
        res.once('finish', () => req.destroy());
        return send(res, 413, { error: 'Body must be at most 8 KB' });
      }
      let parsed;
      try {
        parsed = JSON.parse(body);
      } catch {
        parsed = null;
      }
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return send(res, 400, { error: 'Body must be a JSON object' });
      }
      const { url, slug } = parsed;
      const result = store.create({ url, slug });
      if (!result.ok) {
        const { status, message } = FAILURES[result.reason];
        return send(res, status, { error: message });
      }
      const { link } = result;
      return send(res, 201, { ...link, shortUrl: shortUrlFor(req, link.slug) });
    }
    const followMatch = /^\/([^/]+)$/.exec(path);
    if (followMatch && followMatch[1] !== RESERVED_SLUG) {
      if (req.method !== 'GET' && req.method !== 'HEAD') return methodNotAllowed(res, 'GET, HEAD');
      const slug = decodeSlug(followMatch[1]);
      if (slug === undefined) return send(res, 404, { error: 'Link not found' });
      const found = store.get(slug);
      if (!found) return send(res, 404, { error: 'Link not found' });
      // Work out everything that can fail before a Visit is counted.
      const location = new URL(found.url).href;
      if (req.method === 'GET') store.visit(slug);
      res.writeHead(302, { Location: location });
      return res.end();
    }
    send(res, 404, { error: 'Not found' });
  }
}
