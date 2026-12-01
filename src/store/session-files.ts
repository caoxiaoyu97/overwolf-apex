import fs from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';

export interface SessionSource {
  files: string[];
  lines: string[];
}

function splitLines(text: string): string[] {
  return text.split(/\r?\n/).filter((line) => line.trim() !== '');
}

function isSessionFile(name: string): boolean {
  return name === 'raw.jsonl' || /^chunk-\d+\.jsonl(\.gz)?$/.test(name);
}

async function readText(file: string): Promise<string> {
  const buffer = await fs.readFile(file);
  if (file.endsWith('.gz')) {
    return gunzipSync(buffer).toString('utf8');
  }
  return buffer.toString('utf8');
}

function compareFiles(left: string, right: string): number {
  const a = path.basename(left);
  const b = path.basename(right);
  if (a === b) return 0;
  if (a === 'raw.jsonl') return -1;
  if (b === 'raw.jsonl') return 1;
  return a.localeCompare(b);
}

/**
 * 接受单个 JSONL 文件，或一个包含 raw.jsonl / chunk-*.jsonl 的会话目录。
 */
export async function readSessionSource(target: string): Promise<SessionSource> {
  const absolute = path.resolve(target);
  const stat = await fs.stat(absolute);
  if (stat.isFile()) {
    return { files: [absolute], lines: splitLines(await readText(absolute)) };
  }

  const entries = await fs.readdir(absolute, { withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile() && isSessionFile(entry.name))
    .map((entry) => path.join(absolute, entry.name))
    .sort(compareFiles);

  const lines: string[] = [];
  for (const file of files) {
    lines.push(...splitLines(await readText(file)));
  }
  return { files, lines };
}
