'use strict';
/* ポケポケデッキ検索 (GitHub Pages版) フロントエンド
   データは data/index.json / data/env-{key}.json / data/cards.json を読むだけの静的アプリ。
   QRコード生成は下部の自前実装 (MIT相当・外部ライブラリ不使用)。 */

const ENERGY = [
  { jp: '草', id: 1, file: 'grass' },
  { jp: '炎', id: 2, file: 'fire' },
  { jp: '水', id: 3, file: 'water' },
  { jp: '雷', id: 4, file: 'lightning' },
  { jp: '超', id: 5, file: 'psychic' },
  { jp: '闘', id: 6, file: 'fighting' },
  { jp: '悪', id: 7, file: 'darkness' },
  { jp: '鋼', id: 8, file: 'metal' },
];
const energyByJp = Object.fromEntries(ENERGY.map(e => [e.jp, e]));

const S = {
  index: null,          // data/index.json
  indexError: false,
  envKey: null,
  snapshots: new Map(), // envKey -> snapshot | 'unavailable' | 'error'
  snap: null,
  loading: true,
  refreshedAt: (() => { try { return localStorage.getItem('refreshedAt'); } catch (e) { return null; } })(),
  view: 'ranking',      // 'ranking' | 'detail'
  tab: 'share',         // 'share' | 'win' | 'exp' | 'matrix' | 'prizes'
  query: '',
  deckKey: null,
  detailStack: [],      // 相性表から辿った前のデッキ
  detailTab: 'build',   // 'build' | 'match'
  matchSort: 'games',   // 'games' | 'win'
  builds: new Map(),    // envKey+'|'+deckKey -> {cards:Map, order:[], energy:Set, dirty}
  catalog: null,        // data/cards.json
  catalogLoading: false,
  candQuery: '',
  matrixSel: null,      // {row, col}
  matrixExtra: '',      // 11行目・11列目に入れるデッキkey
  matrixExtraOpen: false,
  zoom: null,           // {card}
  prizes: null,         // data/latest-prizes.json
  prizesLoading: false,
  prizesError: false,
  prizeOpen: new Set(), // 展開中の入賞エントリid
};
const cardRegistry = new Map(); // cardId -> card (拡大表示用)

/* ---------------- history (ブラウザ／スマホの戻る対応) ---------------- */
let historyReady = false;
let restoringHistory = false;
function navState() {
  return {
    app: 'pokepoke-deck-search',
    envKey: S.envKey, view: S.view, tab: S.tab,
    deckKey: S.deckKey, detailStack: [...S.detailStack],
    detailTab: S.detailTab, matchSort: S.matchSort,
    matrixExtra: S.matrixExtra,
    zoomId: S.zoom ? cardId(S.zoom.card) : null,
  };
}
function pushHistory() {
  if (!historyReady || restoringHistory) return;
  const st = navState();
  try {
    if (JSON.stringify(history.state) === JSON.stringify(st)) return;
    history.pushState(st, '');
  } catch (e) {}
}
function replaceHistory() {
  if (!historyReady) return;
  try { history.replaceState(navState(), ''); } catch (e) {}
}
async function restoreHistory(st) {
  if (!st || st.app !== 'pokepoke-deck-search') return;
  restoringHistory = true;
  const envChanged = st.envKey && st.envKey !== S.envKey;
  S.envKey = st.envKey || S.envKey;
  S.view = st.view || 'ranking';
  S.tab = st.tab || 'share';
  S.deckKey = st.deckKey || null;
  S.detailStack = Array.isArray(st.detailStack) ? [...st.detailStack] : [];
  S.detailTab = st.detailTab || 'build';
  S.matchSort = st.matchSort || 'games';
  S.matrixExtra = st.matrixExtra || '';
  S.matrixSel = null; S.matrixExtraOpen = false; S.candQuery = '';
  S.zoom = (st.zoomId && cardRegistry.get(st.zoomId)) ? { card: cardRegistry.get(st.zoomId) } : null;
  if (envChanged || !S.snap) {
    S.loading = true; render();
    const snap = S.envKey ? await loadSnapshot(S.envKey, false) : null;
    S.snap = (snap && snap !== 'unavailable') ? snap : null;
    S.loading = false;
  }
  if (S.view === 'detail' && !(S.snap && S.snap._byKey.has(S.deckKey))) {
    S.view = 'ranking'; S.deckKey = null; S.detailStack = [];
  }
  if (S.tab === 'prizes') loadPrizes();
  restoringHistory = false;
  render();
  renderZoom();
  window.scrollTo(0, 0);
}
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('popstate', e => { restoreHistory(e.state); });
}

/* ---------------- utils ---------------- */
const $ = sel => document.querySelector(sel);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct1 = v => (v == null || isNaN(v)) ? '—' : (Math.round(v * 10) / 10).toFixed(1) + '%';
const num = v => (v ?? 0).toLocaleString('ja-JP');
function fmtDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  return new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(d);
}
/* ひらがな→カタカナ変換して検索照合用に正規化 */
function normalizeSearch(s) {
  return String(s ?? '')
    .replace(/[\u3041-\u3096]/g, ch => String.fromCharCode(ch.charCodeAt(0) + 0x60))
    .toLowerCase()
    .replace(/[\s・+＋\-ー]/g, '');
}
function cardId(card) {
  if (card.set && card.number != null) return card.set + '-' + card.number;
  if (card.qrNr != null) return 'qr' + card.qrNr;
  return 'name:' + (card.nameEn || card.nameJp || '');
}
function registerCard(card) {
  const id = cardId(card);
  if (!cardRegistry.has(id)) cardRegistry.set(id, card);
  return id;
}
function cardImgHtml(card, cls, zoomable) {
  const id = registerCard(card);
  const src = card.imageJp || card.imageEn || '';
  const fb = (card.imageJp && card.imageEn) ? card.imageEn : '';
  const inner = src
    ? `<img src="${esc(src)}" ${fb ? `data-fallback="${esc(fb)}"` : ''} data-name="${esc(card.nameJp || card.nameEn || '')}" alt="${esc(card.nameJp || card.nameEn || '')}" loading="lazy" onload="this.classList.add('loaded')">`
    : `<div class="card-tile">${esc(card.nameJp || card.nameEn || '?')}</div>`;
  return `<div class="card-img ${cls || ''}" ${zoomable ? `data-zoom="${esc(id)}" role="button" aria-label="${esc(card.nameJp || '')}を拡大"` : ''}>${inner}</div>`;
}
/* face: メイン大+2枚。2枚以下は空白で縦ラインを揃える */
function faceHtml(deck, zoomable) {
  const face = (deck.face || []).slice(0, 3);
  let h = '<div class="face">';
  for (let i = 0; i < 3; i++) {
    const cls = i === 0 ? 'main' : 'sub';
    h += face[i] ? cardImgHtml(face[i], cls, zoomable) : `<div class="card-img ${cls} blank"></div>`;
  }
  return h + '</div>';
}
function energyColHtml(deck) {
  const list = (deck.energy || []).filter(jp => energyByJp[jp]);
  return '<div class="energy-col">' + list.map(jp =>
    `<img src="assets/energy-${energyByJp[jp].file}.png" alt="${esc(jp)}エネルギー" title="${esc(jp)}">`).join('') + '</div>';
}
function winBarHtml(rate) { // rate: 0-100
  const cls = rate >= 55 ? '' : rate >= 45 ? 'mid' : 'low';
  return `<div class="win-bar"><i class="${cls}" style="width:${Math.max(0, Math.min(100, rate))}%"></i></div>`;
}
const gamesOf = m => (m.w || 0) + (m.l || 0) + (m.d || 0);
const winRateOf = m => { const g = (m.w || 0) + (m.l || 0); return g ? (m.w / g) * 100 : null; };

