# Spec: unused-link-cleanup

## Problem Statement

Karolis runs the link shortener on their own machine, and its data file keeps growing: every **Link** ever created stays in it for ever, including the many that nobody follows any more. The service has no way to remove a **Link**, and it does not even know when a **Link** was last visited: a **Link** stores only its **Visit** count and the moment it was created. The whole file is read at start and written on every create and every **Visit**, so a large file costs time on each of them.

## Solution

The service remembers the **Last Visit** of every **Link**, and removes **Unused Links** by itself:

- A **Link** is unused when its **Last Visit**, or its creation when it has never been visited, is more than 90 days ago. The number of days can be set with the environment variable `UNUSED_AFTER_DAYS`.
- The **Clean-up** runs inside the server: once when it starts, before it listens, and then once a day while it runs. It prints one line per removed **Link** (its **Slug**, **Target URL**, **Last Visit** and creation time), so that Karolis can see what went and could create a **Link** again by hand.
- A removed **Link** is gone completely: its short address answers `404`, like a **Slug** that never existed, and its **Slug** is free for a new **Link**.
- The **Last Visit** is shown in the JSON of a **Link** as `lastVisitedAt` (`null` when there is none).
- **Links** in a data file from before this feature have no **Last Visit**. One that was never visited counts from its creation. One that was visited gets the moment the new version first opens the file as its **Last Visit**, so a **Link** that may be in use is never removed on a guess; it gets the full number of days from then.

## User Stories

1. As the user, I want **Links** that nobody has visited for a long time to be removed by themselves, so that the data file stops growing without my work.
2. As the user, I want a **Link** that is visited now and then to be kept for as long as it is visited, so that a **Link** I still use is never removed.
3. As the user, I want a **Link** that was never visited to count as unused from its creation, so that **Links** I created and never used go away too.
4. As the user, I want the default to be 90 days without a **Visit**, so that a **Link** that has not been used for a season goes away.
5. As the user, I want to set the number of days with `UNUSED_AFTER_DAYS`, so that I can keep **Links** longer or shorter.
6. As the user, I want an empty `UNUSED_AFTER_DAYS` to mean the default, so that a shell that exports it empty behaves like `PORT` does.
7. As the user, I want a bad `UNUSED_AFTER_DAYS` (not a whole number from 1 to 36500) to stop the start with one clear line and no stack trace, so that I never lose **Links** because of a typo such as `0` or `1.5`.
8. As the user, I want a bad `UNUSED_AFTER_DAYS` to stop the start before the data file is read or written, so that a wrong setting never touches my data.
9. As the user, I want the **Clean-up** to run when the server starts, so that a server that is restarted often still cleans up.
10. As the user, I want the **Clean-up** to run once a day while the server runs, so that a server that runs for months still cleans up.
11. As the user, I want the **Clean-up** to run inside the server process, so that it never fights the server over the data file.
12. As the user, I want one line on the console for each removed **Link**, with its **Slug**, **Target URL**, **Last Visit** and creation time, so that I can see what was removed and create it again if I need it.
13. As the user, I want no line when nothing is removed, so that the console stays quiet.
14. As the user, I want all **Unused Links** of one **Clean-up** removed in one write of the data file, so that a **Clean-up** of many **Links** stays fast and a crash never leaves half of it.
15. As the user, I want a **Clean-up** whose write fails to change nothing, to print the error, and to leave the server running, so that a full disk does not stop the service or lose **Links** from memory that are still on disk.
16. As the user, I want a **Clean-up** at start whose write fails to stop the start with a clear message, so that I see the problem at once.
17. As a visitor, I want the short address of a removed **Link** to answer `404`, so that it behaves like any unknown **Slug**.
18. As the user, I want `GET /links/<slug>` of a removed **Link** to answer `404`, so that I can see that it is gone.
19. As the user, I want the **Slug** of a removed **Link** to be free for a new **Link**, so that a good name is not lost for ever.
20. As the user, I want every **Visit** to set the **Link**'s **Last Visit** to now, so that the **Clean-up** knows which **Links** are used.
21. As the user, I want `HEAD /<slug>` and `GET /links/<slug>` not to change the **Last Visit**, so that link checkers and my own look-ups do not keep a **Link** alive; only a real **Visit** does.
22. As the user, I want `GET /links/<slug>` to show `lastVisitedAt`, so that I can see when a **Link** was last used.
23. As the user, I want a new **Link** to show `lastVisitedAt: null` in the create response, so that the shape of a **Link** is the same everywhere.
24. As the user, I want the **Last Visit** to survive a restart, so that a restart does not make a **Link** look used or unused.
25. As the user, I want a data file from before this feature to keep working, so that the upgrade needs no step from me.
26. As the user, I want a **Link** that was visited before the upgrade to be kept for the full number of days after the upgrade, so that the upgrade never removes a **Link** that may be in use.
27. As the user, I want a **Link** that was never visited before the upgrade to count from its creation, so that old unused **Links** go at the first start.
28. As the user, I want a data file whose `lastVisitedAt` is neither missing, `null` nor a valid date to stop the start with the usual data file message, so that a broken file is never overwritten.
29. As the user, I want a failed write on a **Visit** to leave the **Last Visit** unchanged, as it already leaves the count, so that memory never gets ahead of the file.
30. As the user, I want the README to explain the **Clean-up**, `UNUSED_AFTER_DAYS` and `lastVisitedAt`, so that I know what happens to my **Links** without reading the code.

