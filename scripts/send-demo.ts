import fs from 'node:fs/promises';
import path from 'node:path';
import type { RawRecord } from '../src/gep/types.ts';

const source = path.resolve(process.argv[2] ?? 'fixtures/demo-session.raw.jsonl');
const collector = process.argv[3] ?? 'http://127.0.0.1:8787';
const text = await fs.readFile(source, 'utf8');
const records = text
  .split(/\r?\n/)
  .filter((line) => line.trim() !== '')
  .map((line) => JSON.parse(line) as RawRecord);

const sessionId = records[0]?.sessionId ?? 'demo';

async function post(body: unknown): Promise<{ accepted: number }> {
  const response = await fetch(`${collector}/ingest`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-ndjson' },
    body: JSON.stringify(body) + '\n',
  });
  if (!response.ok) {
    throw new Error(`collector returned ${response.status}`);
  }
  return (await response.json()) as { accepted: number };
}

await post({
  type: 'hello',
  sessionId,
  meta: { startedAt: records[0]?.receivedAt, appVersion: 'demo', notes: 'synthetic demo fixture' },
});

let accepted = 0;
for (let index = 0; index < records.length; index += 20) {
  const chunk = records.slice(index, index + 20);
  const result = await post({ type: 'records', sessionId, records: chunk });
  accepted += result.accepted;
}

console.log(`sent ${accepted} records for session ${sessionId}`);