/* ---------------- data ---------------- */
async function fetchJson(path, bust) {
  const url = bust ? path + '?t=' + Date.now() : path;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(res.status + ' ' + path);
  return res.json();
}
async function loadIndex(force) {
  try {
    S.index = await fetchJson('data/index.json', force);
    S.indexError = false;
  } catch (e) {
    if (!S.index) S.indexError = true;
  }
  if (S.index && !S.envKey) {
    const envs = S.index.environments || [];
    const cur = envs.find(e => e.current);
    const last7 = envs.find(e => e.key === 'last7');
    S.envKey = (cur && cur.available !== false) ? cur.key
      : (last7 && last7.available !== false) ? last7.key
      : (cur || last7 || envs[0] || {}).key || null;
  }
}
async function loadSnapshot(envKey, force) {
  if (!force && S.snapshots.has(envKey)) return S.snapshots.get(envKey);
  const env = (S.index?.environments || []).find(e => e.key === envKey);
  if (env && env.available === false) { S.snapshots.set(envKey, 'unavailable'); return 'unavailable'; }
  try {
    const snap = await fetchJson('data/env-' + encodeURIComponent(envKey) + '.json', force);
    prepareSnapshot(snap);
    S.snapshots.set(envKey, snap);
    return snap;
  } catch (e) {
    S.snapshots.set(envKey, 'unavailable');
    return 'unavailable';
  }
}
/* 環境期待勝率: 対面勝率(勝ち+1)/(勝敗数+2)を相手使用率で重み付け、ミラー50% */
function prepareSnapshot(snap) {
  const decks = snap.decks || [];
  snap._byKey = new Map(decks.map(d => [d.key, d]));
  for (const d of decks) {
    d._match = new Map((d.matchups || []).map(m => [m.opponent, m]));
  }
  const totalShare = decks.reduce((a, d) => a + (d.sharePct || 0), 0);
  for (const d of decks) {
    let acc = 0;
    for (const o of decks) {
      if (o === d) { acc += (o.sharePct || 0) * 0.5; continue; }
      const m = d._match.get(o.key);
      const rate = m ? ((m.w || 0) + 1) / ((m.w || 0) + (m.l || 0) + 2) : 0.5;
      acc += (o.sharePct || 0) * rate;
    }
    d._exp = totalShare ? (acc / totalShare) * 100 : null;
  }
  const rankBy = fn => {
    const sorted = [...decks].sort((a, b) => fn(b) - fn(a));
    const map = new Map();
    sorted.forEach((d, i) => map.set(d.key, i + 1));
    return map;
  };
  snap._rankShare = rankBy(d => d.sharePct || 0);
  snap._rankWin = rankBy(d => d.winPct ?? -1);
  snap._rankExp = rankBy(d => d._exp ?? -1);
  snap._sorted = {
    share: [...decks].sort((a, b) => (b.sharePct || 0) - (a.sharePct || 0)),
    win: [...decks].sort((a, b) => (b.winPct ?? -1) - (a.winPct ?? -1)),
    exp: [...decks].sort((a, b) => (b._exp ?? -1) - (a._exp ?? -1)),
  };
}
async function selectEnv(envKey, force) {
  S.envKey = envKey;
  S.view = 'ranking'; S.deckKey = null; S.detailStack = []; S.matrixSel = null; S.zoom = null;
  pushHistory();
  S.loading = true; render();
  const snap = await loadSnapshot(envKey, force);
  if (S.envKey !== envKey) return;
  S.snap = (snap && snap !== 'unavailable') ? snap : null;
  S.loading = false;
  render();
}
async function refreshData() {
  S.loading = true; render();
  S.catalog = null;
  await loadIndex(true);
  await loadPrizes(true);
  if (S.envKey) {
    const snap = await loadSnapshot(S.envKey, true);
    S.snap = (snap && snap !== 'unavailable') ? snap : null;
  }
  S.refreshedAt = new Date().toISOString(); try { localStorage.setItem('refreshedAt', S.refreshedAt); } catch (e) {}
  S.loading = false; render();
}
async function loadPrizes(force) {
  if (S.prizesLoading) return;
  if (S.prizes && !force) return;
  S.prizesLoading = true;
  try {
    S.prizes = await fetchJson('data/latest-prizes.json', force);
    S.prizesError = false;
  } catch (e) {
    if (!S.prizes) S.prizesError = true;
  }
  S.prizesLoading = false;
  if (S.tab === 'prizes' && S.view === 'ranking') render();
}
async function loadCatalog() {
  if (S.catalog || S.catalogLoading) return;
  S.catalogLoading = true;
  try { S.catalog = await fetchJson('data/cards.json'); }
  catch (e) { S.catalog = []; }
  S.catalogLoading = false;
  renderCandResults();
}

/* ---------------- header / tabs ---------------- */
const RANK_TABS = [
  { key: 'share', label: '使用率順' },
  { key: 'win', label: '勝率順' },
  { key: 'exp', label: '期待勝率順' },
  { key: 'matrix', label: 'マトリクス' },
  { key: 'prizes', label: '最新入賞' },
];
function currentEnv() { return (S.index?.environments || []).find(e => e.current); }
function envLabel(e) { return e.label + (e.code ? ' ' + e.code : ''); }

function headerHtml() {
  if (S.view === 'detail' && S.snap && S.snap._byKey.get(S.deckKey)) return detailHeaderHtml();
  const envs = S.index?.environments || [];
  const last7 = envs.find(e => e.key === 'last7');
  const cur = currentEnv();
  const past = envs.filter(e => !e.current && e.key !== 'last7');
  const pastSelected = past.some(e => e.key === S.envKey);
  let h = '<div class="env-row">';
  h += `<button class="env-btn ${S.envKey === 'last7' ? 'active' : ''}" data-action="env" data-key="last7" ${last7 ? '' : 'disabled'}>${esc(last7 ? last7.label : '直近7日')}</button>`;
  h += `<button class="env-btn ${cur && S.envKey === cur.key ? 'active' : ''}" data-action="env" data-key="${esc(cur ? cur.key : '')}" ${cur ? '' : 'disabled'}>${esc(cur ? envLabel(cur) : '現在の環境')}</button>`;
  h += `<select class="env-btn ${pastSelected ? 'active' : ''}" id="past-select" aria-label="過去の環境" ${past.length ? '' : 'disabled'}>`;
  h += `<option value="" ${pastSelected ? '' : 'selected'}>過去の環境</option>`;
  for (const e of past) {
    h += `<option value="${esc(e.key)}" ${S.envKey === e.key ? 'selected' : ''}>${esc(envLabel(e))}${e.available === false ? '（未生成）' : ''}</option>`;
  }
  h += '</select>';
  h += `<button class="env-btn" data-action="refresh">更新</button></div>`;
  // 集計行
  const env = envs.find(e => e.key === S.envKey);
  if (S.tab === 'prizes' && S.prizes) {
    h += `<div class="meta-line"><b>${num(S.prizes.tournaments?.length)}大会</b>・ベスト4 <b>${num(S.prizes.total)}件</b>・Limitless・更新 ${esc(fmtDateTime(S.refreshedAt || S.prizes.generatedAt))}</div>`;
  } else if (S.snap) {
    h += `<div class="meta-line"><b>${num(S.snap.tournaments)}大会</b>・<b>${num(S.snap.players)}人</b>・Limitless・更新 ${esc(fmtDateTime(S.refreshedAt || S.snap.fetchedAt))}</div>`;
  } else if (env) {
    h += `<div class="meta-line">${esc(envLabel(env))}${env.startDate ? '（' + esc(env.startDate) + '〜' + esc(env.endDate || '') + '）' : ''}</div>`;
  } else {
    h += '<div class="meta-line">Limitless大会結果</div>';
  }
  h += tabRowHtml(RANK_TABS.map(t => ({ ...t, active: S.tab === t.key, action: 'tab' })));
  if (S.tab !== 'matrix' && S.tab !== 'prizes') {
    h += `<div class="search-row"><div class="search-box">
      <input id="deck-search" type="search" placeholder="デッキ名で検索（ひらがな可）" value="${esc(S.query)}" autocomplete="off">
      ${S.query ? '<button class="search-clear" data-action="clear-query" aria-label="検索をクリア">×</button>' : ''}
    </div><div class="search-count" id="search-count"></div></div>`;
  }
  return h;
}
function tabRowHtml(tabs) {
  return '<div class="tab-row" role="tablist">' + tabs.map(t =>
    `<button class="tab ${t.active ? 'active' : ''} ${t.cls || ''}" ${t.flex ? `style="flex:${t.flex}"` : ''} role="tab" aria-selected="${!!t.active}" data-action="${t.action}" data-key="${esc(t.key || '')}">${esc(t.label)}</button>`
  ).join('') + '</div>';
}
function detailHeaderHtml() {
  const deck = S.snap._byKey.get(S.deckKey);
  const shareRank = S.snap._rankShare.get(deck.key);
  const winRank = S.snap._rankWin.get(deck.key);
  const expRank = S.snap._rankExp.get(deck.key);
  const games = (deck.mw || 0) + (deck.ml || 0) + (deck.md || 0);
  let h = '<div class="detail-head">' + faceHtml(deck, true) +
    '<div class="deck-main"><div class="deck-name">' + esc(deck.nameJp || deck.nameEn) + '</div>' +
    '<div class="energy-row">' + (deck.energy || []).filter(jp => energyByJp[jp]).map(jp =>
      `<img src="assets/energy-${energyByJp[jp].file}.png" alt="${esc(jp)}エネルギー">`).join('') + '</div></div></div>';
  h += '<div class="stat-trio">' +
    `<div class="stat-box"><div class="lab">使用率</div><div class="val">${pct1(deck.sharePct)}</div><div class="rk">${shareRank}位</div></div>` +
    `<div class="stat-box"><div class="lab">勝率${games < 30 || (deck.count || 0) < 20 ? '<span class="badge-ref">参考値</span>' : ''}</div><div class="val">${pct1(deck.winPct)}</div><div class="rk">${winRank}位</div></div>` +
    `<div class="stat-box"><div class="lab">環境期待勝率${games < 30 || (deck.count || 0) < 20 ? '<span class="badge-ref">参考値</span>' : ''}</div><div class="val">${pct1(deck._exp)}</div><div class="rk">${expRank}位</div></div>` +
    '</div>';
  h += '<button class="matrix-jump" data-action="matrix-jump">このデッキでマトリクスを見る</button>';
  h += tabRowHtml([
    { key: '', label: '‹ 戻る', action: 'back', cls: 'back' },
    { key: 'build', label: '構築・入れ替え候補', action: 'detail-tab', active: S.detailTab === 'build' },
    { key: 'match', label: '相性表', action: 'detail-tab', active: S.detailTab === 'match' },
  ]);
  return h;
}

