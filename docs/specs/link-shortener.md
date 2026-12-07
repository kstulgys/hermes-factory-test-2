# Spec: link shortener

## Problem Statement

Karolis wants short, memorable addresses for long URLs, and wants to know how often each one is used. They want it on their own machine, with no account, no third-party service and no packages to install: start it with `npm start` and use it over HTTP. The **Links** and their **Visit** counts must still be there after the server stops and starts again.

## Solution

A single Node.js HTTP server built only on Node's own modules. It has three endpoints:

- `POST /links` with a JSON body `{"url": "...", "slug": "..."}` creates a **Link**. `slug` is optional; when it is missing the server generates one.
- `GET /<slug>` sends the visitor on to the **Link**'s **Target URL** and counts one **Visit**.
- `GET /links/<slug>` returns the **Link**: its **Target URL**, its **Visit** count and when it was created.

Every **Link** and every **Visit** count is written to a JSON file on disk before the server answers, so a restart loses nothing.

## User Stories

1. As the user, I want to start the service with `npm start`, so that I don't have to remember any other command.
2. As the user, I want the service to need no `npm install`, so that it works on a fresh checkout with only Node.
3. As the user, I want the server to print the address it listens on when it starts, so that I know where to send requests.
4. As the user, I want to choose the port with a `PORT` environment variable, so that I can run it next to other services.
5. As the user, I want the server to listen only on my own machine by default, so that nobody else on my network can create or follow **Links**.
6. As the user, I want to choose the listening host with a `HOST` environment variable, so that I can open it to my network when I want to.
7. As the user, I want to choose where the data file lives with a `DATA_FILE` environment variable, so that I can keep my **Links** somewhere I back up.
8. As the user, I want to create a **Link** by posting a **Target URL**, so that I get a short address for it.
9. As the user, I want the server to generate a **Slug** when I don't give one, so that I don't have to invent names.
10. As the user, I want to choose my own **Slug**, so that the short address is easy to remember.
11. As the user, I want the response to a create to tell me the **Slug**, the **Target URL**, the full short address, the **Visit** count and the creation time, so that I can use the short address at once.
12. As the user, I want the create to answer `201 Created`, so that tools can tell it succeeded.
13. As the user, I want a create with a **Slug** that is already taken to be refused with `409 Conflict`, so that I never overwrite an existing **Link** by mistake.
14. As the user, I want a create with a **Slug** that has characters other than letters, digits, `-` and `_`, or that is longer than 64 characters, to be refused with `400`, so that every short address is clean and safe in a URL.
15. As the user, I want the **Slug** `links` to be refused, so that it never clashes with the `/links` endpoints.
16. As the user, I want a create whose `url` is missing, not a string, not an absolute `http` or `https` URL, or longer than 2048 characters to be refused with `400`, so that a **Link** never sends visitors somewhere broken or unsafe.
17. As the user, I want a create whose body is not a JSON object to be refused with `400`, so that I see my mistake.
18. As the user, I want a create whose body is larger than 8 KB to be refused with `413`, so that a mistake can't fill the server's memory.
19. As the user, I want every error to come back as JSON with an `error` message, so that I can read what went wrong.
20. As the user, I want each create of the same **Target URL** to make a new **Link**, so that I can count **Visits** from different places separately.
21. As a visitor, I want `GET /<slug>` to send me to the **Target URL**, so that the short address works in a browser.
22. As the user, I want every **Visit** to be counted, including repeat **Visits** from the same browser, so that the count is true; the server answers with `302 Found`, which browsers do not cache.
23. As a visitor, I want an unknown **Slug** to answer `404` with a JSON error, so that I know the **Link** doesn't exist.
24. As the user, I want `HEAD /<slug>` not to count a **Visit**, so that link checkers don't inflate the count.
25. As the user, I want `GET /links/<slug>` to return the **Slug**, the **Target URL**, the **Visit** count and the creation time, so that I can see how a **Link** is used.
26. As the user, I want looking up a **Link** not to count a **Visit**, so that checking the count doesn't change it.
27. As the user, I want `GET /links/<slug>` for an unknown **Slug** to answer `404`, so that I know it doesn't exist.
28. As the user, I want **Slugs** to be case-sensitive, so that `Abc` and `abc` are different **Links**.
29. As the user, I want every **Link** and **Visit** count to survive a restart of the server, so that I never lose data.
30. As the user, I want a crash in the middle of a write never to leave a half-written data file, so that my data is never corrupted.
31. As the user, I want the server to refuse to start when the data file exists but can't be read as **Link** data, so that it never overwrites my data with an empty list.
32. As the user, I want the server to start with no **Links** when the data file doesn't exist yet, and to create the file and its folder on the first create, so that the first run needs no setup.
33. As the user, I want other methods and paths to answer `404` or `405` with a JSON error, so that the server behaves predictably.
34. As the user, I want the README to tell me how to start the server and use the three endpoints, so that I can use it without reading the code.

