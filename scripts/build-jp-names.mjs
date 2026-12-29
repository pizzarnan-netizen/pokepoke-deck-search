#!/usr/bin/env node
// 日本語名辞書 data/jp-names.json を更新するスクリプト
//
// 本体アプリの getMeta 出力（reference JSON）や生成済み data/env-*.json のような
// 「nameEn / nameJp / kind を持つカードオブジェクトを含むJSON」から
// 英語名→日本語名を抽出して、既存の辞書にマージします。
// 既存の訳は上書きしません（手で直した訳を守るため）。
//
// 使い方:
//   node scripts/build-jp-names.mjs path/to/reference.json
//   node scripts/build-jp-names.mjs data/env-c1.json data/env-b4b.json
//
// 新弾のカード名は、まず data/jp-names.json に直接追記しても構いません。
// その場合は aggregate.mjs を再実行すると表示に反映されます。

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const JP_NAMES_FILE = path.join(ROOT, 'data', 'jp-names.json');

function collect(obj, out) {
  if (Array.isArray(obj)) {
    for (const v of obj) collect(v, out);
  } else if (obj && typeof obj === 'object') {
    if (typeof obj.nameEn === 'string' && typeof obj.nameJp === 'string' && 'kind' in obj) {
      // 日本語名が英語名と同じもの（未訳フォールバック）は取り込まない
      if (obj.nameJp !== obj.nameEn && !(obj.nameEn in out)) out[obj.nameEn] = obj.nameJp;
    }
    for (const v of Object.values(obj)) collect(v, out);
  }
}

async function main() {
  const files = process.argv.slice(2);
  if (!files.length) {
    console.error('使い方: node scripts/build-jp-names.mjs <reference.json> [...]');
    process.exit(1);
  }
  const existing = JSON.parse(await readFile(JP_NAMES_FILE, 'utf8').catch(() => '{}'));
  const found = {};
  for (const file of files) {
    const json = JSON.parse(await readFile(file, 'utf8'));
    const before = Object.keys(found).length;
    collect(json, found);
    console.log(`${file}: ${Object.keys(found).length - before}件の訳を抽出`);
  }
  let added = 0;
  for (const [en, jp] of Object.entries(found)) {
    if (!(en in existing)) {
      existing[en] = jp;
      added++;
    }
  }
  const sorted = Object.fromEntries(Object.entries(existing).sort(([a], [b]) => a.localeCompare(b)));
  await writeFile(JP_NAMES_FILE, JSON.stringify(sorted, null, 2) + '\n');
  console.log(`data/jp-names.json: ${added}件追加、合計${Object.keys(sorted).length}件`);
}

main().catch((err) => {
  console.error(`エラー: ${err.message}`);
  process.exit(1);
});