/* ---------------- ranking ---------------- */
function filteredDecks() {
  const list = S.snap._sorted[S.tab] || S.snap._sorted.share;
  const q = normalizeSearch(S.query);
  if (!q) return list.map((d, i) => ({ deck: d, rank: i + 1 }));
  return list.map((d, i) => ({ deck: d, rank: i + 1 })).filter(({ deck }) => {
    const hay = [deck.nameJp, deck.nameEn, ...(deck.face || []).flatMap(c => [c.nameJp, c.nameEn])]
      .map(normalizeSearch).join('|');
    return hay.includes(q);
  });
}
function rankingHtml() {
  if (S.tab === 'prizes') return prizesHtml();
  if (!S.snap) return unavailableHtml();
  if (S.tab === 'matrix') return matrixHtml();
  const rows = filteredDecks();
  if (!rows.length) return '<div class="empty-msg"><div class="big">該当するデッキがありません</div>検索条件を変えてみてください。</div>';
  return rows.map(({ deck, rank }) => {
    const games = (deck.mw || 0) + (deck.ml || 0) + (deck.md || 0);
    const mainPct = S.tab === 'exp' ? deck._exp : S.tab === 'share' ? deck.sharePct : deck.winPct;
    const maxShare = Math.max(...(S.snap.decks || []).map(d => d.sharePct || 0), 0.01);
    const barHtml = S.tab === 'share'
      ? `<div class="win-bar"><i style="width:${Math.min(100, (deck.sharePct || 0) / maxShare * 100)}%"></i></div>`
      : winBarHtml(mainPct ?? 0);
    return `<button class="deck-row" data-action="open-deck" data-key="${esc(deck.key)}">
      <div class="rank ${rank <= 3 ? 'top' : ''}">${rank}</div>
      ${faceHtml(deck, false)}
      ${energyColHtml(deck)}
      <div class="deck-main">
        <div class="deck-name">${esc(deck.nameJp || deck.nameEn)}</div>
        <div class="deck-sub">
          <span>使用率 <b>${pct1(deck.sharePct)}</b></span>
          <span>期待 <b>${pct1(deck._exp)}</b></span>
          <span>${num(deck.count)}人</span>
        </div>
      </div>
      <div class="win-cell">
        <div class="win-head">${S.tab !== 'share' && (games < 30 || (deck.count || 0) < 20) ? '<span class="badge-ref">参考値</span>' : ''}<span class="win-pct">${pct1(mainPct)}</span></div>
        ${barHtml}
        <div class="win-record">${num(deck.mw)}勝 ${num(deck.ml)}敗 ${num(deck.md)}分</div>
      </div>
    </button>`;
  }).join('');
}
function updateSearchCount() {
  const el = $('#search-count');
  if (!el || !S.snap || S.tab === 'matrix' || S.tab === 'prizes') return;
  const total = (S.snap.decks || []).length;
  el.textContent = S.query ? `${filteredDecks().length}件 / 全${total}件` : `全${total}件`;
}
function unavailableHtml() {
  if (S.indexError) {
    return `<div class="empty-msg"><div class="big">データを読み込めませんでした</div>
      data/index.json がまだ生成されていないか、通信に失敗しています。
      <br><button class="retry-btn" data-action="refresh">再読み込み</button></div>`;
  }
  const env = (S.index?.environments || []).find(e => e.key === S.envKey);
  return `<div class="empty-msg"><div class="big">${esc(env ? envLabel(env) : '')} は未生成です</div>
    この環境の集計データはまだ生成されていません。他の環境を選んでください。</div>`;
}


/* ---------------- 最新入賞 ---------------- */
function prizeDateLabel(dateStr) {
  const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const y = new Date(Date.now() + 9 * 3600 * 1000 - 86400000).toISOString().slice(0, 10);
  const md = dateStr ? `${Number(dateStr.slice(5, 7))}/${Number(dateStr.slice(8, 10))}` : '';
  if (dateStr === today) return `今日 ${md}`;
  if (dateStr === y) return `昨日 ${md}`;
  return md;
}
function prizesHtml() {
  if (S.prizesLoading && !S.prizes) {
    return '<div class="skeleton">' + '<div class="sk-row"><div class="sk-card"></div><div class="sk-lines"><div class="sk-line w60"></div><div class="sk-line w40"></div></div><div class="sk-num"></div></div>'.repeat(6) + '</div>';
  }
  if (!S.prizes || !(S.prizes.tournaments || []).length) {
    return `<div class="empty-msg"><div class="big">最新入賞はまだありません</div>
      昨日・今日の大会結果が集計されると表示されます。
      <br><button class="retry-btn" data-action="refresh">再読み込み</button></div>`;
  }
  let h = '';
  for (const t of S.prizes.tournaments) {
    h += `<div class="prize-tourney"><span class="prize-date">${esc(prizeDateLabel(t.date))}</span>
      <span class="prize-tname">${esc(t.name)}</span>
      <span class="prize-players">${num(t.players)}人</span></div>`;
    for (const e of t.entries || []) {
      const open = S.prizeOpen.has(e.id);
      h += `<button class="deck-row prize-row" data-action="prize-toggle" data-key="${esc(e.id)}" aria-expanded="${open}">
        <div class="rank ${e.placing === 1 ? 'top' : ''}">${e.placing}位</div>
        ${faceHtml(e, false)}
        ${energyColHtml(e)}
        <div class="deck-main">
          <div class="deck-name">${esc(e.nameJp || e.nameEn)}</div>
          <div class="deck-sub"><span>${esc(e.player)}</span></div>
        </div>
        <div class="win-cell">
          <div class="win-head"><span class="win-pct">${pct1(e.winPct)}</span></div>
          ${winBarHtml(e.winPct ?? 0)}
          <div class="win-record">${e.wins}勝 ${e.losses}敗 ${e.ties}分</div>
        </div>
        <div class="prize-chev">${open ? '▴' : '▾'}</div>
      </button>`;
      if (open) {
        h += '<div class="prize-build"><div class="card-grid">';
        for (const c of e.cards || []) {
          registerCard(c);
          h += `<div class="grid-card">${cardImgHtml(c, '', true)}
            <div class="cname">${esc(c.nameJp || c.nameEn)}</div>
            <div class="adopt">${c.count}枚</div></div>`;
        }
        h += '</div></div>';
      }
    }
  }
  return h;
}

