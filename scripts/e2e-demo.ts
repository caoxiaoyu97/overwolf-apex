import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { startCollector } from '../src/collector/server.ts';
import { parseRecord } from '../src/gep/envelope.ts';
import { MatchTracker } from '../src/domain/match.ts';
import { buildSessionReport } from '../src/stats/aggregate.ts';
import type { RawRecord } from '../src/gep/types.ts';

const fixture = path.resolve(process.argv[2] ?? 'fixtures/demo-session.raw.jsonl');
const text = await fs.readFile(fixture, 'utf8');
const records = text
  .split(/\r?\n/)
  .filter((line) => line.trim() !== '')
  .map((line) => JSON.parse(line) as RawRecord);
const sessionId = records[0]?.sessionId ?? 'demo';

const rootDir = await fs.mkdtemp(path.join(os.tmpdir(), 'apex-e2e-'));
const collector = await startCollector({ rootDir, port: 0 });
const base = `http://127.0.0.1:${collector.port}`;

async function post(body: unknown): Promise<void> {
  const response = await fetch(`${base}/ingest`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-ndjson' },
    body: JSON.stringify(body) + '\n',
  });
  if (!response.ok) throw new Error(`collector returned ${response.status}`);
}

await post({ type: 'hello', sessionId, meta: { startedAt: records[0]?.receivedAt, appVersion: 'e2e' } });
for (let index = 0; index < records.length; index += 20) {
  await post({ type: 'records', sessionId, records: records.slice(index, index + 20) });
}
await collector.close();

const rawPath = path.join(rootDir, sessionId, 'raw.jsonl');
const captured = await fs.readFile(rawPath, 'utf8');
const tracker = new MatchTracker();
for (const line of captured.split(/\r?\n/)) {
  if (!line.trim()) continue;
  tracker.ingest(parseRecord(JSON.parse(line) as RawRecord));
}
const report = buildSessionReport(tracker);

console.log(JSON.stringify({
  fixture,
  captured: rawPath,
  sentRecords: records.length,
  capturedLines: captured.trim().split('\n').length,
  matches: report.matches.map((match) => ({
    matchId: match.matchId,
    kills: match.counters.kills,
    damageDealt: match.counters.damageDealt,
    rosterCount: match.rosterCount,
    killFeedCount: match.killFeedCount,
    rank: match.summary?.rank,
    teamMembers: match.teamMembers.length,
  })),
  rankedDelta: report.stats.rankedDelta?.fields,
  warnings: report.warnings,
}, null, 2));
