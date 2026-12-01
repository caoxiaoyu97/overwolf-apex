import path from 'node:path';
import { parseRecord } from '../gep/envelope.ts';
import { MatchTracker } from '../domain/match.ts';
import { buildSessionReport } from '../stats/aggregate.ts';
import { readSessionSource } from '../store/session-files.ts';
import type { RawRecord } from '../gep/types.ts';

const target = process.argv[2];
if (!target) {
  console.error('usage: node src/cli/replay.ts <raw.jsonl | session-directory>');
  process.exit(2);
}

const absolute = path.resolve(target);
const source = await readSessionSource(absolute);
const tracker = new MatchTracker();
let lines = 0;
let failed = 0;

for (const trimmed of source.lines) {
  lines += 1;
  try {
    const record = JSON.parse(trimmed) as RawRecord;
    tracker.ingest(parseRecord(record));
  } catch (error) {
    failed += 1;
    tracker.warnings.push(`第 ${lines} 行解析失败: ${error instanceof Error ? error.message : String(error)}`);
  }
}

const report = buildSessionReport(tracker);
const output = {
  source: absolute,
  files: source.files.map((file) => path.basename(file)),
  lines,
  failedLines: failed,
  ...report,
};

console.log(JSON.stringify(output, null, 2));