/* ---------------- matrix ---------------- */
function symSvg(kind, size) {
  const s = size || 18, c = s / 2;
  const col = { dbl: '#3fb96b', circ: '#7ac74f', tri: '#c9a13b', triF: '#e07b39', cross: '#e05252' }[kind];
  let inner = '';
  if (kind === 'dbl') inner = `<circle cx="${c}" cy="${c}" r="${c - 1.5}" fill="none" stroke="${col}" stroke-width="2"/><circle cx="${c}" cy="${c}" r="${c * 0.45}" fill="none" stroke="${col}" stroke-width="2"/>`;
  else if (kind === 'circ') inner = `<circle cx="${c}" cy="${c}" r="${c - 2}" fill="none" stroke="${col}" stroke-width="2.4"/>`;
  else if (kind === 'tri') inner = `<path d="M${c} 2.5 L${s - 2.5} ${s - 3} L2.5 ${s - 3} Z" fill="none" stroke="${col}" stroke-width="2.2" stroke-linejoin="round"/>`;
  else if (kind === 'triF') inner = `<path d="M${c} 2.5 L${s - 2.5} ${s - 3} L2.5 ${s - 3} Z" fill="${col}"/>`;
  else inner = `<path d="M4 4 L${s - 4} ${s - 4} M${s - 4} 4 L4 ${s - 4}" stroke="${col}" stroke-width="2.6" stroke-linecap="round"/>`;
  return `<svg width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" aria-hidden="true">${inner}</svg>`;
}
function symFor(rate) { // rate: 0-100
  if (rate >= 65) return 'dbl';
  if (rate >= 55) return 'circ';
  if (rate >= 45) return 'tri';
  if (rate >= 35) return 'triF';
  return 'cross';
}
function matrixHtml() {
  const top = S.snap._sorted.share.slice(0, 10);
  const extra = S.matrixExtra ? S.snap._byKey.get(S.matrixExtra) : null;
  const cols = extra ? [...top, extra] : top;
  let bar = '<div class="matrix-extra"><label>デッキ追加</label>' +
    `<button class="matrix-extra-btn" data-action="matrix-extra-toggle">${extra ? faceHtml(extra, false) + '<span>' + esc(extra.nameJp || extra.nameEn) + '</span>' : '<span>なし</span>'}<span class="chev">▾</span></button></div>`;
  if (S.matrixExtraOpen) {
    bar += '<div class="matrix-extra-list">' +
      `<button class="matrix-extra-row" data-action="matrix-extra-pick" data-key=""><span class="none-label">なし</span></button>` +
      S.snap._sorted.share.slice(10).map(d =>
        `<button class="matrix-extra-row ${S.matrixExtra === d.key ? 'sel' : ''}" data-action="matrix-extra-pick" data-key="${esc(d.key)}">${faceHtml(d, false)}<span class="nm">${esc(d.nameJp || d.nameEn)}</span><span class="sh">${pct1(d.sharePct)}</span></button>`).join('') +
      '</div>';
  }
  bar += '<div class="matrix-bar" id="matrix-bar">';
  if (S.matrixSel) {
    const row = S.snap._byKey.get(S.matrixSel.row);
    const col = S.snap._byKey.get(S.matrixSel.col);
    const m = row?._match.get(col?.key);
    if (row && col && m) {
      bar += `<b>${esc(row.nameJp || row.nameEn)}</b> vs <b>${esc(col.nameJp || col.nameEn)}</b>` +
        `<span>勝率 <b>${pct1(winRateOf(m))}</b></span><span>${m.w}勝 ${m.l}敗 ${m.d}分（${gamesOf(m)}戦）</span>` +
        (gamesOf(m) < 10 ? '<span class="badge-ref">参考値</span>' : '');
    }
  } else {
    bar += '';
  }
  bar += '</div>';

  let h = bar + '<div class="matrix-wrap"><table class="matrix"><thead><tr>';
  h += '<th class="corner">相手→<br>自分↓</th>';
  for (const col of cols) {
    h += `<th class="col-head ${extra && col === extra ? 'extra' : ''}"><button data-action="open-deck" data-key="${esc(col.key)}" aria-label="${esc(col.nameJp || col.nameEn)}">${faceHtml(col, false)}</button></th>`;
  }
  h += '<th class="total-head">合算<br>勝率</th></tr></thead><tbody>';
  for (const row of cols) {
    h += `<tr class="${extra && row === extra ? 'extra-row' : ''}"><th class="row-head"><button data-action="open-deck" data-key="${esc(row.key)}" aria-label="${esc(row.nameJp || row.nameEn)}">${faceHtml(row, false)}</button></th>`;
    let tw = 0, tl = 0;
    for (const col of cols) {
      if (col === row) { h += '<td class="cell self">—</td>'; continue; }
      const m = row._match.get(col.key) || { w: 0, l: 0, d: 0 };
      tw += m.w || 0; tl += m.l || 0;
      const rate = winRateOf(m);
      const few = gamesOf(m) < 10;
      const sel = S.matrixSel && S.matrixSel.row === row.key && S.matrixSel.col === col.key;
      h += `<td class="cell ${few ? 'few' : ''} ${sel ? 'sel' : ''}" data-action="matrix-cell" data-row="${esc(row.key)}" data-col="${esc(col.key)}">` +
        (rate == null ? '<div class="pct">—</div>'
          : `<div class="sym">${symSvg(symFor(rate), 14)}</div><div class="pct">${Math.round(rate)}%</div>`) + '</td>';
    }
    const trate = (tw + tl) ? (tw / (tw + tl)) * 100 : null;
    h += '<td class="cell total-cell">' + (trate == null ? '—'
      : `<div class="sym">${symSvg(symFor(trate), 14)}</div><div class="pct">${pct1(trate)}</div>`) + '</td></tr>';
  }
  h += '</tbody></table></div>';
  h += '<div class="matrix-legend">' +
    `<span class="sym">${symSvg('dbl', 14)}</span>65%以上` +
    `<span class="sym">${symSvg('circ', 14)}</span>55%以上65%未満` +
    `<span class="sym">${symSvg('tri', 14)}</span>45%以上55%未満` +
    `<span class="sym">${symSvg('triF', 14)}</span>35%以上45%未満` +
    `<span class="sym">${symSvg('cross', 14)}</span>35%未満` +
    '<br>斜線＋破線枠は10戦未満（参考値）。合算勝率は表示中の他デッキとの合計。</div>';
  return h;
}

