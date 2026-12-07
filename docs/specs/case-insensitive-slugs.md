# Spec: case-insensitive-slugs

Status: draft. The handling of saved **Links** whose **Slugs** differ only in case waits for Karolis (decision 5 of the factory). Plan only: no build until Karolis says so.

## Problem Statement

Karolis shares short addresses such as `/docs`. Anyone who types `/Docs` or `/DOCS` gets `404`, because the service treats **Slugs** that differ only in upper and lower case as different **Slugs**. It even lets two **Links** exist side by side as `Docs` and `docs`, pointing to different **Target URLs**, and the generated **Slugs** mix upper and lower case, so a **Slug** read out loud or typed from memory often fails.

## Solution

Upper and lower case no longer count in a **Slug**:

- `/Docs`, `/docs` and `/DOCS` all open the same **Link** and count a **Visit** to it. The same holds for `GET /links/<slug>`.
- A **Slug** keeps the spelling it was created with, and every response shows that spelling.
- Creating a **Link** whose **Slug** differs only in case from an existing one answers `409`, as for any taken **Slug**.
- `links` is reserved in every spelling (`Links`, `LINKS`, ...).
- Generated **Slugs** use only lower-case letters and digits.
- A saved data file that already holds two or more **Links** whose **Slugs** differ only in case is handled as Karolis decides (decision 5, open). Recommended: the service refuses to start, prints one line per clashing **Link** and leaves the file as it is.

## User Stories

1. As a visitor, I want `/Docs` and `/docs` to open the same **Link**, so that I do not get `404` for typing a capital letter.
2. As a visitor, I want a **Visit** through any spelling to count on that one **Link**, so that the **Visit** count is true.
3. As the user, I want `GET /links/<slug>` to find a **Link** in any spelling, so that I can look up a **Link** the way I remember it.
4. As the user, I want the response to show the **Slug** as it was created, not as I typed it in the request, so that I always see the real name.
5. As the user, I want a **Slug** I create to keep my spelling (`MyTalk` stays `MyTalk`), so that short addresses stay readable.
6. As the user, I want creating `docs` when `Docs` exists to answer `409`, so that two **Links** can never differ only in case again.
7. As the user, I want `Links` and `LINKS` refused as a new **Slug** like `links`, so that the reserved word cannot be dodged with case.
8. As the user, I want generated **Slugs** of only lower-case letters and digits, so that they are easy to type and read out.
9. As the user, I want a generated **Slug** never to clash in case with an existing **Slug**, so that a new **Link** never shadows an old one.
10. As the user, I want `HEAD /<slug>` in any spelling to answer as `GET` does without counting a **Visit**, as today.
11. As the user, I want an unknown **Slug** in any spelling to answer `404` as today.
12. As the user, I want a saved data file without any case clash to load exactly as today, with every **Slug** in its saved spelling and nothing written, so that the upgrade needs no step from me.
13. As the user, I want a saved **Slug** spelled `Links` (which was allowed when it was saved) to keep working, so that the upgrade breaks no existing **Link**.
14. As the user, I want a saved data file with **Slugs** that differ only in case to be handled as I decide in decision 5, never silently, so that no **Link** is lost without my knowing.
15. As the user, I want the README to say that **Slugs** ignore case, so that I know it without reading the code.

## Implementation Decisions

- **Link store** (keeps owning all **Link** data and its persistence):
  - It finds a **Link** by its **Slug** in any case: the in-memory index is keyed by the lower-case form of the **Slug**, and each **Link** keeps its **Slug** as created. Slugs are ASCII only, so plain lower-casing is enough.
  - `get` and `visit` accept any spelling and return the **Link** with its stored spelling.
  - `create` refuses a **Slug** whose lower-case form is taken (`slug-taken`) and one whose lower-case form is `links` (`invalid-slug`). Generated **Slugs** draw 6 characters from `a-z0-9`, and loop until the lower-case form is free.
  - Saving writes each **Link** under its stored spelling; the data file shape does not change.
  - Loading still accepts every **Slug** that the pattern allows; a saved **Slug** that is a case variant of `links` (not `links` itself) stays valid.
  - Loading detects groups of **Links** whose **Slugs** differ only in case, and handles them as decision 5 says. (Recommended option: a `DataFileError` whose message names the file and lists each clashing **Link** with its **Slug**, **Target URL**, **Visit** count and creation time; nothing is written.)
