'use strict';
/* ポケポケデッキ検索 (GitHub Pages版) フロントエンド
   データは data/index.json / data/env-{key}.json / data/cards.json を読むだけの静的アプリ。
   QRコード生成は下部の自前実装。読み取りは BarcodeDetector 優先、無ければ同梱 jsQR (Apache-2.0) を遅延読み込み。 */

const ENERGY = [
  { jp: '草', id: 1, file: 'grass', en: 'Grass' },
  { jp: '炎', id: 2, file: 'fire', en: 'Fire' },
  { jp: '水', id: 3, file: 'water', en: 'Water' },
  { jp: '雷', id: 4, file: 'lightning', en: 'Lightning' },
  { jp: '超', id: 5, file: 'psychic', en: 'Psychic' },
  { jp: '闘', id: 6, file: 'fighting', en: 'Fighting' },
  { jp: '悪', id: 7, file: 'darkness', en: 'Darkness' },
  { jp: '鋼', id: 8, file: 'metal', en: 'Metal' },
];
const energyByJp = Object.fromEntries(ENERGY.map(e => [e.jp, e]));

/* ---------------- i18n (日本語 / English) ---------------- */
const STR = {
  ja: {
    title: 'ポケポケデッキ検索', refresh: '更新', home: 'ホームに戻る', homeBtn: 'ホーム', pastEnv: '過去の環境', currentEnv: '現在の環境',
    last7: '直近7日', notGenerated: '（未生成）', tournaments: n => n + '大会', players: n => n + '人',
    updated: '更新', refreshedMsg: '最新データに更新しました', limitlessResults: 'Limitless大会結果', top4: 'ベスト4', entries: n => n + '件',
    tabShare: '使用率順', tabWin: '勝率順', tabExp: '期待勝率順', tabMatrix: 'マトリクス', tabPrizes: '最新入賞',
    deckSearchPh: 'デッキ名で検索（ひらがな可）', clearSearch: '検索をクリア',
    share: '使用率', winRate: '勝率', expWin: '環境期待勝率', expected: '期待', expWinShort: '期待勝率', ref: '参考値',
    rank: n => n + '位', back: '‹ 戻る',
    buildTab: '構築・入れ替え候補', matchTab: '相性表',
    noDecks: '該当するデッキがありません', tryOther: '検索条件を変えてみてください。',
    record: (w, l, d) => `${w}勝 ${l}敗 ${d}分`,
    countOf: (a, b) => `${a}件 / 全${b}件`, totalCount: b => `全${b}件`,
    loadFail: 'データを読み込めませんでした',
    loadFailSub: 'data/index.json がまだ生成されていないか、通信に失敗しています。',
    reload: '再読み込み', envNotGen: name => name + ' は未生成です',
    envNotGenSub: 'この環境の集計データはまだ生成されていません。他の環境を選んでください。',
    today: '今日', yesterday: '昨日',
    noPrizes: '最新入賞はまだありません', noPrizesSub: '昨日・今日の大会結果が集計されると表示されます。',
    cardsCount: n => n + '枚',
    addDeck: 'デッキ追加', none: 'なし', games: n => n + '戦',
    corner: '相手→<br>自分↓', totalWin: '合算<br>勝率',
    legend: '<br>斜線＋破線枠は10戦未満（参考値）。合算勝率は表示中の他デッキとの合計。',
    orMore: '%以上', range: (a, b) => `${a}%以上${b}%未満`, under: n => n + '%未満',
    repBuild: '代表構築', adopt: '採用', avg: '平均', inBuild: n => '構築内 ' + n + '枚',
    repListLabel: '入賞構築から選ぶ', repBadge: '代表',
    repLoading: '入賞構築を読み込み中…',
    repNone: '入賞構築リストはまだありません。次回の自動集計後に表示されます。',
    repFail: '入賞構築リストを読み込めませんでした。もう一度開いてみてください。',
    buildWin: '構築勝率', listsPrize: (l, pr) => `使用${l}・入賞${pr}`,
    placingOf: (players, placing) => `${players}人中${placing}位`,
    energyPick: 'エネルギー選択（1〜3種）', reset: '戻す', makeQr: 'QRコード生成',
    candidates: '入れ替え候補', cutCandidates: '抜く候補', otherCards: 'その他のカード',
    cardSearchPh: 'カード名で検索（ひらがな可）', loadingCards: 'カード一覧を読み込み中…',
    noCards: '該当するカードがありません', trainer: 'トレーナー', pokemon: 'ポケモン',
    byGames: '試合数順', byWin: '勝率順', favored: '有利', unfavored: '不利', matchCount: n => n + '件',
    noMatchData: '対戦データがありません', close: '閉じる', savePng: 'PNG保存', qrLongPress: 'QRを長押しでも保存できます',
    zoomLabel: name => name + 'を拡大', energyAlt: name => name + 'エネルギー',
    decrease: '減らす', increase: '増やす', add: '追加',
    qrError: name => `「${name}」のQR用番号が未登録のため生成できません`,
    mypage: 'マイページ', profile: 'プロフィール', overallWin: '総合勝率',
    myDecks: '自分のデッキ', newDeck: '＋ 新規登録', noMyDecks: 'まだデッキがありません',
    noMyDecksSub: 'ランキングの☆、新規登録、または構築画面から保存できます。',
    recordMatch: '戦績を記録', win: '勝ち', lose: '負け', draw: '引き分け',
    opponent: '相手デッキ', oppSearchPh: '相手デッキを検索', other: 'その他',
    oppMemoPh: '相手デッキ名（メモ）', recorded: '記録しました',
    deckNamePh: 'デッキ名', save: '保存', saveToMy: 'マイページに保存',
    edit: '編集', deleteDeck: 'デッキを削除', confirmDeleteDeck: 'このデッキと戦績を削除しますか？',
    matchupTable: '相手別相性', history: '対戦履歴', noMatches: 'まだ対戦記録がありません',
    settings: '設定', appVersion: 'バージョン', language: '言語', darkMode: 'ダークモード', exportData: 'エクスポート', importData: 'インポート',
    importConfirm: (d, m) => `デッキ${d}件・戦績${m}件を読み込みます。現在のデータは置き換わります。よろしいですか？`,
    importFail: '読み込めませんでした。ファイルを確認してください。',
    imported: '読み込みました', needName: 'デッキ名を入れてください',
    needCards: 'カードを1枚以上入れてください', deleteMatch: '記録を削除',
    decksCount: n => 'デッキ ' + n + '件', matchesCount: n => n + '戦',
    editDeck: 'デッキ編集', newDeckTitle: '新規デッキ登録', vs: 'vs',
    savedDeck: '保存しました', total: '合計', cardsInDeck: '構築',
    fav: 'お気に入り', favOn: '登録済み',
    favAdd: name => `「${name}」をお気に入りに登録`,
    favRemove: name => `「${name}」のお気に入りを解除`,
    confirmFavRemove: (name, n) => `「${name}」には戦績が${n}件あります。お気に入りを解除すると、デッキと戦績が削除されます。よろしいですか？`,
    exportImportNote: 'デッキと戦績はこの端末内に保存されています。機種変更やブラウザ変更の前にエクスポートし、新しい端末でインポートすると引き継げます。',
    myBadge: 'マイ', envDecks: '環境デッキ',
    myMatrixNote: '<br>「マイ」の行・列は自分の戦績から計算しています。',
    qrRegister: 'QRから登録',
    qrScanNote: 'ゲーム内のデッキQRコードを読み取ります。カメラで読み取るか、スクリーンショットなどの画像を選んでください。',
    qrCamera: 'カメラで読み取る', qrStopCamera: 'カメラを止める',
    qrFromImage: '画像から読み取る', qrScanning: 'QRコード全体が入るように映してください…',
    qrLoading: '読み取り中…', qrRescan: '読み直す',
    qrReadFail: 'QRコードを読み取れませんでした。明るい場所で、QR全体が大きく入るようにしてもう一度試してください。',
    qrNotDeck: 'このQRコードはポケポケのデッキQRではありません。デッキ画面のQRコードを読み取ってください。',
    qrUnknownCard: nr => `カード番号 ${nr} が未登録のため、このデッキは登録できません。新弾のカードかもしれません。`,
    qrCameraFail: 'カメラを使えませんでした。カメラの許可を確認するか、画像から読み取ってください。',
    qrPreview: '読み取ったデッキ', qrDeckName: 'QRデッキ',
    qrDuplicate: name => `同じ構築の「${name}」が既に登録されています。`,
    qrDuplicateConfirm: name => `同じ構築の「${name}」が既に登録されています。それでも別のデッキとして登録しますか？`,
    counterSearch: '対策検索', counterTitle: '対策検索',
    counterNote: '勝ちたい相手デッキを1〜3個選んでください',
    counterPickPh: '相手デッキを検索（ひらがな可）', counterSelected: '選択中の相手',
    counterPrompt: '相手を選ぶと、その相手に強いデッキを勝率順に表示します。',
    counterAvg: '平均勝率', counterNoData: 'データなし',
    counterRemove: name => `「${name}」を外す`,
    helpLabel: 'データと用語の説明', helpTitle: 'データと用語の説明',
    helpSections: [
      ['データについて', [
        'Limitlessの大会結果から6時間ごとに自動集計しています（2時・8時・14時・20時）',
        'デッキタイプの分け方はLimitless準拠です',
        '使用者10人未満のデッキは表示されません',
      ]],
      ['使用率', [
        'その環境の大会参加者のうち、そのデッキを使った人の割合です',
      ]],
      ['勝率', [
        '勝ち÷（勝ち＋負け＋引き分け）です。引き分けも分母に入ります',
      ]],
      ['環境期待勝率', [
        '対面ごとの勝率を、相手デッキの使用率に準じて重み付けしたものです',
        'よく当たるデッキに勝てるほど高くなります',
        '対面勝率は（勝ち＋1）÷（試合数＋2）で、1勝1敗分を足して50%に寄せています。試合数が少ない対面ほど50%に近づきます',
        'ミラーは50%として計算しています',
      ]],
      ['参考値', [
        '使用者19人以下、または30戦未満のデッキに付きます',
        'データが少ないので、数字をそのまま信じないでください',
      ]],
      ['代表構築', [
        '同じ構築で入賞している数・大会規模・勝率で選んでいます',
        '▼から同じデッキの入賞構築を切り替えて見られます',
      ]],
      ['入れ替え候補・抜く候補', [
        '入れ替え候補は代表構築にない採用カード全件です。代表構築1枚で平均1.5枚以上のカードも混ざります',
        '抜く候補は採用率90%以下、または平均枚数が代表構築より0.5枚以上少ないカードです',
      ]],
      ['相性マトリクス', [
        '◎65%以上、○55%以上65%未満、△45%以上55%未満、▲35%以上45%未満、×35%未満',
        '10戦未満は斜線＋破線で表示されます',
        '右端は合算勝率です',
      ]],
      ['対策検索', [
        'ランキングの検索欄横の「対策検索」から、勝ちたい相手デッキを1〜3個選べます',
        '選んだ相手全員への勝率が高い順にデッキを並べます。平均勝率は合計の勝ち÷（勝ち＋負け）で、引き分けは除きます',
        '並び順は試合数が少ない対面が上位に来すぎないよう、1勝1敗分を足して調整しています',
        '10戦未満の対面は参考値として薄く表示します。選んだ相手自身（ミラー）は結果から除きます',
      ]],
      ['マイページ', [
        'デッキと戦績はこの端末内に保存されています',
        '機種変更の前にエクスポートしてください',
      ]],
      ['ホーム画面への追加', [
        'iPhone（Safari）: 共有ボタン →「ホーム画面に追加」',
        'Android（Chrome）: メニュー（︙）→「ホーム画面に追加」',
        'ホーム画面から開くと、アプリのように使えます',
      ]],
    ],
  },
  en: {
    title: 'Poké Pocket Deck Search', refresh: 'Refresh', home: 'Back to home', homeBtn: 'Home', pastEnv: 'Past formats', currentEnv: 'Current format',
    last7: 'Last 7 days', notGenerated: ' (not generated)', tournaments: n => n + ' tournaments', players: n => n + ' players',
    updated: 'Updated', refreshedMsg: 'Updated to the latest data', limitlessResults: 'Limitless tournament results', top4: 'Top 4', entries: n => n + ' entries',
    tabShare: 'By usage', tabWin: 'By win rate', tabExp: 'By expected WR', tabMatrix: 'Matrix', tabPrizes: 'Latest Top 4',
    deckSearchPh: 'Search decks', clearSearch: 'Clear search',
    share: 'Usage', winRate: 'Win rate', expWin: 'Expected win rate', expected: 'Exp.', expWinShort: 'Exp. WR', ref: 'Ref.',
    rank: n => '#' + n, back: '‹ Back',
    buildTab: 'Build & swaps', matchTab: 'Matchups',
    noDecks: 'No decks found', tryOther: 'Try a different search.',
    record: (w, l, d) => `${w}W ${l}L ${d}D`,
    countOf: (a, b) => `${a} / ${b} decks`, totalCount: b => `${b} decks`,
    loadFail: 'Could not load data',
    loadFailSub: 'data/index.json may not be generated yet, or the connection failed.',
    reload: 'Reload', envNotGen: name => name + ' is not generated yet',
    envNotGenSub: 'Data for this format has not been generated yet. Please choose another format.',
    today: 'Today', yesterday: 'Yesterday',
    noPrizes: 'No recent Top 4 yet', noPrizesSub: 'Results from yesterday and today will appear here once aggregated.',
    cardsCount: n => '×' + n,
    addDeck: 'Add deck', none: 'None', games: n => n + ' games',
    corner: 'Opp. →<br>You ↓', totalWin: 'Total<br>WR',
    legend: '<br>Hatched / dashed cells: under 10 games (reference). Total WR is vs. the other decks shown.',
    orMore: '%+', range: (a, b) => `${a}–${b}%`, under: n => 'Under ' + n + '%',
    repBuild: 'Representative build', adopt: 'Usage', avg: 'Avg', inBuild: n => 'In build ×' + n,
    repListLabel: 'Choose a prize build', repBadge: 'Rep.',
    repLoading: 'Loading prize builds…',
    repNone: 'The prize build list is not available yet. It will appear after the next automatic update.',
    repFail: 'Could not load the prize build list. Please try opening it again.',
    buildWin: 'Build WR', listsPrize: (l, pr) => `${l} lists · ${pr} prizes`,
    placingOf: (players, placing) => `#${placing} of ${players}`,
    energyPick: 'Energy (choose 1–3)', reset: 'Reset', makeQr: 'Generate QR',
    candidates: 'Swap candidates', cutCandidates: 'Cut candidates', otherCards: 'Other cards',
    cardSearchPh: 'Search cards', loadingCards: 'Loading card list…',
    noCards: 'No cards found', trainer: 'Trainer', pokemon: 'Pokémon',
    byGames: 'By games', byWin: 'By win rate', favored: 'Favored', unfavored: 'Unfavored', matchCount: n => n,
    noMatchData: 'No matchup data', close: 'Close', savePng: 'Save PNG', qrLongPress: 'Long-press the QR code to save it',
    zoomLabel: name => 'Enlarge ' + name, energyAlt: name => name + ' Energy',
    decrease: 'Decrease', increase: 'Increase', add: 'Add',
    qrError: name => `Cannot generate QR: no QR number registered for "${name}"`,
    mypage: 'My Page', profile: 'Profile', overallWin: 'Overall win rate',
    myDecks: 'My decks', newDeck: '+ New deck', noMyDecks: 'No decks yet',
    noMyDecksSub: 'Tap ☆ in the ranking, create one, or save from a build screen.',
    recordMatch: 'Record a match', win: 'Win', lose: 'Loss', draw: 'Draw',
    opponent: 'Opponent deck', oppSearchPh: 'Search opponent deck', other: 'Other',
    oppMemoPh: 'Opponent deck name (memo)', recorded: 'Recorded',
    deckNamePh: 'Deck name', save: 'Save', saveToMy: 'Save: My Page',
    edit: 'Edit', deleteDeck: 'Delete deck', confirmDeleteDeck: 'Delete this deck and its match records?',
    matchupTable: 'Matchups by opponent', history: 'Match history', noMatches: 'No matches recorded yet',
    settings: 'Settings', appVersion: 'Version', language: 'Language', darkMode: 'Dark mode', exportData: 'Export', importData: 'Import',
    importConfirm: (d, m) => `Import ${d} decks and ${m} matches? Current data will be replaced.`,
    importFail: 'Could not import. Please check the file.',
    imported: 'Imported', needName: 'Please enter a deck name',
    needCards: 'Please add at least one card', deleteMatch: 'Delete record',
    decksCount: n => n + ' decks', matchesCount: n => n + ' games',
    editDeck: 'Edit deck', newDeckTitle: 'New deck', vs: 'vs',
    savedDeck: 'Saved', total: 'Total', cardsInDeck: 'Build',
    fav: 'Favorite', favOn: 'Saved',
    favAdd: name => `Add "${name}" to favorites`,
    favRemove: name => `Remove "${name}" from favorites`,
    confirmFavRemove: (name, n) => `"${name}" has ${n} match record${n === 1 ? '' : 's'}. Removing it from favorites will delete the deck and its records. Continue?`,
    exportImportNote: 'Your decks and records are stored on this device. Export before changing devices or browsers, then import on the new device to carry them over.',
    myBadge: 'MY', envDecks: 'Meta decks',
    myMatrixNote: '<br>The "MY" row/column is calculated from your own match records.',
    qrRegister: 'Register from QR',
    qrScanNote: 'Scan a deck QR code from the game, or choose an image such as a screenshot.',
    qrCamera: 'Scan with camera', qrStopCamera: 'Stop camera',
    qrFromImage: 'Read from image', qrScanning: 'Fit the whole QR code in the frame…',
    qrLoading: 'Reading…', qrRescan: 'Scan again',
    qrReadFail: 'Could not read a QR code. Try again in good light with the whole QR code large in the frame.',
    qrNotDeck: 'This QR code is not a Poké Pocket deck QR code. Please scan the QR code from a deck screen.',
    qrUnknownCard: nr => `Card number ${nr} is not registered yet, so this deck cannot be saved. It may be from a new expansion.`,
    qrCameraFail: 'Could not use the camera. Check camera permission, or read from an image instead.',
    qrPreview: 'Scanned deck', qrDeckName: 'QR deck',
    qrDuplicate: name => `A deck with the same build, "${name}", is already registered.`,
    qrDuplicateConfirm: name => `A deck with the same build, "${name}", is already registered. Register it as a separate deck anyway?`,
    counterSearch: 'Counters', counterTitle: 'Counter search',
    counterNote: 'Choose 1–3 opponent decks you want to beat',
    counterPickPh: 'Search opponent decks', counterSelected: 'Selected opponents',
    counterPrompt: 'Choose opponents to see the decks with the best win rates against them.',
    counterAvg: 'Avg. WR', counterNoData: 'No data',
    counterRemove: name => `Remove "${name}"`,
    helpLabel: 'About the data & terms', helpTitle: 'About the data & terms',
    helpSections: [
      ['About the data', [
        'Automatically aggregated from Limitless tournament results every 6 hours (2:00, 8:00, 14:00, 20:00 JST)',
        'Deck types follow the Limitless classification',
        'Decks used by fewer than 10 players are not shown',
      ]],
      ['Usage rate', [
        'Share of tournament players in that format who used the deck',
      ]],
      ['Win rate', [
        'Wins ÷ (wins + losses + draws). Draws count in the denominator',
      ]],
      ['Expected win rate', [
        'Each matchup win rate weighted by the opponent deck\'s usage rate',
        'Higher when the deck beats the decks you face most often',
        'Matchup win rate is (wins + 1) ÷ (games + 2), adding one win and one loss to pull it toward 50%. Matchups with fewer games sit closer to 50%',
        'Mirror matches count as 50%',
      ]],
      ['Reference value (Ref.)', [
        'Shown for decks with 19 or fewer players, or fewer than 30 games',
        'Data is limited, so do not take the number at face value',
      ]],
      ['Representative build', [
        'Chosen by number of prize finishes with the same build, tournament size, and win rate',
        'Tap ▼ to switch between prize builds of the same deck',
      ]],
      ['Swap / cut candidates', [
        'Swap candidates are all played cards not in the representative build. Cards with 1 copy in the representative build but an average of 1.5 or more are also included',
        'Cut candidates are cards with usage of 90% or less, or whose average count is at least 0.5 below the representative build count',
      ]],
      ['Matchup matrix', [
        '◎ 65%+, ○ 55% to under 65%, △ 45% to under 55%, ▲ 35% to under 45%, × under 35%',
        'Under 10 games shown hatched with a dashed border',
        'The rightmost column is the total win rate',
      ]],
      ['Counter search', [
        'Tap "Counters" next to the ranking search box and choose 1–3 opponent decks you want to beat',
        'Decks are ranked by win rate against all selected opponents. Average win rate is total wins ÷ (wins + losses), excluding draws',
        'Ranking adds one win and one loss so matchups with very few games do not rise too high',
        'Matchups under 10 games are shown faded as reference values. The selected opponents themselves (mirrors) are excluded from the results',
      ]],
      ['My Page', [
        'Your decks and records are stored on this device',
        'Export before changing devices',
      ]],
      ['Add to Home Screen', [
        'iPhone (Safari): Share button → "Add to Home Screen"',
        'Android (Chrome): Menu (︙) → "Add to Home screen"',
        'Opening from the home screen works like an app',
      ]],
    ],
  },
};
/* 環境（拡張）名の英語表記。コードも併記するので未訳でも識別できる */
const ENV_EN = {
  last7: 'Last 7 days', c2: 'Legend of the Silver Sea', c1: 'Dual Fusion',
  b4b: 'High-Class Pack MEGA', b4a: 'Team Rocket Ambition', b4: 'Ruler of the Skies',
  b3b: 'Miracle Days', b3a: 'Paradox Advance', b3: 'Wave Beat',
  b2b: 'Shining Mega', b2a: 'Paldea Wonder', b2: 'Dream Parade',
  b1a: 'Crimson Blaze', b1: 'Mega Rising',
  a4b: 'Deluxe Pack: ex', a4a: 'Secluded Springs', a4: 'Wisdom of Sea and Sky',
  a3b: 'Eevee Grove', a3a: 'Extradimensional Crisis', a3: 'Celestial Guardians',
  a2b: 'Shining Revelry', a2a: 'Triumphant Light', a2: 'Space-Time Smackdown',
  a1a: 'Mythical Island', a1: 'Genetic Apex',
};
function initialTheme() {
  try {
    const saved = localStorage.getItem('theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch (e) {}
  return 'light'; // 新規利用者は白（light）で開始。保存済みの選択は維持する
}
function initialLang() {
  try {
    const q = new URLSearchParams(location.search).get('lang');
    if (q === 'en' || q === 'ja') return q;
    const saved = localStorage.getItem('lang');
    if (saved === 'en' || saved === 'ja') return saved;
  } catch (e) {}
  return 'ja';
}


const S = {
  index: null,          // data/index.json
  indexError: false,
  envKey: null,
  snapshots: new Map(), // envKey -> snapshot | 'unavailable' | 'error'
  snap: null,
  loading: true,
  lang: initialLang(),
  theme: initialTheme(),   // 'dark' | 'light'
  refreshedAt: (() => { try { return localStorage.getItem('refreshedAt'); } catch (e) { return null; } })(),
  view: 'ranking',      // 'ranking' | 'detail'
  tab: 'share',         // 'share' | 'win' | 'exp' | 'matrix' | 'prizes'
  query: '',
  deckKey: null,
  detailStack: [],      // 相性表から辿った前のデッキ
  detailTab: 'build',   // 'build' | 'match' | 'matrix'
  matchSort: 'games',   // 'games' | 'win'
  builds: new Map(),    // envKey+'|'+deckKey -> {cards:Map, order:[], energy:Set, dirty}
  prizeBuilds: new Map(), // envKey -> {status:'loading'|'ready'|'missing'|'error', data}
  repSel: new Map(),    // envKey+'|'+deckKey -> {index, build} 選択中の入賞構築（無ければ代表構築）
  repListOpen: false,   // 代表構築プルダウンが開いているか
  catalog: null,        // data/cards.json
  catalogLoading: false,
  candQuery: '',
  matrixSel: null,      // {row, col} ランキング側マトリクスの選択セル
  detailMatrixSel: null, // 詳細画面マトリクスタブの選択セル（ランキング側と分ける）
  matrixExtra: '',      // 11行目・11列目に入れるデッキkey
  matrixExtraOpen: false,
  zoom: null,           // {card}
  helpOpen: false,      // 「？」説明画面が開いているか
  counterOpen: false,   // 対策検索モーダルが開いているか
  counterTargets: [],   // 対策検索で選んだ相手デッキkey（最大3）
  counterQuery: '',
  prizes: null,         // data/latest-prizes.json
  prizesLoading: false,
  prizesError: false,
  prizeOpen: new Set(), // 展開中の入賞エントリid
  myDeckId: null,
  myEdit: null,
  recordDeckId: null,
  oppQuery: '', oppOpen: false, oppMemo: '',
  oppSel: { key: '__other__', nameJp: '', nameEn: '', face: [], energy: [] },
  myFlash: '',
  qrScan: null,         // QR登録画面の状態 {status,error,name,cards,energy,dupId}
};
const cardRegistry = new Map(); // cardId -> card (拡大表示用)

const APP_VERSION = 'v69';
/* タブごとの縦スクロール位置（環境×タブ）。タブを切り替えて戻った時に復元する */
const tabScrollPositions = new Map();
/* スワイプ追従中は現在タブのDOMをステージへ移すため #main が空になり、
   ページ高さが崩れて window.scrollY が0付近へ丸められる。その値を保存すると
   元のタブの位置を上書きしてしまうので、ステージ表示中は保存しない
   （位置はステージ構築前に保存済み）。 */
let swipeStageActive = false;
function tabScrollKey(tab) { return (S.envKey || '') + '|' + (tab || S.tab); }
function saveTabScroll() {
  if (S.view !== 'ranking' || swipeStageActive) return;
  const key = tabScrollKey();
  const y = window.scrollY || document.documentElement.scrollTop || 0;
  const saved = tabScrollPositions.get(key) || 0;
  /* 内容が短くて保存位置までスクロールできない状態（骨組み表示・描画途中など）で
     丸められた小さい値を保存すると、元の位置を上書きしてしまう。その場合は保存しない。 */
  const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  if (y < saved && maxY < saved) return;
  tabScrollPositions.set(key, y);
}
function restoreTabScroll() {
  const key = tabScrollKey();
  const y = tabScrollPositions.get(key) || 0;
  const apply = () => {
    if (S.view !== 'ranking' || tabScrollKey() !== key) return;
    try { window.scrollTo({ top: y, left: 0, behavior: 'instant' }); }
    catch (e) { window.scrollTo(0, y); }
  };
  apply();
  /* 実機では描画・画像読み込み・ステージ片付けの後に高さが変わり、
     同期の scrollTo が丸められることがある。次のフレームでもう一度合わせる。 */
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => requestAnimationFrame(apply));
  }
}