## Implementation Decisions

- **No dependencies.** Only `node:` modules. `package.json` gets `"start": "node src/main.js"` (or the equivalent entry point) and keeps `"test": "node --test"`. CI runs Node 24.
- **Three modules:**
  - **Link store**: a deep module that owns all **Link** data and its persistence. Interface: open a store on a file path; `create({ url, slug? })` returns the new **Link** or fails with a typed reason (slug taken, invalid slug, invalid url); `visit(slug)` adds one **Visit** and returns the **Link**, or nothing when unknown; `get(slug)` returns the **Link** or nothing. Validation of **Slug** and **Target URL** lives here, so the rules are in one place. It generates **Slugs** too.
  - **HTTP app**: a function that takes a store (or options with a data file path) and returns a Node `http.Server` that is not yet listening. It does routing, body reading, JSON parsing, size limits and mapping store results to status codes. It holds no data itself.
  - **Entry point**: reads `PORT` (default `3000`), `HOST` (default `127.0.0.1`) and `DATA_FILE` (default `data/links.json`, relative to the repository root), opens the store, starts listening, prints the address.
- **Persistence.** One JSON file holding every **Link**: `{ "links": { "<slug>": { "url": "...", "visits": 0, "createdAt": "<ISO 8601>" } } }`. The store reads it once at start and keeps it in memory. Every change (create or **Visit**) writes the whole file before the request is answered: write to a temporary file next to it, then rename over the old one, so a crash never leaves a partial file. Writes are synchronous: one process and one user means no locking is needed and no two writes can interleave. Missing file means no **Links**; the folder is created on the first write. A file that exists but isn't valid JSON of this shape stops startup with an error that names the file.
- **The data folder is ignored by git.** `data/` goes into `.gitignore`.
- **Slugs.** Allowed: `[A-Za-z0-9_-]`, 1 to 64 characters, case-sensitive. `links` is reserved. Generated **Slugs** are 6 characters from `[A-Za-z0-9]` chosen with `node:crypto` randomness, drawn again on a collision.
- **Target URL.** Must parse with `new URL()`, use the `http:` or `https:` protocol, and be at most 2048 characters. Stored exactly as given.
- **API contract.** All responses with a body are `application/json; charset=utf-8`.
  - `POST /links` → `201` with `{ slug, url, shortUrl, visits, createdAt }`, where `shortUrl` is built from the request's `Host` header: `http://<host>/<slug>`. Errors: `400` (body not a JSON object, bad `url`, bad `slug`), `409` (slug taken), `413` (body over 8 KB). The `Content-Type` header is not checked, so `curl -d` works as is.
  - `GET /<slug>` → `302` with `Location: <encoded url>` (`new URL(url).href`) and an empty body; `404` when unknown. `HEAD /<slug>` → `302` without counting.
  - `GET /links/<slug>` → `200` with `{ slug, url, visits, createdAt }`; `404` when unknown.
  - Errors: `{ "error": "<message>" }`. Known paths with a wrong method → `405` with an `Allow` header. Anything else (including `GET /` and `GET /links`) → `404`.
- **Visit counting** happens only on `GET /<slug>`, and the count is saved before the redirect is sent.

## Testing Decisions

