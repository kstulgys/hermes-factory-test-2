import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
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

  const server = createApp({ dataFile });
  server.listen(port, host, () => {
    const { address, port: actual } = server.address();
    console.log(`Listening on http://${address.includes(':') ? `[${address}]` : address}:${actual} (data file: ${dataFile})`);
  });
}