/* ---------------- detail: build editor ---------------- */
function getBuild(deck) {
  const key = S.envKey + '|' + deck.key;
  if (!S.builds.has(key)) {
    const cards = new Map(), order = [];
    for (const c of deck.rep?.cards || []) {
      const id = cardId(c);
      registerCard(c);
      cards.set(id, { card: c, count: c.count || 1 });
      order.push(id);
    }
    S.builds.set(key, {
      cards, order,
      energy: new Set((deck.energy || []).filter(jp => energyByJp[jp])),
      origEnergy: [...(deck.energy || [])],
    });
  }
  return S.builds.get(key);
}
function buildTotal(build) {
  let t = 0; for (const e of build.cards.values()) t += e.count; return t;
}
function sameNameCount(build, card, exceptId) {
  let t = 0;
  for (const [id, e] of build.cards) {
    if (id !== exceptId && (e.card.nameEn || e.card.nameJp) === (card.nameEn || card.nameJp)) t += e.count;
  }
  return t;
}
function setBuildCount(deck, card, delta) {
  const build = getBuild(deck);
  const id = cardId(card);
  registerCard(card);
  if (!build.cards.has(id)) { build.cards.set(id, { card, count: 0 }); build.order.push(id); }
  const entry = build.cards.get(id);
  let next = entry.count + delta;
  next = Math.max(0, Math.min(2, next));
  // 同名は印刷違いを含めて最大2枚
  const cap = 2 - sameNameCount(build, card, id);
  next = Math.min(next, Math.max(entry.count, cap));
  entry.count = next;
  renderDetailBody();
  if (S.zoom) renderZoom();
}
function stepperHtml(deck, card) {
  const build = getBuild(deck);
  const entry = build.cards.get(cardId(card));
  const count = entry ? entry.count : 0;
  const cap = 2 - sameNameCount(build, card, cardId(card));
  const canPlus = count < 2 && count < cap;
  return `<div class="stepper">
    <button data-action="step" data-delta="-1" data-card="${esc(cardId(card))}" ${count <= 0 ? 'disabled' : ''} aria-label="減らす">−</button>
    <span class="cnt">${count}</span>
    <button data-action="step" data-delta="1" data-card="${esc(cardId(card))}" ${canPlus ? '' : 'disabled'} aria-label="増やす">+</button>
  </div>`;
}
function adoptLine(card) {
  const parts = [];
  if (card.adoptPct != null) parts.push('採用 ' + pct1(card.adoptPct));
  if (card.avg != null) parts.push('平均 ' + (Math.round(card.avg * 10) / 10) + '枚');
  return parts.length ? `<div class="adopt">${parts.join('<br>')}</div>` : '';
}
function buildHtml(deck) {
  const build = getBuild(deck);
  const rep = deck.rep || {};
  let h = '<div class="section"><h2>代表構築</h2>';
  if (rep.tournament) {
    h += `<div class="rep-meta">${esc(rep.tournament)}${rep.date ? '（' + esc(rep.date) + '）' : ''} ` +
      `${rep.placing != null ? rep.placing + '位' : ''}${rep.players ? ' / ' + rep.players + '人' : ''}` +
      `${rep.player ? ' ・ ' + esc(rep.player) : ''}` +
      `${rep.wins != null ? ` ・ ${rep.wins}勝${rep.losses}敗${rep.ties ? rep.ties + '分' : ''}` : ''}</div>`;
  }
  h += '<div class="card-grid">';
  for (const id of build.order) {
    const { card, count } = build.cards.get(id);
    h += `<div class="grid-card ${count === 0 ? 'zero' : ''}">${cardImgHtml(card, '', true)}
      <div class="cname">${esc(card.nameJp || card.nameEn)}</div>
      ${adoptLine(card)}${stepperHtml(deck, card)}</div>`;
  }
  h += '</div>';
  h += buildBarHtml(deck, build);
  h += candidatesHtml(deck, build);
  h += '</div>';
  return h;
}
function buildBarHtml(deck, build) {
  const total = buildTotal(build);
  const pct = Math.min(100, (total / 20) * 100);
  const cls = total === 20 ? 'full' : total > 20 ? 'over' : '';
  const canQr = total === 20 && build.energy.size >= 1 && build.energy.size <= 3;
  let h = `<div class="build-bar"><div class="row1">
    <div class="build-total"><span class="${total > 20 ? 'over' : ''}">${total}</span> / 20枚</div>
    <div class="progress"><i class="${cls}" style="width:${pct}%"></i></div>
  </div><div class="energy-pick" role="group" aria-label="エネルギー選択（1〜3種）">`;
  for (const e of ENERGY) {
    h += `<button class="${build.energy.has(e.jp) ? 'on' : ''}" data-action="energy" data-jp="${e.jp}" aria-pressed="${build.energy.has(e.jp)}">
      <img src="assets/energy-${e.file}.png" alt="">${e.jp}</button>`;
  }
  h += `</div><div class="build-actions">
    <button class="btn" data-action="reset-build">戻す</button>
    <button class="btn primary" data-action="make-qr" ${canQr ? '' : 'disabled'}>QRコード生成</button>
  </div><div id="qr-area"></div></div>`;
  return h;
}
function candRowHtml(deck, card, sub) {
  const build = getBuild(deck);
  const entry = build.cards.get(cardId(card));
  const count = entry ? entry.count : 0;
  const cap = 2 - sameNameCount(build, card, cardId(card));
  const canPlus = count < 2 && count < cap;
  return `<div class="cand-row">${cardImgHtml(card, '', true)}
    <div class="cinfo"><div class="cname">${esc(card.nameJp || card.nameEn)}</div>
    <div class="csub">${sub}${count ? ` ・ 構築内 ${count}枚` : ''}</div></div>
    <button class="add-btn" data-action="step" data-delta="1" data-card="${esc(cardId(card))}" ${canPlus ? '' : 'disabled'} aria-label="追加">+</button>
  </div>`;
}
function candidatesHtml(deck, build) {
  let h = '';
  const grow = (deck.rep?.cards || []).filter(c => c.count === 1 && c.avg != null && c.avg >= 1.5);
  const others = [...(deck.others || []), ...grow].sort((a, b) => (b.adoptPct ?? 0) - (a.adoptPct ?? 0));
  if (others.length) {
    h += '<div class="section"><h2>入れ替え候補</h2>';
    for (const c of others) {
      registerCard(c);
      const sub = [c.adoptPct != null ? '採用 ' + pct1(c.adoptPct) : '', c.avg != null ? '平均 ' + (Math.round(c.avg * 10) / 10) + '枚' : ''].filter(Boolean).join(' ・ ');
      h += candRowHtml(deck, c, sub);
    }
    h += '</div>';
  }
  const cut = [...(deck.cut || [])].filter(c => (c.adoptPct ?? 0) <= 90 || (c.avg != null && c.count != null && c.avg <= c.count - 0.5)).sort((a, b) => (a.adoptPct ?? 0) - (b.adoptPct ?? 0));
  if (cut.length) {
    h += '<div class="section"><h2>抜く候補</h2>';
    for (const c of cut) {
      registerCard(c);
      const sub = [c.adoptPct != null ? '採用 ' + pct1(c.adoptPct) : '', c.avg != null ? '平均 ' + (Math.round(c.avg * 10) / 10) + '枚' : ''].filter(Boolean).join(' ・ ');
      // 抜く候補は構築内なら − で減らせる
      const entry = build.cards.get(cardId(c));
      const count = entry ? entry.count : 0;
      h += `<div class="cand-row">${cardImgHtml(c, '', true)}
        <div class="cinfo"><div class="cname">${esc(c.nameJp || c.nameEn)}</div>
        <div class="csub">${sub}${count ? ` ・ 構築内 ${count}枚` : ''}</div></div>
        <button class="add-btn" data-action="step" data-delta="-1" data-card="${esc(cardId(c))}" ${count > 0 ? '' : 'disabled'} aria-label="減らす">−</button>
      </div>`;
    }
    h += '</div>';
  }
  h += `<div class="section"><h2>その他のカード</h2>
    <div class="cand-search"><div class="search-box">
      <input id="cand-search" type="search" placeholder="カード名で検索（ひらがな可）" value="${esc(S.candQuery)}" autocomplete="off">
      ${S.candQuery ? '<button class="search-clear" data-action="clear-cand" aria-label="検索をクリア">×</button>' : ''}
    </div></div>
    <div id="cand-results"></div></div>`;
  return h;
}
function renderCandResults() {
  const el = $('#cand-results');
  if (!el || S.view !== 'detail') return;
  const deck = S.snap?._byKey.get(S.deckKey);
  if (!deck) return;
  const q = normalizeSearch(S.candQuery);
  if (!q) { el.innerHTML = ''; return; }
  if (!S.catalog) {
    el.innerHTML = '<div class="note">カード一覧を読み込み中…</div>';
    loadCatalog();
    return;
  }
  const hits = S.catalog.filter(c =>
    normalizeSearch(c.nameJp).includes(q) || normalizeSearch(c.nameEn).includes(q)).slice(0, 30);
  if (!hits.length) { el.innerHTML = '<div class="note">該当するカードがありません</div>'; return; }
  el.innerHTML = hits.map(c => {
    registerCard(c);
    const sub = [c.set && c.number != null ? esc(c.set) + '-' + esc(c.number) : '', c.kind === 'trainer' ? 'トレーナー' : 'ポケモン'].filter(Boolean).join(' ・ ');
    return candRowHtml(deck, c, sub);
  }).join('');
}