## Implementation Decisions

- **Link store** (deep module, keeps owning all **Link** data and its persistence):
  - It takes a clock when it is opened (default: the real time), so that tests can control time. Its other inputs stay as they are.
  - A stored **Link** gains `lastVisitedAt`: an ISO 8601 string, or `null` when there is no **Last Visit**. New **Links** get `null`. `visit(slug)` sets it to the clock's now, together with the count; when the write fails, both go back.
  - Loading accepts a **Link** whose `lastVisitedAt` is missing, `null` or a string that `Date.parse` reads; anything else is the existing "does not contain Link data" error (`DataFileError`).
  - Upgrade on load: a **Link** without the field and with `visits` 0 gets `null`. A **Link** without the field and with `visits` above 0 gets the clock's now. If any **Link** was filled in this way, the store writes the file once while opening, so that the moment is kept across restarts; when that write fails, opening fails with a `DataFileError` that names the file.
  - New operation: remove every **Unused Link** for a given number of days. A **Link** is unused when now minus (`lastVisitedAt`, or `createdAt` when it is `null`) is more than the number of days times 24 hours. It removes them all and writes the file once, only when something was removed, and returns the removed **Links**. When the write fails, nothing is removed from memory and the error is thrown.
- **HTTP app**:
  - It takes the number of days (default 90), a clock (default: the real time) and the interval between runs (default 24 hours) as options next to the data file, so that tests can set them.
  - It runs the **Clean-up** once when it is created, before it returns the server, and then on a timer at the interval. The timer does not keep the process alive and is stopped when the server closes.
  - It prints one line on stdout per removed **Link**: `Removed unused Link <slug> (<url>): last Visit <ISO or never>, created <ISO>`.
  - A failing **Clean-up** at creation throws (so the start fails); a failing one on the timer prints the error to stderr and the server keeps running.
  - All responses that show a **Link** (`POST /links`, `GET /links/<slug>`) include `lastVisitedAt`.
- **Entry point**:
  - Reads `UNUSED_AFTER_DAYS` next to `PORT`, before the app is created: unset or exactly `""` → 90; a value matching `^[0-9]+$` from 1 to 36500 → that number; anything else → one line on stderr, `Invalid UNUSED_AFTER_DAYS "<value>": use a whole number of days from 1 to 36500, or leave UNUSED_AFTER_DAYS unset for 90.` (the value as `JSON.stringify` writes it), exit code 1, nothing on stdout, the data file not read or created.
  - The parsing lives in a small module of its own, like `PORT`'s.
  - A `DataFileError` from the start-up **Clean-up** or upgrade write is shown like the other data file errors: its message on stderr, exit code 1, no stack trace.
- **Data file shape**: `{ "links": { "<slug>": { "url", "visits", "createdAt", "lastVisitedAt" } } }`. Everything else in the persistence (whole-file write, temp file, fsync, rename) stays as it is.

## Testing Decisions