/* 詳細画面（構築・入れ替え候補／相性表）のタブごとの縦スクロール位置。
   環境×デッキ×タブで保持し、スワイプ／タップで切り替えて戻っても元の位置にする。 */
const detailScrollPositions = new Map();
function detailScrollKey(tab) { return (S.envKey || '') + '|' + (S.deckKey || '') + '|' + (tab || S.detailTab); }
function saveDetailScroll() {
  if (S.view !== 'detail' || swipeStageActive) return;
  const key = detailScrollKey();
  const y = window.scrollY || document.documentElement.scrollTop || 0;
  const saved = detailScrollPositions.get(key) || 0;
  const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  if (y < saved && maxY < saved) return; // 高さ不足で丸められた値では上書きしない
  detailScrollPositions.set(key, y);
}
function restoreDetailScroll() {
  const key = detailScrollKey();
  const y = detailScrollPositions.get(key) || 0;
  const apply = () => {
    if (S.view !== 'detail' || detailScrollKey() !== key) return;
    try { window.scrollTo({ top: y, left: 0, behavior: 'instant' }); }
    catch (e) { window.scrollTo(0, y); }
  };
  apply();
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => requestAnimationFrame(apply));
  }
}

/* ---------------- history (ブラウザ／スマホの戻る対応) ---------------- */
let historyReady = false;
let restoringHistory = false;
/* 戻る時のスクロール復元は tabScrollPositions で自前管理する。
   ブラウザ自動復元と競合して位置がずれないよう manual にする。 */
try { if (typeof history !== 'undefined' && 'scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) {}
function navState() {
  return {
    app: 'pokepoke-deck-search',
    envKey: S.envKey, view: S.view, tab: S.tab,
    deckKey: S.deckKey, detailStack: [...S.detailStack],
    detailTab: S.detailTab, matchSort: S.matchSort,
    matrixExtra: S.matrixExtra, myDeckId: S.myDeckId,
    zoomId: S.zoom ? cardId(S.zoom.card) : null,
    helpOpen: !!S.helpOpen,
    counterOpen: !!S.counterOpen, counterTargets: [...S.counterTargets],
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
  saveTabScroll(); saveDetailScroll();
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
  S.myDeckId = st.myDeckId || null;
  if (S.view === 'myedit' || S.view === 'myqr') { stopQrCamera(); S.view = 'mypage'; }
  S.matrixSel = null; S.detailMatrixSel = null; S.matrixExtraOpen = false; S.candQuery = ''; S.repListOpen = false;
  S.zoom = (st.zoomId && cardRegistry.get(st.zoomId)) ? { card: cardRegistry.get(st.zoomId) } : null;
  S.helpOpen = !!st.helpOpen;
  S.counterOpen = !!st.counterOpen;
  S.counterTargets = Array.isArray(st.counterTargets) ? st.counterTargets.slice(0, 3) : [];
  S.counterQuery = '';
  if (envChanged || !S.snap) {
    S.loading = true; render();
    const snap = S.envKey ? await loadSnapshot(S.envKey, false) : null;
    S.snap = (snap && snap !== 'unavailable') ? snap : null;
    S.loading = false;
  }
  if (S.view === 'detail' && !(S.snap && S.snap._byKey.has(S.deckKey))) {
    S.view = 'ranking'; S.deckKey = null; S.detailStack = [];
  }
  if (S.view === 'mydeck' && !MY.decks.some(d => d.id === S.myDeckId)) S.view = 'mypage';
  if (S.tab === 'prizes') loadPrizes();
  restoringHistory = false;
  render();
  renderZoom();
  renderHelp();
  renderCounter();
  if (S.view === 'ranking') restoreTabScroll();
  else if (S.view === 'detail') restoreDetailScroll();
  else window.scrollTo(0, 0);
}
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('popstate', e => { restoreHistory(e.state); });
}

/* ---------------- utils ---------------- */
const $ = sel => document.querySelector(sel);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct1 = v => (v == null || isNaN(v)) ? '—' : (Math.round(v * 10) / 10).toFixed(1) + '%';
const num = v => (v ?? 0).toLocaleString(isEn() ? 'en-US' : 'ja-JP');
function fmtDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  return new Intl.DateTimeFormat(isEn() ? 'en-US' : 'ja-JP', {
    timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(d);
}

const isEn = () => S.lang === 'en';
const t = key => (STR[S.lang] && STR[S.lang][key]) ?? STR.ja[key] ?? key;
function cardName(card) {
  if (!card) return '';
  return isEn() ? (card.nameEn || card.nameJp || '') : (card.nameJp || card.nameEn || '');
}
/* デッキ名: 日本語は nameJp。英語は顔カード（メイン順）の nameEn を + でつなぐ。
   nameEn はLimitless表記順で主軸が後ろに来ることがあるため（例: ルギアex+カメックス）。
   構成数は日本語名の + の数に合わせる（単体デッキは1枚だけ）。 */
function deckName(deck) {
  if (!deck) return '';
  if (!isEn()) return deck.nameJp || deck.nameEn || '';
  const parts = deck.nameJp ? deck.nameJp.split('+').length : 1;
  const face = (deck.face || []).slice(0, parts).map(c => c.nameEn).filter(Boolean);
  if (face.length) return face.join(' + ');
  return deck.nameEn || deck.nameJp || '';
}
function deckNameEnOf(deck) {
  const parts = deck.nameJp ? deck.nameJp.split('+').length : 1;
  const face = (deck.face || []).slice(0, parts).map(c => c.nameEn).filter(Boolean);
  return face.length ? face.join(' + ') : (deck.nameEn || '');
}
function energyName(jp) { const e = energyByJp[jp]; return e ? (isEn() ? e.en : e.jp) : jp; }
function langBtnHtml() {
  return `<button class="lang-btn" data-action="lang" aria-label="Language / 言語">` +
    `<span class="${isEn() ? 'on' : ''}">EN</span><span class="sep">/</span><span class="${isEn() ? '' : 'on'}">JP</span></button>`;
}
function titleRowHtml() {
  return `<div class="title-row"><div class="app-title">${esc(t('title'))}</div>` +
    `<a class="icon-btn x-btn" href="https://x.com/jjjjaaawwwww" target="_blank" rel="noopener" aria-label="X @jjjjaaawwwww" title="@jjjjaaawwwww"><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M18.9 2H22l-6.8 7.8L23.2 22h-6.3l-4.9-6.4L6.4 22H3.3l7.3-8.3L2.8 2h6.4l4.4 5.9L18.9 2zm-1.1 18h1.7L7.1 3.9H5.3L17.8 20z"/></svg></a>` +
    `<button class="icon-btn help-btn" data-action="help-open" aria-label="${esc(t('helpLabel'))}" title="${esc(t('helpLabel'))}">?</button>` +
    `<button class="icon-btn" data-action="home" aria-label="${esc(t('home'))}" title="${esc(t('home'))}">${esc(t('homeBtn'))}</button>` +
    `<button class="icon-btn" data-action="refresh" aria-label="${esc(t('refresh'))}" title="${esc(t('refresh'))}">${esc(t('refresh'))}</button></div>`;
}
/* ホーム（ランキングのトップ）へ一発で戻る。使用率順・検索クリア・スクロール先頭。
   履歴には新しいエントリとして積むので、戻る操作で直前の画面に戻れる。 */
function goHome() {
  saveTabScroll(); saveDetailScroll();
  S.view = 'ranking'; S.tab = 'share'; S.query = '';
  S.deckKey = null; S.detailStack = []; S.detailTab = 'build';
  S.zoom = null; S.helpOpen = false; S.counterOpen = false; S.matrixSel = null; S.detailMatrixSel = null; S.matrixExtraOpen = false; S.repListOpen = false;
  tabScrollPositions.set(tabScrollKey('share'), 0);
  pushHistory();
  render(); renderZoom(); renderHelp(); renderCounter();
  window.scrollTo(0, 0);
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => window.scrollTo(0, 0));
}
function applyLang() {
  try {
    document.documentElement.lang = S.lang;
    document.title = t('title');
  } catch (e) {}
  applyTheme();
}
function applyTheme() {
  try {
    if (S.theme === 'light') document.documentElement.dataset.theme = 'light';
    else delete document.documentElement.dataset.theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', S.theme === 'light' ? '#f3f4f6' : '#101216');
  } catch (e) {}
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
  const primary = isEn() ? card.imageEn : card.imageJp;
  const secondary = isEn() ? card.imageJp : card.imageEn;
  const src = primary || secondary || '';
  const fb = (primary && secondary) ? secondary : '';
  const inner = src
    ? `<img src="${esc(src)}" ${fb ? `data-fallback="${esc(fb)}"` : ''} data-name="${esc(cardName(card))}" alt="${esc(cardName(card))}" loading="lazy" onload="this.classList.add('loaded')">`
    : `<div class="card-tile">${esc(cardName(card) || '?')}</div>`;
  return `<div class="card-img ${cls || ''}" ${zoomable ? `data-zoom="${esc(id)}" role="button" aria-label="${esc(t('zoomLabel')(cardName(card)))}"` : ''}>${inner}</div>`;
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
    `<img src="assets/energy-${energyByJp[jp].file}.png" alt="${esc(t('energyAlt')(energyName(jp)))}" title="${esc(energyName(jp))}">`).join('') + '</div>';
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
  saveTabScroll();
  S.envKey = envKey;
  S.view = 'ranking'; S.deckKey = null; S.detailStack = []; S.matrixSel = null; S.zoom = null; S.repListOpen = false;
  S.counterOpen = false; S.counterTargets = []; S.counterQuery = '';
  pushHistory();
  S.loading = true; render(); renderCounter(); restoreTabScroll();
  const snap = await loadSnapshot(envKey, force);
  if (S.envKey !== envKey) return;
  S.snap = (snap && snap !== 'unavailable') ? snap : null;
  S.loading = false;
  render(); restoreTabScroll();
}
async function refreshData() {
  /* 引っ張って更新（ページ再読み込み）相当: 全キャッシュを捨てて最新を取り直す。
     骨組み表示でページ高さが崩れて位置が丸められるので、先に保存して最後に戻す。 */
  saveTabScroll(); saveDetailScroll();
  S.loading = true; render();
  S.catalog = null;
  S.snapshots.clear();
  S.prizeBuilds.clear();
  S.repListOpen = false;
  S.prizes = null;
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) await reg.update();
    }
  } catch (e) {}
  await loadIndex(true);
  await loadPrizes(true);
  if (S.envKey) {
    const snap = await loadSnapshot(S.envKey, true);
    S.snap = (snap && snap !== 'unavailable') ? snap : null;
  }
  S.refreshedAt = new Date().toISOString(); try { localStorage.setItem('refreshedAt', S.refreshedAt); } catch (e) {}
  S.myFlash = t('refreshedMsg') + '（' + t('updated') + ' ' + fmtDateTime(S.refreshedAt) + '）';
  S.loading = false; render();
  if (S.view === 'ranking') restoreTabScroll();
  else if (S.view === 'detail') restoreDetailScroll();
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
  // スワイプ中に最新入賞が隣タブとして見えている場合はプレビューを差し替える
  if (typeof swipeState !== 'undefined' && swipeState && swipeState.neighborKey === 'prizes') refreshSwipeNeighbor();
  if (S.tab === 'prizes' && S.view === 'ranking') { render(); restoreTabScroll(); }
}
async function loadCatalog() {
  if (S.catalog || S.catalogLoading) return;
  S.catalogLoading = true;
  try { S.catalog = await fetchJson('data/cards.json'); }
  catch (e) { S.catalog = []; }
  S.catalogLoading = false;
  renderCandResults();
  renderMyCandResults();
}

/* 入賞構築リスト data/builds-{env}.json は、代表構築プルダウンを開いた時だけ読み込む。
   集計前でファイルが無い環境（404）でも壊れないよう missing として扱い、
   次に開いた時に再試行する。 */
