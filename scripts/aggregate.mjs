#!/usr/bin/env node
// ポケポケデッキ検索（GitHub Pages版）集計スクリプト
//
// Limitless TCG の大会データを取得して、環境ごとのデッキ統計を
// data/env-{key}.json に出力します。依存パッケージなし（Node 18+ の fetch を使用）。
//
// 使い方:
//   node scripts/aggregate.mjs                     現在環境＋直近7日＋未生成の過去環境（最大2つ）
//   node scripts/aggregate.mjs --env current       現在環境だけ再計算
//   node scripts/aggregate.mjs --env last7         直近7日だけ再計算
//   node scripts/aggregate.mjs --env c1            指定した環境を計算（生成済みの過去環境はスキップ）
//   node scripts/aggregate.mjs --env c1 --force    生成済みでも再計算
//   node scripts/aggregate.mjs --env all-missing-past --max-past 0
//                                                  未生成の過去環境を全部生成（0 = 上限なし）
//   node scripts/aggregate.mjs --env current --verbose
//                                                  大会ごとの採用/除外理由を表示
//   node scripts/aggregate.mjs --env current --cache-dir .cache
//                                                  standings/pairings をローカルキャッシュ（開発用）
//
// 出力:
//   data/index.json          環境一覧と生成状況
//   data/env-{key}.json      環境ごとのスナップショット（デッキ統計）
//   data/builds-{key}.json   環境ごとの入賞構築リスト（デッキ別。詳細画面で遅延読み込み）
//   data/latest-prizes.json  直近（昨日・今日 JST）の大会ベスト4と構築
//   data/cards.json          全カード検索用カタログ
//   data/cards-fallback.json カードDB取得失敗時のフォールバック（取得成功時に更新）

import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildI18nNames } from './build-i18n-names.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'data');

const LIMITLESS_API = 'https://play.limitlesstcg.com/api';
const CARDS_DB_URL =
  'https://raw.githubusercontent.com/PocketDecks/pokemon-tcg-pocket-cards/refs/heads/main/data/v5/cards.core.min.json';

// 大会フィルタ（本体アプリ仕様）
const MIN_PLAYERS = 24; // 参加者数下限
const MIN_DECKLIST_RATIO = 0.95; // デッキリスト公開率下限
const MIN_DECK_COUNT = 10; // デッキ表示下限（使用人数）
const PRIZE_PLACING = 8; // 入賞 = 8位以内
const CORE_ADOPT_RATIO = 0.3; // face 3枚目（核カード）の採用率下限
const CUT_ADOPT_RATIO = 0.9; // cut（抜く候補）の採用率上限（以下）
const MAX_PRIZE_BUILDS = 50; // 入賞構築リストのデッキごとの上限（代表構築を含む）

const CONCURRENCY = 6; // API同時実行数（レート制限 50回/5分・エンドポイント別）

// ---------------------------------------------------------------------------
// 引数
// ---------------------------------------------------------------------------
function parseArgs(argv) {
  const args = { env: null, force: false, maxPast: 2, cacheDir: null, verbose: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--env') args.env = argv[++i];
    else if (a === '--force') args.force = true;
    else if (a === '--max-past') args.maxPast = Number(argv[++i]);
    else if (a === '--cache-dir') args.cacheDir = argv[++i];
    else if (a === '--verbose') args.verbose = true;
    else if (a === '--help' || a === '-h') {
      console.log('使い方: node scripts/aggregate.mjs [--env current|last7|<key>|all|all-missing-past] [--force] [--max-past N] [--cache-dir DIR] [--verbose]');
      process.exit(0);
    } else {
      console.error(`不明な引数: ${a}`);
      process.exit(1);
    }
  }
  return args;
}

// ---------------------------------------------------------------------------
// 小道具
// ---------------------------------------------------------------------------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round1 = (x) => Math.round(x * 10) / 10;

// 日本時間の今日（YYYY-MM-DD）
function todayJst() {
  return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}
function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

async function readJson(file, fallback = null) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch {
    return fallback;
  }
}
async function writeJson(file, obj, pretty = false) {
  await mkdir(path.dirname(file), { recursive: true });
  const text = pretty ? JSON.stringify(obj, null, 2) + '\n' : JSON.stringify(obj);
  await writeFile(file, text);
}

// ---------------------------------------------------------------------------
// HTTP（429 / 5xx / ネットワークエラーは待って再試行）
// ---------------------------------------------------------------------------
async function fetchJson(url, { retries = 8 } = {}) {
  let lastError = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'pokepoke-deck-search-aggregate (GitHub Pages)' },
      });
      if (res.status === 429) {
        const retryAfter = Number(res.headers.get('retry-after'));
        const waitMs = Number.isFinite(retryAfter) && retryAfter > 0
          ? retryAfter * 1000
          : Math.min(60_000, 10_000 * 2 ** attempt);
        console.log(`  429 レート制限。${Math.round(waitMs / 1000)}秒待って再試行します: ${url}`);
        await sleep(waitMs);
        continue;
      }
      if (res.status >= 500) {
        lastError = new Error(`HTTP ${res.status} ${url}`);
        await sleep(Math.min(30_000, 2_000 * 2 ** attempt));
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
      return await res.json();
    } catch (err) {
      lastError = err;
      if (attempt === retries) break;
      await sleep(Math.min(30_000, 2_000 * 2 ** attempt));
    }
  }
  throw lastError ?? new Error(`取得失敗: ${url}`);
}

// 同時実行数を制限して map する
async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

