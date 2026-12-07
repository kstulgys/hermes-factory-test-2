import http from 'node:http';
import { openStore } from './link-store.js';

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

const STATUS = { 'slug-taken': 409, 'invalid-slug': 400, 'invalid-url': 400 };
const MESSAGE = {
  'slug-taken': 'Slug is already taken',
  'invalid-url': 'url must be an absolute http or https URL of at most 2048 characters',
  'invalid-slug': 'Slug must be 1-64 characters of A-Z, a-z, 0-9, - or _, and not "links"',
};

export function createApp({ dataFile }) {
  const store = openStore(dataFile);
  return http.createServer((req, res) => {
    handle(req, res).catch((err) => {
      if (!res.headersSent) send(res, 500, { error: 'Internal server error' });
      else res.destroy();
      if (!(err && err.code === 'ECONNRESET')) console.error(err);
    });
  });

  async function handle(req, res) {
    const path = new URL(req.url, 'http://x').pathname;
    const m = /^\/links\/([^/]+)$/.exec(path);
    if (m && req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return send(res, 405, { error: 'Method not allowed' });
    }
    if (path === '/links' && req.method !== 'POST') {
      if (req.method === 'GET') return send(res, 404, { error: 'Not found' });
      res.setHeader('Allow', 'POST');
      return send(res, 405, { error: 'Method not allowed' });
    }
    if (m) {
      let slug;
      try {
        slug = decodeURIComponent(m[1]);
      } catch {
        return send(res, 404, { error: 'Link not found' });
      }
      const link = store.get(slug);
      if (!link) return send(res, 404, { error: 'Link not found' });
      const { url, visits, createdAt } = link;
      return send(res, 200, { slug, url, visits, createdAt });
    }
    if (path === '/links' && req.method === 'POST') {
      const body = await readBody(req);
      if (body === null) {
        res.setHeader('Connection', 'close');
        res.once('finish', () => req.destroy());
        return send(res, 413, { error: 'Body must be at most 8 KB' });
      }
      const raw = body;
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = null;
      }
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return send(res, 400, { error: 'Body must be a JSON object' });
      }
      const { url, slug } = parsed;
      const result = store.create({ url, slug });
      if (!result.ok) return send(res, STATUS[result.reason], { error: MESSAGE[result.reason] });
      const { link } = result;
      return send(res, 201, { ...link, shortUrl: `http://${req.headers.host}/${link.slug}` });
    }
    const followMatch = /^\/([^/]+)$/.exec(path);
    if (followMatch && followMatch[1] !== 'links') {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.setHeader('Allow', 'GET, HEAD');
        return send(res, 405, { error: 'Method not allowed' });
      }
      let slug;
      try {
        slug = decodeURIComponent(followMatch[1]);
      } catch {
        return send(res, 404, { error: 'Link not found' });
      }
      const link = req.method === 'GET' ? store.visit(slug) : store.get(slug);
      if (!link) return send(res, 404, { error: 'Link not found' });
      res.writeHead(302, { Location: link.url });
      return res.end();
    }
    send(res, 404, { error: 'Not found' });
  }
}
