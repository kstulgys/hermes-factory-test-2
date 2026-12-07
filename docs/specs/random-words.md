# Spec: random-words

## Problem Statement

Karolis wants to make strings of random words joined with dashes, such as `apple-river-stone`, from a list of words that they chose themselves. The repository has neither that list nor a function that picks from it.

## Solution

Two additions:

1. **The word list**: Karolis's own list, stored in the repository as an exact, byte-for-byte copy of `words.txt` on the `word-list` branch of this repository (`https://raw.githubusercontent.com/kstulgys/hermes-factory-test-2/word-list/words.txt`). No other list is used, and no word is added, removed or changed.
2. **`randomWords(count)`**: a function that returns `count` words picked at random from the word list and joined with `-`. Each word is picked independently, so a word can appear more than once in one result. It comes with a test. There is no command-line entry point and no README change.

## User Stories

1. As Karolis, I want the word list in the repository to be exactly the file I published, so that only the words I chose can ever appear.
2. As Karolis, I want the build to stop and ask me if my file cannot be found, so that nobody makes up a list or takes another one instead.
3. As a developer, I want to call `randomWords(count)`, so that I get `count` random words from the word list joined with dashes.
4. As a developer, I want every word in the result to come from the word list, so that the output only uses Karolis's words.
5. As a developer, I want the result to have exactly `count` words, so that I can rely on its shape.
6. As a developer, I want `randomWords(1)` to return a single word with no dash, so that the one-word case is not a special case for me.
7. As a developer, I want `randomWords(0)` to return an empty string, so that zero words is a valid request with an obvious answer.
8. As a developer, I want a word to be allowed to appear more than once, so that any `count`, even one larger than the list, works.
9. As a developer, I want each word of the list to be equally likely at each position, so that the output carries no bias.
10. As a developer, I want the randomness to come from a cryptographically secure source, so that the result is safe to use as a passphrase.
11. As a developer, I want different calls to give different results, so that the output is actually random.
12. As a developer, I want `randomWords` to throw a `TypeError` when `count` is not a number (including when it is missing), so that a wrong call is not silently coerced.
13. As a developer, I want `randomWords` to throw a `RangeError` when `count` is negative, a fraction, `NaN` or infinite, so that a meaningless count is caught at the call.
14. As a developer, I want error messages to start with `randomWords:` and say which rule was broken, so that I can fix the call without reading the source.
15. As a developer, I want `randomWords` to be synchronous, so that I can call it without `await`.
16. As a maintainer, I want a test that covers these behaviours, so that CI (`npm test`) catches a regression.

## Implementation Decisions

- **The word list** is a plain text file next to the function's module in `src/`, one word per line, exactly as Karolis published it. It is copied from the `word-list` branch of this repository's `origin` with git (for example `git fetch origin word-list` and `git show origin/word-list:words.txt`), and the copy is checked byte-for-byte against the source. If the branch or the file does not exist, the worker stops and asks Karolis (`kanban_block`). It never creates, generates, edits or substitutes a list. No later change edits this file.
- **Reading the list**: one new ES module with a **named export** `randomWords`. No default export. It reads the word-list file synchronously, located relative to the module itself (not the process's working directory), the first time it is needed, and keeps the parsed list for later calls.
- **Parsing**: split the file into lines. Remove surrounding whitespace from each line, including a trailing `\r`. Skip empty lines. Every remaining line is one entry, kept as written. Duplicate lines stay in, so the list is used exactly as Karolis wrote it.
- **Signature**: `randomWords(count)` returns a string.
- **Validation**, checked in this order before any word is picked:
  1. `typeof count !== "number"` → `TypeError` with the message `randomWords: count must be a number`.
  2. `count` is not an integer, or is negative (this covers `NaN`, `±Infinity` and fractions) → `RangeError` with the message `randomWords: count must be a non-negative integer`.
- `count === 0` returns `""`.
- If `count > 0` and the word list has no entries → `Error` with the message `randomWords: the word list is empty`.
- **Picking**: each of the `count` positions independently takes a uniformly random entry from the list, using `crypto.randomInt` from `node:crypto` (secure, and without modulo bias). Repeats are allowed. The words are joined with a single `-`.
- No dependencies, no other source changes, no command, no README change.

## Testing Decisions

- A good test calls `randomWords` only through its public export and checks the returned string or the thrown error's type and message. It does not look at how the function works inside.
- The one seam is the exported `randomWords` function. The test file sits in `test/` with a `.test.js` suffix and uses the built-in `node:test` and `node:assert/strict`, so the existing `npm test` script (`node --test`) and the CI `check` job run it with no configuration change.
- To know which words are valid, the test reads the word-list file itself and parses it with the same rule (trimmed, non-empty lines).
- Cases:
  - `count` 0 → `""`.
  - `count` 1 → a single entry of the list.
  - `count` 5 → splitting on `-` gives 5 parts, each one an entry of the list. Run this check against the word list only if no entry contains a `-`. Otherwise check that the result is 5 entries joined with `-` in some other robust way.
  - A `count` larger than the number of entries works and gives that many words. This shows that repeats are allowed.
  - Many calls (for example 200 calls of `randomWords(3)`) do not all give the same result, when the list has at least two distinct entries.
  - `TypeError` for `"3"`, `undefined` (no argument), `null`, `3n`.
  - `RangeError` for `-1`, `1.5`, `NaN`, `Infinity`.
- Prior art: `test/clamp.test.js` on the open `spec/clamp` branch follows the same style. It is not on the default branch yet, so this test does not depend on it.

## Out of Scope

- A command-line entry point or script.
- Any README or other documentation change.
- Picking words without repeats.
- A custom separator, a custom word list, or an injectable random source.
- Any change to the content of the word list.

## Further Notes

- The CI workflow runs `npm test` on Node 24, where `crypto.randomInt` is available.
- When this spec was written, the `word-list` branch did not exist yet. Karolis said it will be there when the build starts.

## Decisions made without asking

- **Copy the list with git from `origin/word-list`, not with an HTTP download**: it is the same file as the raw URL, it gives an exact byte copy, and it does not depend on network access to raw.githubusercontent.com.
- **A missing file blocks the card instead of failing it or working around it**: Karolis said that no other list may be used.
- **The word-list file is `src/words.txt` and the module is `src/random-words.js`**: Karolis named both paths.
- **Named export `randomWords`, no default export**: this matches `clamp` and keeps imports explicit.
- **The list is read synchronously, relative to the module, once, and then cached**: the signature returns a string, the call works from any working directory, and the file is not read again on every call.
- **Lines are trimmed, empty lines are skipped, and duplicates are kept**: this handles a trailing newline and CRLF endings without changing Karolis's words or their weights.
- **`crypto.randomInt` instead of `Math.random`**: dash-joined random words are often used as passphrases, and the secure source costs nothing.
- **`count` must be a non-negative integer: `TypeError` for a non-number, `RangeError` otherwise, and `0` gives `""`**: this matches the error style of `clamp` and never coerces a value silently.
- **No upper limit on `count`**: repeats are allowed, so any size works, and nobody asked for a cap.
- **An empty list throws `randomWords: the word list is empty` only when words are requested**: there is nothing to pick from, and `randomWords(0)` does not need the list.
- **Card 1 adds no test of its own**: its check is a byte comparison against `origin/word-list`, which CI cannot reproduce. Card 2's test checks that the list loads and is used.
- **No glossary or ADR change**: the feature adds no hard-to-reverse decision, and "word list" needs no definition beyond this spec.