// ---------------------------------------------------------------------------
// カードDB
// ---------------------------------------------------------------------------
// 表示用セットコード: pa -> P-A, b3a -> B3a, sp1 -> SP1 など
function displaySet(setCode) {
  const s = String(setCode ?? '').toLowerCase();
  if (s === 'pa') return 'P-A';
  if (s === 'pb') return 'P-B';
  if (s === 'pc') return 'P-C';
  if (s === 'sp1') return 'SP1';
  return s.charAt(0).toUpperCase() + s.slice(1);
}
// 照合用キー: セット表記のゆれ（P-A / pa / PA）を吸収する
function setKey(set) {
  return String(set ?? '').toLowerCase().replace(/-/g, '');
}
function imageUrls(set, number) {
  const n = String(number).padStart(3, '0');
  return {
    imageJp: `https://game.pokemontcgpocket.app/ja/tcgp/${set}/${n}/low.webp`,
    imageEn: `https://limitlesstcg.nyc3.digitaloceanspaces.com/pocket/${set}/${set}_${n}_EN.webp`,
  };
}

const CARD_DB_FIELDS = ['id', 'name', 'set_code', 'type', 'subtype', 'stage', 'ex', 'mega', 'deckBuilderNr'];

async function loadCardDb() {
  let cards = null;
  try {
    const fetched = await fetchJson(CARDS_DB_URL, { retries: 2 });
    if (Array.isArray(fetched) && fetched.length >= 1000 && fetched[0]?.name && fetched[0]?.set_code) {
      cards = fetched.map((c) => Object.fromEntries(CARD_DB_FIELDS.filter((k) => k in c).map((k) => [k, c[k]])));
      // フォールバックを最新化しておく（次回取得失敗時に使う）
      const fallbackFile = path.join(DATA_DIR, 'cards-fallback.json');
      const prev = await readFile(fallbackFile, 'utf8').catch(() => null);
      const next = JSON.stringify(cards);
      if (prev !== next) {
        await writeFile(fallbackFile, next);
        console.log(`カードDB: 外部URLから取得（${cards.length}枚）。data/cards-fallback.json を更新しました`);
      } else {
        console.log(`カードDB: 外部URLから取得（${cards.length}枚）`);
      }
    } else {
      console.log('カードDB: 外部URLの内容が想定と違うためフォールバックを使います');
    }
  } catch (err) {
    console.log(`カードDB: 外部URLの取得に失敗（${err.message}）。フォールバックを使います`);
  }
  if (!cards) {
    cards = await readJson(path.join(DATA_DIR, 'cards-fallback.json'));
    if (!cards) throw new Error('カードDBが取得できず、data/cards-fallback.json もありません');
    console.log(`カードDB: data/cards-fallback.json を使用（${cards.length}枚）`);
  }

  const byPrinting = new Map(); // "b1a-26" -> card
  const byName = new Map(); // name -> [card, ...]
  for (const c of cards) {
    const number = Number(String(c.id).split('-').pop());
    byPrinting.set(`${setKey(c.set_code)}-${number}`, c);
    if (!byName.has(c.name)) byName.set(c.name, []);
    byName.get(c.name).push(c);
  }
  return { cards, byPrinting, byName };
}

// 進化前マップ（カード名 -> 進化前のカード名の集合）
// カードDBには進化情報がないため、同一セット内で番号が連続し
// ステージが1つ上がる並び（例: コイル->レアコイル->ジバコイル）から推定し、
// 分岐進化など推定できないものは手作業の例外表で補う。
const MANUAL_PRE_EVOLUTIONS = {
  // イーブイの進化先（タイプが変わるため自動推定できない）
  Vaporeon: 'Eevee', Jolteon: 'Eevee', Flareon: 'Eevee', Espeon: 'Eevee',
  Umbreon: 'Eevee', Leafeon: 'Eevee', Glaceon: 'Eevee', Sylveon: 'Eevee',
  // バルキー分岐
  Hitmonlee: 'Tyrogue', Hitmonchan: 'Tyrogue', Hitmontop: 'Tyrogue',
  // ケムッソ分岐
  Silcoon: 'Wurmple', Cascoon: 'Wurmple', Beautifly: 'Silcoon', Dustox: 'Cascoon',
  // キルリア分岐 / ユキワラシ分岐 / パールル分岐
  Gallade: 'Kirlia', Froslass: 'Snorunt', Huntail: 'Clamperl', Gorebyss: 'Clamperl',
  // タイプが変わる進化
  Steelix: 'Onix', Scizor: 'Scyther',
  // カジッチュ分岐 / カルボウ分岐 / クマシュン系
  Flapple: 'Applin', Appletun: 'Applin', Dipplin: 'Applin', Hydrapple: 'Dipplin',
  Armarouge: 'Charcadet', Ceruledge: 'Charcadet',
  Wormadam: 'Burmy', Mothim: 'Burmy',
  // 進化関係ではないが、ディアンシーとセットで入るため核カード候補から外す
  'Diancie ex': 'Carbink', 'Mega Diancie ex': 'Carbink',
  'Urshifu Single Strike': 'Kubfu', 'Urshifu Rapid Strike': 'Kubfu',
};
const STAGE_RANK = { Basic: 0, 'Stage 1': 1, 'Stage 2': 2 };

function buildPreEvolutionMap(cards) {
  const pre = new Map(); // name -> Set(preName)
  const add = (name, preName) => {
    if (!pre.has(name)) pre.set(name, new Set());
    pre.get(name).add(preName);
  };
  const bySet = new Map();
  for (const c of cards) {
    if (c.type !== 'Pokémon') continue;
    if (!bySet.has(c.set_code)) bySet.set(c.set_code, []);
    bySet.get(c.set_code).push(c);
  }
  for (const list of bySet.values()) {
    const sorted = [...list].sort(
      (a, b) => Number(String(a.id).split('-').pop()) - Number(String(b.id).split('-').pop()),
    );
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const cur = sorted[i];
      const prevNum = Number(String(prev.id).split('-').pop());
      const curNum = Number(String(cur.id).split('-').pop());
      if (curNum !== prevNum + 1) continue;
      if (STAGE_RANK[cur.stage] === STAGE_RANK[prev.stage] + 1 && cur.subtype === prev.subtype) {
        add(cur.name, prev.name);
      }
    }
  }
  for (const [name, preName] of Object.entries(MANUAL_PRE_EVOLUTIONS)) add(name, preName);
  return pre;
}