/* ---------------- detail: matchup ---------------- */
function matchupHtml(deck) {
  const rows = [];
  for (const m of deck.matchups || []) {
    const opp = S.snap._byKey.get(m.opponent);
    if (!opp || opp === deck) continue;
    rows.push({ opp, m, rate: winRateOf(m), games: gamesOf(m) });
  }
  const fav = rows.filter(r => r.rate != null && r.rate >= 55).length;
  const unfav = rows.filter(r => r.rate != null && r.rate < 45).length;
  if (S.matchSort === 'games') rows.sort((a, b) => b.games - a.games);
  else rows.sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1));
  let h = `<div class="match-head">
    <div class="seg">
      <button data-action="match-sort" data-key="games" class="${S.matchSort === 'games' ? 'active' : ''}">試合数順</button>
      <button data-action="match-sort" data-key="win" class="${S.matchSort === 'win' ? 'active' : ''}">勝率順</button>
    </div>
    <div class="match-summary">有利 <span class="fav">${fav}件</span> ・ 不利 <span class="unfav">${unfav}件</span></div>
  </div>`;
  if (!rows.length) h += '<div class="empty-msg">対戦データがありません</div>';
  for (const { opp, m, rate, games } of rows) {
    h += `<button class="deck-row" data-action="open-deck" data-key="${esc(opp.key)}">
      ${faceHtml(opp, true)}
      ${energyColHtml(opp)}
      <div class="deck-main">
        <div class="deck-name">${esc(opp.nameJp || opp.nameEn)}</div>
        <div class="deck-sub"><span>使用率 <b>${pct1(opp.sharePct)}</b></span><span>${games}戦</span></div>
      </div>
      <div class="win-cell">
        <div class="win-head">${games < 10 ? '<span class="badge-ref">参考値</span>' : ''}<span class="win-pct">${pct1(rate)}</span></div>
        ${winBarHtml(rate ?? 0)}
        <div class="win-record">${m.w}勝 ${m.l}敗 ${m.d}分</div>
      </div>
    </button>`;
  }
  return h;
}

/* ---------------- zoom ---------------- */
function renderZoom() {
  const el = $('#zoom');
  if (!S.zoom) { el.hidden = true; el.innerHTML = ''; return; }
  const card = S.zoom.card;
  const deck = S.view === 'detail' ? S.snap?._byKey.get(S.deckKey) : null;
  el.hidden = false;
  el.innerHTML = `<div class="zoom-box">
    ${cardImgHtml(card, '', false)}
    <div class="zoom-name">${esc(card.nameJp || card.nameEn)}</div>
    <div class="zoom-sub">${esc(card.nameEn || '')}${card.set && card.number != null ? ' ・ ' + esc(card.set) + '-' + esc(card.number) : ''}${card.adoptPct != null ? ' ・ 採用 ' + pct1(card.adoptPct) : ''}</div>
    ${deck ? stepperHtml(deck, card) : ''}
    <br><button class="zoom-close" data-action="close-zoom">閉じる</button>
  </div>`;
}

function closeZoom() {
  if (historyReady && history.state && history.state.zoomId) { history.back(); return; }
  S.zoom = null; renderZoom();
}
/* ---------------- render / events ---------------- */
function render() {
  $('#topbar').innerHTML = headerHtml();
  const main = $('#main');
  if (S.loading) {
    main.innerHTML = '<div class="skeleton">' + '<div class="sk-row"><div class="sk-card"></div><div class="sk-lines"><div class="sk-line w60"></div><div class="sk-line w40"></div></div><div class="sk-num"></div></div>'.repeat(8) + '</div>';
  } else if (S.view === 'detail' && S.snap) {
    renderDetailBody();
  } else {
    main.innerHTML = rankingHtml();
  }
  updateSearchCount();
  onScroll();
}
function renderDetailBody() {
  const deck = S.snap?._byKey.get(S.deckKey);
  if (!deck) { S.view = 'ranking'; render(); return; }
  $('#main').innerHTML = S.detailTab === 'build' ? buildHtml(deck) : matchupHtml(deck);
  if (S.detailTab === 'build') renderCandResults();
}
function openDeck(key) {
  if (!S.snap?._byKey.has(key)) return;
  if (S.view === 'detail' && S.deckKey && S.deckKey !== key) S.detailStack.push(S.deckKey);
  S.view = 'detail'; S.deckKey = key; S.detailTab = 'build'; S.candQuery = ''; S.zoom = null;
  pushHistory();
  render();
  window.scrollTo(0, 0);
}
function goBack() {
  if (historyReady) { history.back(); return; }
  if (S.detailStack.length) {
    S.deckKey = S.detailStack.pop();
    S.detailTab = 'build'; S.candQuery = '';
    render(); window.scrollTo(0, 0);
  } else {
    S.view = 'ranking'; S.deckKey = null;
    render(); window.scrollTo(0, 0);
  }
}
function onScroll() {
  const bar = $('#topbar');
  bar.classList.remove('shrunk');
}
let scrollTick = false;
window.addEventListener('scroll', () => {
  if (scrollTick) return;
  scrollTick = true;
  requestAnimationFrame(() => { scrollTick = false; onScroll(); });
}, { passive: true });

