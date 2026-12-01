import fs from 'node:fs/promises';
import path from 'node:path';
import { parseRecord } from '../gep/envelope.ts';
import { MatchTracker } from '../domain/match.ts';
import { buildSessionReport } from '../stats/aggregate.ts';
import { readSessionSource } from '../store/session-files.ts';
import type { RawRecord } from '../gep/types.ts';

const args = process.argv.slice(2);
const summary = args.includes('--summary');
const csvIndex = args.indexOf('--csv');
const csvPath = csvIndex >= 0 ? args[csvIndex + 1] : undefined;
const target = args.find((arg, index) => !arg.startsWith('--') && args[index - 1] !== '--csv');

if (!target) {
  console.error('usage: node src/cli/replay.ts <raw.jsonl | session-directory> [--summary]');
  process.exit(2);
}

const absolute = path.resolve(target);
let source;
try {
  source = await readSessionSource(absolute);
} catch (error) {
  console.error(`无法读取会话路径: ${absolute}`);
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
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

function csvEscape(value: unknown): string {
  const text = value === undefined || value === null ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

if (csvPath) {
  const header = [
    'matchId', 'startedAt', 'endedAt', 'mode', 'map', 'rank', 'teams', 'victory',
    'kills', 'knockdowns', 'assists', 'damageEvent', 'damageReported', 'squadKills',
    'rosterCount', 'killFeedCount', 'legend', 'weapon0', 'weapon1',
  ];
  const rows = report.matches.map((match) => [
    match.matchId,
    match.startedAt,
    match.endedAt,
    match.modeName ?? match.modeCode,
    match.mapName ?? match.mapId,
    match.summary?.rank,
    match.summary?.teams,
    match.victory,
    match.counters.kills,
    match.counters.knockdowns,
    match.counters.assists,
    match.counters.damageDealt,
    match.reportedDamageDealt,
    match.summary?.squadKills,
    match.rosterCount,
    match.killFeedCount,
    match.localLegend,
    match.weapons?.weapon0,
    match.weapons?.weapon1,
  ]);
  const csv = [header, ...rows].map((row) => row.map(csvEscape).join(',')).join('\n') + '\n';
  const outputPath = path.resolve(csvPath);
  await fs.writeFile(outputPath, csv, 'utf8');
  console.error(`CSV 已写入: ${outputPath}`);
}

if (!summary) {
  console.log(JSON.stringify({
    source: absolute,
    files: source.files.map((file) => path.basename(file)),
    lines,
    failedLines: failed,
    ...report,
  }, null, 2));
  process.exit(0);
}

function formatNumber(value: number | undefined, digits = 2): string {
  if (value === undefined) return '-';
  return Number.isInteger(value) ? String(value) : value.toFixed(digits);
}

function formatDelta(delta: { fields: Record<string, number> } | undefined): string {
  if (!delta) return '无可对比样本';
  const parts = Object.entries(delta.fields)
    .filter(([, value]) => value !== 0)
    .map(([key, value]) => `${key} +${formatNumber(value)}`);
  return parts.length > 0 ? parts.join(', ') : '无变化';
}

console.log(`源: ${absolute}`);
console.log(`文件: ${source.files.map((file) => path.basename(file)).join(', ') || '-'}`);
console.log(`记录: ${lines}，解析失败: ${failed}`);
console.log('');

if (report.matches.length === 0) {
  console.log('未识别到对局。检查是否包含 match_start/match_end，或原始字段是否为空。');
} else {
  report.matches.forEach((match, index) => {
    const rank = match.summary?.rank !== undefined ? `${match.summary.rank}/${match.summary.teams ?? '?'}` : '-';
    const result = match.victory === true ? '获胜' : match.victory === false ? '未获胜' : '-';
    console.log(`对局 ${index + 1}: ${match.matchId}`);
    console.log(`  模式: ${match.modeName ?? match.modeCode ?? '-'} | 地图: ${match.mapName ?? match.mapId ?? '-'} | 排名: ${rank} | 结果: ${result}`);
    console.log(`  击杀: ${match.counters.kills} | 击倒: ${match.counters.knockdowns} | 助攻: ${match.counters.assists} | 伤害(事件): ${formatNumber(match.counters.damageDealt)} | 伤害(官方): ${formatNumber(match.reportedDamageDealt)}`);
    console.log(`  队伍击杀: ${match.summary?.squadKills ?? '-'} | 名单: ${match.rosterCount} | 击杀信息流: ${match.killFeedCount} | 队友: ${match.teamMembers.length}`);
    if (match.weapons?.weapon0 || match.weapons?.weapon1) {
      console.log(`  最终武器: ${match.weapons.weapon0 ?? '-'} / ${match.weapons.weapon1 ?? '-'}`);
    }
    console.log(`  排名增量: ${formatDelta(match.rankedDelta)}`);
    if (match.warnings.length > 0) {
      console.log(`  警告: ${match.warnings.join('; ')}`);
    }
    console.log('');
  });
}

const career = report.stats.career?.battleRoyale;
if (career) {
  console.log(`生涯: KD ${formatNumber(career.killDeathRatio)} | 场均伤害 ${formatNumber(career.averageDamage)} | 胜率 ${formatNumber(career.winRate)}% | 击杀 ${career.kills ?? '-'} | 胜场 ${career.wins ?? '-'}`);
}
const season = report.stats.rankedLatest;
if (season) {
  console.log(`赛季 ${season.season ?? '?'}: KD ${formatNumber(season.killDeathRatio)} | 场均伤害 ${formatNumber(season.averageDamage)} | 击杀 ${season.kills ?? '-'} | 胜场 ${season.wins ?? '-'}`);
}
if (report.warnings.length > 0) {
  console.log(`会话警告: ${report.warnings.join('; ')}`);
}
