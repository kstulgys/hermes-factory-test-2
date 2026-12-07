# Spec: format

## Problem Statement

Code in this repository that shows a size in bytes or a length of time to a person has no shared way to make it readable. Each caller would have to choose its own units, its own rounding and its own handling of bad input, so the same number would look different in different places, and a negative or `NaN` value would turn into nonsense such as `"-3 kB"` or `"NaNs"` instead of an error.

## Solution

One module with two independent functions:

- `formatBytes(bytes)` turns a byte count into a short string in decimal units (steps of 1000) with at most one decimal: `"0 B"`, `"999 B"`, `"1.5 kB"`, `"2 MB"`.
- `formatDuration(ms)` turns a number of milliseconds into its two largest units, rounded down, with days as the largest unit: `"0s"`, `"45s"`, `"2m 5s"`, `"1h 3m"`, `"1d 1h"`.

Both reject bad input in the same way, through one small check that both use: a `RangeError` for a negative number, `NaN` or `Infinity`, and a `TypeError` for something that is not a number. One test file covers both. There is no command-line entry point and no README change.

## User Stories

1. As a developer, I want to call `formatBytes(bytes)`, so that I get a short, readable size string.
2. As a developer, I want `formatBytes` to show values under 1000 in bytes, so that `formatBytes(0)` is `"0 B"` and `formatBytes(999)` is `"999 B"`.
3. As a developer, I want `formatBytes` to use steps of 1000 with the units `B`, `kB`, `MB`, `GB`, `TB`, `PB`, so that `1500` is `"1.5 kB"` and `2000000` is `"2 MB"`.
4. As a developer, I want at most one decimal, so that the strings stay short (`1234` is `"1.2 kB"`).
5. As a developer, I want a trailing `.0` dropped, so that `2000000` reads `"2 MB"`, not `"2.0 MB"`.
6. As a developer, I want `formatBytes` to round to the nearest tenth, so that `1250` is `"1.3 kB"` and `1240` is `"1.2 kB"`.
7. As a developer, I want a value that rounds up to 1000 of one unit to move to the next unit, so that `999950` is `"1 MB"`, never `"1000 kB"`.
8. As a developer, I want values of 1000 PB and more to stay in PB, so that very large sizes still format (`1500000000000000000` is `"1500 PB"`).
9. As a developer, I want exactly one space between the number and the byte unit, so that every size looks the same.
10. As a developer, I want to call `formatDuration(ms)`, so that I get a short, readable time string.
11. As a developer, I want `formatDuration` to use the units `d`, `h`, `m` and `s`, written right after the number, so that `45000` is `"45s"`.
12. As a developer, I want `formatDuration` to show the largest non-zero unit and the unit just below it, so that `125000` is `"2m 5s"`, `3780000` is `"1h 3m"` and `90000000` is `"1d 1h"`.
13. As a developer, I want `formatDuration` to round down, so that `999` is `"0s"`, `59999` is `"59s"` and `3839999` (1h 3m 59.999s) is `"1h 3m"`.
14. As a developer, I want a zero second unit left out, so that `60000` is `"1m"`, `3600000` is `"1h"` and `3605000` (1h 0m 5s) is `"1h"`.
15. As a developer, I want `formatDuration(0)` to be `"0s"`, so that a zero duration still shows something.
16. As a developer, I want days to be the largest unit with no upper limit, so that `1036800000` is `"12d"` and long spans never turn into weeks or years.
17. As a developer, I want exactly one space between the two parts of a duration, so that every duration looks the same.
18. As a developer, I want both functions to throw a `RangeError` for a negative number, so that a wrong sign is caught at the call.
19. As a developer, I want both functions to throw a `RangeError` for `NaN`, so that `NaN` does not end up on screen.
20. As a developer, I want both functions to throw a `RangeError` for `Infinity`, so that a value with no meaningful size or length is caught instead of printing `"Infinity PB"`.
21. As a developer, I want both functions to throw a `TypeError` for a value that is not a number, so that strings, `undefined` and `BigInt` are not silently coerced.
22. As a developer, I want `-0` treated as `0`, so that it formats as `"0 B"` or `"0s"` and never shows a minus sign.
23. As a developer, I want each error message to name the function and its argument, so that I can find the bad call without reading the source.
24. As a maintainer, I want both functions to share one input check, so that their rules for bad input cannot drift apart.
25. As a maintainer, I want one test file that covers every behaviour above, so that CI (`npm test`) catches a regression.

## Implementation Decisions

- One new ES module (the package is `"type": "module"`) that holds everything: both functions and the shared check. It has two **named exports**, `formatBytes` and `formatDuration`, and no default export.
- **The shared check** is a private (not exported) function `assertNonNegativeNumber(value, label)` in the same module, where `label` is the function and argument name, `"formatBytes: bytes"` or `"formatDuration: ms"`. In this order:
  1. If `typeof value !== "number"`: throw `TypeError` with the message `` `${label} must be a number` ``.
  2. If `value` is `NaN`, less than 0 or not finite: throw `RangeError` with the message `` `${label} must be a non-negative finite number` ``.
  Both functions call it first, before any formatting. Its name, signature and messages are fixed here so that the two tickets, which run at the same time, write the same function.