document.addEventListener('click', e => {
  const zoomEl = e.target.closest('[data-zoom]');
  const actEl = e.target.closest('[data-action]');
  // カード画像タップは拡大（行タップより優先）。ただしステッパー等のボタンは除く
  if (zoomEl && (!actEl || actEl.contains(zoomEl))) {
    const card = cardRegistry.get(zoomEl.dataset.zoom);
    if (card) { S.zoom = { card }; pushHistory(); renderZoom(); return; }
  }
  if (e.target.id === 'zoom') { closeZoom(); return; }
  if (!actEl) return;
  const action = actEl.dataset.action;
  const deck = S.snap?._byKey.get(S.deckKey);
  switch (action) {
    case 'env': if (actEl.dataset.key && actEl.dataset.key !== S.envKey) selectEnv(actEl.dataset.key); break;
    case 'refresh': refreshData(); break;
    case 'tab':
      if (S.tab === actEl.dataset.key && S.view === 'ranking') break;
      S.tab = actEl.dataset.key; S.view = 'ranking'; S.deckKey = null; S.detailStack = []; S.zoom = null;
      pushHistory();
      if (S.tab === 'prizes') loadPrizes();
      render(); window.scrollTo(0, 0); break;
    case 'prize-toggle': {
      const id = actEl.dataset.key;
      if (S.prizeOpen.has(id)) S.prizeOpen.delete(id); else S.prizeOpen.add(id);
      $('#main').innerHTML = prizesHtml();
      break;
    }
    case 'clear-query': S.query = ''; render(); break;
    case 'open-deck': openDeck(actEl.dataset.key); break;
    case 'back': goBack(); break;
    case 'detail-tab': if (S.detailTab !== actEl.dataset.key) { S.detailTab = actEl.dataset.key; pushHistory(); render(); window.scrollTo(0, 0); } break;
    case 'match-sort': if (S.matchSort !== actEl.dataset.key) { S.matchSort = actEl.dataset.key; pushHistory(); renderDetailBody(); } break;
    case 'matrix-cell':
      S.matrixSel = { row: actEl.dataset.row, col: actEl.dataset.col };
      $('#main').innerHTML = matrixHtml(); break;
    case 'step': {
      const card = cardRegistry.get(actEl.dataset.card);
      if (deck && card) setBuildCount(deck, card, Number(actEl.dataset.delta));
      break;
    }
    case 'energy': {
      if (!deck) break;
      const build = getBuild(deck);
      const jp = actEl.dataset.jp;
      if (build.energy.has(jp)) { if (build.energy.size > 1) build.energy.delete(jp); }
      else if (build.energy.size < 3) build.energy.add(jp);
      renderDetailBody();
      break;
    }
    case 'reset-build': {
      if (!deck) break;
      S.builds.delete(S.envKey + '|' + deck.key);
      renderDetailBody();
      break;
    }
    case 'make-qr': if (deck) makeQr(deck); break;
    case 'clear-cand': S.candQuery = ''; renderDetailBody(); break;
    case 'close-zoom': closeZoom(); break;
    case 'save-qr': saveQrPng(); break;
    case 'matrix-jump': {
      if (!deck) break;
      const top10 = S.snap._sorted.share.slice(0, 10).some(d => d.key === deck.key);
      S.matrixExtra = top10 ? '' : deck.key;
      S.matrixSel = null; S.view = 'ranking'; S.tab = 'matrix'; S.deckKey = null; S.detailStack = []; S.zoom = null;
      pushHistory();
      render(); window.scrollTo(0, 0);
      break;
    }
    case 'matrix-extra-toggle': S.matrixExtraOpen = !S.matrixExtraOpen; $('#main').innerHTML = rankingHtml(); break;
    case 'matrix-extra-pick': S.matrixExtra = actEl.dataset.key || ''; S.matrixExtraOpen = false; S.matrixSel = null; $('#main').innerHTML = rankingHtml(); break;
    case 'close-qr': { const a = $('#qr-area'); if (a) a.innerHTML = ''; break; }
    default: break;
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'deck-search') {
    S.query = e.target.value;
    $('#main').innerHTML = rankingHtml();
    updateSearchCount();
    // クリアボタンの表示切替だけヘッダーを部分更新（フォーカス維持）
    const box = e.target.closest('.search-box');
    const hasClear = box.querySelector('.search-clear');
    if (S.query && !hasClear) {
      const b = document.createElement('button');
      b.className = 'search-clear'; b.dataset.action = 'clear-query';
      b.setAttribute('aria-label', '検索をクリア'); b.textContent = '×';
      box.appendChild(b);
    } else if (!S.query && hasClear) hasClear.remove();
  }
  if (e.target.id === 'cand-search') {
    S.candQuery = e.target.value;
    if (S.candQuery && !S.catalog) loadCatalog();
    const box = e.target.closest('.search-box');
    const hasClear = box.querySelector('.search-clear');
    if (S.candQuery && !hasClear) {
      const b = document.createElement('button');
      b.className = 'search-clear'; b.dataset.action = 'clear-cand';
      b.setAttribute('aria-label', '検索をクリア'); b.textContent = '×';
      box.appendChild(b);
    } else if (!S.candQuery && hasClear) hasClear.remove();
    renderCandResults();
  }
});
document.addEventListener('change', e => {
  if (e.target.id === 'past-select' && e.target.value) selectEnv(e.target.value);
  if (e.target.id === 'matrix-extra-select') { S.matrixExtra = e.target.value; S.matrixSel = null; $('#main').innerHTML = rankingHtml(); }
});
/* 画像フォールバック: imageJp → imageEn → 名前タイル */
document.addEventListener('error', e => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement)) return;
  if (img.dataset.fallback) { img.src = img.dataset.fallback; delete img.dataset.fallback; return; }
  const tile = document.createElement('div');
  tile.className = 'card-tile';
  tile.textContent = img.dataset.name || img.alt || '?';
  img.replaceWith(tile);
}, true);

/* ---------------- QR payload ----------------
   形式: [トレーナー区画][ポケモン区画][エネルギー区画] をbase64化した文字列。
   カード区画: 1バイト件数 + 各カード qrNr×10 の3バイトbig-endian（区画内昇順、重複は枚数分）
   エネルギー区画: 1バイト件数 + エネルギーID（草1炎2水3雷4超5闘6悪7鋼8、昇順） */
