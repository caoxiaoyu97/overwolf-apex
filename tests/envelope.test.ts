import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRecord, decodeJsonValue } from '../src/gep/envelope.ts';
import type { RawRecord } from '../src/gep/types.ts';

function record(raw: string, source: RawRecord['source'] = 'onNewEvents'): RawRecord {
  return {
    seq: 1,
    sessionId: 'test',
    receivedAt: '2026-12-01T20:00:00.000+08:00',
    monotonicMs: 100,
    source,
    raw,
  };
}

test('解析 Game Event 信封', () => {
  const parsed = parseRecord(record('{"events":[{"name":"kill","data":2},{"name":"knockdown","data":null}]}'));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.events.length, 2);
  assert.equal(parsed.events[0].name, 'kill');
  assert.equal(parsed.events[0].data, 2);
});

test('解析 Info Update 并对 JSON 字符串二次解码', () => {
  const raw = '{"info":{"match_info":{"tabs":"{\\"kills\\":1,\\"teams\\":2}"}},"feature":"match_info"}';
  const parsed = parseRecord(record(raw, 'onInfoUpdates2'));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.infos.length, 1);
  assert.deepEqual(parsed.infos[0].parsed, { kills: 1, teams: 2 });
});

test('解析 getInfo 的 res 结构', () => {
  const raw = '{"success":true,"res":{"me":{"name":"TestUser"},"game_info":{"phase":"combat"}}}';
  const parsed = parseRecord(record(raw, 'getInfo'));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.infos.length, 2);
  assert.equal(parsed.infos.find((info) => info.key === 'name')?.value, 'TestUser');
});

test('非法 JSON 不抛异常', () => {
  const parsed = parseRecord(record('{not json'));
  assert.equal(parsed.ok, false);
  assert.equal(parsed.error, 'raw is not a JSON object');
});

test('decodeJsonValue 只解析对象和数组', () => {
  assert.deepEqual(decodeJsonValue('{"a":1}'), { a: 1 });
  assert.equal(decodeJsonValue('15'), '15');
  assert.equal(decodeJsonValue('not json'), 'not json');
});

test('decodeJsonValue 处理双层编码的 JSON 字符串', () => {
  assert.deepEqual(decodeJsonValue('"{\\"a\\":1}"'), { a: 1 });
});
