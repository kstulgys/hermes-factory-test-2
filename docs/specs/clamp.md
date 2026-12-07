# Spec: clamp

## Problem Statement

Code in this repository that needs to keep a number inside a range has no shared helper. Each caller would have to write its own `Math.min`/`Math.max` combination, and handle bad input (an inverted range, `NaN`) in its own way, or not at all.

## Solution

A single function `clamp(value, min, max)` that returns `value` limited to the closed range from `min` to `max`. It fails loudly instead of returning a meaningless number: it throws a `RangeError` when `min` is larger than `max` or any argument is `NaN`. It comes with a test. There is no command-line entry point and no README change.

## User Stories

1. As a developer, I want to call `clamp(value, min, max)`, so that I get `value` limited to the range from `min` to `max`.
2. As a developer, I want `clamp` to return `value` unchanged when it already lies within the range, so that valid input passes through untouched.
3. As a developer, I want `clamp` to return `min` when `value` is below `min`, so that results never fall under the lower bound.
4. As a developer, I want `clamp` to return `max` when `value` is above `max`, so that results never exceed the upper bound.
5. As a developer, I want the bounds to be inclusive, so that `clamp(min, min, max)` returns `min` and `clamp(max, min, max)` returns `max`.
6. As a developer, I want `clamp` to accept `min` equal to `max`, so that a one-point range always returns that point.
7. As a developer, I want `clamp` to throw a `RangeError` when `min` is larger than `max`, so that a swapped range is caught instead of silently producing a wrong number.
8. As a developer, I want `clamp` to throw a `RangeError` when `value` is `NaN`, so that `NaN` does not spread through my calculations.
9. As a developer, I want `clamp` to throw a `RangeError` when `min` or `max` is `NaN`, so that a broken bound is caught at the call.
10. As a developer, I want `clamp` to throw a `TypeError` when an argument is not a number, so that strings, `undefined` and other values are not silently coerced.
11. As a developer, I want `clamp` to work with negative numbers and fractions, so that it is useful for any numeric range.
12. As a developer, I want `clamp` to accept `Infinity` and `-Infinity` as bounds or value, so that I can express a range open on one side.
13. As a developer, I want the error message to say which rule was broken, so that I can fix the call without reading the source.
14. As a maintainer, I want a test that covers each of these behaviours, so that CI (`npm test`) catches a regression.

## Implementation Decisions

- One new module, `src/clamp.js`, an ES module (the package is `"type": "module"`) with a **named export** `clamp`. No default export.
- Signature: `clamp(value, min, max)`, all three numbers; returns a number.
- Validation order, checked before clamping:
  1. Any argument whose `typeof` is not `"number"` → `TypeError` with the message `clamp: value, min and max must be numbers`.
  2. Any argument that is `NaN` → `RangeError` with the message `clamp: value, min and max must not be NaN`.
  3. `min > max` → `RangeError` with the message `clamp: min must not be larger than max`.
- `Infinity` and `-Infinity` are valid in any position.
- When the input is valid, the result is `value` limited to the closed range `[min, max]`.
- No dependencies, no other source changes, no command, no README change.

## Testing Decisions

- A good test calls `clamp` only through its public export and checks the return value or the thrown error type (and message); it does not look at how the function works inside.
- The one seam is the exported `clamp` function. The test file is `test/clamp.test.js`, using the built-in `node:test` and `node:assert/strict`, so the existing `npm test` script (`node --test`) and the CI `check` job run it with no configuration change.
- Cases: within range, below, above, both inclusive edges, `min === max`, negatives and fractions, infinite bounds, `min > max`, `NaN` in each position, a non-number in each position.
- There is no prior art: this is the repository's first source module and first test.

## Out of Scope

- A command-line entry point or script.
- Any README or other documentation change.
- `BigInt` support, and accepting the bounds in either order.

## Further Notes

The CI workflow runs `npm test` on Node 24.

## Decisions made without asking

- **Named export `clamp`, no default export**: it matches the function's name, keeps imports explicit, and suits an ES module package.
- **Test at `test/clamp.test.js` with `node:test`**: `node --test` finds `*.test.js` files by itself, so no new dependency or script is needed.
- **Non-number arguments throw `TypeError`**: you did not mention them; coercing `"5"` or `undefined` silently would hide bugs, and `TypeError` is the standard error for a wrong type.
- **Type check comes before the NaN check, and the NaN check before the range check**: each error then names the most basic problem first.
- **`Infinity`/`-Infinity` are allowed**: they are real numbers to the comparison and give useful one-sided ranges.
- **Inclusive bounds, `min === max` allowed**: this is the usual meaning of clamp, and you only excluded `min > max`.
- **Error messages start with `clamp:` and name the broken rule**: so they are easy to find and act on.
- **`BigInt` not supported** (it fails the type check): mixing `BigInt` and `Number` causes its own errors, and nobody asked for it.
- **No glossary or ADR change**: the feature adds no domain term and no hard-to-reverse decision.
