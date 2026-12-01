import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRecord } from '../src/gep/envelope.ts';
import { MatchTracker } from '../src/domain/match.ts';
import { buildSessionReport } from '../src/stats/aggregate.ts';
import type { RawRecord, RawSource } from '../src/gep/types.ts';

let seq = 0;

function ingest(tracker: MatchTracker, raw: string, source: RawSource): void {
  seq += 1;
  const record: RawRecord = {
    seq,
    sessionId: 'test',
    receivedAt: `2026-12-01T20:00:${String(seq).padStart(2, '0')}.000+08:00`,
    monotonicMs: seq * 1000,
    source,
    raw,
  };
  tracker.ingest(parseRecord(record));
}

function event(name: string, data: unknown): string {
  return JSON.stringify({ events: [{ name, data }] });
}

function info(category: string, key: string, value: unknown): string {
  return JSON.stringify({ feature: category, info: { [category]: { [key]: value } } });
}

test('单局事件链能生成比赛摘要', () => {
  const tracker = new MatchTracker();
  ingest(tracker, info('match_info', 'pseudo_match_id', 'match-1'), 'onInfoUpdates2');
  ingest(tracker, event('match_start', null), 'onNewEvents');
  ingest(tracker, info('game_info', 'phase', 'legend_selection'), 'onInfoUpdates2');
  ingest(tracker, info('match_info', 'legendSelect_0', JSON.stringify({ playerName: 'Me', legendName: '#character_wraith_NAME', selectionOrder: '0', lead: true, is_local: true })), 'onInfoUpdates2');
  ingest(tracker, info('match_info', 'game_mode', '#PL_TRIO'), 'onInfoUpdates2');
  ingest(tracker, event('damage', JSON.stringify({ targetName: 'Enemy', damageAmount: '15.000000', armor: 'true', headshot: 'false' })), 'onNewEvents');
  ingest(tracker, event('knockdown', null), 'onNewEvents');
  ingest(tracker, event('kill', 2), 'onNewEvents');
  ingest(tracker, event('assist', 1), 'onNewEvents');
  ingest(tracker, event('knocked_out', null), 'onNewEvents');
  ingest(tracker, event('death', null), 'onNewEvents');
  ingest(tracker, event('healed_from_ko', null), 'onNewEvents');
  ingest(tracker, info('match_info', 'roster_1', JSON.stringify({ name: 'Enemy', isTeammate: false, team_id: 3, platform_hw: 7, state: 'death', is_local: '0', platform_id: '123', origin_id: '456' })), 'onInfoUpdates2');
  ingest(tracker, info('match_info', 'match_summary', JSON.stringify({ rank: '5', teams: '20', squadKills: '7' })), 'onInfoUpdates2');
  ingest(tracker, info('match_info', 'victory', 'false'), 'onInfoUpdates2');
  ingest(tracker, event('match_end', null), 'onNewEvents');

  const matches = tracker.finish();
  assert.equal(matches.length, 1);
  const match = matches[0];
  assert.equal(match.matchId, 'match-1');
  assert.equal(match.counters.kills, 2);
  assert.equal(match.counters.knockdowns, 1);
  assert.equal(match.counters.assists, 1);
  assert.equal(match.counters.damageDealt, 15);
  assert.equal(match.counters.knockedOut, 1);
  assert.equal(match.counters.deaths, 1);
  assert.equal(match.counters.healedFromKo, 1);
  assert.equal(match.summary?.rank, 5);
  assert.equal(match.summary?.squadKills, 7);
  assert.equal(match.victory, false);
  assert.equal(match.roster.get('roster_1')?.originId, '456');
  assert.equal(match.localLegend, '#character_wraith_NAME');
  assert.ok(match.endedAt);
});

test('kill 携带 victimName 时按事件累计', () => {
  const tracker = new MatchTracker();
  ingest(tracker, info('match_info', 'pseudo_match_id', 'match-2'), 'onInfoUpdates2');
  ingest(tracker, event('kill', JSON.stringify({ victimName: 'A' })), 'onNewEvents');
  ingest(tracker, event('kill', JSON.stringify({ victimName: 'B' })), 'onNewEvents');
  const matches = tracker.finish();
  assert.equal(matches[0].counters.kills, 2);
});

