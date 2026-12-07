# hermes-factory-test-2

A second throwaway repository for testing pull requests from a Hermes software factory. It has one workflow, and its `check` job must pass before a change can merge into `main`.

## Link shortener

A small HTTP service you run on your own machine. It gives each Target URL a Slug, so you can share a short address, and counts the Visits to each Link. It needs only Node (no `npm install`); data is kept in a JSON file, so Links and Visit counts survive restarts.

### Start

```
npm start
```

It prints the address it listens on. Configure it with environment variables:

| Variable    | Default           | Meaning                                              |
| ----------- | ----------------- | ---------------------------------------------------- |
| `PORT`      | `3000`            | Port to listen on. Empty = 3000, `0` = any free port; any other value that is not a whole number from 0 to 65535 stops the start with a message. |
| `UNUSED_AFTER_DAYS` | `90`      | Days without a Visit before a Link is removed (see Clean-up). Unset or empty = 90; a whole number from 1 to 36500; any other value stops the start with a message. |
| `HOST`      | `127.0.0.1`       | Host to listen on (localhost only by default)        |
| `DATA_FILE` | `data/links.json` | Where Links are stored (relative to the repository). A missing file starts empty; a file that cannot be read, is not valid JSON or does not hold Link data stops the start with a message. |

### Clean-up

A Link is an Unused Link when it has gone more than `UNUSED_AFTER_DAYS` days without a Visit (counted from its creation if it was never visited). The Clean-up removes Unused Links when the program starts and then once a day while it runs. For each removed Link it prints a line on the console:

```
Removed unused Link demo (https://example.com/): last Visit never, created 2000-01-01T00:00:00.000Z
```

A removed Link answers `404` like any unknown Slug, and its Slug is free to use again. If the Clean-up cannot save the data file at start, the start stops with a message; during the daily run the error is logged and the service keeps running.

### Endpoints

Create a Link (`slug` is optional; a Slug is generated if missing):

```
curl -i -d '{"url": "https://example.com/some/long/path", "slug": "demo"}' http://127.0.0.1:3000/links
```

`201` with `{ slug, url, shortUrl, visits, createdAt, lastVisitedAt }`; `400` for a bad Target URL (`url`), bad `slug` (letters, digits, `-`, `_`, up to 64 characters, not `links`) or a body that is not a JSON object; `409` if the Slug is taken; `413` if the body is over 8 KB.

Follow a Link (counts one Visit):

```
curl -i http://127.0.0.1:3000/demo
```

`302` with a `Location` header holding the encoded form of the Target URL (non-ASCII characters percent-encoded, a non-ASCII host in punycode; the stored Target URL and the JSON responses keep it as you gave it); `404` for an unknown Slug. A Visit also sets the Link's `lastVisitedAt` (`null` until the first Visit). `HEAD` answers the same without counting a Visit:

```
curl -I http://127.0.0.1:3000/demo
```

Other methods on a Slug answer `405`.

Look up a Link (does not count a Visit):

```
curl -i http://127.0.0.1:3000/links/demo
```

`200` with `{ slug, url, visits, createdAt, lastVisitedAt }`; `404` for an unknown Slug. `HEAD /links/demo` answers `200` with the same headers and no body.

Errors are JSON: `{ "error": "..." }`. Wrong methods answer `405` with an `Allow` header (`GET, HEAD` on `/links/<slug>` and `/<slug>`, `POST` on `/links`). If the Link data cannot be saved to disk, the request answers `500` and nothing changes: no Link is added and no Visit is counted.

## Number helpers

`median` accepts any iterable of numbers:

```js
import { median } from "./src/median.js";

median([3, 1, 2]); // 2
median(new Set([3, 1, 2])); // 2
median([4, 1, 3, 2]); // 2.5 (mean of the two middle values)
```

An empty input throws a `RangeError`.
