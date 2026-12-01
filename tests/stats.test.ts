import test from 'node:test';
import assert from 'node:assert/strict';
import { computeStatDelta, extractCareer, extractLegends, extractSeason, extractWeapons } from '../src/stats/aggregate.ts';

const career = JSON.stringify({
  level: 7,
  current_xp: 4658,
  needed_xp: 7100,
  total_xp: 28008,
  battle_royale: {
    assists: 5,
    damage_dealt: 3090,
    deaths: 15,
    games: 21,
    kills: 10,
    wins: 1,
    win_rate: 4.76,
    average_damage: 147.14,
    kill_death_ratio: 0.67,
  },
});

test('提取生涯统计', () => {
  const stats = extractCareer(career);
  assert.equal(stats?.level, 7);
  assert.equal(stats?.battleRoyale?.kills, 10);
  assert.equal(stats?.battleRoyale?.killDeathRatio, 0.67);
});

test('同一赛季累计值做差', () => {
  const before = JSON.stringify({ season: 30, kills: 10, damage_dealt: 1000, games: 5, wins: 1 });
  const after = JSON.stringify({ season: 30, kills: 13, damage_dealt: 1800, games: 7, wins: 2 });
  const delta = computeStatDelta(before, after);
  assert.equal(delta?.fields.kills, 3);
  assert.equal(delta?.fields.damage_dealt, 800);
  assert.equal(delta?.fields.games, 2);
});

test('跨赛季拒绝做差', () => {
  const before = JSON.stringify({ season: 29, kills: 10 });
  const after = JSON.stringify({ season: 30, kills: 13 });
  const delta = computeStatDelta(before, after);
  assert.equal(delta?.warnings.length, 1);
  assert.deepEqual(delta?.fields, {});
});

test('提取英雄与武器统计', () => {
  const legends = extractLegends(JSON.stringify([{ legend: 'ash', br: { kills: 4, damage_dealt: 1304 } }]));
  assert.equal(legends[0].legend, 'ash');
  assert.equal(legends[0].br?.kills, 4);

  const weapons = extractWeapons(JSON.stringify([{ weapon: 'alternator', kills: 60, level: 15 }]));
  assert.equal(weapons[0].weapon, 'alternator');
  assert.equal(weapons[0].level, 15);
});

test('赛季最新统计缺少字段时保持 undefined', () => {
  const stats = extractSeason(JSON.stringify({ season: 30, kills: 0, games: 2 }));
  assert.equal(stats?.season, 30);
  assert.equal(stats?.kills, 0);
  assert.equal(stats?.highestDamage, undefined);
});