test('新对局开始时归档旧对局', () => {
  const tracker = new MatchTracker();
  ingest(tracker, info('match_info', 'pseudo_match_id', 'match-a'), 'onInfoUpdates2');
  ingest(tracker, event('match_start', null), 'onNewEvents');
  ingest(tracker, info('match_info', 'pseudo_match_id', 'match-b'), 'onInfoUpdates2');
  ingest(tracker, event('match_start', null), 'onNewEvents');
  const matches = tracker.finish();
  assert.equal(matches.length, 2);
  assert.equal(matches[0].matchId, 'match-a');
  assert.equal(matches[1].matchId, 'match-b');
});

test('大厅信息不会生成幽灵对局', () => {
  const tracker = new MatchTracker();
  ingest(tracker, info('game_info', 'name', 'DemoPlayer'), 'onInfoUpdates2');
  ingest(tracker, info('game_info', 'phase', 'lobby'), 'onInfoUpdates2');
  ingest(tracker, info('game_info', 'match_state', 'inactive'), 'onInfoUpdates2');
  ingest(tracker, info('player_stats', 'player_stats_career', '{"level":1}'), 'onInfoUpdates2');
  const matches = tracker.finish();
  assert.equal(matches.length, 0);
  assert.equal(tracker.sessionSamples.length, 1);
});

test('队友状态合并到英雄选择记录', () => {
  const tracker = new MatchTracker();
  ingest(tracker, info('match_info', 'pseudo_match_id', 'match-3'), 'onInfoUpdates2');
  ingest(tracker, info('match_info', 'legendSelect_1', JSON.stringify({ playerName: 'Mate', legendName: '#character_lifeline_NAME', selectionOrder: '1', lead: false, is_local: false })), 'onInfoUpdates2');
  ingest(tracker, info('match_info', 'teammate_0', JSON.stringify({ name: 'Mate', state: 'alive' })), 'onInfoUpdates2');
  const matches = tracker.finish();
  const members = [...matches[0].team.values()];
  assert.equal(members.length, 1);
  assert.equal(members[0].name, 'Mate');
  assert.equal(members[0].state, 'alive');
});

test('先收到 match_state 再收到 match_id 时合并为同一对局', () => {
  const tracker = new MatchTracker();
  ingest(tracker, info('game_info', 'match_state', 'active'), 'onInfoUpdates2');
  ingest(tracker, info('match_info', 'pseudo_match_id', 'match-4'), 'onInfoUpdates2');
  const matches = tracker.finish();
  assert.equal(matches.length, 1);
  assert.equal(matches[0].matchId, 'match-4');
});

test('记录官方累计伤害、tabs、武器并按对局计算赛季增量', () => {
  const tracker = new MatchTracker();
  ingest(tracker, info('match_info', 'pseudo_match_id', 'match-5'), 'onInfoUpdates2');
  ingest(tracker, info('me', 'totalDamageDealt', '120'), 'onInfoUpdates2');
  ingest(tracker, info('match_info', 'tabs', JSON.stringify({ kills: 2, teams: 20, players: 57 })), 'onInfoUpdates2');
  ingest(tracker, info('me', 'weapons', JSON.stringify({ weapon0: 'R-99', weapon1: 'Wingman' })), 'onInfoUpdates2');
  ingest(tracker, info('player_stats', 'player_stats_br_ranked_latest', JSON.stringify({ season: 30, kills: 20, damage_dealt: 3000 })), 'onInfoUpdates2');
  ingest(tracker, info('player_stats', 'player_stats_br_ranked_latest', JSON.stringify({ season: 30, kills: 23, damage_dealt: 4200 })), 'onInfoUpdates2');
  ingest(tracker, event('match_end', null), 'onNewEvents');

  const report = buildSessionReport(tracker);
  const match = report.matches[0];
  assert.equal(match.reportedDamageDealt, 120);
  assert.equal(match.tabs?.kills, 2);
  assert.equal(match.weapons?.weapon0, 'R-99');
  assert.equal(match.rankedDelta?.fields.kills, 3);
  assert.equal(match.rankedDelta?.fields.damage_dealt, 1200);
});
