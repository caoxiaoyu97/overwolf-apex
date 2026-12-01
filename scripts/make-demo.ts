import fs from 'node:fs/promises';
import path from 'node:path';
import type { RawRecord, RawSource } from '../src/gep/types.ts';

const sessionId = 'demo-20261201';
const start = Date.parse('2026-12-01T20:00:00+08:00');
const records: RawRecord[] = [];
let seq = 0;

function at(seconds: number): string {
  return new Date(start + seconds * 1000).toISOString();
}

function rec(source: RawSource, feature: string | undefined, payload: unknown, seconds: number): void {
  seq += 1;
  records.push({
    seq,
    sessionId,
    receivedAt: at(seconds),
    monotonicMs: seconds * 1000,
    source,
    feature,
    raw: JSON.stringify(payload),
  });
}

function ev(name: string, data: unknown, seconds: number): void {
  rec('onNewEvents', undefined, { events: [{ name, data }] }, seconds);
}

function info(category: string, key: string, value: unknown, seconds: number, feature = category): void {
  rec('onInfoUpdates2', feature, { feature, info: { [category]: { [key]: value } } }, seconds);
}

function snapshot(res: Record<string, unknown>, seconds: number): void {
  rec('getInfo', undefined, { success: true, res }, seconds);
}

// 数据形状取自 Overwolf 官方文档与事件健康接口样例，数值为合成数据。

snapshot({
  me: { name: 'DemoPlayer' },
  game_info: { phase: 'lobby' },
}, 0);

info('match_info', 'pseudo_match_id', 'demo-match-0001', 1);
ev('match_start', null, 2);
info('game_info', 'phase', 'legend_selection', 3);
info('match_info', 'game_mode', '#PL_TRIO', 4);
info('match_info', 'mode_name', 'Trio', 4);
info('match_info', 'map_id', 'mp_rr_olympus_mu2', 5);
info('match_info', 'map_name', 'Olympus', 5);

info('match_info', 'legendSelect_0', JSON.stringify({
  playerName: 'DemoPlayer',
  legendName: '#character_wraith_NAME',
  selectionOrder: '0',
  lead: true,
  is_local: true,
}), 6, 'team');
info('match_info', 'legendSelect_1', JSON.stringify({
  playerName: 'TeammateA',
  legendName: '#character_lifeline_NAME',
  selectionOrder: '1',
  lead: false,
  is_local: false,
}), 6, 'team');
info('match_info', 'legendSelect_2', JSON.stringify({
  playerName: 'TeammateB',
  legendName: '#character_bloodhound_NAME',
  selectionOrder: '2',
  lead: false,
  is_local: false,
}), 6, 'team');

info('player_stats', 'player_stats_career', JSON.stringify({
  level: 10,
  current_xp: 1000,
  needed_xp: 7100,
  total_xp: 30000,
  battle_royale: {
    assists: 30, damage_dealt: 10000, deaths: 95, games: 20, kills: 100,
    wins: 5, knockdowns: 120, top_5s: 8, teammates_revived: 4,
    win_rate: 25, average_damage: 500, kill_death_ratio: 1.05,
  },
}), 7);
info('player_stats', 'player_stats_br_ranked_latest', JSON.stringify({
  season: 30, assists: 5, damage_dealt: 3000, deaths: 25, games: 10,
  kills: 20, wins: 1, knockdowns: 30, top_5s: 2, teammates_revived: 1,
  highest_damage: 800, highest_kills: 5, win_rate: 10, average_damage: 300,
  kill_death_ratio: 0.8,
}), 7);

info('game_info', 'phase', 'aircraft', 30);
info('game_info', 'phase', 'freefly', 45);
info('game_info', 'phase', 'landed', 60);
info('game_info', 'phase', 'combat', 90);

info('match_info', 'teammate_0', JSON.stringify({ name: 'TeammateA', state: 'alive' }), 61, 'team');
info('match_info', 'teammate_1', JSON.stringify({ name: 'TeammateB', state: 'knocked_out' }), 61, 'team');

