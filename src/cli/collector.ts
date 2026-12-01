import { startCollector } from '../collector/server.ts';

function readArg(name: string, fallback: string): string {
  const index = process.argv.indexOf(name);
  if (index === -1 || index + 1 >= process.argv.length) return fallback;
  return process.argv[index + 1];
}

const rootDir = readArg('--root', 'captures');
const port = Number(readArg('--port', '8787'));
const host = readArg('--host', '127.0.0.1');

const collector = await startCollector({ rootDir, port, host });
console.log(`[collector] listening on http://${host}:${collector.port}`);
console.log(`[collector] storing captures under ${collector.rootDir}`);

async function shutdown(): Promise<void> {
  console.log('[collector] shutting down');
  await collector.close();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