function buildQrPayload(build) {
  const trainers = [], pokemons = [];
  for (const { card, count } of build.cards.values()) {
    if (!count) continue;
    if (card.qrNr == null) return { error: `「${card.nameJp || card.nameEn}」のQR用番号が未登録のため生成できません` };
    const list = card.kind === 'trainer' ? trainers : pokemons;
    for (let i = 0; i < count; i++) list.push(card.qrNr);
  }
  trainers.sort((a, b) => a - b);
  pokemons.sort((a, b) => a - b);
  const energyIds = [...build.energy].map(jp => energyByJp[jp].id).sort((a, b) => a - b);
  const bytes = [];
  for (const list of [trainers, pokemons]) {
    bytes.push(list.length);
    for (const nr of list) {
      const v = nr * 10;
      bytes.push((v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff);
    }
  }
  bytes.push(energyIds.length, ...energyIds);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return { text: btoa(bin), bytes };
}
let lastQrCanvas = null;
function makeQr(deck) {
  const build = getBuild(deck);
  const area = $('#qr-area');
  if (!area) return;
  const { text, error } = buildQrPayload(build);
  if (error) { area.innerHTML = `<div class="note" style="color:var(--bad)">${esc(error)}</div>`; return; }
  const matrix = qrEncode(text);
  const scale = 8, quiet = 4;
  const size = (matrix.length + quiet * 2) * scale;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#000';
  matrix.forEach((row, y) => row.forEach((v, x) => {
    if (v) ctx.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale);
  }));
  lastQrCanvas = canvas;
  area.innerHTML = '<div class="qr-area"></div>';
  const box = area.querySelector('.qr-area');
  box.appendChild(canvas);
  const actions = document.createElement('div');
  actions.className = 'build-actions';
  actions.innerHTML = '<button class="btn" data-action="close-qr">閉じる</button>' +
    '<button class="btn primary" data-action="save-qr">PNG保存</button>';
  box.appendChild(actions);
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
function saveQrPng() {
  if (!lastQrCanvas) return;
  const a = document.createElement('a');
  a.href = lastQrCanvas.toDataURL('image/png');
  a.download = 'pokepoke-deck-qr.png';
  a.click();
}

/* ---------------- QR encoder (自前実装) ----------------
   バイトモード・誤り訂正レベルM・バージョン1〜10・マスクはペナルティ最小を選択。
   外部ライブラリ不使用（CDN依存回避のため）。 */
const QR_EC_M = { // version: [ブロックあたりECコードワード数, [[グループ1ブロック数, グループ1データCW/ブロック], [グループ2...]]]
  1: [10, [[1, 16]]], 2: [16, [[1, 28]]], 3: [26, [[1, 44]]], 4: [18, [[2, 32]]],
  5: [24, [[2, 43]]], 6: [16, [[4, 27]]], 7: [18, [[4, 31]]], 8: [22, [[2, 38], [2, 39]]],
  9: [22, [[3, 36], [2, 37]]], 10: [26, [[4, 43], [1, 44]]],
};
const QR_ALIGN = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50] };
const QR_REMAINDER = { 1: 0, 2: 7, 3: 7, 4: 7, 5: 7, 6: 7, 7: 0, 8: 0, 9: 0, 10: 0 };
const GF_EXP = new Array(512), GF_LOG = new Array(256);
(function initGf() {
  let x = 1;
  for (let i = 0; i < 255; i++) { GF_EXP[i] = x; GF_LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();
const gfMul = (a, b) => (a && b) ? GF_EXP[GF_LOG[a] + GF_LOG[b]] : 0;
function rsGenerator(deg) {
  let poly = [1];
  for (let i = 0; i < deg; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= gfMul(poly[j], GF_EXP[i]);
      next[j + 1] ^= poly[j];
    }
    poly = next;
  }
  return poly; // 降べき順
}
function rsEncode(data, ecLen) {
  const gen = rsGenerator(ecLen);
  const res = new Array(ecLen).fill(0);
  for (const b of data) {
    const factor = b ^ res.shift();
    res.push(0);
    for (let i = 0; i < ecLen; i++) res[i] ^= gfMul(gen[ecLen - 1 - i], factor);
  }
  return res;
}
function qrDataCodewords(bytes, version) {
  const [, groups] = QR_EC_M[version];
  const totalData = groups.reduce((a, [n, d]) => a + n * d, 0);
  const bits = [];
  const push = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
  push(0b0100, 4); // バイトモード
  push(bytes.length, version >= 10 ? 16 : 8);
  for (const b of bytes) push(b, 8);
  const cap = totalData * 8;
  push(0, Math.min(4, cap - bits.length)); // 終端
  while (bits.length % 8) bits.push(0);
  const out = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0; for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    out.push(v);
  }
  for (let i = 0; out.length < totalData; i++) out.push(i % 2 ? 0x11 : 0xec);
  return out;
}
function qrInterleave(dataCw, version) {
  const [ecLen, groups] = QR_EC_M[version];
  const blocks = [];
  let pos = 0;
  for (const [n, d] of groups) {
    for (let i = 0; i < n; i++) {
      const data = dataCw.slice(pos, pos + d); pos += d;
      blocks.push({ data, ec: rsEncode(data, ecLen) });
    }
  }
  const out = [];
  const maxData = Math.max(...blocks.map(b => b.data.length));
  for (let i = 0; i < maxData; i++) for (const b of blocks) if (i < b.data.length) out.push(b.data[i]);
  for (let i = 0; i < ecLen; i++) for (const b of blocks) out.push(b.ec[i]);
  return out;
}
function qrEncode(text) {
  const bytes = [...new TextEncoder().encode(text)];
  let version = 0;
  for (let v = 1; v <= 10; v++) {
    const [, groups] = QR_EC_M[v];
    const totalData = groups.reduce((a, [n, d]) => a + n * d, 0);
    const headerBits = 4 + (v >= 10 ? 16 : 8);
    if (headerBits + bytes.length * 8 <= totalData * 8) { version = v; break; }
  }
  if (!version) throw new Error('QR payload too long');
  const codewords = qrInterleave(qrDataCodewords(bytes, version), version);
  const bits = [];
  for (const cw of codewords) for (let i = 7; i >= 0; i--) bits.push((cw >> i) & 1);
  for (let i = 0; i < QR_REMAINDER[version]; i++) bits.push(0);

  const size = version * 4 + 17;
  // 機能モジュール配置
  const base = Array.from({ length: size }, () => new Array(size).fill(null));
  const set = (x, y, v) => { if (x >= 0 && x < size && y >= 0 && y < size) base[y][x] = v; };
  const finder = (cx, cy) => {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const d = Math.max(Math.abs(dx), Math.abs(dy));
      set(cx + dx, cy + dy, d !== 2 && d !== 4 ? 1 : 0);
    }
  };
  finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
  for (let i = 8; i < size - 8; i++) {
    set(i, 6, i % 2 === 0 ? 1 : 0);
    set(6, i, i % 2 === 0 ? 1 : 0);
  }
  const centers = QR_ALIGN[version];
  for (const cy of centers) for (const cx of centers) {
    if ((cx === 6 && cy === 6) || (cx === 6 && cy === size - 7) || (cx === size - 7 && cy === 6)) continue;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1 ? 1 : 0);
    }
  }
  set(8, size - 8, 1); // ダークモジュール
  // フォーマット情報・バージョン情報の予約
  for (let i = 0; i < 9; i++) { if (base[8][i] === null) base[8][i] = 0; if (base[i][8] === null) base[i][8] = 0; }
  for (let i = 0; i < 8; i++) { base[8][size - 1 - i] = 0; base[size - 1 - i][8] = 0; }
  if (version >= 7) {
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) {
      base[i][size - 11 + j] = 0; base[size - 11 + j][i] = 0;
    }
  }
  // データ配置（右下からジグザグ）
  let bitPos = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (base[y][x] === null) {
          base[y][x] = bitPos < bits.length ? bits[bitPos++] : 0;
          base[y][x] |= 2; // データモジュール印（マスク対象）
        }
      }
    }
  }
  const maskFn = [
    (x, y) => (x + y) % 2 === 0,
    (x, y) => y % 2 === 0,
    (x, y) => x % 3 === 0,
    (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
    (x, y) => { const p = x * y; return p % 2 + p % 3 === 0; },
    (x, y) => { const p = x * y; return (p % 2 + p % 3) % 2 === 0; },
    (x, y) => ((x + y) % 2 + (x * y) % 3) % 2 === 0,
  ];
  function applyMaskAndFormat(mask) {
    const m = base.map(row => row.map(v => v & 1));
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if ((base[y][x] & 2) && maskFn[mask](x, y)) m[y][x] ^= 1;
    }
    // フォーマット情報（ECレベルM=00）
    let data = mask; // (0b00 << 3) | mask
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
    const fmt = ((data << 10) | rem) ^ 0x5412;
    const fbit = i => (fmt >> i) & 1;
    for (let i = 0; i <= 5; i++) m[i][8] = fbit(i);
    m[7][8] = fbit(6); m[8][8] = fbit(7); m[8][7] = fbit(8);
    for (let i = 9; i < 15; i++) m[8][14 - i] = fbit(i);
    for (let i = 0; i < 8; i++) m[8][size - 1 - i] = fbit(i);
    for (let i = 8; i < 15; i++) m[size - 15 + i][8] = fbit(i);
    m[size - 8][8] = 1; // ダークモジュール
    if (version >= 7) {
      let vrem = version;
      for (let i = 0; i < 12; i++) vrem = (vrem << 1) ^ ((vrem >> 11) * 0x1f25);
      const vinfo = (version << 12) | vrem;
      for (let i = 0; i < 18; i++) {
        const bit = (vinfo >> i) & 1;
        m[Math.floor(i / 3)][size - 11 + (i % 3)] = bit;
        m[size - 11 + (i % 3)][Math.floor(i / 3)] = bit;
      }
    }
    return m;
  }
  function penalty(m) {
    let score = 0;
    const lines = [];
    for (let y = 0; y < size; y++) lines.push(m[y]);
    for (let x = 0; x < size; x++) lines.push(m.map(r => r[x]));
    for (const line of lines) {
      let run = 1;
      for (let i = 1; i <= size; i++) {
        if (i < size && line[i] === line[i - 1]) run++;
        else { if (run >= 5) score += 3 + (run - 5); run = 1; }
      }
      for (let i = 0; i + 7 <= size; i++) {
        const p = line.slice(i, i + 7).join('');
        if (p === '1011101') {
          const before = line.slice(Math.max(0, i - 4), i).every(v => v === 0) && i >= 4 || i === 0;
          const after = line.slice(i + 7, i + 11).every(v => v === 0) && i + 11 <= size || i + 7 === size;
          if (before || after) score += 40;
        }
      }
    }
    for (let y = 0; y + 1 < size; y++) for (let x = 0; x + 1 < size; x++) {
      if (m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) score += 3;
    }
    let dark = 0;
    for (const row of m) for (const v of row) dark += v;
    const ratio = (dark * 100) / (size * size);
    score += Math.floor(Math.abs(ratio - 50) / 5) * 10;
    return score;
  }
  let best = null, bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const m = applyMaskAndFormat(mask);
    const s = penalty(m);
    if (s < bestScore) { bestScore = s; best = m; }
  }
  return best;
}

/* ---------------- init ---------------- */
async function init() {
  render();
  await loadIndex(false);
  historyReady = true;
  replaceHistory();
  if (S.envKey) {
    const snap = await loadSnapshot(S.envKey, false);
    S.snap = (snap && snap !== 'unavailable') ? snap : null;
  }
  S.loading = false;
  render();
}
if (typeof document !== 'undefined' && document.getElementById && document.getElementById('topbar')) {
  init();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
  }
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { qrEncode, buildQrPayload, normalizeSearch };
}
