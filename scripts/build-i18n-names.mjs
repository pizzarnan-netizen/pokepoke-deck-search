#!/usr/bin/env node
// 多言語カード名辞書 data/card-names-i18n.json を生成するスクリプト
//
// 出典: flibustier/pokemon-tcg-pocket-database (GitHub)
//   https://github.com/flibustier/pokemon-tcg-pocket-database
//   dist/cards.{fr,de,es,it,pt,ko,zh}.json
// 日本語・英語名は既存の jp-names.json / Limitless 表記を使うため、ここには含めない。
// zh は中国語（繁体字）。サイト側の言語コードは zh-TW。
//
// 使い方:
//   node scripts/build-i18n-names.mjs
// aggregate.mjs からも呼ばれる（取得失敗時は既存ファイルを残す）。

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_FILE = path.join(ROOT, 'data', 'card-names-i18n.json');
const BASE = 'https://raw.githubusercontent.com/flibustier/pokemon-tcg-pocket-database/main/dist';
// サイト側言語コード → 出典ファイルの言語コード
export const I18N_LANGS = [
  ['fr', 'fr'], ['de', 'de'], ['es', 'es'], ['it', 'it'],
  ['pt', 'pt'], ['ko', 'ko'], ['zh-TW', 'zh'],
];
// 出典のセットコード → サイト側のセットコード
const SET_MAP = { 'PROMO-A': 'P-A', 'PROMO-B': 'P-B', 'PROMO-C': 'P-C' };

export async function buildI18nNames(catalog, fetchJson) {
  const byLang = [];
  for (const [, srcLang] of I18N_LANGS) {
    const cards = await fetchJson(`${BASE}/cards.${srcLang}.json`, { retries: 1 });
    if (!Array.isArray(cards) || cards.length < 1000) {
      throw new Error(`cards.${srcLang}.json の内容が想定と違います`);
    }
    byLang.push(new Map(cards.map((c) => [`${SET_MAP[c.set] ?? c.set}-${c.number}`, c.name])));
  }
  const names = {};
  for (const card of catalog) {
    const key = `${card.set}-${card.number}`;
    const localized = byLang.map((m) => m.get(key) ?? null);
    if (localized.some(Boolean)) names[key] = localized;
  }
  return { langs: I18N_LANGS.map(([lang]) => lang), names };
}

async function main() {
  const catalog = JSON.parse(await readFile(path.join(ROOT, 'data', 'cards.json'), 'utf8'));
  const fetchJson = async (url) => {
    const res = await fetch(url, { headers: { 'User-Agent': 'pokepoke-deck-search-i18n' } });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
    return res.json();
  };
  const data = await buildI18nNames(catalog, fetchJson);
  await writeFile(OUT_FILE, JSON.stringify(data));
  console.log(`data/card-names-i18n.json: ${Object.keys(data.names).length}枚 × ${data.langs.length}言語`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(`エラー: ${err.message}`);
    process.exit(1);
  });
}