async function loadPrizeBuilds(envKey) {
  if (!envKey) return;
  const cur = S.prizeBuilds.get(envKey);
  if (cur && (cur.status === 'loading' || cur.status === 'ready')) return;
  S.prizeBuilds.set(envKey, { status: 'loading', data: null });
  let entry;
  try {
    const data = await fetchJson('data/builds-' + encodeURIComponent(envKey) + '.json');
    if (!data || typeof data.decks !== 'object' || data.decks === null) throw new Error('bad builds data');
    entry = { status: 'ready', data };
  } catch (e) {
    entry = { status: String(e && e.message).startsWith('404') ? 'missing' : 'error', data: null };
  }
  S.prizeBuilds.set(envKey, entry);
  if (S.view === 'detail' && S.detailTab === 'build' && S.repListOpen && S.envKey === envKey) {
    const y = window.scrollY || 0;
    renderDetailBody();
    window.scrollTo(0, y);
  }
}
function repSelKey(deck) { return S.envKey + '|' + deck.key; }
function selectedRep(deck) { return S.repSel.get(repSelKey(deck)) || null; }
/* 表示中の構築情報。入賞構築を選んでいればそれ、無ければ代表構築（deck.rep）。 */
function currentRepInfo(deck) {
  const sel = selectedRep(deck);
  if (sel && sel.build) return sel.build;
  const rep = deck.rep || {};
  const b = deck.build || {};
  return { ...rep, winPct: b.winPct, lists: b.lists, prize: b.prize };
}
function repListHtml(deck) {
  if (!S.repListOpen) return '';
  const entry = S.prizeBuilds.get(S.envKey);
  if (!entry || entry.status === 'loading') {
    return `<div class="rep-list"><div class="rep-list-note">${esc(t('repLoading'))}</div></div>`;
  }
  if (entry.status === 'missing') {
    return `<div class="rep-list"><div class="rep-list-note">${esc(t('repNone'))}</div></div>`;
  }
  if (entry.status !== 'ready') {
    return `<div class="rep-list"><div class="rep-list-note">${esc(t('repFail'))}</div></div>`;
  }
  const list = entry.data.decks[deck.key] || [];
  if (!list.length) {
    return `<div class="rep-list"><div class="rep-list-note">${esc(t('repNone'))}</div></div>`;
  }
  const sel = selectedRep(deck);
  const selIndex = sel ? sel.index : 0;
  let h = '<div class="rep-list" role="listbox" aria-label="' + esc(t('repListLabel')) + '">';
  list.forEach((b, i) => {
    const title = [b.date, b.tournament].filter(Boolean).join(' ・ ');
    const sub = [
      b.players != null && b.placing != null ? t('placingOf')(b.players, b.placing) : '',
      b.player || '',
      b.wins != null ? t('record')(b.wins, b.losses || 0, b.ties || 0) : '',
    ].filter(Boolean).join(' ・ ');
    h += `<button class="rep-row ${i === selIndex ? 'sel' : ''}" data-action="rep-pick" data-idx="${i}" role="option" aria-selected="${i === selIndex}">
      <span class="rep-row-main"><span class="rep-row-title">${i === 0 ? `<span class="rep-badge">${esc(t('repBadge'))}</span>` : ''}${esc(title)}</span>
      <span class="rep-row-sub">${esc(sub)}</span></span>
      <span class="rep-row-stat"><b>${esc(pct1(b.winPct))}</b><small>${esc(t('listsPrize')(b.lists ?? 0, b.prize ?? 0))}</small></span>
    </button>`;
  });
  return h + '</div>';
}

/* ---------------- header / tabs ---------------- */
const RANK_TABS = [
  { key: 'share', labelKey: 'tabShare' },
  { key: 'win', labelKey: 'tabWin' },
  { key: 'exp', labelKey: 'tabExp' },
  { key: 'matrix', labelKey: 'tabMatrix' },
  { key: 'prizes', labelKey: 'tabPrizes' },
];
function currentEnv() { return (S.index?.environments || []).find(e => e.current); }
function envLabel(e) {
  const base = isEn() ? (ENV_EN[e.key] || e.label) : e.label;
  return base + (e.code ? ' ' + e.code : '');
}