- Good tests drive the service from the outside and check only what a user can see: status codes, headers, JSON bodies and what survives a restart. They never look at the data file's contents or call internal helpers.
- **One seam: the HTTP app.** Tests create the app with a data file in a fresh temporary folder (`fs.mkdtemp` under `os.tmpdir()`), listen on port `0`, and use the global `fetch` with `redirect: "manual"`. Restart tests close the server, create a new app on the same data file, and check that **Links** and **Visit** counts are still there.
- The startup check for a corrupt data file is tested at the same seam: write a broken file, then expect creating the app (or opening its store) to throw.
- Test runner: `node:test` and `node:assert/strict`, run by `npm test`. Test files sit next to the code or under `test/`, matching `node --test`'s default discovery.
- There is no prior art: the repository has no code yet. These tests are the pattern for later work.

## Out of Scope

- Deleting or editing a **Link**, and listing all **Links**.
- Login, users, API keys, rate limiting.
- Expiry of **Links**.
- Per-**Visit** details (time, referrer, user agent); only the count is kept.
- HTTPS, a web page or any HTML UI.
- Running several server processes on one data file.
- Returning an existing **Link** when the same **Target URL** is posted again.

## Further Notes

- The default port `3000` and host `127.0.0.1` match "one user on my own machine".
- Writing the whole file on each **Visit** is fine for one user; if the data ever grows large, swapping the store's insides for `node:sqlite` would not change its interface.

## Decisions made without asking

- **Data in one JSON file, written whole with temp-file-and-rename on every change**: the simplest durable option with no dependencies; `node:sqlite` is still experimental in Node 24.
- **Default data file `data/links.json`, git-ignored, overridable by `DATA_FILE`**: keeps data next to the app and out of commits.
- **Port 3000 via `PORT`, host `127.0.0.1` via `HOST`**: common defaults; localhost because there is no login.
- **Redirect with `302`, not `301`**: browsers cache `301`, so repeat **Visits** would not reach the server and would not be counted.
- **`HEAD` and `GET /links/<slug>` do not count a Visit**: only a real follow of the **Link** is a **Visit**.
- **Slug rules `[A-Za-z0-9_-]`, 1–64, case-sensitive, `links` reserved**: safe in a URL without encoding, and no clash with `/links`.
- **Generated Slugs: 6 random characters of `[A-Za-z0-9]`, redrawn on collision**: about 57 billion options, short enough to type.
- **Taken Slug → `409`, never overwrite**: protects existing **Links**.
- **Target URL must be absolute `http`/`https`, max 2048 characters**: blocks `javascript:` and other schemes, and broken redirects.
- **Same Target URL posted twice makes two Links**: simpler, and keeps counts separate.
- **Body limit 8 KB → `413`; Content-Type not checked**: generous for a URL, and `curl -d` works without extra headers.
- **Errors as `{ "error": "..." }` JSON; `405` with `Allow` for wrong methods; other paths `404`**: one predictable shape.
- **Response includes `shortUrl` built from the `Host` header**: the user can copy it straight away.
- **Corrupt data file stops startup; missing file starts empty**: never silently overwrite data.
- **Synchronous writes, no locking**: one process, one user.
- **Testing at the HTTP seam only, port 0, temp data files, `fetch` with `redirect: "manual"`**: the highest seam, and it covers the restart requirement directly.
- **A failed disk write leaves memory unchanged and answers `500` with a JSON error; no request error may crash the server**: memory never gets ahead of the file, and one bad request doesn't stop the service (added after review).
- **`HEAD /links/<slug>` is allowed (`200`, no body; `Allow: GET, HEAD`)**: HEAD is normal on any GET resource (added after review).
- **`fsync` the temp file before the rename**: so a power loss can't leave an empty data file (added after review).
- **`shortUrl` falls back to the server's own address when there is no `Host` header**: never `http://undefined/…` (added after review).
- **The `Location` header carries the Target URL in its encoded form (`new URL(url).href`: non-ASCII path, query and fragment percent-encoded, non-ASCII host in punycode), and the Visit is counted only once the redirect is known to be sendable**: a raw `Ž` is not allowed in an HTTP header, and a failed redirect must not count a Visit; the stored Target URL and the JSON responses keep the URL exactly as given (added after Karolis found a 500 on `https://lt.wikipedia.org/wiki/Žemė`).
- **Three modules: link store, HTTP app, entry point**: keeps validation and persistence behind one small interface.
