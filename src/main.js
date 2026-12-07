import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { DataFileError } from './link-store.js';
import { parsePort } from './parse-port.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const parsed = parsePort(process.env.PORT);
if (parsed.error) {
  console.error(parsed.error);
  process.exitCode = 1;
} else {
  start(parsed.port);
}

function start(port) {
  const host = process.env.HOST ?? '127.0.0.1';
  const dataFile = path.resolve(root, process.env.DATA_FILE ?? 'data/links.json');

  let server;
  try {
    server = createApp({ dataFile });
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
