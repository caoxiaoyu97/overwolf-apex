import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { readSessionSource } from '../src/store/session-files.ts';

test('按顺序读取会话目录中的 chunk 文件', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'apex-session-'));
  await fs.writeFile(path.join(dir, 'chunk-000002.jsonl'), '{"seq":2}\n', 'utf8');
  await fs.writeFile(path.join(dir, 'chunk-000001.jsonl'), '{"seq":1}\n', 'utf8');
  await fs.writeFile(path.join(dir, 'meta.json'), '{}', 'utf8');

  const source = await readSessionSource(dir);
  assert.deepEqual(source.files.map((file) => path.basename(file)), [
    'chunk-000001.jsonl',
    'chunk-000002.jsonl',
  ]);
  assert.deepEqual(source.lines, ['{"seq":1}', '{"seq":2}']);

  await fs.rm(dir, { recursive: true, force: true });
});

test('支持读取压缩后的 chunk 文件', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'apex-session-gz-'));
  await fs.writeFile(path.join(dir, 'chunk-000001.jsonl.gz'), gzipSync(Buffer.from('{"seq":1}\n', 'utf8')));

  const source = await readSessionSource(dir);
  assert.deepEqual(source.lines, ['{"seq":1}']);

  await fs.rm(dir, { recursive: true, force: true });
});
