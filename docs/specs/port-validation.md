# Spec: port-validation

## Problem Statement

When the person who runs the link shortener sets `PORT` to something that is not a usable port number, `npm start` crashes with a Node stack trace (`ERR_SOCKET_BAD_PORT`) that does not say what is wrong in plain words. Examples today: `PORT=abc`, `PORT=70000`, `PORT=3000.5`. Worse, an empty `PORT` (which Karolis's shell profile exports) becomes `Number("") === 0`, so the service quietly starts on a random port instead of 3000. Nothing tests the entry point: the existing tests only cover the HTTP app.

## Solution

At startup, before anything else happens, the entry point reads `PORT`:

- unset or empty: listen on 3000;
- a whole decimal number from 0 to 65535: listen on it (0 lets the system pick a free port, and the startup line shows the real one);
- anything else: print one clear line to stderr, with no stack trace, and exit with code 1, without listening and without touching the data file.

New tests start the real program (`node src/main.js`, as `npm start` does) as a child process and check what it prints, its exit code, and that it really answers HTTP on the port it reports. One test checks that it listens on 3000 when `PORT` is not set.

## User Stories

1. As the person running the service, I want a clear one-line message when `PORT` is not a usable port number, so that I know at once what to fix.
2. As the person running the service, I want the message to show the value I gave, in quotes, so that I can see stray spaces or typos.
3. As the person running the service, I want the message to say which values are allowed, so that I don't have to read the code.
4. As the person running the service, I want no stack trace for a bad `PORT`, so that the real problem is not buried.
5. As the person running the service, I want the process to exit with a non-zero code on a bad `PORT`, so that scripts and supervisors see the failure.
6. As the person running the service, I want the service not to start at all on a bad `PORT`, so that it never listens somewhere I did not ask for.
7. As the person running the service, I want the service to listen on 3000 when `PORT` is not set, so that the default keeps working.
8. As the person running the service, I want an empty `PORT` to count as not set, so that a shell profile that exports an empty `PORT` gives me 3000 and not a random port.
9. As the person running the service, I want `PORT=0` to make the system pick a free port and the startup line to show it, so that I can run a throwaway instance without a clash.
10. As the person running the service, I want any whole number from 1 to 65535 to work as before, so that my existing setups keep working.
11. As the person running the service, I want values like `0x50`, `1e3`, ` 3000`, `3000.5`, `-1` and `65536` rejected, so that a port is never guessed from a value that only looks like a number.
12. As a developer, I want tests that start the real program, so that the entry point's behaviour is checked as a user meets it.
13. As a developer, I want each started program to use its own data file in a temp directory, so that tests never touch `data/links.json` or each other.
14. As a developer, I want the default-port test to fail with a clear reason when port 3000 is already taken on the machine, so that the requirement is never skipped silently.

## Implementation Decisions

- `PORT` parsing lives in a small module of its own with one function: it takes the raw environment value (string or undefined) and returns either a port number or a failure with the message. The entry point stays wiring: parse, on failure print the message to stderr and exit 1, otherwise create the app and listen as today.
- The check runs before the app is created, so a bad `PORT` never reads or creates the data file.
- Usable means: `undefined` or exactly `""` → 3000; otherwise the value must match `^[0-9]+$` and be at most 65535. Leading zeros are allowed (`0080` → 80).
- The message is exactly one line on stderr: `Invalid PORT "<value>": use a whole number from 0 to 65535, or leave PORT unset for 3000.` The value is shown as `JSON.stringify` writes it, so spaces and control characters are visible.
- Exit code 1, set with `process.exitCode = 1` or `process.exit(1)`; nothing is written to stdout.
- `HOST`, `DATA_FILE` and the startup line `Listening on http://<addr>:<port> (data file: <file>)` stay as they are.
- The README's environment table says that `PORT` may be empty (= 3000) or 0 (any free port), and that other values stop the start with a message.

## Testing Decisions

- Only external behaviour is tested, at the highest seam: the real program `src/main.js`, started with `process.execPath` as a child process. No test imports the parsing module.
- Each start gets an env built from `process.env` with `PORT` removed and then set as the test needs, `HOST=127.0.0.1`, and `DATA_FILE` pointing into its own `fs.mkdtempSync` directory, removed after the test.
- A good start: wait (with a timeout of a few seconds, and stderr in the failure message) for the `Listening on` line, take the port from it, send one HTTP request to that port (for example `GET /links/no-such-slug` → 404) to prove it really listens, then stop the child and wait for it to exit.
- A bad start: wait for exit; assert code 1, the exact message line on stderr, no line of a stack trace (`    at `) on stderr, and no `Listening` on stdout.
- Cases: `PORT` unset → 3000; `PORT=""` → 3000; `PORT=0` → a port other than 0; an explicit free port (found by listening on 0 and closing) → that port; bad values `abc`, `65536`, `-1`, `3000.5`, `0x50`, `1e3`, ` 3000`, `   `.
- The two 3000 tests first check that 127.0.0.1:3000 is free by binding it briefly. If it is taken, they fail with `port 3000 is already in use on this machine; this test needs it free`. They do not skip. They run one after the other, in the same file.
- Prior art: `test/app.test.js` (temp data files, port 0, `fetch`, closing the server in `afterEach`).

## Out of Scope

- A valid port that cannot be opened (already in use, or below 1024 without rights): it still fails as today.
- A bad `HOST` or `DATA_FILE`.
- Any change to the HTTP app or the link store.

## Further Notes

- Karolis's answers are in the grilling: 0 is allowed; empty means not set; only bad `PORT` values are in scope; the 3000 test fails, not skips, when 3000 is busy.

## Decisions made without asking

- **Strict digits only (`^[0-9]+$`), no trimming**: `Number()` accepts hex, exponents and spaces, which only look like ports; a strict rule is easy to explain in one line.
- **Leading zeros accepted (`0080` → 80)**: still a whole decimal number; rejecting it would add a rule with no gain.
- **Only exactly `""` counts as unset; `"   "` is invalid**: the empty case comes from an exported empty variable, while spaces are more likely a typo.
- **Message on stderr, exit code 1, no stdout**: the usual for a failed start, and scripts can see it.
- **Wording `Invalid PORT "<value>": use a whole number from 0 to 65535, or leave PORT unset for 3000.`**: names the variable, shows the value and gives the fix in one line.
- **Validate before creating the app**: a bad `PORT` must not read or create the data file.
- **Parsing in its own small module, tested only through the program**: keeps the entry point as wiring, while the tests stay at the seam Karolis asked for.
- **Each test strips the inherited `PORT` and uses its own temp `DATA_FILE`**: CI or a shell may export `PORT`, and two processes on one data file overwrite each other.
- **An HTTP request after the startup line**: proves it listens, not only that it printed.
- **README table updated**: it documents `PORT` today.
- **One card**: the change is one behaviour with its tests and fits one context.
