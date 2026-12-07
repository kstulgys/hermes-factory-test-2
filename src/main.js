import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { DataFileError } from './link-store.js';
import { parsePort } from './parse-port.js';
import { parseUnusedAfterDays } from './parse-unused-after-days.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const portResult = parsePort(process.env.PORT);
const daysResult = parseUnusedAfterDays(process.env.UNUSED_AFTER_DAYS);
if (portResult.error || daysResult.error) {
  console.error(portResult.error ?? daysResult.error);
  process.exitCode = 1;
} else {
  start(portResult.port, daysResult.days);
}

function start(port, unusedAfterDays) {
  const host = process.env.HOST ?? '127.0.0.1';
  const dataFile = path.resolve(root, process.env.DATA_FILE ?? 'data/links.json');

  let server;
  try {
    server = createApp({ dataFile, unusedAfterDays });
  } catch (err) {
    if (!(err instanceof DataFileError)) throw err;
    console.error(err.message);
    process.exitCode = 1;
    return;
  }
  server.listen(port, host, () => {
    const { address, port: actual } = server.address();
    console.log(`Listening on http://${address.includes(':') ? `[${address}]` : address}:${actual} (data file: ${dataFile})`);
  });
}