function headerHtml() {
  if (S.view === 'mypage' || S.view === 'mydeck' || S.view === 'myedit' || S.view === 'myqr') {
    const label = S.view === 'mypage' ? t('mypage')
      : S.view === 'myqr' ? t('qrRegister')
      : S.view === 'myedit' ? (S.myEdit && S.myEdit.id ? t('editDeck') : t('newDeckTitle'))
      : ('★ ' + ((MY.decks.find(d => d.id === S.myDeckId) || {}).name || t('mypage')));
    return titleRowHtml() + tabRowHtml([
      { key: '', label: t('back'), action: 'back', cls: 'back' },
      { key: 'mypage', label, action: 'my-open', active: true },
    ]);
  }
  if (S.view === 'detail' && S.snap && S.snap._byKey.get(S.deckKey)) return titleRowHtml() + detailHeaderHtml();
  const envs = S.index?.environments || [];
  const last7 = envs.find(e => e.key === 'last7');
  const cur = currentEnv();
  const past = envs.filter(e => !e.current && e.key !== 'last7');
  const pastSelected = past.some(e => e.key === S.envKey);
  let h = titleRowHtml() + '<div class="env-row">';
  h += `<button class="env-btn ${S.envKey === 'last7' ? 'active' : ''}" data-action="env" data-key="last7" ${last7 ? '' : 'disabled'}>${esc(last7 ? envLabel(last7) : t('last7'))}</button>`;
  h += `<button class="env-btn ${cur && S.envKey === cur.key ? 'active' : ''}" data-action="env" data-key="${esc(cur ? cur.key : '')}" ${cur ? '' : 'disabled'}>${esc(cur ? envLabel(cur) : t('currentEnv'))}</button>`;
  h += `<select class="env-btn ${pastSelected ? 'active' : ''}" id="past-select" aria-label="${esc(t('pastEnv'))}" ${past.length ? '' : 'disabled'}>`;
  h += `<option value="" ${pastSelected ? '' : 'selected'}>${esc(t('pastEnv'))}</option>`;
  for (const e of past) {
    h += `<option value="${esc(e.key)}" ${S.envKey === e.key ? 'selected' : ''}>${esc(envLabel(e))}${e.available === false ? t('notGenerated') : ''}</option>`;
  }
  h += '</select>';
  h += `<button class="env-btn" data-action="my-open">${esc(t('mypage'))}</button></div>`;
  // 集計行
  const env = envs.find(e => e.key === S.envKey);
  if (S.tab === 'prizes' && S.prizes) {
    h += `<div class="meta-line"><b>${esc(t('tournaments')(num(S.prizes.tournaments?.length)))}</b>・${esc(t('top4'))} <b>${esc(t('entries')(num(S.prizes.total)))}</b>・Limitless・${esc(t('updated'))} ${esc(fmtDateTime(S.refreshedAt || S.prizes.generatedAt))}</div>`;
  } else if (S.snap) {
    h += `<div class="meta-line"><b>${esc(t('tournaments')(num(S.snap.tournaments)))}</b>・<b>${esc(t('players')(num(S.snap.players)))}</b>・Limitless・${esc(t('updated'))} ${esc(fmtDateTime(S.refreshedAt || S.snap.fetchedAt))}</div>`;
  } else if (env) {
    h += `<div class="meta-line">${esc(envLabel(env))}${env.startDate ? '（' + esc(env.startDate) + '〜' + esc(env.endDate || '') + '）' : ''}</div>`;
  } else {
    h += `<div class="meta-line">${esc(t('limitlessResults'))}</div>`;
  }
  h += tabRowHtml(RANK_TABS.map(tb => ({ ...tb, label: t(tb.labelKey), active: S.tab === tb.key, action: 'tab' })));
  if (S.tab !== 'matrix' && S.tab !== 'prizes') {
    h += `<div class="search-row"><div class="search-box">
      <input id="deck-search" type="search" placeholder="${esc(t('deckSearchPh'))}" value="${esc(S.query)}" autocomplete="off">
      ${S.query ? `<button class="search-clear" data-action="clear-query" aria-label="${esc(t('clearSearch'))}">×</button>` : ''}
    </div><button class="counter-btn" data-action="counter-open" ${S.snap ? '' : 'disabled'}>${esc(t('counterSearch'))}</button><div class="search-count" id="search-count"></div></div>`;
  }
  return h;
}
function tabRowHtml(tabs, rowCls) {
  return '<div class="tab-row' + (rowCls ? ' ' + rowCls : '') + '" role="tablist">' + tabs.map(t =>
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
    '<div class="deck-main"><div class="deck-name">' + esc(deckName(deck)) + '</div>' +
    '<div class="energy-row">' + (deck.energy || []).filter(jp => energyByJp[jp]).map(jp =>
      `<img src="assets/energy-${energyByJp[jp].file}.png" alt="${esc(t('energyAlt')(energyName(jp)))}">`).join('') + '</div></div>' + favBtnHtml(deck, 'fav-detail') + '</div>';
  const refBadge = games < 30 || (deck.count || 0) < 20 ? `<span class="badge-ref">${esc(t('ref'))}</span>` : '';
  h += '<div class="stat-trio">' +
    `<div class="stat-box"><div class="lab">${esc(t('share'))}</div><div class="val">${pct1(deck.sharePct)}</div><div class="rk">${esc(t('rank')(shareRank))}</div></div>` +
    `<div class="stat-box"><div class="lab">${esc(t('winRate'))}${refBadge}</div><div class="val">${pct1(deck.winPct)}</div><div class="rk">${esc(t('rank')(winRank))}</div></div>` +
    `<div class="stat-box"><div class="lab">${esc(t('expWin'))}${refBadge}</div><div class="val">${pct1(deck._exp)}</div><div class="rk">${esc(t('rank')(expRank))}</div></div>` +
    '</div>';
  h += tabRowHtml([
    { key: '', label: t('back'), action: 'back', cls: 'back' },
    { key: 'build', label: t('buildTab'), action: 'detail-tab', active: S.detailTab === 'build', flex: 1.6 },
    { key: 'match', label: t('matchTab'), action: 'detail-tab', active: S.detailTab === 'match' },
    { key: 'matrix', label: t('tabMatrix'), action: 'detail-tab', active: S.detailTab === 'matrix', flex: 1.15 },
  ], 'detail');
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
  if (!rows.length) return `<div class="empty-msg"><div class="big">${esc(t('noDecks'))}</div>${esc(t('tryOther'))}</div>`;
  return rows.map(({ deck, rank }) => {
    const games = (deck.mw || 0) + (deck.ml || 0) + (deck.md || 0);
    const mainPct = S.tab === 'exp' ? deck._exp : S.tab === 'share' ? deck.sharePct : deck.winPct;
    const maxShare = Math.max(...(S.snap.decks || []).map(d => d.sharePct || 0), 0.01);
    const barHtml = S.tab === 'share'
      ? `<div class="win-bar"><i style="width:${Math.min(100, (deck.sharePct || 0) / maxShare * 100)}%"></i></div>`
      : winBarHtml(mainPct ?? 0);
    return `<div class="deck-row-wrap">
      <div class="rank-col"><div class="rank ${rank <= 3 ? 'top' : ''}">${rank}</div>${favBtnHtml(deck)}</div>
      <button class="deck-row" data-action="open-deck" data-key="${esc(deck.key)}">
      ${faceHtml(deck, false)}
      ${energyColHtml(deck)}
      <div class="deck-main">
        <div class="deck-name">${esc(deckName(deck))}</div>
        <div class="deck-sub">
          ${S.tab !== 'share' ? `<span>${esc(t('share'))} <b>${pct1(deck.sharePct)}</b></span>` : ''}
          ${S.tab !== 'win' ? `<span>${esc(t('winRate'))} <b>${pct1(deck.winPct)}</b></span>` : ''}
          ${S.tab !== 'exp' ? `<span>${esc(t('expWinShort'))} <b>${pct1(deck._exp)}</b></span>` : ''}
          <span>${esc(t('players')(num(deck.count)))}</span>
        </div>
      </div>
      <div class="win-cell">
        <div class="win-head">${S.tab !== 'share' && (games < 30 || (deck.count || 0) < 20) ? `<span class="badge-ref">${esc(t('ref'))}</span>` : ''}<span class="win-pct">${pct1(mainPct)}</span></div>
        ${barHtml}
        <div class="win-record">${esc(t('record')(num(deck.mw), num(deck.ml), num(deck.md)))}</div>
      </div>
      </button></div>`;
  }).join('');
}
function updateSearchCount() {
  const el = $('#search-count');
  if (!el || !S.snap || S.tab === 'matrix' || S.tab === 'prizes') return;
  const total = (S.snap.decks || []).length;
  el.textContent = S.query ? t('countOf')(filteredDecks().length, total) : t('totalCount')(total);
}
function unavailableHtml() {
  if (S.indexError) {
    return `<div class="empty-msg"><div class="big">${esc(t('loadFail'))}</div>
      ${esc(t('loadFailSub'))}
      <br><button class="retry-btn" data-action="refresh">${esc(t('reload'))}</button></div>`;
  }
  const env = (S.index?.environments || []).find(e => e.key === S.envKey);
  return `<div class="empty-msg"><div class="big">${esc(t('envNotGen')(env ? envLabel(env) : ''))}</div>
    ${esc(t('envNotGenSub'))}</div>`;
}


/* ---------------- 最新入賞 ---------------- */
function prizeDateLabel(dateStr) {
  const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const y = new Date(Date.now() + 9 * 3600 * 1000 - 86400000).toISOString().slice(0, 10);
  const md = dateStr ? `${Number(dateStr.slice(5, 7))}/${Number(dateStr.slice(8, 10))}` : '';
  if (dateStr === today) return `${t('today')} ${md}`;
  if (dateStr === y) return `${t('yesterday')} ${md}`;
  return md;
}
function prizesHtml() {
  if (S.prizesLoading && !S.prizes) {
    return '<div class="skeleton">' + '<div class="sk-row"><div class="sk-card"></div><div class="sk-lines"><div class="sk-line w60"></div><div class="sk-line w40"></div></div><div class="sk-num"></div></div>'.repeat(6) + '</div>';
  }
  if (!S.prizes || !(S.prizes.tournaments || []).length) {
    return `<div class="empty-msg"><div class="big">${esc(t('noPrizes'))}</div>
      ${esc(t('noPrizesSub'))}
      <br><button class="retry-btn" data-action="refresh">${esc(t('reload'))}</button></div>`;
  }
  let h = '';
  for (const tn of S.prizes.tournaments) {
    h += `<div class="prize-tourney"><span class="prize-date">${esc(prizeDateLabel(tn.date))}</span>
      <span class="prize-tname">${esc(tn.name)}</span>
      <span class="prize-players">${esc(t('players')(num(tn.players)))}</span></div>`;
    for (const e of tn.entries || []) {
      const open = S.prizeOpen.has(e.id);
      h += `<button class="deck-row prize-row" data-action="prize-toggle" data-key="${esc(e.id)}" aria-expanded="${open}">
        <div class="rank ${e.placing === 1 ? 'top' : ''}">${esc(t('rank')(e.placing))}</div>
        ${faceHtml(e, false)}
        ${energyColHtml(e)}
        <div class="deck-main">
          <div class="deck-name">${esc(deckName(e))}</div>
          <div class="deck-sub"><span>${esc(e.player)}</span></div>
        </div>
        <div class="win-cell">
          <div class="win-head"><span class="win-pct">${pct1(e.winPct)}</span></div>
          ${winBarHtml(e.winPct ?? 0)}
          <div class="win-record">${esc(t('record')(e.wins, e.losses, e.ties))}</div>
        </div>
        <div class="prize-chev">${open ? '▴' : '▾'}</div>
      </button>`;
      if (open) {
        h += '<div class="prize-build"><div class="card-grid">';
        for (const c of e.cards || []) {
          registerCard(c);
          h += `<div class="grid-card">${cardImgHtml(c, '', true)}
            <div class="cname">${esc(cardName(c))}</div>
            <div class="adopt">${esc(t('cardsCount')(c.count))}</div></div>`;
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
  const col = { dbl: 'var(--sym-dbl)', circ: 'var(--sym-circ)', tri: 'var(--sym-tri)', triF: 'var(--sym-trif)', cross: 'var(--sym-cross)' }[kind];
  let inner = '';
  if (kind === 'dbl') inner = `<circle cx="${c}" cy="${c}" r="${c - 1.5}" fill="none" style="stroke:${col}" stroke-width="2"/><circle cx="${c}" cy="${c}" r="${c * 0.45}" fill="none" style="stroke:${col}" stroke-width="2"/>`;
  else if (kind === 'circ') inner = `<circle cx="${c}" cy="${c}" r="${c - 2}" fill="none" style="stroke:${col}" stroke-width="2.4"/>`;
  else if (kind === 'tri') inner = `<path d="M${c} 2.5 L${s - 2.5} ${s - 3} L2.5 ${s - 3} Z" fill="none" style="stroke:${col}" stroke-width="2.2" stroke-linejoin="round"/>`;
  else if (kind === 'triF') inner = `<path d="M${c} 2.5 L${s - 2.5} ${s - 3} L2.5 ${s - 3} Z" style="fill:${col}"/>`;
  else inner = `<path d="M4 4 L${s - 4} ${s - 4} M${s - 4} 4 L4 ${s - 4}" style="stroke:${col}" stroke-width="2.6" stroke-linecap="round"/>`;
  return `<svg width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" aria-hidden="true">${inner}</svg>`;
}
function symFor(rate) { // rate: 0-100
  if (rate >= 65) return 'dbl';
  if (rate >= 55) return 'circ';
  if (rate >= 45) return 'tri';
  if (rate >= 35) return 'triF';
  return 'cross';
}
/* マトリクスの行・列。環境デッキのほかに、自分の登録デッキ（マイデッキ）を
   11行目・11列目に入れられる。マイデッキのセルは自分の戦績から計算する。
   S.matrixExtra は環境デッキならデッキkey、マイデッキなら 'my:'+id。 */
function myRecordVs(myId, oppKey) {
  const m = { w: 0, l: 0, d: 0 };
  for (const x of MY.matches) {
    if (x.deckId !== myId || x.oppKey !== oppKey) continue;
    if (x.result === 'w') m.w++; else if (x.result === 'l') m.l++; else m.d++;
  }
  return m;
}
function matrixMatch(row, col) {
  if (row._myId) return myRecordVs(row._myId, col.key);
  if (col._myId) {
    const m = myRecordVs(col._myId, row.key);
    return { w: m.l, l: m.w, d: m.d };
  }
  return row._match.get(col.key) || { w: 0, l: 0, d: 0 };
}
const matrixKeyOf = c => c._myId ? 'my:' + c._myId : c.key;
const matrixNameOf = c => c._myId ? c.name : deckName(c);
const myBadgeHtml = () => `<span class="my-badge">${esc(t('myBadge'))}</span>`;
/* opts.detailDeck がある場合は詳細画面のマトリクスタブ用。
   そのデッキを11行目・11列目に固定で入れ（トップ10内なら追加なし）、
   デッキ追加の選択欄は出さない。選択セルもランキング側と分ける。 */
function matrixHtml(opts) {
  const detailDeck = (opts && opts.detailDeck) || null;
  const top = S.snap._sorted.share.slice(0, 10);
  const extraMyDeck = (!detailDeck && (S.matrixExtra || '').startsWith('my:')) ? myDeckById(S.matrixExtra.slice(3)) : null;
  const extraMy = extraMyDeck
    ? { _myId: extraMyDeck.id, name: extraMyDeck.name, face: myFaceCards(extraMyDeck), energy: extraMyDeck.energy || [] }
    : null;
  const extra = (!detailDeck && !extraMy && S.matrixExtra) ? S.snap._byKey.get(S.matrixExtra) : null;
  const extraObj = detailDeck || extraMy || extra;
  const cols = detailDeck
    ? (top.some(d => d.key === detailDeck.key) ? top : [...top, detailDeck])
    : (extraObj ? [...top, extraObj] : top);
  const sel = detailDeck ? S.detailMatrixSel : S.matrixSel;
  let bar = detailDeck ? '' : `<div class="matrix-extra"><label>${esc(t('addDeck'))}</label>` +
    `<button class="matrix-extra-btn" data-action="matrix-extra-toggle">${extraMy
      ? faceHtml(extraMy, false) + '<span>' + esc(extraMy.name) + myBadgeHtml() + '</span>'
      : extra ? faceHtml(extra, false) + '<span>' + esc(deckName(extra)) + '</span>'
      : `<span>${esc(t('none'))}</span>`}<span class="chev">▾</span></button></div>`;
  if (!detailDeck && S.matrixExtraOpen) {
    bar += '<div class="matrix-extra-list">' +
      `<button class="matrix-extra-row" data-action="matrix-extra-pick" data-key=""><span class="none-label">${esc(t('none'))}</span></button>`;
    if (MY.decks.length) {
      bar += `<div class="matrix-extra-label">${esc(t('myDecks'))}</div>` +
        MY.decks.map(d => {
          const st = myStats(d.id);
          return `<button class="matrix-extra-row ${S.matrixExtra === 'my:' + d.id ? 'sel' : ''}" data-action="matrix-extra-pick" data-key="my:${esc(d.id)}">${myFaceHtml(d)}<span class="nm">${esc(d.name)}${myBadgeHtml()}</span><span class="sh">${st.rate == null ? esc(t('matchesCount')(0)) : pct1(st.rate) + '・' + esc(t('matchesCount')(st.games))}</span></button>`;
        }).join('') +
        `<div class="matrix-extra-label">${esc(t('envDecks'))}</div>`;
    }
    bar += S.snap._sorted.share.slice(10).map(d =>
        `<button class="matrix-extra-row ${S.matrixExtra === d.key ? 'sel' : ''}" data-action="matrix-extra-pick" data-key="${esc(d.key)}">${faceHtml(d, false)}<span class="nm">${esc(deckName(d))}</span><span class="sh">${pct1(d.sharePct)}</span></button>`).join('') +
      '</div>';
  }
  bar += '<div class="matrix-bar" id="matrix-bar">';
  if (sel) {
    const row = cols.find(c => matrixKeyOf(c) === sel.row);
    const col = cols.find(c => matrixKeyOf(c) === sel.col);
    if (row && col && row !== col) {
      const m = matrixMatch(row, col);
      bar += `<b>${esc(matrixNameOf(row))}${row._myId ? myBadgeHtml() : ''}</b> vs <b>${esc(matrixNameOf(col))}${col._myId ? myBadgeHtml() : ''}</b>` +
        `<span>${esc(t('winRate'))} <b>${pct1(winRateOf(m))}</b></span><span>${esc(t('record')(m.w, m.l, m.d))} (${esc(t('games')(gamesOf(m)))})</span>` +
        (gamesOf(m) < 10 ? `<span class="badge-ref">${esc(t('ref'))}</span>` : '');
    }
  }
  bar += '</div>';

  const headBtn = c => c._myId
    ? `<button data-action="my-deck-open" data-key="${esc(c._myId)}" aria-label="${esc(c.name)} (${esc(t('myBadge'))})">${faceHtml(c, false)}${myBadgeHtml()}</button>`
    : `<button data-action="open-deck" data-key="${esc(c.key)}" aria-label="${esc(deckName(c))}">${faceHtml(c, false)}</button>`;
  let h = bar + '<div class="matrix-wrap"><table class="matrix"><thead><tr>';
  h += `<th class="corner">${t('corner')}</th>`;
  for (const col of cols) {
    h += `<th class="col-head ${extraObj && col === extraObj ? 'extra' : ''}">${headBtn(col)}</th>`;
  }
  h += `<th class="total-head">${t('totalWin')}</th></tr></thead><tbody>`;
  for (const row of cols) {
    h += `<tr class="${extraObj && row === extraObj ? 'extra-row' : ''}"><th class="row-head">${headBtn(row)}</th>`;
    let tw = 0, tl = 0;
    for (const col of cols) {
      if (col === row) { h += '<td class="cell self">—</td>'; continue; }
      const m = matrixMatch(row, col);
      tw += m.w || 0; tl += m.l || 0;
      const rate = winRateOf(m);
      const few = gamesOf(m) < 10;
      const cellSel = sel && sel.row === matrixKeyOf(row) && sel.col === matrixKeyOf(col);
      h += `<td class="cell ${few ? 'few' : ''} ${cellSel ? 'sel' : ''}" data-action="matrix-cell" data-row="${esc(matrixKeyOf(row))}" data-col="${esc(matrixKeyOf(col))}">` +
        (rate == null ? '<div class="pct">—</div>'
          : `<div class="sym">${symSvg(symFor(rate), 14)}</div><div class="pct">${Math.round(rate)}%</div>`) + '</td>';
    }
    const trate = (tw + tl) ? (tw / (tw + tl)) * 100 : null;
    h += '<td class="cell total-cell">' + (trate == null ? '—'
      : `<div class="sym">${symSvg(symFor(trate), 14)}</div><div class="pct">${pct1(trate)}</div>`) + '</td></tr>';
  }
  h += '</tbody></table></div>';
  h += '<div class="matrix-legend">' +
    `<span class="sym">${symSvg('dbl', 14)}</span>65${esc(t('orMore'))}` +
    `<span class="sym">${symSvg('circ', 14)}</span>${esc(t('range')(55, 65))}` +
    `<span class="sym">${symSvg('tri', 14)}</span>${esc(t('range')(45, 55))}` +
    `<span class="sym">${symSvg('triF', 14)}</span>${esc(t('range')(35, 45))}` +
    `<span class="sym">${symSvg('cross', 14)}</span>${esc(t('under')(35))}` +
    esc(t('legend')).replace('&lt;br&gt;', '<br>') +
    (extraMy ? esc(t('myMatrixNote')).replace('&lt;br&gt;', '<br>') : '') + '</div>';
  return h;
}

/* 合算勝率％の見切れ対策。端末のフォント差・文字拡大で実際に溢れる表だけ
   .total-tight で列を少し広げ文字を詰める。収まっている端末は通常表示のまま。
   リサイズ時は一度戻して測り直すので、広くなれば通常表示に戻る。 */
function fitMatrixTotals(root) {
  const scope = root && root.querySelectorAll ? root : document;
  const tables = [];
  if (scope.matches && scope.matches('table.matrix')) tables.push(scope);
  scope.querySelectorAll('table.matrix').forEach(tb => tables.push(tb));
  for (const table of tables) {
    if (!table.isConnected) continue;
    table.classList.remove('total-tight');
    let overflow = false;
    for (const pct of table.querySelectorAll('.total-cell .pct')) {
      const cell = pct.closest('.total-cell');
      if (!cell) continue;
      const cs = getComputedStyle(cell);
      const inner = cell.clientWidth - parseFloat(cs.paddingLeft || 0) - parseFloat(cs.paddingRight || 0);
      if (!(inner > 0)) continue;
      const range = document.createRange();
      range.selectNodeContents(pct);
      const textWidth = range.getBoundingClientRect().width;
      if (textWidth > inner + 0.25) { overflow = true; break; }
    }
    if (overflow) table.classList.add('total-tight');
  }
}
if (typeof MutationObserver !== 'undefined' && document.body) {
  new MutationObserver(mutations => {
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (node.nodeType !== 1) continue;
        if ((node.matches && node.matches('table.matrix')) ||
            (node.querySelector && node.querySelector('table.matrix'))) {
          fitMatrixTotals(node);
        }
      }
    }
    fitPageWidth();
  }).observe(document.body, { childList: true, subtree: true });
}

/* 文字拡大端末でページ全体が画面幅を超えて横スライドできる状態になる対策。
   実際に溢れている時だけ html に .page-tight を付け、余白と文字を少し詰める。
   収まっている端末の表示は変えない。 */
function fitPageWidth() {
  const de = document.documentElement;
  const vw = window.innerWidth || de.clientWidth;
  if (!vw) return;
  de.classList.remove('page-tight');
  const overflow = Math.max(de.scrollWidth, document.body ? document.body.scrollWidth : 0) > vw + 1;
  if (overflow) de.classList.add('page-tight');
}

/* ---------------- detail: build editor ---------------- */
function getBuild(deck) {
  const key = S.envKey + '|' + deck.key;
  if (!S.builds.has(key)) {
    const cards = new Map(), order = [];
    for (const c of currentRepInfo(deck).cards || []) {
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
    <button data-action="step" data-delta="-1" data-card="${esc(cardId(card))}" ${count <= 0 ? 'disabled' : ''} aria-label="${esc(t('decrease'))}">−</button>
    <span class="cnt">${count}</span>
    <button data-action="step" data-delta="1" data-card="${esc(cardId(card))}" ${canPlus ? '' : 'disabled'} aria-label="${esc(t('increase'))}">+</button>
  </div>`;
}
function adoptLine(card) {
  const parts = [];
  if (card.adoptPct != null) parts.push(t('adopt') + ' ' + pct1(card.adoptPct));
  if (card.avg != null) parts.push(t('avg') + ' ' + (Math.round(card.avg * 10) / 10) + (isEn() ? '' : '枚'));
  return parts.length ? `<div class="adopt">${parts.join('<br>')}</div>` : '';
}
function buildHtml(deck) {
  const build = getBuild(deck);
  const rep = currentRepInfo(deck);
  let h = `<div class="section"><h2><button class="rep-toggle" data-action="rep-toggle" aria-expanded="${S.repListOpen}" aria-label="${esc(t('repListLabel'))}">${esc(t('repBuild'))}<span class="rep-chev ${S.repListOpen ? 'open' : ''}" aria-hidden="true">▼</span></button></h2>`;
  h += repListHtml(deck);
  if (rep.tournament) {
    const metaText = `${rep.tournament}${rep.date ? ' (' + rep.date + ')' : ''} ` +
      `${rep.placing != null ? t('rank')(rep.placing) : ''}${rep.players ? ' / ' + t('players')(rep.players) : ''}` +
      `${rep.player ? ' ・ ' + rep.player : ''}` +
      `${rep.wins != null ? ' ・ ' + t('record')(rep.wins, rep.losses, rep.ties || 0) : ''}` +
      `${rep.winPct != null ? ' ・ ' + t('buildWin') + ' ' + pct1(rep.winPct) : ''}` +
      `${rep.lists != null && rep.prize != null ? '（' + t('listsPrize')(rep.lists, rep.prize) + '）' : ''}`;
    // 集計データに大会URLがある時だけリンクにする（古いデータでは通常表示）
    const tournamentUrl = /^https:\/\/play\.limitlesstcg\.com\/tournament\/[A-Za-z0-9_-]+$/.test(rep.tournamentUrl || '')
      ? rep.tournamentUrl : '';
    h += `<div class="rep-meta">${tournamentUrl
      ? `<a class="rep-meta-link" href="${esc(tournamentUrl)}" target="_blank" rel="noopener">${esc(metaText)}</a>`
      : esc(metaText)}</div>`;
  }
  h += '<div class="card-grid">';
  for (const id of build.order) {
    const { card, count } = build.cards.get(id);
    h += `<div class="grid-card ${count === 0 ? 'zero' : ''}"><div class="card-wrap">${cardImgHtml(card, '', true)}${stepperHtml(deck, card)}</div>
      <div class="cname">${esc(cardName(card))}</div>
      ${adoptLine(card)}</div>`;
  }
  h += '</div>';
  h += buildBarHtml(deck, build);
  h += candidatesHtml(deck, build);
  h += '</div>';
  return h;
}
function buildBarHtml(deck, build) {
  const total = buildTotal(build);
  const cls = total === 20 ? 'full' : total > 20 ? 'over' : 'under';
  const canQr = total === 20 && build.energy.size >= 1 && build.energy.size <= 3;
  let h = `<div class="build-bar"><div class="energy-row">
    <div class="build-total"><span class="${cls}">${total}</span> / ${esc(t('cardsCount')(20))}</div>
    <div class="energy-pick" role="group" aria-label="${esc(t('energyPick'))}">`;
  for (const e of ENERGY) {
    h += `<button class="${build.energy.has(e.jp) ? 'on' : ''}" data-action="energy" data-jp="${e.jp}" aria-pressed="${build.energy.has(e.jp)}">
      <img src="assets/energy-${e.file}.png" alt="">${esc(isEn() ? e.en : e.jp)}</button>`;
  }
  h += `</div></div><div class="build-actions three">
    <button class="btn" data-action="reset-build">${esc(t('reset'))}</button>
    <button class="btn" data-action="save-to-my">${esc(t('saveToMy'))}</button>
    <button class="btn primary" data-action="make-qr" ${canQr ? '' : 'disabled'}>${esc(t('makeQr'))}</button>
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
    <div class="cinfo"><div class="cname">${esc(cardName(card))}</div>
    <div class="csub">${sub}${count ? ' ・ ' + t('inBuild')(count) : ''}</div></div>
    <button class="add-btn" data-action="step" data-delta="1" data-card="${esc(cardId(card))}" ${canPlus ? '' : 'disabled'} aria-label="${esc(t('add'))}">+</button>
  </div>`;
}
function candidatesHtml(deck, build) {
  let h = '';
  const grow = (currentRepInfo(deck).cards || []).filter(c => c.count === 1 && c.avg != null && c.avg >= 1.5);
  const others = [...(deck.others || []), ...grow].sort((a, b) => (b.adoptPct ?? 0) - (a.adoptPct ?? 0));
  if (others.length) {
    h += `<div class="section"><h2>${esc(t('candidates'))}</h2>`;
    for (const c of others) {
      registerCard(c);
      const sub = [c.adoptPct != null ? t('adopt') + ' ' + pct1(c.adoptPct) : '', c.avg != null ? t('avg') + ' ' + (Math.round(c.avg * 10) / 10) + (isEn() ? '' : '枚') : ''].filter(Boolean).join(' ・ ');
      h += candRowHtml(deck, c, sub);
    }
    h += '</div>';
  }
  const cut = [...(deck.cut || [])].filter(c => (c.adoptPct ?? 0) <= 90 || (c.avg != null && c.count != null && c.avg <= c.count - 0.5)).sort((a, b) => (a.adoptPct ?? 0) - (b.adoptPct ?? 0));
  if (cut.length) {
    h += `<div class="section"><h2>${esc(t('cutCandidates'))}</h2>`;
    for (const c of cut) {
      registerCard(c);
      const sub = [c.adoptPct != null ? t('adopt') + ' ' + pct1(c.adoptPct) : '', c.avg != null ? t('avg') + ' ' + (Math.round(c.avg * 10) / 10) + (isEn() ? '' : '枚') : ''].filter(Boolean).join(' ・ ');
      // 抜く候補は構築内なら − で減らせる
      const entry = build.cards.get(cardId(c));
      const count = entry ? entry.count : 0;
      h += `<div class="cand-row">${cardImgHtml(c, '', true)}
        <div class="cinfo"><div class="cname">${esc(cardName(c))}</div>
        <div class="csub">${sub}${count ? ' ・ ' + t('inBuild')(count) : ''}</div></div>
        <button class="add-btn" data-action="step" data-delta="-1" data-card="${esc(cardId(c))}" ${count > 0 ? '' : 'disabled'} aria-label="${esc(t('decrease'))}">−</button>
      </div>`;
    }
    h += '</div>';
  }
  h += `<div class="section"><h2>${esc(t('otherCards'))}</h2>
    <div class="cand-search"><div class="search-box">
      <input id="cand-search" type="search" placeholder="${esc(t('cardSearchPh'))}" value="${esc(S.candQuery)}" autocomplete="off">
      ${S.candQuery ? `<button class="search-clear" data-action="clear-cand" aria-label="${esc(t('clearSearch'))}">×</button>` : ''}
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
    el.innerHTML = `<div class="note">${esc(t('loadingCards'))}</div>`;
    loadCatalog();
    return;
  }
  const hits = S.catalog.filter(c =>
    normalizeSearch(c.nameJp).includes(q) || normalizeSearch(c.nameEn).includes(q)).slice(0, 30);
  if (!hits.length) { el.innerHTML = `<div class="note">${esc(t('noCards'))}</div>`; return; }
  el.innerHTML = hits.map(c => {
    registerCard(c);
    const sub = [c.set && c.number != null ? esc(c.set) + '-' + esc(c.number) : '', c.kind === 'trainer' ? t('trainer') : t('pokemon')].filter(Boolean).join(' ・ ');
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
      <button data-action="match-sort" data-key="games" class="${S.matchSort === 'games' ? 'active' : ''}">${esc(t('byGames'))}</button>
      <button data-action="match-sort" data-key="win" class="${S.matchSort === 'win' ? 'active' : ''}">${esc(t('byWin'))}</button>
    </div>
    <div class="match-summary">${esc(t('favored'))} <span class="fav">${esc(t('matchCount')(fav))}</span> ・ ${esc(t('unfavored'))} <span class="unfav">${esc(t('matchCount')(unfav))}</span></div>
  </div>`;
  if (!rows.length) h += `<div class="empty-msg">${esc(t('noMatchData'))}</div>`;
  for (const { opp, m, rate, games } of rows) {
    h += `<button class="deck-row" data-action="open-deck" data-key="${esc(opp.key)}">
      ${faceHtml(opp, true)}
      ${energyColHtml(opp)}
      <div class="deck-main">
        <div class="deck-name">${esc(deckName(opp))}</div>
        <div class="deck-sub"><span>${esc(t('share'))} <b>${pct1(opp.sharePct)}</b></span><span>${esc(t('games')(games))}</span></div>
      </div>
      <div class="win-cell">
        <div class="win-head">${games < 10 ? `<span class="badge-ref">${esc(t('ref'))}</span>` : ''}<span class="win-pct">${pct1(rate)}</span></div>
        ${winBarHtml(rate ?? 0)}
        <div class="win-record">${esc(t('record')(m.w, m.l, m.d))}</div>
      </div>
    </button>`;
  }
  return h;
}

/* ---------------- マイページ（端末内保存） ---------------- */
const MY_KEY = 'mypage-v1';
function loadMy() {
  try {
    const raw = localStorage.getItem(MY_KEY);
    if (raw) {
      const d = JSON.parse(raw);
      if (d && Array.isArray(d.decks) && Array.isArray(d.matches)) return d;
    }
  } catch (e) {}
  return { version: 1, decks: [], matches: [] };
}
let MY = (typeof localStorage !== 'undefined') ? loadMy() : { version: 1, decks: [], matches: [] };
function saveMy() { try { localStorage.setItem(MY_KEY, JSON.stringify(MY)); } catch (e) {} }
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
function slimCard(c, count) {
  return {
    nameEn: c.nameEn || '', nameJp: c.nameJp || '', kind: c.kind || 'pokemon',
    set: c.set || null, number: c.number ?? null, qrNr: c.qrNr ?? null,
    imageJp: c.imageJp || c.imageUrl || '', imageEn: c.imageEn || '',
    count: count ?? c.count ?? 1,
  };
}
function myDeckById(id) { return MY.decks.find(d => d.id === id) || null; }
/* お気に入り: ランキング／詳細の☆で代表構築をマイデッキに登録・解除。
   sourceKey（デッキタイプkey）で紐付けるので、環境が変わっても同じデッキは1件にまとまる。 */
function favDeckOf(deckKey) { return MY.decks.find(d => d.sourceKey && d.sourceKey === deckKey) || null; }
function favBtnHtml(deck, cls) {
  const on = !!favDeckOf(deck.key);
  const label = on ? t('favRemove')(deckName(deck)) : t('favAdd')(deckName(deck));
  const star = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5L2.5 9.5l6.6-.9z" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
  return `<button class="fav-btn ${cls || ''} ${on ? 'on' : ''}" data-action="fav-toggle" data-key="${esc(deck.key)}" aria-pressed="${on}" aria-label="${esc(label)}" title="${esc(label)}">${star}${cls === 'fav-detail' ? `<span>${esc(on ? t('favOn') : t('fav'))}</span>` : ''}</button>`;
}
function toggleFav(deck) {
  const existing = favDeckOf(deck.key);
  if (existing) {
    const n = MY.matches.filter(m => m.deckId === existing.id).length;
    if (n && !confirm(t('confirmFavRemove')(existing.name, n))) return false;
    MY.decks = MY.decks.filter(d => d.id !== existing.id);
    MY.matches = MY.matches.filter(m => m.deckId !== existing.id);
    if (S.recordDeckId === existing.id) S.recordDeckId = MY.decks[0] ? MY.decks[0].id : null;
    if (S.myDeckId === existing.id) S.myDeckId = null;
  } else {
    const cards = (deck.rep?.cards || []).map(c => slimCard(c, c.count));
    if (!cards.length) return false;
    const now = new Date().toISOString();
    const d = {
      id: uid(), name: deckName(deck), cards,
      energy: [...(deck.energy || [])].filter(jp => energyByJp[jp]),
      sourceKey: deck.key, sourceEnv: S.envKey,
      createdAt: now, updatedAt: now,
    };
    MY.decks.push(d);
    if (!myDeckById(S.recordDeckId)) S.recordDeckId = d.id;
  }
  saveMy();
  return true;
}
function refreshFavButtons(deck) {
  document.querySelectorAll('[data-action="fav-toggle"]').forEach(el => {
    if (el.dataset.key !== deck.key) return;
    el.outerHTML = favBtnHtml(deck, el.classList.contains('fav-detail') ? 'fav-detail' : '');
  });
}
function myStats(deckId) {
  const st = { w: 0, l: 0, d: 0 };
  for (const m of MY.matches) {
    if (deckId && m.deckId !== deckId) continue;
    if (m.result === 'w') st.w++; else if (m.result === 'l') st.l++; else st.d++;
  }
  st.games = st.w + st.l + st.d;
  st.rate = st.games ? (st.w / st.games) * 100 : null;
  return st;
}
function myFaceCards(deck) {
  const pokes = (deck.cards || []).filter(c => c.kind !== 'trainer');
  const sorted = [...pokes].sort((a, b) =>
    ((/ex$/.test(b.nameEn || '') ? 1 : 0) - (/ex$/.test(a.nameEn || '') ? 1 : 0)) ||
    ((b.count || 1) - (a.count || 1)));
  return sorted.slice(0, 3);
}
function myFaceHtml(deck) { return faceHtml({ face: myFaceCards(deck) }, false); }
function oppDisplayName(m) {
  if (m.oppKey === '__other__') return m.memo || t('other');
  return isEn() ? (m.oppNameEn || m.oppNameJp || t('other')) : (m.oppNameJp || m.oppNameEn || t('other'));
}
function flashHtml() {
  return S.myFlash ? `<div class="my-flash">${esc(S.myFlash)}</div>` : '';
}

/* --- 相手デッキ選択（検索付きプルダウン） --- */
function oppCandidates() {
  const decks = S.snap ? S.snap._sorted.share : [];
  const q = normalizeSearch(S.oppQuery);
  const list = !q ? decks : decks.filter(d => {
    const hay = [d.nameJp, d.nameEn, ...(d.face || []).flatMap(c => [c.nameJp, c.nameEn])]
      .map(normalizeSearch).join('|');
    return hay.includes(q);
  });
  return list.slice(0, 30);
}
function oppListHtml() {
  let h = '<div class="matrix-extra-list opp-list">';
  h += `<button class="matrix-extra-row ${S.oppSel.key === '__other__' ? 'sel' : ''}" data-action="opp-pick" data-key="__other__"><span class="none-label">${esc(t('other'))}</span></button>`;
  for (const d of oppCandidates()) {
    h += `<button class="matrix-extra-row ${S.oppSel.key === d.key ? 'sel' : ''}" data-action="opp-pick" data-key="${esc(d.key)}">${faceHtml(d, false)}<span class="nm">${esc(deckName(d))}</span><span class="sh">${pct1(d.sharePct)}</span></button>`;
  }
  return h + '</div>';
}
function recordSectionHtml(fixedDeckId) {
  if (!MY.decks.length) return '';
  if (!fixedDeckId && !myDeckById(S.recordDeckId)) S.recordDeckId = MY.decks[0].id;
  const deckId = fixedDeckId || S.recordDeckId;
  let h = `<div class="section"><h2>${esc(t('recordMatch'))}</h2><div class="my-card">`;
  if (!fixedDeckId && MY.decks.length > 1) {
    h += '<div class="my-chips">' + MY.decks.map(d =>
      `<button class="my-chip ${d.id === deckId ? 'on' : ''}" data-action="record-deck" data-key="${esc(d.id)}">${myBadgeHtml()}${esc(d.name)}</button>`).join('') + '</div>';
  }
  const selName = S.oppSel.key === '__other__' ? t('other')
    : (isEn() ? (S.oppSel.nameEn || S.oppSel.nameJp) : (S.oppSel.nameJp || S.oppSel.nameEn));
  h += `<div class="opp-label">${esc(t('opponent'))}：<b>${esc(selName)}</b></div>`;
  h += `<div class="search-box"><input id="opp-search" type="search" placeholder="${esc(t('oppSearchPh'))}" value="${esc(S.oppQuery)}" autocomplete="off"></div>`;
  h += `<div id="opp-list">${S.oppOpen ? oppListHtml() : ''}</div>`;
  if (S.oppSel.key === '__other__') {
    h += `<div class="search-box" style="margin-top:8px"><input id="opp-memo" type="text" placeholder="${esc(t('oppMemoPh'))}" value="${esc(S.oppMemo)}" autocomplete="off"></div>`;
  }
  h += `<div class="result-btns">
    <button class="result-btn win" data-action="my-record" data-result="w" data-deck="${esc(deckId)}">${esc(t('win'))}</button>
    <button class="result-btn lose" data-action="my-record" data-result="l" data-deck="${esc(deckId)}">${esc(t('lose'))}</button>
    <button class="result-btn draw" data-action="my-record" data-result="d" data-deck="${esc(deckId)}">${esc(t('draw'))}</button>
  </div></div></div>`;
  return h;
}
function recordMatch(deckId, result) {
  if (!myDeckById(deckId)) return;
  MY.matches.push({
    id: uid(), deckId, result,
    oppKey: S.oppSel.key,
    oppNameJp: S.oppSel.nameJp || '', oppNameEn: S.oppSel.nameEn || '',
    oppFace: (S.oppSel.face || []).map(c => slimCard(c, 1)),
    oppEnergy: [...(S.oppSel.energy || [])],
    memo: S.oppSel.key === '__other__' ? S.oppMemo.trim() : '',
    at: new Date().toISOString(),
  });
  saveMy();
  S.myFlash = t('recorded') + '（' + t(result === 'w' ? 'win' : result === 'l' ? 'lose' : 'draw') + '）';
  render();
}

/* --- マイページ本体 --- */
function mypageHtml() {
  const all = myStats(null);
  let h = flashHtml();
  h += `<div class="section"><h2>${esc(t('profile'))}</h2><div class="my-card profile-card">
    <div class="profile-main"><div class="lab">${esc(t('overallWin'))}</div>
    <div class="val">${all.rate == null ? '—' : pct1(all.rate)}</div>
    <div class="sub">${esc(t('record')(all.w, all.l, all.d))}・${esc(t('matchesCount')(all.games))}</div></div>
    <div class="profile-side"><div>${esc(t('decksCount')(MY.decks.length))}</div></div>
  </div></div>`;
  h += recordSectionHtml(null);
  h += `<div class="section"><h2>${esc(t('myDecks'))}</h2>`;
  if (!MY.decks.length) {
    h += `<div class="empty-msg"><div class="big">${esc(t('noMyDecks'))}</div>${esc(t('noMyDecksSub'))}</div>`;
  } else {
    for (const d of MY.decks) {
      const st = myStats(d.id);
      h += `<button class="deck-row" data-action="my-deck-open" data-key="${esc(d.id)}">
        ${myFaceHtml(d)}${energyColHtml(d)}
        <div class="deck-main"><div class="deck-name">${myBadgeHtml()}${esc(d.name)}</div>
        <div class="deck-sub"><span>${esc(t('matchesCount')(st.games))}</span></div></div>
        <div class="win-cell"><div class="win-head"><span class="win-pct">${st.rate == null ? '—' : pct1(st.rate)}</span></div>
        ${winBarHtml(st.rate ?? 0)}
        <div class="win-record">${esc(t('record')(st.w, st.l, st.d))}</div></div>
      </button>`;
    }
  }
  h += `<div class="build-actions"><button class="btn primary" data-action="my-new">${esc(t('newDeck'))}</button>` +
    `<button class="btn" data-action="my-qr-register">${esc(t('qrRegister'))}</button></div></div>`;
  h += `<div class="section"><h2>${esc(t('settings'))}</h2><div class="my-card">
    <div class="setting-row"><span>${esc(t('language'))}</span>${langBtnHtml()}</div>
    <div class="setting-row"><span>${esc(t('darkMode'))}</span><button class="theme-switch ${S.theme === 'dark' ? 'on' : ''}" data-action="theme" role="switch" aria-checked="${S.theme === 'dark'}" aria-label="${esc(t('darkMode'))}"><span class="knob"></span></button></div>
    <div class="setting-row"><span>${esc(t('refresh'))}<br><small class="setting-sub">${esc(t('updated'))} ${esc(fmtDateTime(S.refreshedAt || S.snap?.fetchedAt))}</small></span>
      <button class="btn setting-btn" data-action="refresh">${esc(t('refresh'))}</button></div>
    <div class="setting-row"><span>${esc(t('appVersion'))}</span><span class="setting-sub">${APP_VERSION}</span></div>
    <div class="note export-note">${esc(t('exportImportNote'))}</div>
    <div class="build-actions">
      <button class="btn" data-action="my-export">${esc(t('exportData'))}</button>
      <label class="btn" for="my-import-file">${esc(t('importData'))}</label>
      <input id="my-import-file" type="file" accept="application/json,.json" hidden>
    </div></div></div>`;
  return h;
}

/* --- 自分のデッキ詳細（相性表・履歴） --- */
function myDeckHtml() {
  const deck = myDeckById(S.myDeckId);
  if (!deck) return mypageHtml();
  const st = myStats(deck.id);
  let h = flashHtml();
  h += `<div class="detail-head" style="padding-top:12px">${myFaceHtml(deck)}
    <div class="deck-main"><div class="deck-name">${myBadgeHtml()}${esc(deck.name)}</div>
    <div class="energy-row">${(deck.energy || []).filter(jp => energyByJp[jp]).map(jp =>
      `<img src="assets/energy-${energyByJp[jp].file}.png" alt="${esc(t('energyAlt')(energyName(jp)))}">`).join('')}</div></div></div>`;
  h += '<div class="stat-trio">' +
    `<div class="stat-box"><div class="lab">${esc(t('winRate'))}</div><div class="val">${st.rate == null ? '—' : pct1(st.rate)}</div><div class="rk">${esc(t('matchesCount')(st.games))}</div></div>` +
    `<div class="stat-box"><div class="lab">${esc(t('win'))}</div><div class="val">${st.w}</div><div class="rk"> </div></div>` +
    `<div class="stat-box"><div class="lab">${esc(t('lose'))} / ${esc(t('draw'))}</div><div class="val">${st.l} / ${st.d}</div><div class="rk"> </div></div></div>`;
  h += recordSectionHtml(deck.id);
  // 相手別相性
  const byOpp = new Map();
  for (const m of MY.matches) {
    if (m.deckId !== deck.id) continue;
    const key = m.oppKey === '__other__' ? '__other__:' + (m.memo || '') : m.oppKey;
    if (!byOpp.has(key)) byOpp.set(key, { m, w: 0, l: 0, d: 0 });
    const e = byOpp.get(key);
    if (m.result === 'w') e.w++; else if (m.result === 'l') e.l++; else e.d++;
  }
  const rows = [...byOpp.values()].map(e => ({ ...e, games: e.w + e.l + e.d, rate: (e.w / (e.w + e.l + e.d)) * 100 }))
    .sort((a, b) => b.games - a.games);
  h += `<div class="section"><h2>${esc(t('matchupTable'))}</h2>`;
  if (!rows.length) h += `<div class="note">${esc(t('noMatches'))}</div>`;
  for (const r of rows) {
    h += `<div class="deck-row static">
      ${faceHtml({ face: r.m.oppFace || [] }, false)}${energyColHtml({ energy: r.m.oppEnergy || [] })}
      <div class="deck-main"><div class="deck-name">${esc(oppDisplayName(r.m))}</div>
      <div class="deck-sub"><span>${esc(t('matchesCount')(r.games))}</span></div></div>
      <div class="win-cell"><div class="win-head"><span class="win-pct">${pct1(r.rate)}</span></div>
      ${winBarHtml(r.rate)}
      <div class="win-record">${esc(t('record')(r.w, r.l, r.d))}</div></div></div>`;
  }
  h += '</div>';
  // 構築
  h += `<div class="section"><h2>${esc(t('cardsInDeck'))}</h2><div class="card-grid">`;
  for (const c of deck.cards || []) {
    registerCard(c);
    h += `<div class="grid-card">${cardImgHtml(c, '', true)}
      <div class="cname">${esc(cardName(c))}</div>
      <div class="adopt">${esc(t('cardsCount')(c.count))}</div></div>`;
  }
  h += '</div>';
  const total = (deck.cards || []).reduce((a, c) => a + (c.count || 0), 0);
  h += `<div class="build-actions">
    <button class="btn" data-action="my-edit" data-key="${esc(deck.id)}">${esc(t('edit'))}</button>
    <button class="btn primary" data-action="my-qr" ${total === 20 && (deck.energy || []).length >= 1 ? '' : 'disabled'}>${esc(t('makeQr'))}</button>
  </div><div id="qr-area"></div></div>`;
  // 履歴
  const hist = MY.matches.filter(m => m.deckId === deck.id).slice(-30).reverse();
  h += `<div class="section"><h2>${esc(t('history'))}</h2>`;
  if (!hist.length) h += `<div class="note">${esc(t('noMatches'))}</div>`;
  for (const m of hist) {
    const res = m.result === 'w' ? t('win') : m.result === 'l' ? t('lose') : t('draw');
    h += `<div class="hist-row"><span class="hist-res ${m.result}">${esc(res)}</span>
      <span class="hist-opp">${esc(t('vs'))} ${esc(oppDisplayName(m))}</span>
      <span class="hist-date">${esc(fmtDateTime(m.at))}</span>
      <button class="hist-del" data-action="match-delete" data-key="${esc(m.id)}" aria-label="${esc(t('deleteMatch'))}">×</button></div>`;
  }
  h += `<div class="build-actions"><button class="btn danger" data-action="my-delete" data-key="${esc(deck.id)}">${esc(t('deleteDeck'))}</button></div></div>`;
  return h;
}

/* --- デッキ編集（新規／編集／構築画面から保存） --- */
function startMyEdit(src) {
  const cards = new Map(), order = [];
  for (const c of src.cards || []) {
    const card = slimCard(c, c.count);
    const id = cardId(card);
    registerCard(card);
    if (!cards.has(id)) { cards.set(id, { card, count: 0 }); order.push(id); }
    cards.get(id).count += c.count || 1;
  }
  S.myEdit = {
    id: src.id || null, name: src.name || '', sourceKey: src.sourceKey || null,
    cards, order,
    energy: new Set((src.energy || []).filter(jp => energyByJp[jp])),
    query: '',
  };
  if (!S.myEdit.energy.size) S.myEdit.energy.add('超');
  S.view = 'myedit'; S.zoom = null; S.myFlash = '';
  pushHistory();
  render(); window.scrollTo(0, 0);
  if (!S.catalog) loadCatalog();
}
function myEditTotal() {
  let n = 0; for (const e of S.myEdit.cards.values()) n += e.count; return n;
}
function myStepperHtml(card) {
  const entry = S.myEdit.cards.get(cardId(card));
  const count = entry ? entry.count : 0;
  let same = 0;
  for (const [id, e] of S.myEdit.cards) {
    if (id !== cardId(card) && (e.card.nameEn || e.card.nameJp) === (card.nameEn || card.nameJp)) same += e.count;
  }
  const canPlus = count < 2 && count < 2 - same;
  return `<div class="stepper">
    <button data-action="my-step" data-delta="-1" data-card="${esc(cardId(card))}" ${count <= 0 ? 'disabled' : ''} aria-label="${esc(t('decrease'))}">−</button>
    <span class="cnt">${count}</span>
    <button data-action="my-step" data-delta="1" data-card="${esc(cardId(card))}" ${canPlus ? '' : 'disabled'} aria-label="${esc(t('increase'))}">+</button>
  </div>`;
}
function myEditGridHtml() {
  let h = '<div class="card-grid">';
  for (const id of S.myEdit.order) {
    const { card, count } = S.myEdit.cards.get(id);
    if (!count && !card._keep) continue;
    h += `<div class="grid-card ${count === 0 ? 'zero' : ''}"><div class="card-wrap">${cardImgHtml(card, '', true)}${myStepperHtml(card)}</div>
      <div class="cname">${esc(cardName(card))}</div></div>`;
  }
  return h + '</div>';
}
function myEditBarHtml() {
  const total = myEditTotal();
  const cls = total === 20 ? 'full' : total > 20 ? 'over' : 'under';
  let h = `<div class="build-bar"><div class="energy-row">
    <div class="build-total"><span class="${cls}">${total}</span> / ${esc(t('cardsCount')(20))}</div>
    <div class="energy-pick" role="group" aria-label="${esc(t('energyPick'))}">`;
  for (const e of ENERGY) {
    h += `<button class="${S.myEdit.energy.has(e.jp) ? 'on' : ''}" data-action="my-energy" data-jp="${e.jp}" aria-pressed="${S.myEdit.energy.has(e.jp)}">
      <img src="assets/energy-${e.file}.png" alt="">${esc(isEn() ? e.en : e.jp)}</button>`;
  }
  h += `</div></div><div class="build-actions">
    <button class="btn primary" data-action="my-editor-save">${esc(t('save'))}</button>
  </div></div>`;
  return h;
}
function myEditHtml() {
  if (!S.myEdit) return mypageHtml();
  let h = flashHtml();
  h += `<div class="section"><div class="search-box">
    <input id="my-deck-name" type="text" placeholder="${esc(t('deckNamePh'))}" value="${esc(S.myEdit.name)}" autocomplete="off"></div></div>`;
  h += `<div class="section"><h2>${esc(t('cardsInDeck'))}</h2><div id="my-grid">${myEditGridHtml()}</div>
    <div id="my-bar">${myEditBarHtml()}</div></div>`;
  h += `<div class="section"><h2>${esc(t('otherCards'))}</h2>
    <div class="cand-search"><div class="search-box">
      <input id="my-card-search" type="search" placeholder="${esc(t('cardSearchPh'))}" value="${esc(S.myEdit.query)}" autocomplete="off">
    </div></div><div id="my-cand-results"></div></div>`;
  return h;
}
function renderMyCandResults() {
  const el = $('#my-cand-results');
  if (!el || S.view !== 'myedit' || !S.myEdit) return;
  const q = normalizeSearch(S.myEdit.query);
  if (!q) { el.innerHTML = ''; return; }
  if (!S.catalog) { el.innerHTML = `<div class="note">${esc(t('loadingCards'))}</div>`; loadCatalog(); return; }
  const hits = S.catalog.filter(c =>
    normalizeSearch(c.nameJp).includes(q) || normalizeSearch(c.nameEn).includes(q)).slice(0, 30);
  if (!hits.length) { el.innerHTML = `<div class="note">${esc(t('noCards'))}</div>`; return; }
  el.innerHTML = hits.map(c => {
    registerCard(c);
    const entry = S.myEdit.cards.get(cardId(c));
    const count = entry ? entry.count : 0;
    const sub = [c.set && c.number != null ? esc(c.set) + '-' + esc(c.number) : '', c.kind === 'trainer' ? t('trainer') : t('pokemon')].filter(Boolean).join(' ・ ');
    return `<div class="cand-row">${cardImgHtml(c, '', true)}
      <div class="cinfo"><div class="cname">${esc(cardName(c))}</div>
      <div class="csub">${sub}${count ? ' ・ ' + t('inBuild')(count) : ''}</div></div>
      ${myStepperHtml(c)}</div>`;
  }).join('');
}
function refreshMyEditParts() {
  const g = $('#my-grid'); if (g) g.innerHTML = myEditGridHtml();
  const b = $('#my-bar'); if (b) b.innerHTML = myEditBarHtml();
  renderMyCandResults();
  if (S.zoom) renderZoom();
}
function setMyCount(card, delta) {
  const id = cardId(card);
  registerCard(card);
  if (!S.myEdit.cards.has(id)) {
    const c = slimCard(card, 0); c._keep = true;
    S.myEdit.cards.set(id, { card: c, count: 0 }); S.myEdit.order.push(id);
  }
  const entry = S.myEdit.cards.get(id);
  let same = 0;
  for (const [oid, e] of S.myEdit.cards) {
    if (oid !== id && (e.card.nameEn || e.card.nameJp) === (card.nameEn || card.nameJp)) same += e.count;
  }
  let next = Math.max(0, Math.min(2, entry.count + delta));
  next = Math.min(next, Math.max(entry.count, 2 - same));
  entry.count = next;
  refreshMyEditParts();
}
function saveMyEdit() {
  const name = (S.myEdit.name || '').trim();
  if (!name) { S.myFlash = t('needName'); render(); return; }
  const cards = [];
  for (const id of S.myEdit.order) {
    const { card, count } = S.myEdit.cards.get(id);
    if (count > 0) cards.push(slimCard(card, count));
  }
  if (!cards.length) { S.myFlash = t('needCards'); render(); return; }
  const now = new Date().toISOString();
  if (S.myEdit.id && myDeckById(S.myEdit.id)) {
    const d = myDeckById(S.myEdit.id);
    d.name = name; d.cards = cards; d.energy = [...S.myEdit.energy]; d.updatedAt = now;
    if (S.myEdit.sourceKey) d.sourceKey = S.myEdit.sourceKey;
    S.myDeckId = d.id;
  } else {
    const d = { id: uid(), name, cards, energy: [...S.myEdit.energy], createdAt: now, updatedAt: now,
      ...(S.myEdit.sourceKey ? { sourceKey: S.myEdit.sourceKey } : {}) };
    MY.decks.push(d);
    S.myDeckId = d.id;
    S.recordDeckId = d.id;
  }
  saveMy();
  S.myEdit = null;
  S.myFlash = t('savedDeck');
  S.view = 'mydeck';
  pushHistory();
  render(); window.scrollTo(0, 0);
}

/* --- エクスポート／インポート --- */
function exportMy() {
  const blob = new Blob([JSON.stringify(MY, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'pokepoke-mypage.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function importMy(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const d = JSON.parse(reader.result);
      if (!d || !Array.isArray(d.decks) || !Array.isArray(d.matches)) throw new Error('bad');
      for (const deck of d.decks) {
        if (!deck.id || !deck.name || !Array.isArray(deck.cards)) throw new Error('bad deck');
      }
      if (!confirm(t('importConfirm')(d.decks.length, d.matches.length))) return;
      MY = { version: 1, decks: d.decks, matches: d.matches };
      saveMy();
      S.recordDeckId = MY.decks[0] ? MY.decks[0].id : null;
      S.myFlash = t('imported');
      S.view = 'mypage';
      render();
    } catch (e) {
      S.myFlash = t('importFail');
      render();
    }
  };
  reader.readAsText(file);
}
function myBuildOf(deck) {
  const cards = new Map(), order = [];
  for (const c of deck.cards || []) {
    const id = cardId(c);
    cards.set(id, { card: c, count: c.count || 1 });
    order.push(id);
  }
  return { cards, order, energy: new Set(deck.energy || []) };
}
function openMypage() {
  saveTabScroll();
  S.view = 'mypage'; S.zoom = null; S.myFlash = '';
  pushHistory();
  render(); window.scrollTo(0, 0);
}

/* --- QRからマイデッキ登録 ---
   読み取り: BarcodeDetector（対応端末）優先、無ければ同梱 jsQR 1.4.0（Apache-2.0、
   assets/jsqr.min.js、必要な時だけ遅延読み込み）で画像／カメラ映像をデコードする。
   ペイロード形式は生成側 buildQrPayload の逆。 */
const QR_LIB_URL = 'assets/jsqr.min.js?v=40';
let qrLibPromise = null;
let qrStream = null;
let qrScanToken = 0;
let qrDetector = null;
let qrDetectorChecked = false;
let qrCatalogByNr = null;
let qrCatalogRef = null;

function openQrRegister() {
  S.qrScan = { status: 'idle', error: '', name: '', cards: null, energy: [], dupId: null };
  S.view = 'myqr'; S.zoom = null; S.myFlash = '';
  pushHistory();
  render(); window.scrollTo(0, 0);
  if (!S.catalog) loadCatalog();
  loadQrLib().catch(() => {}); // 画像読み取りに備えて先読み（失敗は読み取り時に再試行）
}
function qrScanHtml() {
  const q = S.qrScan || { status: 'idle', error: '', name: '', cards: null, energy: [] };
  let h = flashHtml();
  h += `<div class="section"><h2>${esc(t('qrRegister'))}</h2><div class="my-card">`;
  if (q.status === 'preview' && q.cards) {
    const dup = q.dupId ? myDeckById(q.dupId) : null;
    h += `<div class="opp-label">${esc(t('qrPreview'))}・${esc(t('cardsCount')(20))}</div>`;
    h += `<div class="search-box"><input id="qr-deck-name" type="text" placeholder="${esc(t('deckNamePh'))}" value="${esc(q.name)}" autocomplete="off"></div>`;
    h += '<div class="qr-energy-row">' + (q.energy || []).filter(jp => energyByJp[jp]).map(jp =>
      `<img src="assets/energy-${energyByJp[jp].file}.png" alt="${esc(t('energyAlt')(energyName(jp)))}"><span>${esc(energyName(jp))}</span>`).join('') + '</div>';
    h += '<div class="card-grid">';
    for (const c of q.cards) {
      registerCard(c);
      h += `<div class="grid-card">${cardImgHtml(c, '', true)}
        <div class="cname">${esc(cardName(c))}</div><div class="adopt">${esc(t('cardsCount')(c.count))}</div></div>`;
    }
    h += '</div>';
    if (dup) h += `<div class="note qr-error">${esc(t('qrDuplicate')(dup.name))}</div>`;
    h += `<div class="build-actions">
      <button class="btn" data-action="qr-rescan">${esc(t('qrRescan'))}</button>
      <button class="btn primary" data-action="qr-save">${esc(t('save'))}</button>
    </div>`;
  } else {
    h += `<div class="note" style="padding:0 0 10px">${esc(t('qrScanNote'))}</div>`;
    if (q.error) h += `<div class="note qr-error">${esc(q.error)}</div>`;
    if (q.status === 'camera') {
      h += `<div class="qr-video-wrap"><video id="qr-video" playsinline muted autoplay></video></div>`;
      h += `<div class="note" style="text-align:center">${esc(t('qrScanning'))}</div>`;
    }
    if (q.status === 'loading') h += `<div class="note" style="text-align:center">${esc(t('qrLoading'))}</div>`;
    h += `<div class="build-actions">`;
    if (q.status === 'camera') {
      h += `<button class="btn" data-action="qr-camera-stop">${esc(t('qrStopCamera'))}</button>`;
    } else {
      h += `<button class="btn primary" data-action="qr-camera" ${q.status === 'loading' ? 'disabled' : ''}>${esc(t('qrCamera'))}</button>`;
    }
    h += `<label class="btn" for="qr-image-file">${esc(t('qrFromImage'))}</label>
      <input id="qr-image-file" type="file" accept="image/*" hidden>
    </div>`;
  }
  return h + '</div></div>';
}
function attachQrVideo() {
  const v = $('#qr-video');
  if (v && qrStream && v.srcObject !== qrStream) {
    v.srcObject = qrStream;
    v.play().catch(() => {});
  }
}
function stopQrCamera() {
  qrScanToken++;
  if (qrStream) {
    for (const track of qrStream.getTracks()) track.stop();
    qrStream = null;
  }
}
function loadQrLib() {
  if (typeof window !== 'undefined' && window.jsQR) return Promise.resolve(window.jsQR);
  if (qrLibPromise) return qrLibPromise;
  qrLibPromise = new Promise((resolve, reject) => {
    const sc = document.createElement('script');
    sc.src = QR_LIB_URL;
    sc.onload = () => (window.jsQR ? resolve(window.jsQR) : reject(new Error('jsQR missing')));
    sc.onerror = () => { qrLibPromise = null; reject(new Error('jsQR load failed')); };
    document.head.appendChild(sc);
  });
  return qrLibPromise;
}
async function getQrDetector() {
  if (qrDetectorChecked) return qrDetector;
  qrDetectorChecked = true;
  try {
    if (typeof BarcodeDetector !== 'undefined') {
      const formats = await BarcodeDetector.getSupportedFormats();
      if (formats.includes('qr_code')) qrDetector = new BarcodeDetector({ formats: ['qr_code'] });
    }
  } catch (e) { qrDetector = null; }
  return qrDetector;
}
/* canvas に描いた画像からQR文字列を読む。読めなければ null */
async function decodeQrCanvas(canvas) {
  const detector = await getQrDetector();
  if (detector) {
    try {
      const codes = await detector.detect(canvas);
      if (codes && codes.length && codes[0].rawValue) return codes[0].rawValue;
    } catch (e) {}
  }
  let jsQR;
  try { jsQR = await loadQrLib(); } catch (e) { return null; }
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const res = jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' });
  return res && res.data ? res.data : null;
}
/* 画像ソース（ImageBitmap / img / video）を複数スケールで試して読む */
async function decodeQrFromSource(source, srcW, srcH) {
  const detector = await getQrDetector();
  if (detector && typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap) {
    try {
      const codes = await detector.detect(source);
      if (codes && codes.length && codes[0].rawValue) return codes[0].rawValue;
    } catch (e) {}
  }
  const maxSide = Math.max(srcW, srcH);
  const scales = [...new Set([2400, 1600, 1100].map(m => Math.min(1, m / maxSide)))];
  for (const scale of scales) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(srcW * scale));
    canvas.height = Math.max(1, Math.round(srcH * scale));
    canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
    const text = await decodeQrCanvas(canvas);
    if (text) return text;
  }
  // スクリーンショット等でQRが小さい場合: 中央を正方形に切り出して拡大して試す
  const side = Math.min(srcW, srcH);
  if (side > 0 && maxSide > side * 1.2) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1400;
    canvas.getContext('2d').drawImage(source, (srcW - side) / 2, (srcH - side) / 2, side, side, 0, 0, 1400, 1400);
    const text = await decodeQrCanvas(canvas);
    if (text) return text;
  }
  return null;
}
async function readQrFromImageFile(file) {
  if (!S.qrScan) return;
  stopQrCamera();
  S.qrScan.status = 'loading'; S.qrScan.error = '';
  render();
  let text = null;
  try {
    let source = null, w = 0, h = 0, url = null;
    if (typeof createImageBitmap !== 'undefined') {
      try { source = await createImageBitmap(file); w = source.width; h = source.height; } catch (e) { source = null; }
    }
    if (!source) {
      url = URL.createObjectURL(file);
      source = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = url;
      });
      w = source.naturalWidth; h = source.naturalHeight;
    }
    if (w && h) text = await decodeQrFromSource(source, w, h);
    if (url) URL.revokeObjectURL(url);
    if (source && source.close) source.close();
  } catch (e) { text = null; }
  if (!text) {
    if (S.view === 'myqr' && S.qrScan) { S.qrScan.status = 'idle'; S.qrScan.error = t('qrReadFail'); render(); }
    return;
  }
  await handleQrText(text);
}
async function startQrCamera() {
  if (!S.qrScan) return;
  S.qrScan.error = '';
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('no camera');
    qrStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } }, audio: false,
    });
  } catch (e) {
    S.qrScan.status = 'idle'; S.qrScan.error = t('qrCameraFail');
    render();
    return;
  }
  S.qrScan.status = 'camera';
  render();
  const token = ++qrScanToken;
  const loop = async () => {
    if (token !== qrScanToken || !qrStream || S.view !== 'myqr') return;
    const video = $('#qr-video');
    let text = null;
    if (video && video.readyState >= 2 && video.videoWidth) {
      try { text = await decodeQrFromSource(video, video.videoWidth, video.videoHeight); } catch (e) {}
    }
    if (token !== qrScanToken) return;
    if (text) { stopQrCamera(); await handleQrText(text); return; }
    setTimeout(loop, 250);
  };
  loop();
}
/* ペイロード解析（生成側 buildQrPayload の逆）。形式が違えば {error:'notdeck'} */
function parseQrPayload(text) {
  const fail = { error: 'notdeck' };
  if (typeof text !== 'string') return fail;
  const b64 = text.trim();
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64) || b64.length % 4 === 1) return fail;
  let bin;
  try { bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)); } catch (e) { return fail; }
  const bytes = [...bin].map(ch => ch.charCodeAt(0));
  let i = 0;
  const readSection = () => {
    if (i >= bytes.length) return null;
    const n = bytes[i++];
    if (n > 20 || i + n * 3 > bytes.length) return null;
    const nrs = [];
    for (let k = 0; k < n; k++) {
      const v = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
      i += 3;
      if (v % 10 !== 0 || v / 10 <= 0) return null;
      nrs.push(v / 10);
    }
    return nrs;
  };
  const trainerNrs = readSection();
  const pokemonNrs = trainerNrs && readSection();
  if (!trainerNrs || !pokemonNrs) return fail;
  if (trainerNrs.length + pokemonNrs.length !== 20) return fail;
  const perNr = new Map();
  for (const nr of [...trainerNrs, ...pokemonNrs]) {
    perNr.set(nr, (perNr.get(nr) || 0) + 1);
    if (perNr.get(nr) > 2) return fail;
  }
  if (i >= bytes.length) return fail;
  const en = bytes[i++];
  if (en < 1 || en > 3 || i + en !== bytes.length) return fail;
  const energyIds = bytes.slice(i);
  if (new Set(energyIds).size !== en || energyIds.some(id => id < 1 || id > 8)) return fail;
  const energy = energyIds.map(id => ENERGY.find(e => e.id === id).jp);
  return { trainerNrs, pokemonNrs, energy };
}
function deckSignature(cards, energy) {
  const parts = (cards || []).map(c => (c.qrNr != null ? 'q' + c.qrNr : cardId(c)) + 'x' + (c.count || 1)).sort();
  return parts.join(',') + '|' + [...(energy || [])].sort().join(',');
}
async function ensureCatalog() {
  if (S.catalog) return S.catalog;
  loadCatalog();
  for (let k = 0; k < 100 && !S.catalog; k++) await new Promise(r => setTimeout(r, 100));
  return S.catalog || [];
}
async function handleQrText(text) {
  if (!S.qrScan) S.qrScan = { status: 'idle', error: '', name: '', cards: null, energy: [], dupId: null };
  S.qrScan.status = 'loading'; S.qrScan.error = '';
  if (S.view === 'myqr') render();
  const parsed = parseQrPayload(text);
  if (parsed.error) {
    S.qrScan.status = 'idle'; S.qrScan.error = t('qrNotDeck');
    if (S.view === 'myqr') render();
    return;
  }
  const catalog = await ensureCatalog();
  if (qrCatalogRef !== catalog) {
    qrCatalogRef = catalog;
    qrCatalogByNr = new Map(catalog.filter(c => c.qrNr != null).map(c => [c.qrNr, c]));
  }
  const unknown = [...parsed.pokemonNrs, ...parsed.trainerNrs].find(nr => !qrCatalogByNr.has(nr));
  if (unknown != null || !catalog.length) {
    S.qrScan.status = 'idle';
    S.qrScan.error = catalog.length ? t('qrUnknownCard')(unknown) : t('qrReadFail');
    if (S.view === 'myqr') render();
    return;
  }
  const agg = new Map();
  for (const nr of [...parsed.pokemonNrs, ...parsed.trainerNrs]) {
    if (!agg.has(nr)) agg.set(nr, { card: qrCatalogByNr.get(nr), count: 0 });
    agg.get(nr).count++;
  }
  const cards = [...agg.values()]
    .sort((a, b) => ((a.card.kind === 'trainer') - (b.card.kind === 'trainer')) || (a.card.qrNr - b.card.qrNr))
    .map(e => slimCard(e.card, e.count));
  const sig = deckSignature(cards, parsed.energy);
  const dup = MY.decks.find(d => deckSignature(d.cards, d.energy) === sig) || null;
  const faceNames = myFaceCards({ cards }).slice(0, 2).map(c => cardName(c)).filter(Boolean);
  S.qrScan = {
    status: 'preview', error: '',
    name: faceNames.length ? faceNames.join('+') : t('qrDeckName'),
    cards, energy: parsed.energy, dupId: dup ? dup.id : null,
  };
  if (S.view === 'myqr') { render(); window.scrollTo(0, 0); }
}
function saveQrDeck() {
  const q = S.qrScan;
  if (!q || q.status !== 'preview' || !q.cards) return;
  const name = (q.name || '').trim();
  if (!name) { S.myFlash = t('needName'); render(); return; }
  const dup = q.dupId ? myDeckById(q.dupId) : null;
  if (dup && !confirm(t('qrDuplicateConfirm')(dup.name))) return;
  const now = new Date().toISOString();
  const d = { id: uid(), name, cards: q.cards, energy: [...q.energy], createdAt: now, updatedAt: now };
  MY.decks.push(d);
  saveMy();
  S.myDeckId = d.id;
  S.recordDeckId = d.id;
  S.qrScan = null;
  S.myFlash = t('savedDeck');
  S.view = 'mydeck';
  pushHistory();
  render(); window.scrollTo(0, 0);
}


/* ---------------- zoom ---------------- */
const PACK_NAMES = { C2:'銀海の伝説', C1:'デュアルフュージョン', B4b:'ハイクラスパックMEGA', B4a:'ロケット団の野望', B4:'天空の支配者', B3b:'ミラクルデイズ', B3a:'進撃パラドックス', B3:'波動ビート', B2b:'シャイニングメガ', B2a:'パルデアワンダー', B2:'夢幻パレード', B1a:'紅蓮ブレイズ', B1:'メガライジング', A4b:'ハイクラスパックex', A4a:'未知なる水域', A4:'空と海の導き', A3b:'イーブイガーデン', A3a:'異次元クライシス', A3:'双天の守護者', A2b:'シャイニングハイ', A2a:'超克の光', A2:'時空の激闘', A1a:'幻想のいる島', A1:'最強の遺伝子', 'P-A':'プロモパックA', 'P-B':'プロモパックB', 'P-C':'プロモパックC' };
function renderZoom() {
  const el = $('#zoom');
  if (!S.zoom) { el.hidden = true; el.innerHTML = ''; return; }
  const card = S.zoom.card;
  const deck = S.view === 'detail' ? S.snap?._byKey.get(S.deckKey) : null;
  const zoomStepper = deck ? stepperHtml(deck, card)
    : (S.view === 'myedit' && S.myEdit) ? myStepperHtml(card) : '';
  el.hidden = false;
  el.innerHTML = `<div class="zoom-box">
    ${cardImgHtml(card, '', false)}
    <div class="zoom-name">${esc(cardName(card))}</div>
    <div class="zoom-sub">${esc(isEn() ? (card.nameJp || '') : (card.nameEn || ''))}${card.set && card.number != null ? ' ・ ' + esc(card.set) + '-' + esc(card.number) : ''}${card.set && PACK_NAMES[card.set] ? ' ・ ' + esc(PACK_NAMES[card.set]) : ''}${card.adoptPct != null ? ' ・ ' + t('adopt') + ' ' + pct1(card.adoptPct) : ''}</div>
    ${zoomStepper}
    <br><button class="zoom-close" data-action="close-zoom">${esc(t('close'))}</button>
  </div>`;
}

function closeZoom() {
  if (historyReady && history.state && history.state.zoomId) { history.back(); return; }
  S.zoom = null; renderZoom();
}

/* ---------------- help (「？」説明画面) ---------------- */
function renderHelp() {
  const el = $('#help');
  if (!el) return;
  if (!S.helpOpen) { el.hidden = true; el.innerHTML = ''; return; }
  const sections = t('helpSections').map(([title, items]) =>
    `<section class="help-sec"><h3>${esc(title)}</h3><ul>` +
    items.map(item => `<li>${esc(item)}</li>`).join('') +
    '</ul></section>').join('');
  el.hidden = false;
  el.innerHTML = `<div class="help-box" role="dialog" aria-modal="true" aria-label="${esc(t('helpTitle'))}">
    <div class="help-head"><h2>${esc(t('helpTitle'))}</h2>` +
    `<button class="help-close" data-action="help-close" aria-label="${esc(t('close'))}">×</button></div>
    <div class="help-body">${sections}</div>
    <button class="help-close-btn" data-action="help-close">${esc(t('close'))}</button>
  </div>`;
}
function openHelp() {
  if (S.helpOpen) return;
  S.helpOpen = true;
  pushHistory();
  renderHelp();
}
function closeHelp() {
  if (historyReady && history.state && history.state.helpOpen) { history.back(); return; }
  S.helpOpen = false; renderHelp();
}

/* ---------------- 対策検索 ----------------
   相手デッキを1〜3個選び、選んだ相手全員への勝率が高い順にデッキを並べる。
   平均勝率は合計の勝ち÷（勝ち＋負け）（引き分けは除く。相性表・マトリクスと同じ）。
   並び順は試合数が少ない対面が上位に来すぎないよう、1勝1敗分を足して調整する
   （環境期待勝率の対面勝率と同じ考え方）。選んだ相手自身（ミラー）は結果から除く。 */
function counterTargetDecks() {
  if (!S.snap) return [];
  return S.counterTargets.map(k => S.snap._byKey.get(k)).filter(Boolean);
}
function counterPickListHtml() {
  if (!S.snap) return '';
  const q = normalizeSearch(S.counterQuery);
  const decks = [...(S.snap._sorted.share || [])].filter(deck => {
    if (!q) return true;
    const hay = [deck.nameJp, deck.nameEn, ...(deck.face || []).flatMap(c => [c.nameJp, c.nameEn])]
      .map(normalizeSearch).join('|');
    return hay.includes(q);
  });
  if (!decks.length) return `<div class="note">${esc(t('noDecks'))}</div>`;
  return decks.map(deck => {
    const sel = S.counterTargets.includes(deck.key);
    const disabled = !sel && S.counterTargets.length >= 3;
    return `<button class="matrix-extra-row counter-pick-row ${sel ? 'sel' : ''}" data-action="counter-toggle" data-key="${esc(deck.key)}" aria-pressed="${sel}" ${disabled ? 'disabled' : ''}>${faceHtml(deck, false)}<span class="nm">${esc(deckName(deck))}</span><span class="sh">${esc(t('share'))} ${pct1(deck.sharePct)}</span><span class="counter-check" aria-hidden="true">${sel ? '✓' : ''}</span></button>`;
  }).join('');
}
function counterResultsHtml() {
  const targets = counterTargetDecks();
  if (!targets.length) return `<div class="note counter-prompt">${esc(t('counterPrompt'))}</div>`;
  const targetKeys = new Set(targets.map(d => d.key));
  const rows = [];
  for (const deck of S.snap.decks || []) {
    if (targetKeys.has(deck.key)) continue; // ミラー（選んだ相手自身）は除く
    let w = 0, l = 0, d = 0;
    const parts = targets.map(opp => {
      const m = deck._match ? deck._match.get(opp.key) : null;
      const games = m ? gamesOf(m) : 0;
      if (m) { w += m.w || 0; l += m.l || 0; d += m.d || 0; }
      return { opp, m, games, rate: m ? winRateOf(m) : null };
    });
    const decisive = w + l;
    rows.push({
      deck, parts, w, l, d, games: w + l + d,
      avg: decisive ? (w / decisive) * 100 : null,
      score: (w + 1) / (decisive + 2),
    });
  }
  rows.sort((a, b) => b.score - a.score || b.games - a.games || (b.deck.sharePct || 0) - (a.deck.sharePct || 0));
  if (!rows.length) return `<div class="note">${esc(t('noDecks'))}</div>`;
  return rows.map(({ deck, parts, w, l, d, games, avg }, i) => {
    const breakdown = parts.map(({ opp, games: g, rate }) =>
      `<span class="counter-vs ${g < 10 ? 'few' : ''}">vs ${esc(deckName(opp))} <b>${rate == null ? esc(t('counterNoData')) : pct1(rate)}</b>・${esc(t('games')(g))}${g < 10 ? ` <span class="badge-ref">${esc(t('ref'))}</span>` : ''}</span>`
    ).join('');
    return `<button class="deck-row counter-result" data-action="open-deck" data-key="${esc(deck.key)}">
      <span class="counter-rank ${i < 3 ? 'top' : ''}">${i + 1}</span>
      ${faceHtml(deck, false)}
      ${energyColHtml(deck)}
      <span class="deck-main">
        <span class="deck-name">${esc(deckName(deck))}</span>
        <span class="deck-sub"><span>${esc(t('share'))} <b>${pct1(deck.sharePct)}</b></span><span>${esc(t('players')(num(deck.count)))}</span></span>
        <span class="counter-breakdown">${breakdown}</span>
      </span>
      <span class="win-cell">
        <span class="win-head">${games < 10 ? `<span class="badge-ref">${esc(t('ref'))}</span>` : ''}<span class="win-pct">${pct1(avg)}</span></span>
        ${winBarHtml(avg ?? 0)}
        <span class="win-record">${esc(t('counterAvg'))}・${esc(t('record')(w, l, d))}</span>
      </span>
    </button>`;
  }).join('');
}
function renderCounter() {
  const el = $('#counter');
  if (!el) return;
  if (!S.counterOpen || !S.snap) { el.hidden = true; el.innerHTML = ''; return; }
  const targets = counterTargetDecks();
  const chips = targets.length
    ? targets.map(deck => `<span class="counter-chip">${faceHtml(deck, false)}<span class="nm">${esc(deckName(deck))}</span><button data-action="counter-toggle" data-key="${esc(deck.key)}" aria-label="${esc(t('counterRemove')(deckName(deck)))}">×</button></span>`).join('')
    : `<span class="counter-chip-none">${esc(t('none'))}</span>`;
  el.hidden = false;
  el.innerHTML = `<div class="help-box counter-box" role="dialog" aria-modal="true" aria-label="${esc(t('counterTitle'))}">
    <div class="help-head"><h2>${esc(t('counterTitle'))}</h2>` +
    `<button class="help-close" data-action="counter-close" aria-label="${esc(t('close'))}">×</button></div>
    <div class="help-body counter-body">
      <div class="counter-note">${esc(t('counterNote'))}</div>
      <div class="counter-selected-label">${esc(t('counterSelected'))}（${targets.length}/3）</div>
      <div class="counter-chips">${chips}</div>
      <div class="search-box counter-search"><input id="counter-search" type="search" placeholder="${esc(t('counterPickPh'))}" value="${esc(S.counterQuery)}" autocomplete="off"></div>
      <div class="counter-pick-list" id="counter-pick-list">${counterPickListHtml()}</div>
      <div class="counter-results">${counterResultsHtml()}</div>
    </div>
    <button class="help-close-btn" data-action="counter-close">${esc(t('close'))}</button>
  </div>`;
}
function openCounter() {
  if (!S.snap || S.counterOpen) return;
  S.counterOpen = true;
  pushHistory();
  renderCounter();
}
function closeCounter() {
  if (historyReady && history.state && history.state.counterOpen) { history.back(); return; }
  S.counterOpen = false; renderCounter();
}
/* ---------------- render / events ---------------- */
function render() {
  // スワイプ追従中に別の描画が割り込んだら、ステージを片付けてから描く
  // （タブ確定時の描画は committing フラグで除外し、確定側で片付ける）
  let interruptedScroll = null;
  if (typeof swipeState !== 'undefined' && swipeState && swipeState.stage && !swipeState.committing) {
    interruptedScroll = swipeState.originScrollY;
    cleanupSwipeStage(true);
    swipeState = null;
  }
  applyLang();
  $('#topbar').innerHTML = headerHtml();
  const main = $('#main');
  if (S.view !== 'myqr') stopQrCamera();
  if (S.view === 'mypage') {
    main.innerHTML = mypageHtml();
  } else if (S.view === 'myqr') {
    main.innerHTML = qrScanHtml();
    attachQrVideo();
  } else if (S.view === 'mydeck') {
    main.innerHTML = myDeckHtml();
  } else if (S.view === 'myedit') {
    main.innerHTML = myEditHtml();
    renderMyCandResults();
  } else if (S.loading) {
    main.innerHTML = '<div class="skeleton">' + '<div class="sk-row"><div class="sk-card"></div><div class="sk-lines"><div class="sk-line w60"></div><div class="sk-line w40"></div></div><div class="sk-num"></div></div>'.repeat(8) + '</div>';
  } else if (S.view === 'detail' && S.snap) {
    renderDetailBody();
  } else {
    main.innerHTML = rankingHtml();
  }
  updateSearchCount();
  onScroll();
  // スワイプ割り込みで片付けた場合は、ランキング表示なら元の位置へ戻す
  // （タブ／環境切り替え等、呼び出し側が後から位置を決める場合はそちらが上書きする）
  if (interruptedScroll != null && (S.view === 'ranking' || S.view === 'detail')) window.scrollTo(0, interruptedScroll);
}
function renderDetailBody() {
  const deck = S.snap?._byKey.get(S.deckKey);
  if (!deck) { S.view = 'ranking'; render(); return; }
  $('#main').innerHTML = detailHtmlFor(S.detailTab);
  if (S.detailTab === 'build') renderCandResults();
}
function openDeck(key) {
  if (!S.snap?._byKey.has(key)) return;
  if (S.view === 'detail' && S.deckKey === key) return; // 詳細マトリクスの自デッキ見出し等
  saveTabScroll(); saveDetailScroll();
  if (S.view === 'detail' && S.deckKey && S.deckKey !== key) S.detailStack.push(S.deckKey);
  S.view = 'detail'; S.deckKey = key; S.detailTab = 'build'; S.candQuery = ''; S.zoom = null; S.detailMatrixSel = null; S.repListOpen = false;
  S.counterOpen = false;
  pushHistory();
  render(); renderCounter();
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
    render(); restoreTabScroll();
  }
}
function onScroll() {
  const bar = $('#topbar');
  bar.classList.remove('shrunk');
}
/* 下に引っ張って更新の無効化。overscroll-behavior-y:none が主で、
   未対応ブラウザ向けに、最上部で下方向へ引くタッチだけを止める。
   通常スクロール・内部リスト・マトリクスの横スクロール・ピンチは邪魔しない。 */
let ptrStartX = null, ptrStartY = null;
document.addEventListener('touchstart', e => {
  if (e.touches.length === 1) { ptrStartX = e.touches[0].clientX; ptrStartY = e.touches[0].clientY; }
  else { ptrStartX = ptrStartY = null; }
}, { passive: true });
document.addEventListener('touchmove', e => {
  if (ptrStartY == null || e.touches.length !== 1) return;
  const dx = e.touches[0].clientX - ptrStartX;
  const dy = e.touches[0].clientY - ptrStartY;
  if (dy <= 0 || dy <= Math.abs(dx)) return; // 下方向が主でない操作は通す
  const inner = e.target && e.target.closest ? e.target.closest('.matrix-extra-list,.rep-list,.help-body,.counter-pick-list') : null;
  if (inner && inner.scrollTop > 0) return; // 内部リストを戻すスクロールは通す
  if ((window.scrollY || document.documentElement.scrollTop || 0) <= 0) e.preventDefault();
}, { passive: false });

/* ランキング画面・詳細画面の左右スワイプでタブ切り替え（左スワイプ=次のタブ、右スワイプ=前のタブ）。
   詳細画面は「構築・入れ替え候補」「相性表」「マトリクス」の切り替えで、各タブのスクロール位置を保持する。
   指の横移動に画面が追従し、隣のタブが見えてくる。指を離すと移動量と速度で
   次のタブに吸い付くか元に戻る。横方向が確定してから追従を始めるので縦スクロールを
   邪魔しない（#main の touch-action:pan-y と併用）。
   検索欄・プルダウン・内部リスト・画面端（ブラウザの戻るジェスチャ）から始めた操作は対象外。
   スワイプ直後のclickは止めて、デッキ行や星ボタンが誤って反応しないようにする。
   現在タブはDOMをそのままステージへ移して動かし（画像の再読み込みなし）、
   隣タブだけを描画して横に並べる。隣タブは保存済みスクロール位置で表示するので、
   確定した瞬間に実際の画面と位置が一致する。 */
function switchRankTab(key) {
  if (!RANK_TABS.some(tb => tb.key === key)) return false;
  if (S.tab === key && S.view === 'ranking') return false;
  saveTabScroll();
  S.tab = key; S.view = 'ranking'; S.deckKey = null; S.detailStack = []; S.zoom = null;
  pushHistory();
  if (S.tab === 'prizes') loadPrizes();
  render(); restoreTabScroll();
  return true;
}
const DETAIL_TABS = [{ key: 'build' }, { key: 'match' }, { key: 'matrix' }];
function switchDetailTab(key) {
  if (!DETAIL_TABS.some(tb => tb.key === key)) return false;
  if (S.view !== 'detail' || S.detailTab === key) return false;
  saveDetailScroll();
  S.detailTab = key;
  S.repListOpen = false;
  pushHistory();
  render(); restoreDetailScroll();
  return true;
}
function swipeTabDelta(dx, dy, dt) {
  if (dt > 1000) return 0;
  if (Math.abs(dx) < 64) return 0;
  if (Math.abs(dx) < Math.abs(dy) * 1.8) return 0;
  return dx < 0 ? 1 : -1;
}
/* 指を離した時の確定判定。1=次のタブ、-1=前のタブ、0=元に戻る。
   画面幅の28%（最大120px）以上引くか、速いフリックで確定する。 */
function swipeSnapDecision(dx, velocity, width) {
  const threshold = Math.min(120, width * 0.28);
  if (dx <= -threshold || (dx <= -24 && velocity <= -0.45)) return 1;
  if (dx >= threshold || (dx >= 24 && velocity >= 0.45)) return -1;
  return 0;
}
function rankingHtmlFor(tabKey) {
  const prev = S.tab;
  S.tab = tabKey;
  try { return rankingHtml(); } finally { S.tab = prev; }
}
function detailHtmlFor(tabKey) {
  const deck = S.snap?._byKey.get(S.deckKey);
  if (!deck) return '';
  if (tabKey === 'build') return buildHtml(deck);
  if (tabKey === 'matrix') return matrixHtml({ detailDeck: deck });
  return matchupHtml(deck);
}
function swipeTabsOf(kind) { return kind === 'detail' ? DETAIL_TABS : RANK_TABS; }
function swipeCurrentKey(state) { return state.kind === 'detail' ? S.detailTab : S.tab; }
function setTabActivePreview(kind, key) {
  const sel = kind === 'detail' ? '#topbar .tab[data-action="detail-tab"]' : '#topbar .tab[data-action="tab"]';
  document.querySelectorAll(sel).forEach(el => {
    const on = el.dataset.key === key;
    el.classList.toggle('active', on);
    el.setAttribute('aria-selected', on ? 'true' : 'false');
  });
}
let swipeState = null;
let suppressClickUntil = 0;
function refreshSwipeNeighbor() {
  if (!swipeState || swipeState.kind !== 'ranking' || !swipeState.neighborInner || !swipeState.neighborKey) return;
  swipeState.neighborInner.innerHTML = rankingHtmlFor(swipeState.neighborKey);
}
function setSwipeNeighbor(state, dir) {
  state.dir = dir;
  if (state.neighborPane) { state.neighborPane.remove(); state.neighborPane = null; state.neighborInner = null; }
  const tabs = swipeTabsOf(state.kind);
  const idx = tabs.findIndex(tb => tb.key === swipeCurrentKey(state));
  const neighbor = tabs[idx + dir];
  state.neighborKey = neighbor ? neighbor.key : null;
  if (!neighbor) return;
  if (state.kind === 'ranking' && neighbor.key === 'prizes' && !S.prizes) loadPrizes();
  const pane = document.createElement('div');
  pane.className = 'swipe-pane';
  pane.style.left = dir === 1 ? '100%' : '-100%';
  const inner = document.createElement('div');
  inner.className = 'swipe-pane-inner';
  const saved = (state.kind === 'detail'
    ? detailScrollPositions.get(detailScrollKey(neighbor.key))
    : tabScrollPositions.get(tabScrollKey(neighbor.key))) || 0;
  inner.style.transform = `translate3d(0,${-saved}px,0)`;
  inner.innerHTML = state.kind === 'detail' ? detailHtmlFor(neighbor.key) : rankingHtmlFor(neighbor.key);
  pane.appendChild(inner);
  state.track.appendChild(pane);
  // 構築タブが隣の時は、その他カードの検索結果もプレビューに入れる
  if (state.kind === 'detail' && neighbor.key === 'build' && S.candQuery) renderCandResults();
  state.neighborPane = pane;
  state.neighborInner = inner;
}
function buildSwipeStage(state) {
  const main = $('#main');
  const header = $('#topbar');
  // DOMを移す前に現在タブの位置を保存する（移した後は高さが崩れて位置が丸められる）
  saveTabScroll(); saveDetailScroll();
  state.originScrollY = window.scrollY || document.documentElement.scrollTop || 0;
  state.width = window.innerWidth;
  state.stageTop = header.getBoundingClientRect().bottom;
  // ヘッダー下端に見えている位置が、現在タブ内容のどこか
  const offset = Math.max(0, state.stageTop - main.getBoundingClientRect().top);
  const stage = document.createElement('div');
  stage.className = 'swipe-stage';
  stage.style.top = state.stageTop + 'px';
  const track = document.createElement('div');
  track.className = 'swipe-track';
  const pane = document.createElement('div');
  pane.className = 'swipe-pane';
  pane.style.left = '0';
  const inner = document.createElement('div');
  inner.className = 'swipe-pane-inner';
  inner.style.transform = `translate3d(0,${-offset}px,0)`;
  // 空になった #main でページ高さが崩れ、スクロール位置が丸められないよう高さを保持する
  state.mainMinHeight = main.style.minHeight;
  main.style.minHeight = main.offsetHeight + 'px';
  swipeStageActive = true;
  while (main.firstChild) inner.appendChild(main.firstChild); // 現在タブはDOMごと移す
  pane.appendChild(inner);
  track.appendChild(pane);
  stage.appendChild(track);
  document.body.appendChild(stage);
  state.stage = stage;
  state.track = track;
  state.currentInner = inner;
  state.dir = 0;
  state.neighborKey = null;
  state.neighborPane = null;
  state.neighborInner = null;
  state.displayDx = 0;
  state.previewKey = swipeCurrentKey(state);
}
function cleanupSwipeStage(restoreMain) {
  const state = swipeState;
  if (!state || !state.stage) return;
  const main = $('#main');
  if (restoreMain && state.currentInner) {
    while (state.currentInner.firstChild) main.appendChild(state.currentInner.firstChild);
  }
  if (main) main.style.minHeight = state.mainMinHeight || '';
  swipeStageActive = false;
  state.stage.remove();
  state.stage = null;
  state.track = null;
  state.currentInner = null;
  state.neighborPane = null;
  state.neighborInner = null;
}
function updateSwipeTransform(state, rawDx) {
  const dir = rawDx < 0 ? 1 : rawDx > 0 ? -1 : state.dir;
  // 開始位置付近で指が揺れるたびに隣タブを描き直さないよう、方向転換は24pxから
  if (dir && dir !== state.dir && Math.abs(rawDx) >= 24) setSwipeNeighbor(state, dir);
  let displayDx;
  if (dir !== state.dir) {
    displayDx = rawDx;
  } else if (state.neighborKey) {
    displayDx = Math.max(-state.width, Math.min(state.width, rawDx));
  } else {
    // 両端では抵抗感のある動き（引くほど重くなる）
    const a = Math.abs(rawDx);
    displayDx = Math.sign(rawDx) * (110 * a / (110 + a));
  }
  state.displayDx = displayDx;
  state.track.style.transform = `translate3d(${displayDx}px,0,0)`;
  const previewKey = (state.neighborKey && Math.abs(displayDx) >= state.width / 2)
    ? state.neighborKey : swipeCurrentKey(state);
  if (previewKey !== state.previewKey) {
    state.previewKey = previewKey;
    setTabActivePreview(state.kind, previewKey);
  }
}
function finishSwipe(state, commitDir) {
  state.phase = 'animating';
  state.stage.style.pointerEvents = 'auto'; // アニメーション中の誤タップ防止
  const commit = commitDir !== 0 && !!state.neighborKey;
  const targetX = commit ? (commitDir === 1 ? -state.width : state.width) : 0;
  setTabActivePreview(state.kind, commit ? state.neighborKey : swipeCurrentKey(state));
  const remaining = Math.abs(targetX - state.displayDx);
  const duration = Math.max(150, Math.min(300, remaining / state.width * 340));
  let done = false;
  const finish = () => {
    if (done || swipeState !== state) return;
    done = true;
    if (commit) {
      state.committing = true;
      suppressClickUntil = Date.now() + 500;
      // switchRankTab 内の saveTabScroll はステージ表示中のため効かない。
      // 元タブの位置は buildSwipeStage で保存済みで、隣タブの位置は
      // switchRankTab が復元する。
      const ok = state.kind === 'detail'
        ? switchDetailTab(state.neighborKey)
        : switchRankTab(state.neighborKey);
      cleanupSwipeStage(!ok);
      /* min-height 解除でページ高さが変わり、確定時の復元が丸められることがあるので
         片付け後にもう一度合わせる */
      if (ok && state.kind === 'detail') restoreDetailScroll();
      else if (ok) restoreTabScroll();
      else window.scrollTo(0, state.originScrollY || 0);
    } else {
      cleanupSwipeStage(true);
      window.scrollTo(0, state.originScrollY || 0);
    }
    swipeState = null;
  };
  if (state.track.animate) {
    const anims = [state.track.animate(
      [{ transform: `translate3d(${state.displayDx}px,0,0)` },
       { transform: `translate3d(${targetX}px,0,0)` }],
      { duration, easing: 'cubic-bezier(.22,.61,.36,1)', fill: 'forwards' })];
    if (commit && state.kind === 'ranking') {
      // 検索行の有無でヘッダー高さが変わるタブ間では、ステージ上端も合わせて動かし
      // 確定した瞬間に内容が上下に跳ねないようにする
      const hasSearch = key => key !== 'matrix' && key !== 'prizes';
      const searchRow = document.querySelector('.search-row');
      const searchH = searchRow ? searchRow.offsetHeight : 54;
      const deltaTop = ((hasSearch(state.neighborKey) ? 1 : 0) - (hasSearch(S.tab) ? 1 : 0)) * searchH;
      if (deltaTop) {
        anims.push(state.stage.animate(
          [{ top: state.stageTop + 'px' }, { top: (state.stageTop + deltaTop) + 'px' }],
          { duration, easing: 'cubic-bezier(.22,.61,.36,1)', fill: 'forwards' }));
      }
    }
    Promise.all(anims.map(a => a.finished.catch(() => {}))).then(finish);
    setTimeout(finish, duration + 120); // finishedが来ない環境向けの保険
  } else {
    state.track.style.transform = `translate3d(${targetX}px,0,0)`;
    setTimeout(finish, 30);
  }
}
document.addEventListener('touchstart', e => {
  if (swipeState && swipeState.phase === 'animating') return;
  swipeState = null;
  if (e.touches.length !== 1 || (S.view !== 'ranking' && S.view !== 'detail') || S.zoom || S.helpOpen || S.counterOpen) return;
  if (S.view === 'detail' && !(S.snap && S.snap._byKey.has(S.deckKey))) return;
  const target = e.target;
  if (target && target.closest && target.closest('input,select,textarea,[contenteditable="true"],.matrix-extra-list,.rep-list,.rep-toggle,#zoom,#help,#counter,.stepper,.add-btn,.energy-pick,.build-bar,.seg')) return;
  const x = e.touches[0].clientX;
  if (x < 24 || x > window.innerWidth - 24) return;
  const now = Date.now();
  swipeState = {
    kind: S.view === 'detail' ? 'detail' : 'ranking',
    x, y: e.touches[0].clientY, t: now, locked: false, phase: 'tracking',
    samples: [{ x, t: now }], stage: null, committing: false,
  };
}, { passive: true });
document.addEventListener('touchmove', e => {
  const state = swipeState;
  if (!state) return;
  if (state.phase === 'animating') { e.preventDefault(); return; }
  if (e.touches.length !== 1) {
    if (state.locked) finishSwipe(state, 0); else swipeState = null;
    return;
  }
  const x = e.touches[0].clientX;
  const y = e.touches[0].clientY;
  const now = Date.now();
  state.samples.push({ x, t: now });
  while (state.samples.length > 2 && now - state.samples[0].t > 120) state.samples.shift();
  const dx = x - state.x;
  const dy = y - state.y;
  if (!state.locked) {
    if (Math.abs(dy) > 12 && Math.abs(dy) >= Math.abs(dx)) { swipeState = null; return; } // 縦スクロールに譲る
    if (Math.abs(dx) <= 12 || Math.abs(dx) <= Math.abs(dy) * 1.4) return; // 横方向が確定するまで待つ
    state.locked = true;
    state.phase = 'dragging';
    buildSwipeStage(state);
  }
  e.preventDefault(); // 追従中は縦スクロールさせない
  updateSwipeTransform(state, dx);
}, { passive: false });
document.addEventListener('touchend', e => {
  const state = swipeState;
  if (!state || state.phase === 'animating') return;
  if (!state.locked) { swipeState = null; return; }
  const end = e.changedTouches && e.changedTouches[0];
  const endX = end ? end.clientX : state.x + state.displayDx;
  const now = Date.now();
  const first = state.samples[0];
  const velocity = first && now > first.t ? (endX - first.x) / (now - first.t) : 0;
  const decision = swipeSnapDecision(endX - state.x, velocity, state.width);
  suppressClickUntil = now + 500;
  const tabs = swipeTabsOf(state.kind);
  const idx = tabs.findIndex(tb => tb.key === swipeCurrentKey(state));
  const commit = decision !== 0 && !!tabs[idx + decision] && decision === state.dir;
  finishSwipe(state, commit ? decision : 0);
}, { passive: true });
document.addEventListener('touchcancel', () => {
  const state = swipeState;
  if (!state || state.phase === 'animating') return;
  if (state.locked) { suppressClickUntil = Date.now() + 500; finishSwipe(state, 0); }
  else swipeState = null;
}, { passive: true });
window.addEventListener('resize', () => {
  fitMatrixTotals(document);
  fitPageWidth();
  if (swipeState && swipeState.stage && !swipeState.committing) {
    const originScrollY = swipeState.originScrollY || 0;
    const kind = swipeState.kind;
    cleanupSwipeStage(true);
    setTabActivePreview(kind, kind === 'detail' ? S.detailTab : S.tab);
    swipeState = null;
    window.scrollTo(0, originScrollY);
  }
});

let scrollTick = false;
window.addEventListener('scroll', () => {
  /* 位置はスクロールのたびに保存しておく。切り替え時の保存だけに頼ると、
     保存前に描画が割り込む経路で位置が失われる。ステージ表示中・ランキング以外・
     読み込み中（骨組みで高さが崩れている）は saveTabScroll 側とここで弾く。 */
  if (!S.loading) { saveTabScroll(); saveDetailScroll(); }
  if (scrollTick) return;
  scrollTick = true;
  requestAnimationFrame(() => { scrollTick = false; onScroll(); });
}, { passive: true });

document.addEventListener('click', e => {
  if (Date.now() < suppressClickUntil) { e.preventDefault(); e.stopPropagation(); return; }
  const zoomEl = e.target.closest('[data-zoom]');
  const actEl = e.target.closest('[data-action]');
  // カード画像タップは拡大（行タップより優先）。ただしステッパー等のボタンは除く
  if (zoomEl && (!actEl || actEl.contains(zoomEl))) {
    const card = cardRegistry.get(zoomEl.dataset.zoom);
    if (card) { S.zoom = { card }; pushHistory(); renderZoom(); return; }
  }
  if (S.zoom && e.target.closest('#zoom') && !e.target.closest('.zoom-box .card-img, .zoom-box .stepper, .zoom-close')) { closeZoom(); return; }
  if (S.helpOpen && e.target.closest('#help') && !e.target.closest('.help-box')) { closeHelp(); return; }
  if (S.counterOpen && e.target.closest('#counter') && !e.target.closest('.counter-box')) { closeCounter(); return; }
  if (!actEl) return;
  const action = actEl.dataset.action;
  const deck = S.snap?._byKey.get(S.deckKey);
  switch (action) {
    case 'env': if (actEl.dataset.key && actEl.dataset.key !== S.envKey) selectEnv(actEl.dataset.key); break;
    case 'refresh': refreshData(); break;
    case 'home': goHome(); break;
    case 'help-open': openHelp(); break;
    case 'help-close': closeHelp(); break;
    case 'counter-open': openCounter(); break;
    case 'counter-close': closeCounter(); break;
    case 'counter-toggle': {
      const key = actEl.dataset.key;
      if (S.counterTargets.includes(key)) S.counterTargets = S.counterTargets.filter(k => k !== key);
      else if (S.counterTargets.length < 3 && S.snap?._byKey.has(key)) S.counterTargets = [...S.counterTargets, key];
      else break;
      replaceHistory();
      renderCounter();
      break;
    }
    case 'lang':
      S.lang = isEn() ? 'ja' : 'en';
      try { localStorage.setItem('lang', S.lang); } catch (e) {}
      applyLang(); render(); renderZoom(); renderHelp(); renderCounter(); updateSearchCount();
      break;
    case 'tab': switchRankTab(actEl.dataset.key); break;
    case 'prize-toggle': {
      const id = actEl.dataset.key;
      if (S.prizeOpen.has(id)) S.prizeOpen.delete(id); else S.prizeOpen.add(id);
      $('#main').innerHTML = prizesHtml();
      break;
    }
    case 'clear-query': S.query = ''; render(); break;
    case 'open-deck': openDeck(actEl.dataset.key); break;
    case 'fav-toggle': {
      const d = S.snap?._byKey.get(actEl.dataset.key);
      if (d && toggleFav(d)) refreshFavButtons(d);
      break;
    }
    case 'back': goBack(); break;
    case 'detail-tab': switchDetailTab(actEl.dataset.key); break;
    case 'theme': {
      S.theme = S.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('theme', S.theme); } catch (e) {}
      applyTheme();
      actEl.classList.toggle('on', S.theme === 'dark');
      actEl.setAttribute('aria-checked', String(S.theme === 'dark'));
      break;
    }
    case 'match-sort': if (S.matchSort !== actEl.dataset.key) { S.matchSort = actEl.dataset.key; pushHistory(); renderDetailBody(); } break;
    case 'matrix-cell':
      if (S.view === 'detail') {
        S.detailMatrixSel = { row: actEl.dataset.row, col: actEl.dataset.col };
        renderDetailBody();
      } else {
        S.matrixSel = { row: actEl.dataset.row, col: actEl.dataset.col };
        $('#main').innerHTML = matrixHtml();
      }
      break;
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
    case 'rep-toggle': {
      S.repListOpen = !S.repListOpen;
      if (S.repListOpen) loadPrizeBuilds(S.envKey);
      const y = window.scrollY || 0;
      renderDetailBody();
      window.scrollTo(0, y);
      break;
    }
    case 'rep-pick': {
      if (!deck) break;
      const entry = S.prizeBuilds.get(S.envKey);
      const list = entry && entry.status === 'ready' ? (entry.data.decks[deck.key] || []) : [];
      const idx = Number(actEl.dataset.idx);
      const picked = list[idx];
      if (!picked || !Array.isArray(picked.cards)) break;
      S.repSel.set(repSelKey(deck), { index: idx, build: picked });
      // 編集状態を選んだ構築で作り直す（＋−・QR・マイページ保存はこの構築で動く）
      S.builds.delete(S.envKey + '|' + deck.key);
      S.repListOpen = false;
      const y = window.scrollY || 0;
      renderDetailBody();
      window.scrollTo(0, y);
      break;
    }
    case 'make-qr': if (deck) makeQr(deck); break;
    case 'clear-cand': S.candQuery = ''; renderDetailBody(); break;
    case 'close-zoom': closeZoom(); break;
    case 'save-qr': saveQrPng(); break;
    case 'matrix-extra-toggle': S.matrixExtraOpen = !S.matrixExtraOpen; $('#main').innerHTML = rankingHtml(); break;
    case 'matrix-extra-pick': S.matrixExtra = actEl.dataset.key || ''; S.matrixExtraOpen = false; S.matrixSel = null; pushHistory(); $('#main').innerHTML = rankingHtml(); break;
    case 'close-qr': { const a = $('#qr-area'); if (a) a.innerHTML = ''; break; }
    case 'my-open': if (S.view !== 'mypage') openMypage(); break;
    case 'my-new': startMyEdit({ name: '', cards: [], energy: [] }); break;
    case 'my-qr-register': openQrRegister(); break;
    case 'qr-camera': startQrCamera(); break;
    case 'qr-camera-stop': stopQrCamera(); if (S.qrScan) { S.qrScan.status = 'idle'; S.qrScan.error = ''; } render(); break;
    case 'qr-rescan': S.qrScan = { status: 'idle', error: '', name: '', cards: null, energy: [], dupId: null }; render(); break;
    case 'qr-save': saveQrDeck(); break;
    case 'my-deck-open': {
      S.myDeckId = actEl.dataset.key; S.view = 'mydeck'; S.zoom = null; S.myFlash = '';
      pushHistory(); render(); window.scrollTo(0, 0); break;
    }
    case 'my-edit': { const d = myDeckById(actEl.dataset.key); if (d) startMyEdit(d); break; }
    case 'my-delete': {
      if (!confirm(t('confirmDeleteDeck'))) break;
      MY.decks = MY.decks.filter(d => d.id !== actEl.dataset.key);
      MY.matches = MY.matches.filter(m => m.deckId !== actEl.dataset.key);
      saveMy(); S.view = 'mypage'; S.myDeckId = null;
      pushHistory(); render(); window.scrollTo(0, 0); break;
    }
    case 'save-to-my': {
      if (!deck) break;
      const build = getBuild(deck);
      const cards = [];
      for (const id of build.order) {
        const e = build.cards.get(id);
        if (e.count > 0) cards.push(slimCard(e.card, e.count));
      }
      const existing = favDeckOf(deck.key);
      startMyEdit({
        id: existing ? existing.id : null,
        name: existing ? existing.name : deckName(deck),
        cards, energy: [...build.energy], sourceKey: deck.key,
      });
      break;
    }
    case 'my-editor-save': saveMyEdit(); break;
    case 'my-step': {
      const card = cardRegistry.get(actEl.dataset.card);
      if (card && S.myEdit) setMyCount(card, Number(actEl.dataset.delta));
      break;
    }
    case 'my-energy': {
      if (!S.myEdit) break;
      const jp = actEl.dataset.jp;
      if (S.myEdit.energy.has(jp)) { if (S.myEdit.energy.size > 1) S.myEdit.energy.delete(jp); }
      else if (S.myEdit.energy.size < 3) S.myEdit.energy.add(jp);
      refreshMyEditParts();
      break;
    }
    case 'record-deck': S.recordDeckId = actEl.dataset.key; S.myFlash = ''; render(); break;
    case 'opp-pick': {
      const key = actEl.dataset.key;
      if (key === '__other__') {
        S.oppSel = { key: '__other__', nameJp: '', nameEn: '', face: [], energy: [] };
      } else {
        const d = S.snap?._byKey.get(key);
        if (d) S.oppSel = { key: d.key, nameJp: d.nameJp || '', nameEn: deckNameEnOf(d), face: d.face || [], energy: d.energy || [] };
      }
      S.oppOpen = false; S.oppQuery = ''; S.myFlash = '';
      render();
      break;
    }
    case 'my-record': recordMatch(actEl.dataset.deck, actEl.dataset.result); break;
    case 'match-delete': {
      MY.matches = MY.matches.filter(m => m.id !== actEl.dataset.key);
      saveMy(); render(); break;
    }
    case 'my-export': exportMy(); break;
    case 'my-qr': {
      const d = myDeckById(S.myDeckId);
      if (d) makeQrForBuild(myBuildOf(d));
      break;
    }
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
      b.setAttribute('aria-label', t('clearSearch')); b.textContent = '×';
      box.appendChild(b);
    } else if (!S.query && hasClear) hasClear.remove();
  }
  if (e.target.id === 'counter-search') {
    S.counterQuery = e.target.value;
    const el = $('#counter-pick-list');
    if (el) el.innerHTML = counterPickListHtml();
  }
  if (e.target.id === 'opp-search') {
    S.oppQuery = e.target.value;
    S.oppOpen = true;
    const el = $('#opp-list');
    if (el) el.innerHTML = oppListHtml();
  }
  if (e.target.id === 'opp-memo') S.oppMemo = e.target.value;
  if (e.target.id === 'my-deck-name' && S.myEdit) S.myEdit.name = e.target.value;
  if (e.target.id === 'qr-deck-name' && S.qrScan) S.qrScan.name = e.target.value;
  if (e.target.id === 'my-card-search' && S.myEdit) {
    S.myEdit.query = e.target.value;
    if (S.myEdit.query && !S.catalog) loadCatalog();
    renderMyCandResults();
  }
  if (e.target.id === 'cand-search') {
    S.candQuery = e.target.value;
    if (S.candQuery && !S.catalog) loadCatalog();
    const box = e.target.closest('.search-box');
    const hasClear = box.querySelector('.search-clear');
    if (S.candQuery && !hasClear) {
      const b = document.createElement('button');
      b.className = 'search-clear'; b.dataset.action = 'clear-cand';
      b.setAttribute('aria-label', t('clearSearch')); b.textContent = '×';
      box.appendChild(b);
    } else if (!S.candQuery && hasClear) hasClear.remove();
    renderCandResults();
  }
});
document.addEventListener('change', e => {
  if (e.target.id === 'qr-image-file' && e.target.files && e.target.files[0]) {
    readQrFromImageFile(e.target.files[0]);
    e.target.value = '';
  }
  if (e.target.id === 'my-import-file' && e.target.files && e.target.files[0]) {
    importMy(e.target.files[0]);
    e.target.value = '';
  }
  if (e.target.id === 'past-select' && e.target.value) selectEnv(e.target.value);
  if (e.target.id === 'matrix-extra-select') { S.matrixExtra = e.target.value; S.matrixSel = null; $('#main').innerHTML = rankingHtml(); }
});
document.addEventListener('focusin', e => {
  if (e.target.id === 'opp-search' && !S.oppOpen) {
    S.oppOpen = true;
    const el = $('#opp-list');
    if (el) el.innerHTML = oppListHtml();
  }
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
    if (card.qrNr == null) return { error: t('qrError')(cardName(card)) };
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
function makeQr(deck) { makeQrForBuild(getBuild(deck)); }
function makeQrForBuild(build) {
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
  const img = document.createElement('img');
  img.src = canvas.toDataURL('image/png');
  img.alt = 'QR';
  img.className = 'qr-img';
  box.appendChild(img);
  const hint = document.createElement('div');
  hint.className = 'note';
  hint.textContent = t('qrLongPress');
  box.appendChild(hint);
  const actions = document.createElement('div');
  actions.className = 'build-actions';
  actions.innerHTML = `<button class="btn" data-action="close-qr">${esc(t('close'))}</button>` +
    `<button class="btn primary" data-action="save-qr">${esc(t('savePng'))}</button>`;
  box.appendChild(actions);
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
async function saveQrPng() {
  if (!lastQrCanvas) return;
  const blob = await new Promise(r => lastQrCanvas.toBlob(r, 'image/png'));
  const file = new File([blob], 'pokepoke-deck-qr.png', { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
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
    const hadController = !!navigator.serviceWorker.controller;
    let swReloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      /* 新しい版が有効になったら一度だけ読み直して、新しいJSで動かす
         （初回インストール時は読み直さない） */
      if (!hadController || swReloaded) return;
      swReloaded = true;
      location.reload();
    });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
      .then(reg => reg.update())
      .catch(() => {});
  }
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { qrEncode, buildQrPayload, parseQrPayload, deckSignature, normalizeSearch, deckName, cardName, STR, ENV_EN, swipeTabDelta, swipeSnapDecision, RANK_TABS };
}
