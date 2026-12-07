# Spec: sum

## Problem Statement

Code in this repository that needs the total of a list of numbers has no shared helper. Each caller would have to write its own `reduce`, remember the starting value for an empty list, and decide on its own what to do with bad input, or not decide at all.

## Solution

A single function `sum(numbers)` that returns the sum of an array of numbers, and `0` for an empty array. It is exported the same way as `clamp`: a named export from its own module. Like `clamp`, it fails loudly on bad input instead of returning a meaningless number. It comes with a test. There is no command-line entry point and no README change.

## User Stories

1. As a developer, I want to call `sum(numbers)` with an array of numbers, so that I get their total.
2. As a developer, I want `sum([])` to return `0`, so that an empty list needs no special case in my code.
3. As a developer, I want `sum` of a one-element array to return that element, so that the trivial case behaves as expected.
4. As a developer, I want `sum` to work with negative numbers and fractions, so that it is useful for any numeric data.
5. As a developer, I want `sum` to accept `Infinity` and `-Infinity` as elements, so that infinite values add up the way JavaScript arithmetic does.
6. As a developer, I want `sum` to leave my array unchanged, so that I can pass any array without copying it first.
7. As a developer, I want `sum` to throw a `TypeError` when its argument is not an array, so that a wrong call (a number, a string, `undefined`, an object) is caught at once.
8. As a developer, I want `sum` to throw a `TypeError` when an element is not a number, so that strings, `undefined`, `null` and `BigInt` values are not silently coerced or concatenated.
9. As a developer, I want `sum` to throw a `RangeError` when an element is `NaN`, so that `NaN` does not spread through my calculations.
10. As a developer, I want the error message to say which rule was broken, so that I can fix the call without reading the source.
11. As a developer, I want to import `sum` the same way I import `clamp`, so that the repository's helpers are consistent.
12. As a maintainer, I want a test that covers each of these behaviours, so that CI (`npm test`) catches a regression.

## Implementation Decisions

- One new module beside the `clamp` module, an ES module (the package is `"type": "module"`) with a **named export** `sum`. No default export. This is how `clamp` is exported.
- Signature: `sum(numbers)`, where `numbers` is an array of numbers; returns a number.
- Validation, checked before adding:
  1. `numbers` is not an array (`Array.isArray` is false) → `TypeError` with the message `sum: numbers must be an array`.
  2. Any element whose `typeof` is not `"number"` → `TypeError` with the message `sum: every element must be a number`.
  3. Any element that is `NaN` → `RangeError` with the message `sum: no element may be NaN`.
  The type check covers all elements before the NaN check, so an array with both a string and `NaN` throws the `TypeError`.
- With valid input, the result is the elements added from left to right, starting at `0`. Plain floating-point addition: `sum([0.1, 0.2])` is `0.30000000000000004`.
- `Infinity` and `-Infinity` are valid elements. An array holding both returns `NaN`, as JavaScript addition does; this is not an error.
- Holes in a sparse array are `undefined` elements and fail the type check.
- The input array is not modified.
- No dependencies, no other source changes, no command, no README change.

## Testing Decisions

- A good test calls `sum` only through its public export and checks the return value or the thrown error type and message; it does not look at how the function works inside.
- The one seam is the exported `sum` function. The test file sits beside the `clamp` test, uses `node:test` and `node:assert/strict`, and ends in `.test.js`, so the existing `npm test` script (`node --test`) and the CI `check` job run it with no configuration change.
- Cases: empty array, one element, several positives, negatives and fractions, infinite elements (including `Infinity` with `-Infinity` giving `NaN`), the input array left unchanged, a non-array argument (number, string, `undefined`, `null`, plain object), a non-number element (string, `undefined`, `null`, `BigInt`), a `NaN` element, and the type error winning over the NaN error.
- Prior art: the `clamp` test.

## Out of Scope

- A command-line entry point or script.
- Any README or other documentation change.
- `BigInt` support, iterables other than arrays, variadic calls such as `sum(1, 2, 3)`, and compensated (Kahan) summation.

## Further Notes

The CI workflow runs `npm test` on Node 24.

## Decisions made without asking

- **Named export `sum` in its own module, no default export**: "like the other functions" means like `clamp`, which is exported this way.
- **Non-array argument throws `TypeError`**: you did not mention it; `clamp` rejects wrong types the same way, and a silent `0` would hide bugs.
- **Non-number elements throw `TypeError`**: otherwise `"1"` would turn the result into a string by concatenation; same rule as `clamp`.
- **`NaN` elements throw `RangeError`**: same rule as `clamp`, so `NaN` does not spread.
- **Type check before NaN check**: each error then names the most basic problem first, as in `clamp`.
- **`Infinity`/`-Infinity` allowed, and their mix returns `NaN`**: they are real numbers to JavaScript, `clamp` allows them, and rejecting a computed `NaN` would add a rule nobody asked for.
- **Plain left-to-right addition, no Kahan summation**: it is what a reader expects from `sum`, and nobody asked for extra precision.
- **Error messages start with `sum:` and name the broken rule**: same style as `clamp`.
- **Sparse-array holes are rejected as non-numbers**: a hole reads as `undefined`, and treating it as `0` would hide a bug.
- **No glossary or ADR change**: the feature adds no domain term and no hard-to-reverse decision.