info('match_info', 'roster_1', JSON.stringify({
  name: 'DemoPlayer', isTeammate: true, team_id: 3, platform_hw: 7,
  state: 'alive', is_local: '1', platform_id: '76561190000000001', origin_id: '900000001',
}), 62, 'roster');
info('match_info', 'roster_2', JSON.stringify({
  name: 'TeammateA', isTeammate: true, team_id: 3, platform_hw: 7,
  state: 'alive', is_local: '0', platform_id: '76561190000000002', origin_id: '900000002',
}), 62, 'roster');
info('match_info', 'roster_3', JSON.stringify({
  name: 'EnemyOne', isTeammate: false, team_id: 8, platform_hw: 7,
  state: 'death', is_local: '0', platform_id: '76561190000000003', origin_id: '900000003',
}), 63, 'roster');

ev('damage', JSON.stringify({ targetName: 'EnemyOne', damageAmount: '15.000000', armor: 'true', headshot: 'false' }), 100);
ev('damage', JSON.stringify({ targetName: 'EnemyOne', damageAmount: '20.000000', armor: 'true', headshot: 'true' }), 101);
ev('damage', JSON.stringify({ targetName: 'EnemyTwo', damageAmount: '10.000000', armor: 'false', headshot: 'false', grenade: 'true' }), 102);
ev('knockdown', null, 103);
ev('kill', 2, 104);
ev('assist', 1, 105);
info('match_info', 'tabs', JSON.stringify({ kills: 2, assists: 1, teams: 20, players: 57, damage: 45 }), 105);
info('me', 'totalDamageDealt', '45', 105);

ev('kill_feed', JSON.stringify({
  local_player_name: 'DemoPlayer', attackerName: 'DemoPlayer', victimName: 'EnemyOne',
  weaponName: 'r99', action: 'kill', action2: null,
}), 104);
ev('kill_feed', JSON.stringify({
  local_player_name: 'DemoPlayer', attackerName: 'EnemyTwo', victimName: 'TeammateB',
  weaponName: 'alternator', action: 'knockdown', action2: null,
}), 110);

ev('knocked_out', null, 200);
ev('death', null, 210);
ev('healed_from_ko', null, 230);
ev('respawn', null, 240);

info('match_info', 'match_summary', JSON.stringify({ rank: '4', teams: '20', squadKills: '6' }), 300);
info('match_info', 'victory', 'false', 300);
info('player_stats', 'player_stats_br_ranked_latest', JSON.stringify({
  season: 30, assists: 6, damage_dealt: 4200, deaths: 26, games: 11,
  kills: 23, wins: 1, knockdowns: 33, top_5s: 3, teammates_revived: 1,
  highest_damage: 800, highest_kills: 5, win_rate: 9.09, average_damage: 381.8,
  kill_death_ratio: 0.88,
}), 301);
info('player_stats', 'player_stats_career', JSON.stringify({
  level: 10, current_xp: 1100, needed_xp: 7100, total_xp: 30100,
  battle_royale: {
    assists: 31, damage_dealt: 10450, deaths: 96, games: 21, kills: 103,
    wins: 5, knockdowns: 123, top_5s: 9, teammates_revived: 5,
    win_rate: 23.81, average_damage: 497.6, kill_death_ratio: 1.07,
  },
}), 301);

info('me', 'ultimate_cooldown', JSON.stringify({ ultimate_cooldown: '15' }), 310);
info('ring', 'active_ring', JSON.stringify({ x: '-4181.48', y: '1583.48', radius: '32085.9' }), 311);
info('ring', 'next_ring', JSON.stringify({ x: '7106.97', y: '-3570.12', radius: '13000' }), 312);
info('match_info', 'location', JSON.stringify({ x: '93', y: '305', z: '49' }), 313, 'location');
info('me', 'weapons', JSON.stringify({ weapon0: 'R-99', weapon1: 'Wingman' }), 314, 'inventory');

ev('match_end', null, 320);

const output = path.resolve('fixtures/demo-session.raw.jsonl');
await fs.mkdir(path.dirname(output), { recursive: true });
await fs.writeFile(output, records.map((record) => JSON.stringify(record)).join('\n') + '\n', 'utf8');
console.log(`wrote ${records.length} records to ${output}`);