- **`formatBytes(bytes)`**:
  - Units, in steps of 1000: `B`, `kB`, `MB`, `GB`, `TB`, `PB`. Pick the largest unit whose size (1000^n) is at most `bytes`, or `B` below 1000.
  - Divide by that unit's size and round to the nearest tenth (half up). If the rounded number is 1000 and a larger unit exists, use the larger unit instead (giving `1`).
  - Write the number with no trailing `.0`, no thousands separator and a `.` as decimal point, then one space, then the unit.
  - `B` follows the same rounding rule, so a fractional byte count such as `1.5` gives `"1.5 B"`.
- **`formatDuration(ms)`**:
  - Take whole seconds, rounded down: `Math.floor(ms / 1000)`. Split them into days (86 400 s), hours, minutes and seconds.
  - Find the largest unit that is not zero. Show it, then the next smaller unit if that one is not zero, separated by one space. Units come right after the number: `d`, `h`, `m`, `s`.
  - If every unit is zero, return `"0s"`.
  - Days have no upper limit.
- No dependencies, no other source changes, no command, no README change.

## Testing Decisions

- A good test calls the two functions only through their public exports and checks the returned string or the type and message of the thrown error. It does not import or test the private check directly: the check is tested through each function.
- The one seam is the module's two named exports. There is one test file, `test/format.test.js`, that uses the built-in `node:test` and `node:assert/strict`, so the existing `npm test` script (`node --test`) and the CI `check` job run it with no configuration change.
- `formatBytes` cases: `0`, `999`, `1000`, `1500`, `1234`, `1250`, `2000000`, the step from 999 949 to 999 950 bytes (round up into the next unit), each unit up to `PB`, a value above 1000 PB, a fractional byte count, `-0`.
- `formatDuration` cases: `0`, `999`, `45000`, `59999`, `60000`, `125000`, `3600000`, `3605000`, `3780000`, `3839999`, `86400000`, `90000000`, `1036800000`, a fractional ms value, `-0`.
- Bad-input cases for each function: a negative number, `NaN`, `Infinity`, `-Infinity`, and a non-number (a string, `undefined`), each checking the error type and the exact message.
- Prior art: none on `main`. This is the repository's first source module and first test, so it sets the pattern.

## Out of Scope

- A command-line entry point or script.
- Any README or other documentation change.
- Binary units (`KiB`, steps of 1024), units above `PB`, and units below seconds or above days.
- Options such as precision, locale or separators.
- Exact output for numbers so large that JavaScript prints them in exponent notation.

## Further Notes

- The CI workflow runs `npm test` on Node 24.
- The two tickets run at the same time and both create the same module and test file, so the second one to be merged will have a merge conflict. Its worker resolves it by merging the integration branch into its own branch, keeping the existing `assertNonNegativeNumber` and adding its own function and tests next to the other function's.

## Decisions made without asking

- **Days are the largest unit of `formatDuration`**: Karolis chose this; there are no weeks or years.
- **Module at `src/format.js`, test at `test/format.test.js`, named exports only**: Karolis named the module; `node --test` finds `*.test.js` by itself, and named exports keep imports explicit.
- **Shared check named `assertNonNegativeNumber(value, label)`, private, with fixed messages**: the parallel tickets must write the same function so that their merge is easy to resolve; a private function keeps the module's interface at two functions.
- **`Infinity` throws `RangeError`**: neither function can give a meaningful answer for it (`"Infinity PB"`), and `-Infinity` is already negative.
- **Non-numbers throw `TypeError`**: you did not mention them; coercing `"5"` or `undefined` silently would hide bugs, and `TypeError` is the standard error for a wrong type. This also matches `clamp` in PR #1.
- **Error messages start with the function and argument name** (`formatBytes: bytes …`): easy to find and act on, as in `clamp`.
- **`-0` is accepted and formats as zero**: it is not less than 0, and a minus sign on zero would only confuse.
- **Byte units `B, kB, MB, GB, TB, PB`, staying in PB above that**: `kB` comes from your example; PB is large enough for any real use.
- **`formatBytes` rounds to the nearest tenth, `formatDuration` rounds down**: you asked for rounding down only for durations; for sizes, nearest is the usual reading of "at most one decimal".
- **A rounded `1000` moves to the next unit** (`999950` → `"1 MB"`): `"1000 kB"` breaks the steps of 1000.
- **Fractional bytes and milliseconds are accepted**: they are valid numbers; bytes follow the one-decimal rule and milliseconds are rounded down to whole seconds anyway.
- **"Two largest units" means the largest non-zero unit and the one just below it, and a zero second part is left out** (`3605000` → `"1h"`, `60000` → `"1m"`): this follows your `"2 MB"` example, which drops an empty part, and keeps the two parts next to each other in size.
- **No space inside a duration part, one space between parts and before a byte unit**: this follows your examples.
- **No glossary or ADR change**: the feature adds no domain term and no hard-to-reverse decision.
