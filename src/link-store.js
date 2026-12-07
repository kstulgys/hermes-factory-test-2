import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

const SLUG_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

function isValidUrl(url) {
  if (typeof url !== 'string' || url.length > 2048) return false;
  try {
    const { protocol } = new URL(url);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

function generateSlug() {
  let s = '';
  for (let i = 0; i < 6; i++) s += ALPHABET[crypto.randomInt(ALPHABET.length)];
  return s;
}

function isStoredLink(v) {
  return v !== null && typeof v === 'object' && typeof v.url === 'string' &&
    Number.isInteger(v.visits) && typeof v.createdAt === 'string';
}

function load(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return new Map();
    throw new Error(`Cannot read data file ${file}: ${err.message}`);
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch (err) {
    throw new Error(`Data file ${file} is not valid JSON: ${err.message}`);
  }
  const stored = data?.links;
  if (stored === null || typeof stored !== 'object' || Array.isArray(stored) ||
      !Object.values(stored).every(isStoredLink)) {
    throw new Error(`Data file ${file} does not contain Link data`);
  }
  return new Map(Object.entries(stored).map(([slug, v]) => [slug, { slug, url: v.url, visits: v.visits, createdAt: v.createdAt }]));
}

export function openStore(file) {
  const links = load(file);

  function save() {
    const out = Object.fromEntries(
      [...links].map(([slug, { url, visits, createdAt }]) => [slug, { url, visits, createdAt }]),
    );
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ links: out }, null, 2));
    fs.renameSync(tmp, file);
  }

  return {
    get(slug) {
      return links.get(slug);
    },
    visit(slug) {
      const link = links.get(slug);
      if (!link) return undefined;
      link.visits += 1;
      save();
      return link;
    },
    create({ url, slug }) {
      if (!isValidUrl(url)) return { ok: false, reason: 'invalid-url' };
      if (slug !== undefined && (typeof slug !== 'string' || !SLUG_PATTERN.test(slug) || slug === 'links')) {
        return { ok: false, reason: 'invalid-slug' };
      }
      if (slug === undefined) do slug = generateSlug(); while (links.has(slug));
      if (links.has(slug)) return { ok: false, reason: 'slug-taken' };
      const link = { slug, url, visits: 0, createdAt: new Date().toISOString() };
      links.set(slug, link);
      save();
      return { ok: true, link };
    },
  };
}
