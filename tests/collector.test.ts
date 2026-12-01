import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { startCollector } from '../src/collector/server.ts';

test('接收器写入原始 JSONL 与元数据', async () => {
  const rootDir = await fs.mkdtemp(path.join(os.tmpdir(), 'apex-collector-'));
  const collector = await startCollector({ rootDir, port: 0 });
  const base = `http://127.0.0.1:${collector.port}`;

  const hello = {
    type: 'hello',
    sessionId: 'session-1',
    meta: { startedAt: '2026-12-01T20:00:00.000+08:00', appVersion: '0.1.0' },
  };
  const records = [
    {
      seq: 1,
      sessionId: 'session-1',
      receivedAt: '2026-12-01T20:00:01.000+08:00',
      monotonicMs: 1000,
      source: 'onNewEvents',
      raw: '{"events":[{"name":"match_start","data":null}]}',
    },
    {
      seq: 2,
      sessionId: 'session-1',
      receivedAt: '2026-12-01T20:00:02.000+08:00',
      monotonicMs: 2000,
      source: 'onNewEvents',
      raw: '{"events":[{"name":"kill","data":1}]}',
    },
  ];
  const body = [JSON.stringify(hello), JSON.stringify({ type: 'records', sessionId: 'session-1', records })].join('\n') + '\n';
  const response = await fetch(`${base}/ingest`, { method: 'POST', body });
  assert.equal(response.ok, true);
  const result = (await response.json()) as { accepted: number };
  assert.equal(result.accepted, 3);

  const dir = path.join(rootDir, 'session-1');
  const raw = await fs.readFile(path.join(dir, 'raw.jsonl'), 'utf8');
  assert.equal(raw.trim().split('\n').length, 2);

  const meta = JSON.parse(await fs.readFile(path.join(dir, 'meta.json'), 'utf8')) as Record<string, unknown>;
  assert.equal(meta.sessionId, 'session-1');
  assert.equal(meta.appVersion, '0.1.0');

  const health = await fetch(`${base}/health`);
  assert.equal(health.ok, true);

  await collector.close();
  await fs.rm(rootDir, { recursive: true, force: true });
});
