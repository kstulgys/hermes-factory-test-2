import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

export const RESERVED_SLUG = 'links';

export const DAY_MS = 24 * 60 * 60 * 1000;

const SLUG_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

function isValidSlug(slug) {
  return typeof slug === 'string' && SLUG_PATTERN.test(slug) && slug !== RESERVED_SLUG;
}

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

function isDateString(v) {
  return typeof v === 'string' && !Number.isNaN(Date.parse(v));
}

function isStoredLink(v) {
  return v !== null && typeof v === 'object' && typeof v.url === 'string' &&
    Number.isInteger(v.visits) && v.visits >= 0 &&
    isDateString(v.createdAt) &&
    (v.lastVisitedAt === undefined || v.lastVisitedAt === null || isDateString(v.lastVisitedAt));
}

export class DataFileError extends Error {
  constructor(message) {
    super(message);
    this.name = 'DataFileError';
  }
}

// Returns { links, upgraded }: upgraded is true when a Link had no lastVisitedAt and got one.
function load(file, now) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return { links: new Map(), upgraded: false };
    throw new DataFileError(`Cannot read data file ${file}: ${err.message}`);
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch (err) {
    throw new DataFileError(`Data file ${file} is not valid JSON: ${err.message}`);
  }
  const stored = data?.links;
  if (stored === null || typeof stored !== 'object' || Array.isArray(stored) ||
      !Object.keys(stored).every(isValidSlug) || !Object.values(stored).every(isStoredLink)) {
    throw new DataFileError(`Data file ${file} does not contain Link data`);
  }
  let upgraded = false;
  const links = new Map(Object.entries(stored).map(([slug, v]) => {
    let lastVisitedAt = v.lastVisitedAt;
    if (lastVisitedAt === undefined) {
      lastVisitedAt = v.visits > 0 ? now().toISOString() : null;
      if (lastVisitedAt !== null) upgraded = true;
    }
    return [slug, { slug, url: v.url, visits: v.visits, createdAt: v.createdAt, lastVisitedAt }];
  }));
  return { links, upgraded };
}

export function openStore(file, { now = () => new Date() } = {}) {
  const { links, upgraded } = load(file, now);

  function save(toSave = links) {
    const out = Object.fromEntries(
      [...toSave].map(([slug, { url, visits, createdAt, lastVisitedAt }]) => [slug, { url, visits, createdAt, lastVisitedAt }]),
    );
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    try {
      const fd = fs.openSync(tmp, 'w');
      try {
        fs.writeFileSync(fd, JSON.stringify({ links: out }, null, 2));
        fs.fsyncSync(fd);
      } finally {
        fs.closeSync(fd);
      }
      fs.renameSync(tmp, file);
    } catch (err) {
      fs.rmSync(tmp, { force: true });
      throw err;
    }
  }

  // A failed write becomes a DataFileError naming the file.
  function saveOrThrow(toSave) {
    try {
      save(toSave);
    } catch (err) {
      throw new DataFileError(`Cannot write data file ${file}: ${err.message}`);
    }
  }

  if (upgraded) saveOrThrow();

  return {
    get(slug) {
      return links.get(slug);
    },
    visit(slug) {
      const link = links.get(slug);
      if (!link) return undefined;
      const previous = link.lastVisitedAt;
      link.visits += 1;
      link.lastVisitedAt = now().toISOString();
      try {
        save();
      } catch (err) {
        link.visits -= 1;
        link.lastVisitedAt = previous;
        throw err;
      }
      return link;
    },
    // Removes every Unused Link (idle strictly longer than `days` days); one write, only if any removed.
    removeUnused(days) {
      const limit = days * DAY_MS;
      const nowMs = now().getTime();
      const unused = [...links.values()].filter(
        (link) => nowMs - Date.parse(link.lastVisitedAt ?? link.createdAt) > limit,
      );
      if (unused.length === 0) return unused;
      const kept = new Map(links);
      for (const link of unused) kept.delete(link.slug);
      saveOrThrow(kept); // memory is touched only after the write succeeded
      for (const link of unused) links.delete(link.slug);
      return unused;
    },
    create({ url, slug }) {
      if (!isValidUrl(url)) return { ok: false, reason: 'invalid-url' };
      if (slug !== undefined && !isValidSlug(slug)) {
        return { ok: false, reason: 'invalid-slug' };
      }
      if (slug === undefined) do slug = generateSlug(); while (links.has(slug));
      if (links.has(slug)) return { ok: false, reason: 'slug-taken' };
      const link = { slug, url, visits: 0, createdAt: now().toISOString(), lastVisitedAt: null };
      links.set(slug, link);
      try {
        save();
      } catch (err) {
        links.delete(slug);
        throw err;
      }
      return { ok: true, link };
    },
  };
}