// 「Mega Charizard Y ex」->「Charizard」、「Team Rocket's Zapdos ex」->「Zapdos」
function baseName(name) {
  return name
    .replace(/^Mega\s+/, '')
    .replace(/\s+ex$/, '')
    .replace(/\s+[XY]$/, '')
    .replace(/^[^']+'s\s+/, '')
    .trim();
}
// name が target の進化前（または同種の別形態）かどうか
function isPreEvolutionOrSameSpecies(name, target, preMap) {
  if (baseName(name) === baseName(target)) return true;
  const seen = new Set();
  const queue = [baseName(target), target];
  while (queue.length) {
    const cur = queue.pop();
    if (seen.has(cur)) continue;
    seen.add(cur);
    for (const p of preMap.get(cur) ?? []) {
      if (p === name || baseName(p) === baseName(name)) return true;
      queue.push(p);
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// 日本語名・例外設定
// ---------------------------------------------------------------------------
async function loadJpData() {
  const jpNames = (await readJson(path.join(DATA_DIR, 'jp-names.json'), {})) ?? {};
  const overrides = (await readJson(path.join(DATA_DIR, 'jp-overrides.json'), {})) ?? {};
  return {
    jpNames,
    deckOverrides: overrides.decks ?? {},
    cardOverrides: overrides.cards ?? {},
  };
}

// カード表示オブジェクトを作る。printing は {set, number}（表示に使う印刷）。
function makeCardObject(ctx, { nameEn, kind, count, adoptPct, avg, printing }) {
  const dbCard =
    (printing && ctx.cardDb.byPrinting.get(`${setKey(printing.set)}-${printing.number}`)) ||
    ctx.cardDb.byName.get(nameEn)?.[0] ||
    null;
  const set = dbCard ? displaySet(dbCard.set_code) : displaySet(printing?.set ?? '');
  const number = dbCard ? Number(String(dbCard.id).split('-').pop()) : (printing?.number ?? 0);
  const { imageJp, imageEn } = imageUrls(set, number);
  return {
    nameEn,
    nameJp: ctx.jp.cardOverrides[nameEn] ?? ctx.jp.jpNames[nameEn] ?? nameEn,
    kind: kind ?? (dbCard?.type === 'Trainer' ? 'trainer' : 'pokemon'),
    count,
    adoptPct,
    avg,
    set,
    number,
    imageKey: `card/${set}-${number}`,
    imageUrl: imageJp,
    imageJp,
    imageEn,
    qrNr: dbCard?.deckBuilderNr ?? null,
  };
}

// ---------------------------------------------------------------------------
// Limitless API
// ---------------------------------------------------------------------------
async function fetchTournaments() {
  // limit=5000 で全期間分が返る（2026-12時点で約4,600件）。
  // 将来5,000件を超えると古い大会から切り捨てられるが、過去環境は
  // 生成済みJSONを再利用するため影響は小さい。
  const list = await fetchJson(`${LIMITLESS_API}/tournaments?game=POCKET&limit=5000`);
  if (!Array.isArray(list)) throw new Error('大会一覧の形式が想定と違います');
  return list;
}

// 大会ページURL。APIの大会オブジェクトには id だけが入っており、
// https://play.limitlesstcg.com/tournament/{id} が大会詳細へリダイレクトされる
// （実在の大会IDで確認済み）。id が無い場合は null（フロントはリンクなし表示）。
function tournamentUrl(tournament) {
  return tournament?.id
    ? `https://play.limitlesstcg.com/tournament/${encodeURIComponent(tournament.id)}`
    : null;
}

async function fetchTournamentDetail(ctx, tournament, kind) {
  // kind: 'standings' | 'pairings'
  if (ctx.cacheDir) {
    const cacheFile = path.join(ctx.cacheDir, `${kind}-${tournament.id}.json`);
    const cached = await readJson(cacheFile);
    if (cached) return cached;
    const data = await fetchJson(`${LIMITLESS_API}/tournaments/${tournament.id}/${kind}`);
    await mkdir(ctx.cacheDir, { recursive: true });
    await writeFile(cacheFile, JSON.stringify(data));
    return data;
  }
  return fetchJson(`${LIMITLESS_API}/tournaments/${tournament.id}/${kind}`);
}

// デッキ分類キー: deck.name の単語をソートしたもの
// （"Miraidon ex Magnezone" と "Magnezone Miraidon ex" を同一視する）
function deckKey(rawName) {
  return rawName.trim().split(/\s+/).sort().join(' ');
}

// デッキリストのカード一覧。merge=true のときは同名カードを名前単位で合算する
// （印刷違いを1枚+1枚と分けて載せるリストがあるため。代表構築の表示だけは
//  本体アプリに合わせて分けられたまま出す）
function decklistCards(entry, merge = true) {
  const dl = entry.decklist;
  if (!dl) return [];
  const cards = [];
  const byName = new Map();
  for (const kind of ['pokemon', 'trainer']) {
    for (const c of dl[kind] ?? []) {
      const existing = merge ? byName.get(c.name) : null;
      if (existing) {
        existing.count += c.count;
      } else {
        const card = { name: c.name, count: c.count, set: c.set, number: c.number, kind };
        byName.set(c.name, card);
        cards.push(card);
      }
    }
  }
  return cards;
}

// ---------------------------------------------------------------------------
// 環境1つ分の集計
// ---------------------------------------------------------------------------
const TYPE_JP = {
  Grass: '草', Fire: '炎', Water: '水', Lightning: '雷', Psychic: '超',
  Fighting: '闘', Darkness: '悪', Metal: '鋼',
  // Colorless / Dragon には対応するエネルギーがないため含めない
};

async function aggregateEnvironment(ctx, env, allTournaments) {
  const today = todayJst();
  const startDate = env.dynamic === 'last7' ? addDays(today, -7) : env.startDate;
  const endDate = env.endDate ?? today;
  console.log(`\n=== ${env.label}（${env.key}） ${startDate} 〜 ${endDate} ===`);

  // 期間・フォーマット・規模で候補を絞る（日付は大会開始日時のUTC日付で判定）
  const candidates = allTournaments.filter((t) => {
    const date = String(t.date).slice(0, 10);
    return date >= startDate && date <= endDate && t.format !== 'CUSTOM' && t.players >= MIN_PLAYERS;
  });
  console.log(`候補大会: ${candidates.length}件`);

  // standings を取得してデッキリスト公開率で絞る
  const withStandings = await mapLimit(candidates, CONCURRENCY, async (t) => {
    const standings = await fetchTournamentDetail(ctx, t, 'standings');
    return { tournament: t, standings: Array.isArray(standings) ? standings : [] };
  });

  const included = [];
  for (const { tournament, standings } of withStandings) {
    const withList = standings.filter((s) => decklistCards(s).length > 0).length;
    const ratio = standings.length ? withList / standings.length : 0;
    if (ratio >= MIN_DECKLIST_RATIO && standings.length > 0) {
      included.push({ tournament, standings });
      if (ctx.verbose) {
        console.log(`  採用 ${tournament.date.slice(0, 10)} ${tournament.players}人 公開率${Math.round(ratio * 100)}% ${tournament.name}`);
      }
    } else if (ctx.verbose) {
      console.log(`  除外 ${tournament.date.slice(0, 10)} ${tournament.players}人 公開率${Math.round(ratio * 100)}%（${withList}/${standings.length}） ${tournament.name}`);
    }
  }
  const players = included.reduce((sum, x) => sum + x.tournament.players, 0);
  console.log(`採用大会: ${included.length}件 / 参加者合計 ${players}人`);

  // pairings を取得（相性表用）
  await mapLimit(included, CONCURRENCY, async (x) => {
    const pairings = await fetchTournamentDetail(ctx, x.tournament, 'pairings');
    x.pairings = Array.isArray(pairings) ? pairings : [];
  });

  // 参加者エントリーをデッキごとにまとめる
  const groups = new Map(); // key -> group
  const playerDeckByTournament = new Map(); // tournamentId -> Map(player -> key)
  for (const { tournament, standings } of included) {
    const playerDeck = new Map();
    playerDeckByTournament.set(tournament.id, playerDeck);
    for (const s of standings) {
      const rawName = s.deck?.name?.trim();
      if (!rawName) continue;
      const key = deckKey(rawName);
      playerDeck.set(s.player, key);
      if (!groups.has(key)) {
        groups.set(key, {
          key, entries: [], rawNames: new Map(),
          mw: 0, ml: 0, md: 0, matchups: new Map(),
        });
      }
      const g = groups.get(key);
      g.rawNames.set(rawName, (g.rawNames.get(rawName) ?? 0) + 1);
      g.entries.push({
        tournament, placing: s.placing, player: s.name ?? s.player,
        record: s.record ?? { wins: 0, losses: 0, ties: 0 },
        cards: decklistCards(s),
        rawCards: decklistCards(s, false),
      });
    }
  }

  // 対戦結果を集計（ミラー戦は mw/ml/md に含めるが matchups には出さない）
  for (const { tournament, pairings } of included) {
    const playerDeck = playerDeckByTournament.get(tournament.id);
    for (const p of pairings) {
      if (!p.player2 || p.winner === -1 || p.winner === null || p.winner === undefined) continue;
      const key1 = playerDeck.get(p.player1);
      const key2 = playerDeck.get(p.player2);
      if (!key1 || !key2) continue;
      const g1 = groups.get(key1);
      const g2 = groups.get(key2);
      const matchup = (g, opponent) => {
        if (!g.matchups.has(opponent)) g.matchups.set(opponent, { opponent, w: 0, l: 0, d: 0 });
        return g.matchups.get(opponent);
      };
      if (p.winner === 0) {
        g1.md++; g2.md++;
        if (key1 !== key2) { matchup(g1, key2).d++; matchup(g2, key1).d++; }
      } else if (p.winner === p.player1) {
        g1.mw++; g2.ml++;
        if (key1 !== key2) { matchup(g1, key2).w++; matchup(g2, key1).l++; }
      } else if (p.winner === p.player2) {
        g2.mw++; g1.ml++;
        if (key1 !== key2) { matchup(g2, key1).w++; matchup(g1, key2).l++; }
      }
    }
  }

  // デッキごとの統計（入賞構築リストは別ファイル用に分ける）
  const decks = [];
  const prizeBuildsByDeck = {};
  for (const g of groups.values()) {
    const result = buildDeckStats(ctx, g, players);
    if (!result) continue;
    const { prizeBuilds, ...deck } = result;
    decks.push(deck);
    if (prizeBuilds?.length) prizeBuildsByDeck[deck.key] = prizeBuilds;
  }
  decks.sort((a, b) => b.count - a.count || b.winPct - a.winPct || a.key.localeCompare(b.key));
  console.log(`表示デッキ: ${decks.length}件（使用${MIN_DECK_COUNT}人以上＋入賞構築あり）`);
  if (decks.length) {
    console.log(`上位: ${decks.slice(0, 5).map((d) => `${d.nameJp} ${d.count}人`).join(' / ')}`);
  }

  return {
    key: env.key,
    periodKey: `gh-${env.key}`,
    code: env.code,
    label: env.label,
    startDate,
    endDate,
    fetchedAt: new Date().toISOString(),
    tournaments: included.length,
    players,
    decks,
    // main 側で data/builds-{key}.json へ分けて書き出す（env JSON には含めない）
    prizeBuildsByDeck,
  };
}

// デッキ名（例: "Mega Charizard Y ex Entei ex"）を構成ポケモン名に分割する。
// そのデッキで採用率の高いポケモン名を長い順に当てはめる。
function segmentDeckName(rawName, candidateNames) {
  const names = [...candidateNames].sort((a, b) => b.length - a.length);
  const parts = [];
  let rest = rawName.trim();
  while (rest) {
    const hit = names.find((n) => rest === n || rest.startsWith(`${n} `));
    if (!hit) return null;
    parts.push(hit);
    rest = rest.slice(hit.length).trim();
  }
  return parts;
}

function buildDeckStats(ctx, g, totalPlayers) {
  const count = g.entries.length;
  if (count < MIN_DECK_COUNT) return null;

  // カード採用統計（カード名単位。印刷違いは同一カードとして数える）
  const stats = new Map();
  for (const e of g.entries) {
    for (const c of e.cards) {
      if (!stats.has(c.name)) {
        stats.set(c.name, {
          nameEn: c.name, kind: c.kind, adopters: 0, totalCount: 0,
          countDist: new Map(), printingDist: new Map(),
        });
      }
      const s = stats.get(c.name);
      s.adopters++;
      s.totalCount += c.count;
      s.countDist.set(c.count, (s.countDist.get(c.count) ?? 0) + 1);
      const pk = `${c.set}-${c.number}`;
      if (!s.printingDist.has(pk)) s.printingDist.set(pk, { set: c.set, number: c.number, n: 0 });
      s.printingDist.get(pk).n++;
    }
  }
  for (const s of stats.values()) {
    s.adoptRatio = s.adopters / count;
    s.adoptPct = Math.round(s.adoptRatio * 100);
    s.avg = round1(s.totalCount / s.adopters);
    // 表示枚数は平均枚数の四捨五入
    s.modeCount = Math.max(1, Math.round(s.totalCount / s.adopters));
    // 最頻の印刷（同数なら古い印刷＝deckBuilderNr が小さい方）
    s.printing = [...s.printingDist.values()].sort((a, b) => {
      if (b.n !== a.n) return b.n - a.n;
      const qa = ctx.cardDb.byPrinting.get(`${setKey(a.set)}-${a.number}`)?.deckBuilderNr ?? 0;
      const qb = ctx.cardDb.byPrinting.get(`${setKey(b.set)}-${b.number}`)?.deckBuilderNr ?? 0;
      return qa - qb;
    })[0];
    const dbCard = ctx.cardDb.byPrinting.get(`${setKey(s.printing.set)}-${s.printing.number}`)
      ?? ctx.cardDb.byName.get(s.nameEn)?.[0];
    s.dbCard = dbCard ?? null;
  }
  const cardObj = (nameEn, overrides = {}) => {
    const s = stats.get(nameEn);
    return makeCardObject(ctx, {
      nameEn,
      kind: s?.kind,
      count: overrides.count ?? s?.modeCount ?? 1,
      adoptPct: s?.adoptPct ?? 0,
      avg: s?.avg ?? 0,
      printing: overrides.printing ?? s?.printing ?? null,
    });
  };

  // 代表構築: 同じ構築（カード名＋枚数の組）ごとにまとめ、
  // 入賞（8位以内）×大会規模×勝率のスコアが最も高い構築を選ぶ。
  //   score = (0.5 + 構築の勝率) × Σ入賞時 sqrt(参加者数) × (9 - 順位)
  const builds = new Map();
  for (const e of g.entries) {
    if (!e.cards.length) continue;
    const buildKey = e.cards.map((c) => `${c.name}:${c.count}`).sort().join('|');
    if (!builds.has(buildKey)) builds.set(buildKey, []);
    builds.get(buildKey).push(e);
  }
  const candidates = [];
  for (const instances of builds.values()) {
    const prizeInstances = instances.filter((e) => e.placing >= 1 && e.placing <= PRIZE_PLACING);
    if (!prizeInstances.length) continue;
    const wins = instances.reduce((sum, e) => sum + (e.record.wins ?? 0), 0);
    const losses = instances.reduce((sum, e) => sum + (e.record.losses ?? 0), 0);
    const winRate = wins + losses > 0 ? wins / (wins + losses) : 0.5;
    const prizeScore = prizeInstances.reduce(
      (sum, e) => sum + Math.sqrt(e.tournament.players) * (PRIZE_PLACING + 1 - e.placing), 0,
    );
    const score = (0.5 + winRate) * prizeScore;
    candidates.push({ instances, prizeInstances, wins, losses, winRate, score });
  }
  if (!candidates.length) return null; // 入賞した構築がないデッキは表示しない
  // 代表構築のスコア順（同点なら使用者数が多い方）。先頭が代表構築。
  candidates.sort((a, b) => b.score - a.score || b.instances.length - a.instances.length);
  const best = candidates[0];

  // 構築の実例は、最上位で入賞したもの（同順位なら大きい大会、新しい大会の順）
  const bestPrizeEntry = (candidate) => [...candidate.prizeInstances].sort((a, b) =>
    a.placing - b.placing || b.tournament.players - a.tournament.players
      || String(b.tournament.date).localeCompare(String(a.tournament.date)),
  )[0];
  const repEntry = bestPrizeEntry(best);

  // 入賞構築リスト（代表構築を含む・スコア順・デッキごとに上限まで）。
  // cards は代表構築と同じ cardObj 形式だが、重複する imageKey / imageUrl は省く
  // （画像は imageJp / imageEn を使うため表示・QR・マイページ保存に影響しない）。
  const prizeBuilds = candidates.slice(0, MAX_PRIZE_BUILDS).map((candidate) => {
    const entry = bestPrizeEntry(candidate);
    return {
      cards: entry.rawCards.map((c) => {
        const { imageKey, imageUrl, ...card } = cardObj(c.name, {
          count: c.count, printing: { set: c.set, number: c.number },
        });
        return card;
      }),
      tournament: entry.tournament.name,
      tournamentUrl: tournamentUrl(entry.tournament),
      date: String(entry.tournament.date).slice(0, 10),
      placing: entry.placing,
      players: entry.tournament.players,
      player: entry.player,
      wins: entry.record.wins ?? 0,
      losses: entry.record.losses ?? 0,
      ties: entry.record.ties ?? 0,
      totalWins: candidate.wins,
      totalLosses: candidate.losses,
      winPct: round1(candidate.winRate * 100),
      lists: candidate.instances.length,
      prize: candidate.prizeInstances.length,
      score: round1(candidate.score),
    };
  });
  const repNames = new Set(repEntry.cards.map((c) => c.name));
  const rep = {
    cards: repEntry.rawCards.map((c) => cardObj(c.name, {
      count: c.count, printing: { set: c.set, number: c.number },
    })),
    player: repEntry.player,
    tournament: repEntry.tournament.name,
    tournamentUrl: tournamentUrl(repEntry.tournament),
    date: String(repEntry.tournament.date).slice(0, 10),
    placing: repEntry.placing,
    players: repEntry.tournament.players,
    wins: repEntry.record.wins ?? 0,
    losses: repEntry.record.losses ?? 0,
    ties: repEntry.record.ties ?? 0,
  };
  const build = {
    lists: best.instances.length,
    prize: best.prizeInstances.length,
    maxPrizePlayers: Math.max(...best.prizeInstances.map((e) => e.tournament.players)),
    score: round1(best.score),
    winPct: round1(best.winRate * 100),
  };

  // others: 代表構築にない採用カード全件（採用率順）
  // cut: 代表構築の中で採用率90%以下、または平均枚数が代表構築の枚数より0.5枚以上少ないカード
  const others = [...stats.values()]
    .filter((s) => !repNames.has(s.nameEn))
    .sort((a, b) => b.adoptRatio - a.adoptRatio || a.nameEn.localeCompare(b.nameEn))
    .map((s) => cardObj(s.nameEn));
  const cut = repEntry.cards
    .map((c) => cardObj(c.name, { count: c.count, printing: { set: c.set, number: c.number } }))
    .filter((c) => (stats.get(c.nameEn)?.adoptRatio ?? 0) <= CUT_ADOPT_RATIO || (c.avg != null && c.count != null && c.avg <= c.count - 0.5));

  // face: メイン＋相方＋核カード
  // メイン/相方は、最も多い表記のデッキ名の構成ポケモン順を基本とし、
  // 本体表示と合わないものは data/jp-overrides.json で上書きする。
  const override = ctx.jp.deckOverrides[g.key] ?? {};
  const rawName = [...g.rawNames.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
  let components;
  if (override.face?.length) {
    components = override.face;
  } else {
    const candidates = [...stats.values()]
      .filter((s) => s.kind === 'pokemon' && s.adoptRatio >= 0.5)
      .map((s) => s.nameEn);
    components = segmentDeckName(rawName, candidates)
      ?? [...stats.values()]
        .filter((s) => s.kind === 'pokemon')
        .sort((a, b) => b.adoptRatio - a.adoptRatio || b.avg - a.avg)
        .slice(0, 2)
        .map((s) => s.nameEn);
  }
  const faceNames = components.slice(0, 3);
  if (faceNames.length < 3) {
    // 核カード: 採用率30%以上で、メイン/相方の進化前・同種でないポケモンのうち採用率が最も高いもの
    const core = [...stats.values()]
      .filter((s) => s.kind === 'pokemon'
        && s.adoptRatio >= CORE_ADOPT_RATIO
        && !faceNames.includes(s.nameEn)
        && !faceNames.some((f) => isPreEvolutionOrSameSpecies(s.nameEn, f, ctx.preMap)))
      .sort((a, b) => b.adoptRatio - a.adoptRatio || b.avg - a.avg
        || Number(b.dbCard?.mega ?? false) - Number(a.dbCard?.mega ?? false)
        || Number(b.dbCard?.ex ?? false) - Number(a.dbCard?.ex ?? false)
        || a.nameEn.localeCompare(b.nameEn))[0];
    if (core) faceNames.push(core.nameEn);
  }
  const face = faceNames.map((n) => cardObj(n));

  // デッキ名: 日本語名はメイン＋相方（構成ポケモンが1体のときはメインのみ）
  const nameComponents = components.slice(0, 2);
  const jpOf = (n) => ctx.jp.cardOverrides[n] ?? ctx.jp.jpNames[n] ?? n;
  const nameJp = override.nameJp ?? nameComponents.map(jpOf).join('+');
  const nameEn = override.nameEn ?? rawName;

  // エネルギー推定: メインのタイプを基本とし、無色/ドラゴンのときは相方、
  // それでも決まらなければ採用率の高いポケモンのタイプで推定する。
  let energy = override.energy ?? null;
  if (!energy) {
    const typeOf = (n) => stats.get(n)?.dbCard?.subtype
      ?? ctx.cardDb.byName.get(n)?.[0]?.subtype;
    const mainType = TYPE_JP[typeOf(faceNames[0])];
    const partnerType = faceNames[1] ? TYPE_JP[typeOf(faceNames[1])] : null;
    if (mainType) energy = [mainType];
    else if (partnerType) energy = [partnerType];
    else {
      const weights = new Map();
      for (const s of stats.values()) {
        if (s.kind !== 'pokemon' || s.adoptRatio < CORE_ADOPT_RATIO) continue;
        const jp = TYPE_JP[s.dbCard?.subtype];
        if (jp) weights.set(jp, (weights.get(jp) ?? 0) + s.adopters * s.avg);
      }
      const top = [...weights.entries()].sort((a, b) => b[1] - a[1])[0];
      energy = top ? [top[0]] : [];
      if (!energy.length && ctx.verbose) console.log(`  警告: エネルギーを推定できませんでした: ${g.key}`);
    }
  }

  const matchups = [...g.matchups.values()]
    .sort((a, b) => (b.w + b.l + b.d) - (a.w + a.l + a.d) || a.opponent.localeCompare(b.opponent));

  return {
    key: g.key,
    nameEn,
    nameJp,
    short: null,
    count,
    sharePct: totalPlayers ? round1((count / totalPlayers) * 100) : 0,
    winPct: g.mw + g.ml > 0 ? round1((g.mw / (g.mw + g.ml)) * 100) : 0,
    mw: g.mw,
    ml: g.ml,
    md: g.md,
    energy,
    face,
    rep,
    others,
    cut,
    matchups,
    build,
    // aggregateEnvironment 側で分離して data/builds-{key}.json に出す
    prizeBuilds,
  };
}


// ---------------------------------------------------------------------------
// 最新入賞: 直近（昨日・今日 JST）の大会ベスト4
// ---------------------------------------------------------------------------
function jstDateOf(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return String(iso).slice(0, 10);
  return new Date(d.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

async function buildLatestPrizes(ctx, allTournaments) {
  const today = todayJst();
  const yesterday = addDays(today, -1);
  const candidates = allTournaments
    .filter((t) => {
      const d = jstDateOf(t.date);
      return (d === today || d === yesterday) && t.format !== 'CUSTOM' && t.players >= MIN_PLAYERS;
    })
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.players - a.players);
  console.log(`\n=== 最新入賞（${yesterday} 〜 ${today}）候補大会: ${candidates.length}件 ===`);

  const jpOf = (n) => ctx.jp.cardOverrides[n] ?? ctx.jp.jpNames[n] ?? n;
  const typeOf = (n) => ctx.cardDb.byName.get(n)?.[0]?.subtype;

  const tournaments = [];
  const withStandings = await mapLimit(candidates, CONCURRENCY, async (t) => {
    const standings = await fetchTournamentDetail(ctx, t, 'standings');
    return { tournament: t, standings: Array.isArray(standings) ? standings : [] };
  });
  for (const { tournament: t, standings } of withStandings) {
    const entries = [];
    for (const s of standings) {
      if (!(s.placing >= 1 && s.placing <= 4)) continue;
      const rawName = s.deck?.name?.trim();
      const cards = decklistCards(s);
      const rawCards = decklistCards(s, false);
      if (!rawName || !cards.length) continue;
      const key = deckKey(rawName);
      const override = ctx.jp.deckOverrides[key] ?? {};
      const pokemonNames = cards.filter((c) => c.kind === 'pokemon').map((c) => c.name);
      let components;
      if (override.face?.length) {
        components = override.face;
      } else {
        components = segmentDeckName(rawName, pokemonNames)
          ?? cards.filter((c) => c.kind === 'pokemon')
            .sort((a, b) => b.count - a.count)
            .slice(0, 2).map((c) => c.name);
      }
      const faceNames = components.slice(0, 3);
      if (faceNames.length < 3) {
        const core = cards
          .filter((c) => c.kind === 'pokemon' && !faceNames.includes(c.name)
            && !faceNames.some((f) => isPreEvolutionOrSameSpecies(c.name, f, ctx.preMap)))
          .sort((a, b) => {
            const da = ctx.cardDb.byName.get(a.name)?.[0];
            const db = ctx.cardDb.byName.get(b.name)?.[0];
            return Number(db?.mega ?? false) - Number(da?.mega ?? false)
              || Number(db?.ex ?? false) - Number(da?.ex ?? false)
              || b.count - a.count || a.name.localeCompare(b.name);
          })[0];
        if (core) faceNames.push(core.name);
      }
      const cardObjOf = (c) => makeCardObject(ctx, {
        nameEn: c.name, kind: c.kind, count: c.count,
        adoptPct: null, avg: null, printing: { set: c.set, number: c.number },
      });
      const face = faceNames.map((n) => {
        const inDeck = cards.find((c) => c.name === n);
        return inDeck ? cardObjOf(inDeck)
          : makeCardObject(ctx, { nameEn: n, count: 1, adoptPct: null, avg: null, printing: null });
      });
      let energy = override.energy ?? null;
      if (!energy) {
        const mainType = TYPE_JP[typeOf(faceNames[0])];
        const partnerType = faceNames[1] ? TYPE_JP[typeOf(faceNames[1])] : null;
        if (mainType) energy = [mainType];
        else if (partnerType) energy = [partnerType];
        else {
          const weights = new Map();
          for (const c of cards) {
            if (c.kind !== 'pokemon') continue;
            const jp = TYPE_JP[typeOf(c.name)];
            if (jp) weights.set(jp, (weights.get(jp) ?? 0) + c.count);
          }
          const top = [...weights.entries()].sort((a, b) => b[1] - a[1])[0];
          energy = top ? [top[0]] : [];
        }
      }
      const record = s.record ?? { wins: 0, losses: 0, ties: 0 };
      const wins = record.wins ?? 0, losses = record.losses ?? 0, ties = record.ties ?? 0;
      entries.push({
        id: `${t.id}-${s.placing}-${s.player ?? s.name ?? ''}`,
        placing: s.placing,
        player: s.name ?? s.player ?? '',
        deckKey: key,
        nameEn: override.nameEn ?? rawName,
        nameJp: override.nameJp ?? components.slice(0, 2).map(jpOf).join('+'),
        energy,
        face,
        wins, losses, ties,
        winPct: wins + losses > 0 ? round1((wins / (wins + losses)) * 100) : null,
        cards: rawCards.map(cardObjOf),
      });
    }
    entries.sort((a, b) => a.placing - b.placing);
    if (entries.length) {
      tournaments.push({
        id: t.id, name: t.name, date: jstDateOf(t.date),
        players: t.players, entries,
      });
    }
  }
  const total = tournaments.reduce((sum, t) => sum + t.entries.length, 0);
  console.log(`最新入賞: ${tournaments.length}大会 / ${total}件`);
  return {
    generatedAt: new Date().toISOString(),
    fromDate: yesterday, toDate: today,
    tournaments, total,
  };
}

// ---------------------------------------------------------------------------
// 全カード検索用カタログ data/cards.json（同名の別印刷も別行）
// ---------------------------------------------------------------------------
async function writeCardsCatalog(ctx) {
  const catalog = ctx.cardDb.cards.map((c) => {
    const set = displaySet(c.set_code);
    const number = Number(String(c.id).split('-').pop());
    const { imageJp, imageEn } = imageUrls(set, number);
    return {
      nameEn: c.name,
      nameJp: ctx.jp.cardOverrides[c.name] ?? ctx.jp.jpNames[c.name] ?? c.name,
      kind: c.type === 'Trainer' ? 'trainer' : 'pokemon',
      set,
      number,
      qrNr: c.deckBuilderNr ?? null,
      imageJp,
      imageEn,
    };
  });
  await writeJson(path.join(DATA_DIR, 'cards.json'), catalog);
  console.log(`data/cards.json: ${catalog.length}枚`);
  // 多言語カード名（仏・独・西・伊・葡・韓・繁体字）。取得失敗時は既存ファイルを残す
  try {
    const i18n = await buildI18nNames(catalog, fetchJson);
    await writeJson(path.join(DATA_DIR, 'card-names-i18n.json'), i18n);
    console.log(`data/card-names-i18n.json: ${Object.keys(i18n.names).length}枚 × ${i18n.langs.length}言語`);
  } catch (err) {
    console.log(`多言語カード名の更新に失敗（既存ファイルを使用）: ${err.message}`);
  }
}

// ---------------------------------------------------------------------------
// data/index.json を再構築する（生成済みスナップショットの実績値を反映）
// ---------------------------------------------------------------------------
async function writeIndex(environments) {
  const today = todayJst();
  const entries = [];
  for (const env of environments) {
    const snapshot = await readJson(path.join(DATA_DIR, `env-${env.key}.json`));
    entries.push({
      key: env.key,
      code: env.code,
      label: env.label,
      startDate: snapshot?.startDate ?? (env.dynamic === 'last7' ? addDays(today, -7) : env.startDate),
      endDate: snapshot?.endDate ?? env.endDate,
      current: env.current,
      available: Boolean(snapshot),
      tournaments: snapshot?.tournaments ?? 0,
      players: snapshot?.players ?? 0,
      fetchedAt: snapshot?.fetchedAt ?? null,
    });
  }
  await writeJson(path.join(DATA_DIR, 'index.json'), {
    generatedAt: new Date().toISOString(),
    environments: entries,
  }, true);
  const available = entries.filter((e) => e.available).length;
  console.log(`data/index.json: ${entries.length}環境中 ${available}環境が生成済み`);
}

// ---------------------------------------------------------------------------
// メイン
// ---------------------------------------------------------------------------
async function main() {
  const args = parseArgs(process.argv.slice(2));
  const environments = JSON.parse(
    await readFile(path.join(ROOT, 'scripts', 'environments.json'), 'utf8'),
  );
  const currentEnv = environments.find((e) => e.current);
  const last7Env = environments.find((e) => e.key === 'last7');
  const pastEnvs = environments.filter((e) => !e.current && e.key !== 'last7');
  // 入賞構築リスト（builds-*.json）が無い環境も未生成扱いにして、過去環境は少しずつ再集計して補う
  const isGenerated = (env) => existsSync(path.join(DATA_DIR, `env-${env.key}.json`))
    && existsSync(path.join(DATA_DIR, `builds-${env.key}.json`));

  // 対象環境を決める
  let targets = [];
  const envArg = args.env;
  if (!envArg) {
    // 既定: 現在環境＋直近7日は毎回再計算、過去環境は未生成分を少しずつ
    targets = [currentEnv, last7Env];
    const missing = pastEnvs.filter((e) => !isGenerated(e));
    targets.push(...(args.maxPast > 0 ? missing.slice(0, args.maxPast) : missing));
  } else if (envArg === 'prizes') {
    targets = [];
  } else if (envArg === 'current') {
    targets = [currentEnv];
  } else if (envArg === 'last7') {
    targets = [last7Env];
  } else if (envArg === 'all-missing-past') {
    const missing = pastEnvs.filter((e) => !isGenerated(e));
    targets = args.maxPast > 0 ? missing.slice(0, args.maxPast) : missing;
    if (!targets.length) console.log('未生成の過去環境はありません');
  } else if (envArg === 'all') {
    targets = [currentEnv, last7Env, ...pastEnvs.filter((e) => args.force || !isGenerated(e))];
  } else {
    const env = environments.find((e) => e.key === envArg);
    if (!env) {
      console.error(`不明な環境キー: ${envArg}（scripts/environments.json を確認してください）`);
      process.exit(1);
    }
    if (!env.current && env.key !== 'last7' && isGenerated(env) && !args.force) {
      console.log(`${env.label}（${env.key}）は生成済みのためスキップします。再計算するには --force を付けてください`);
      targets = [];
    } else {
      targets = [env];
    }
  }

  const cardDb = await loadCardDb();
  const jp = await loadJpData();
  const ctx = {
    cardDb,
    jp,
    preMap: buildPreEvolutionMap(cardDb.cards),
    cacheDir: args.cacheDir ? path.resolve(args.cacheDir) : null,
    verbose: args.verbose,
  };

  await writeCardsCatalog(ctx);

  {
    const allTournaments = await fetchTournaments();
    console.log(`大会一覧: ${allTournaments.length}件`);
    for (const env of targets) {
      const { prizeBuildsByDeck, ...snapshot } = await aggregateEnvironment(ctx, env, allTournaments);
      await writeJson(path.join(DATA_DIR, `env-${env.key}.json`), snapshot);
      console.log(`data/env-${env.key}.json を書き出しました`);
      const buildsFile = {
        key: env.key,
        fetchedAt: snapshot.fetchedAt,
        decks: prizeBuildsByDeck ?? {},
      };
      await writeJson(path.join(DATA_DIR, `builds-${env.key}.json`), buildsFile);
      const buildCount = Object.values(buildsFile.decks).reduce((sum, list) => sum + list.length, 0);
      const buildBytes = Buffer.byteLength(JSON.stringify(buildsFile));
      console.log(`data/builds-${env.key}.json を書き出しました（${Object.keys(buildsFile.decks).length}デッキ / ${buildCount}構築 / ${Math.round(buildBytes / 1024)}KB）`);
    }
    const latest = await buildLatestPrizes(ctx, allTournaments);
    await writeJson(path.join(DATA_DIR, 'latest-prizes.json'), latest);
    console.log('data/latest-prizes.json を書き出しました');
  }

  await writeIndex(environments);
  console.log('\n完了');
}

main().catch((err) => {
  console.error(`\nエラー: ${err.stack ?? err.message}`);
  process.exit(1);
});