- **HTTP app**: the `slug` in every response is the **Link**'s stored spelling, not the spelling of the request path. The follow route treats `/links` as reserved only in its lower-case spelling as today, because `/links` is the create path; `/Links` is a lookup like any other **Slug**.
- **Entry point**: no change; a `DataFileError` from loading already stops the start with its message and exit code 1 and no stack trace.
- **README**: the create section and the follow and look-up sections say that **Slugs** ignore case and keep their spelling; the `DATA_FILE` row of the "Start" table names the case-clash rule from decision 5.
- **Order with unused-link-cleanup**: this spec expects that feature to be on `main` first. Case-insensitive lookup then also applies to `lastVisitedAt` on a **Visit**, and a **Slug** freed by the **Clean-up** is free in every spelling. The case-clash check runs while loading, before the **Clean-up**.

## Testing Decisions

- Tests check only what a user sees: status codes, JSON bodies, `Location` headers, what survives a restart, what the program prints and its exit code. They never read the data file's contents; they may write a data file before a start to stand for an old one.
- No test, worker or command touches a real data file (`data/links.json` or any `DATA_FILE` in use). Every test makes its own temp data file. (Karolis, 2026-12-07)
- **HTTP app seam** (prior art: `test/app.test.js`, temp data file per test, port 0, `fetch` with `redirect: "manual"`): create `Docs`, then `GET /docs`, `/DOCS` → `302` to its **Target URL**, and `GET /links/docs` shows `slug: "Docs"` and the **Visits** counted; `POST` `docs` → `409`; `POST` `LINKS` → `400`; a generated **Slug** matches `^[a-z0-9]{6}$`; the stored spelling survives a restart; a pre-written file with the **Slug** `Links` loads, and `GET /Links` → `302` to its **Target URL** while `GET /links` still answers `404` and `POST /links` still creates; a pre-written file with `Docs` and `docs` behaves as decision 5 says.
- **Program seam** (prior art: `test/main.test.js`): a temp `DATA_FILE` with a case clash → the behaviour from decision 5 on stdout or stderr and its exit code. Each start has its own temp `DATA_FILE`, `PORT` removed from the inherited env, a timeout on every test, output read after `'close'`, never `'exit'`, and children stopped by their own handle or pid.
- Runner: `node:test` with `node:assert/strict`, through `npm test`.

## Out of Scope

- Any other normalisation of **Slugs**: Unicode, look-alike letters, `-` versus `_`.
- Redirecting `/DOCS` to `/Docs` before the **Target URL**.
- Renaming a **Link** or changing its spelling after it is created.
- Changing the data file shape or rewriting saved **Slugs** in lower case.
- Changing a real data file. This feature changes code only.

## Further Notes

- Karolis's limits: plan only, and no real data may be deleted or changed (Karolis, 2026-12-07).
- Builds on unused-link-cleanup, which must be on `main` before cards start; the cards then start from that code.

## Decisions made without asking

- **Keep the spelling it was created with, match in any case**: no saved **Slug** has to change, so the upgrade writes nothing; shared addresses look as their creator wrote them.
- **Responses show the stored spelling**: one name per **Link**, whatever was typed.
- **`409` with the existing message for a case variant of a taken Slug**: it is a taken **Slug**; no new error to learn.
- **`links` reserved in every spelling for new Links, but a saved case variant stays valid**: the reserved word cannot be dodged, and no saved **Link** breaks.
- **Generated Slugs from `a-z0-9`**: mixed case gains nothing once case does not count; 36^6 is about 2 billion, plenty for one person.
- **Directly to the Target URL from any spelling, no canonical redirect**: one hop, and the **Visit** counts as before.
- **Case-clash check at load, before the Clean-up**: a clash is a fact of the saved file; the check must see every saved **Link**.
- **No ADR**: the choice is easy to change while the data file keeps its shape.