- Tests check only what a user sees: status codes, JSON bodies, what survives a restart, what the program prints and its exit code. They never read the data file's contents. They may write a data file before a start, as the corrupt-file tests already do, to stand for an old file or old **Links**.
- **HTTP app seam** (prior art: `test/app.test.js`, temp data file per test, port 0, `fetch` with `redirect: "manual"`, server closed in `afterEach`): tests pass a fake clock and a small interval. Cases: `lastVisitedAt` is `null` on create and on look-up before a **Visit**; a `GET /<slug>` sets it to the clock's now; `HEAD /<slug>` and `GET /links/<slug>` do not; it survives a restart; a **Link** older than the days is gone at creation (`404` on both paths) while a recent or recently visited one stays; the boundary (exactly the number of days is kept, one millisecond more is removed); a removed **Slug** can be created again (`201`); the timer run removes a **Link** once the fake clock has moved past its days, and stops when the server closes; an old file without `lastVisitedAt` keeps a visited **Link** and removes an old never-visited one; a bad `lastVisitedAt` makes creating the app throw.
- **Program seam** (prior art: `test/main.test.js`): start `node src/main.js` as a child process. Each start has its own temp `DATA_FILE`, `PORT` and `UNUSED_AFTER_DAYS` removed from the inherited env and set as the test needs, a timeout on every test, and output read after `'close'`, never `'exit'`. Children are stopped by their own handle or pid. Cases: a data file with a **Link** created in the year 2000 and never visited → the `Removed unused Link` line on stdout before `Listening on`, then `GET /links/<slug>` answers `404`; `UNUSED_AFTER_DAYS` values `0`, `abc`, `1.5`, `-1`, `36501`, ` 30` → the exact message line, exit code 1, no stack trace, no `Listening`, no data file created; `""` and `30` start normally.
- Runner: `node:test` with `node:assert/strict`, through `npm test`.

## Out of Scope

- Deleting or editing a single **Link** by hand, and listing all **Links**.
- A **Clean-up** that Karolis starts by a request or a command (Decision 2 can still change this).
- Keeping removed **Links** anywhere other than the console lines: no archive file, no `410 Gone` (Decision 3 can still change this).
- Making the data file smaller in other ways (format, compression, `node:sqlite`).
- Per-**Visit** details beyond the **Last Visit**.
- Running several server processes on one data file.

## Further Notes

- This changes the out-of-scope line "Expiry of Links" of `docs/specs/link-shortener.md`: unused **Links** are now removed.
- Karolis was asked three questions (decisions 1–3 of the factory); Karolis chose 90 days (decision 1); for decisions 2 and 3 the spec follows the recommended options until they answer: automatic at start and daily with a line per removed **Link**, and a removed **Slug** gone and free (`404`).
- The data file stays one JSON file written whole on each change; the **Clean-up** keeps it small rather than changing how it is written.

## Decisions made without asking

- **Name `UNUSED_AFTER_DAYS`, range 1 to 36500, empty = default, strict digits**: same rules and message style as `PORT`; 0 would remove every **Link** not visited this very moment, and the cap keeps the date maths sane.
- **No switch to turn the Clean-up off**: Karolis asked for it; a large number of days keeps **Links** for as long as wanted.
- **"Longer ago than" means strictly more than the days times 24 hours**: a clear boundary that a test can check.
- **Visited Links from an old data file get the upgrade moment as their Last Visit, saved at once**: their real **Last Visit** is unknown, and removing a used **Link** cannot be undone; saving at once keeps a server that restarts often from moving the moment forward for ever.
- **Never-visited Links from an old file count from their creation**: that is the rule itself, and nothing is unknown about them.
- **Only `GET /<slug>` sets the Last Visit**: it is the only **Visit**, as in the glossary.
- **`lastVisitedAt` in the JSON of a Link**: lets Karolis see why a **Link** stays or goes; the field is additive.
- **Clean-up at creation of the app, before listening, then on an unref'd 24-hour timer stopped on close**: covers both a server restarted often and one that runs for months, without holding tests or the process open.
- **One write per Clean-up, only when something was removed; a failed write changes nothing**: the same rule as for creates and **Visits**.
- **A failed Clean-up at start stops the start; on the timer it is logged and the server keeps running**: a problem shows at once, but a running service does not die from it.
- **Console line per removed Link with Slug, Target URL, Last Visit and creation time; nothing when none**: enough to recreate a **Link** by hand, quiet otherwise.
- **Clock, days and interval as options of the store and the app**: the only way to test time at the existing seams, with real-time defaults.
- **Parsing of `UNUSED_AFTER_DAYS` in its own small module, tested through the program**: follows the `PORT` pattern.
- **No ADR**: the choices are easy to change later and are written here.
- **Three cards (Last Visit; Clean-up in the app; setting and start-up)**: each is a slice that can be tested on its own, in order.
