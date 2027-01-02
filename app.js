'use strict';
/* ポケポケデッキ検索 (GitHub Pages版) フロントエンド
   データは data/index.json / data/env-{key}.json / data/cards.json を読むだけの静的アプリ。
   QRコード生成は下部の自前実装。読み取りは BarcodeDetector 優先、無ければ同梱 jsQR (Apache-2.0) を遅延読み込み。 */

/* エネルギー名は各言語のTCGタイプ名（TCGdexのタイプ一覧・Bulbapedia等で確認） */
const ENERGY = [
  { jp: '草', id: 1, file: 'grass', names: { en: 'Grass', fr: 'Plante', de: 'Pflanze', es: 'Planta', it: 'Erba', pt: 'Planta', ko: '풀', 'zh-TW': '草' } },
  { jp: '炎', id: 2, file: 'fire', names: { en: 'Fire', fr: 'Feu', de: 'Feuer', es: 'Fuego', it: 'Fuoco', pt: 'Fogo', ko: '불꽃', 'zh-TW': '火' } },
  { jp: '水', id: 3, file: 'water', names: { en: 'Water', fr: 'Eau', de: 'Wasser', es: 'Agua', it: 'Acqua', pt: 'Água', ko: '물', 'zh-TW': '水' } },
  { jp: '雷', id: 4, file: 'lightning', names: { en: 'Lightning', fr: 'Électrique', de: 'Elektro', es: 'Rayo', it: 'Lampo', pt: 'Elétrico', ko: '번개', 'zh-TW': '雷' } },
  { jp: '超', id: 5, file: 'psychic', names: { en: 'Psychic', fr: 'Psy', de: 'Psycho', es: 'Psíquico', it: 'Psico', pt: 'Psíquico', ko: '초', 'zh-TW': '超' } },
  { jp: '闘', id: 6, file: 'fighting', names: { en: 'Fighting', fr: 'Combat', de: 'Kampf', es: 'Lucha', it: 'Lotta', pt: 'Lutador', ko: '격투', 'zh-TW': '鬥' } },
  { jp: '悪', id: 7, file: 'darkness', names: { en: 'Darkness', fr: 'Obscurité', de: 'Unlicht', es: 'Oscura', it: 'Oscurità', pt: 'Sombrio', ko: '악', 'zh-TW': '惡' } },
  { jp: '鋼', id: 8, file: 'metal', names: { en: 'Metal', fr: 'Métal', de: 'Metall', es: 'Metálica', it: 'Metallo', pt: 'Metal', ko: '강철', 'zh-TW': '鋼' } },
];
const energyByJp = Object.fromEntries(ENERGY.map(e => [e.jp, e]));

/* ---------------- i18n（ポケポケ対応9言語） ----------------
   日本語・英語・スペイン語（欧州）・フランス語・ドイツ語・イタリア語・
   ブラジルポルトガル語・韓国語・中国語（繁体字）。公式の対応言語一覧に準拠。
   カード名（日英以外）は data/card-names-i18n.json（出典:
   flibustier/pokemon-tcg-pocket-database）を必要時に読み込む。
   カード画像は game.pokemontcgpocket.app/{lang}/tcgp/{set}/{number}/low.webp */
const LANGS = [
  { code: 'ja', label: '日本語', short: '日本語', locale: 'ja-JP', img: 'ja' },
  { code: 'en', label: 'English', short: 'English', locale: 'en-US', img: 'en' },
  { code: 'fr', label: 'Français', short: 'Français', locale: 'fr-FR', img: 'fr' },
  { code: 'de', label: 'Deutsch', short: 'Deutsch', locale: 'de-DE', img: 'de' },
  { code: 'es', label: 'Español', short: 'Español', locale: 'es-ES', img: 'es' },
  { code: 'it', label: 'Italiano', short: 'Italiano', locale: 'it-IT', img: 'it' },
  { code: 'pt', label: 'Português (Brasil)', short: 'Português', locale: 'pt-BR', img: 'pt', imgAlt: 'pt-br' },
  { code: 'ko', label: '한국어', short: '한국어', locale: 'ko-KR', img: 'ko' },
  { code: 'zh-TW', label: '繁體中文', short: '繁體中文', locale: 'zh-TW', img: 'zh-tw' },
];
const LANG_CODES = LANGS.map(l => l.code);
function normalizeLang(v) {
  if (!v) return null;
  const s = String(v).toLowerCase();
  if (s === 'zh' || s.startsWith('zh-') || s.startsWith('zh_')) return 'zh-TW';
  const base = s.split(/[-_]/)[0];
  return LANG_CODES.includes(base) ? base : null;
}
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
  fr: {
    title: 'Recherche de decks Poké Pocket', refresh: 'Actualiser', home: 'Retour à l’accueil', homeBtn: 'Accueil', pastEnv: 'Formats passés', currentEnv: 'Format actuel',
    last7: '7 derniers jours', notGenerated: ' (non généré)', tournaments: n => n + ' tournois', players: n => n + ' joueurs',
    updated: 'Mise à jour', refreshedMsg: 'Données mises à jour', limitlessResults: 'Résultats des tournois Limitless', top4: 'Top 4', entries: n => n + ' résultats',
    tabShare: 'Utilisation', tabWin: '% victoires', tabExp: '% espéré', tabMatrix: 'Matrice', tabPrizes: 'Top 4 récents',
    deckSearchPh: 'Rechercher un deck', clearSearch: 'Effacer la recherche',
    share: 'Utilisation', winRate: '% victoires', expWin: '% victoires espéré', expected: 'Espéré', expWinShort: '% espéré', ref: 'Réf.',
    rank: n => '#' + n, back: '‹ Retour',
    buildTab: 'Deck & variantes', matchTab: 'Matchups',
    noDecks: 'Aucun deck trouvé', tryOther: 'Essaie une autre recherche.',
    record: (w, l, d) => `${w}V ${l}D ${d}N`,
    countOf: (a, b) => `${a} / ${b} decks`, totalCount: b => `${b} decks`,
    loadFail: 'Impossible de charger les données',
    loadFailSub: 'data/index.json n’est peut-être pas encore généré, ou la connexion a échoué.',
    reload: 'Recharger', envNotGen: name => name + ' n’est pas encore généré',
    envNotGenSub: 'Les données de ce format ne sont pas encore générées. Choisis un autre format.',
    today: 'Aujourd’hui', yesterday: 'Hier',
    noPrizes: 'Aucun Top 4 récent', noPrizesSub: 'Les résultats d’hier et d’aujourd’hui apparaîtront ici après agrégation.',
    cardsCount: n => '×' + n,
    addDeck: 'Ajouter un deck', none: 'Aucun', games: n => n + ' parties',
    corner: 'Adv. →<br>Toi ↓', totalWin: 'Total<br>% vict.',
    legend: '<br>Cases hachurées / en pointillés : moins de 10 parties (référence). Le total est calculé contre les autres decks affichés.',
    orMore: '%+', range: (a, b) => `${a}–${b} %`, under: n => 'Moins de ' + n + ' %',
    repBuild: 'Liste de référence', adopt: 'Util.', avg: 'Moy.', inBuild: n => 'Dans la liste ×' + n,
    repListLabel: 'Choisir une liste primée', repBadge: 'Modèle',
    repLoading: 'Chargement des listes primées…',
    repNone: 'La liste des decks primés n’est pas encore disponible. Elle apparaîtra après la prochaine mise à jour automatique.',
    repFail: 'Impossible de charger les listes primées. Réessaie de l’ouvrir.',
    buildWin: '% vict. liste', listsPrize: (l, pr) => `${l} listes · ${pr} tops`,
    placingOf: (players, placing) => `#${placing} sur ${players}`,
    energyPick: 'Énergie (1 à 3 choix)', reset: 'Réinitialiser', makeQr: 'Générer le QR',
    candidates: 'Cartes à tester', cutCandidates: 'Cartes à retirer', otherCards: 'Autres cartes',
    cardSearchPh: 'Rechercher une carte', loadingCards: 'Chargement des cartes…',
    noCards: 'Aucune carte trouvée', trainer: 'Dresseur', pokemon: 'Pokémon',
    byGames: 'Par parties', byWin: 'Par % vict.', favored: 'Favorable', unfavored: 'Défavorable', matchCount: n => n,
    noMatchData: 'Aucune donnée de matchup', close: 'Fermer', savePng: 'Enreg. PNG', qrLongPress: 'Appui long sur le QR pour l’enregistrer',
    zoomLabel: name => 'Agrandir ' + name, energyAlt: name => 'Énergie ' + name,
    decrease: 'Diminuer', increase: 'Augmenter', add: 'Ajouter',
    qrError: name => `QR impossible : aucun numéro QR enregistré pour « ${name} »`,
    mypage: 'Mon espace', profile: 'Profil', overallWin: '% victoires global',
    myDecks: 'Mes decks', newDeck: '+ Nouveau deck', noMyDecks: 'Aucun deck pour le moment',
    noMyDecksSub: 'Touche ☆ dans le classement, crée un deck ou enregistre-le depuis un écran de liste.',
    recordMatch: 'Enregistrer une partie', win: 'Victoire', lose: 'Défaite', draw: 'Nul',
    opponent: 'Deck adverse', oppSearchPh: 'Rechercher le deck adverse', other: 'Autre',
    oppMemoPh: 'Nom du deck adverse (mémo)', recorded: 'Enregistré',
    deckNamePh: 'Nom du deck', save: 'Enregistrer', saveToMy: 'Enreg. : Mon espace',
    edit: 'Modifier', deleteDeck: 'Supprimer le deck', confirmDeleteDeck: 'Supprimer ce deck et ses parties enregistrées ?',
    matchupTable: 'Matchups par adversaire', history: 'Historique des parties', noMatches: 'Aucune partie enregistrée',
    settings: 'Réglages', appVersion: 'Version', language: 'Langue', darkMode: 'Mode sombre', exportData: 'Exporter', importData: 'Importer',
    importConfirm: (d, m) => `Importer ${d} decks et ${m} parties ? Les données actuelles seront remplacées.`,
    importFail: 'Import impossible. Vérifie le fichier.',
    imported: 'Importé', needName: 'Saisis un nom de deck',
    needCards: 'Ajoute au moins une carte', deleteMatch: 'Supprimer l’enregistrement',
    decksCount: n => n + ' decks', matchesCount: n => n + ' parties',
    editDeck: 'Modifier le deck', newDeckTitle: 'Nouveau deck', vs: 'vs',
    savedDeck: 'Enregistré', total: 'Total', cardsInDeck: 'Liste',
    fav: 'Favori', favOn: 'Enregistré',
    favAdd: name => `Ajouter « ${name} » aux favoris`,
    favRemove: name => `Retirer « ${name} » des favoris`,
    confirmFavRemove: (name, n) => `« ${name} » compte ${n} partie${n === 1 ? '' : 's'} enregistrée${n === 1 ? '' : 's'}. Le retirer des favoris supprimera le deck et ses enregistrements. Continuer ?`,
    exportImportNote: 'Tes decks et enregistrements sont stockés sur cet appareil. Exporte-les avant de changer d’appareil ou de navigateur, puis importe-les sur le nouvel appareil pour les conserver.',
    myBadge: 'MOI', envDecks: 'Decks méta',
    myMatrixNote: '<br>La ligne/colonne « MOI » est calculée à partir de tes propres parties.',
    qrRegister: 'Enregistrer via QR',
    qrScanNote: 'Scanne le QR code d’un deck du jeu, ou choisis une image comme une capture d’écran.',
    qrCamera: 'Scanner avec la caméra', qrStopCamera: 'Arrêter l’appareil photo',
    qrFromImage: 'Lire depuis une image', qrScanning: 'Cadre tout le QR code…',
    qrLoading: 'Lecture…', qrRescan: 'Scanner à nouveau',
    qrReadFail: 'QR code illisible. Réessaie dans un endroit lumineux, avec tout le QR code en grand dans le cadre.',
    qrNotDeck: 'Ce QR code n’est pas un QR code de deck Poké Pocket. Scanne le QR code d’un écran de deck.',
    qrUnknownCard: nr => `La carte n° ${nr} n’est pas encore enregistrée, ce deck ne peut donc pas être sauvegardé. Elle vient peut-être d’une nouvelle extension.`,
    qrCameraFail: 'Appareil photo inutilisable. Vérifie l’autorisation, ou lis depuis une image.',
    qrPreview: 'Deck scanné', qrDeckName: 'Deck QR',
    qrDuplicate: name => `Un deck avec la même liste, « ${name} », est déjà enregistré.`,
    qrDuplicateConfirm: name => `Un deck avec la même liste, « ${name} », est déjà enregistré. L’enregistrer quand même comme deck séparé ?`,
    counterSearch: 'Contres', counterTitle: 'Recherche de contres',
    counterNote: 'Choisis 1 à 3 decks adverses que tu veux battre',
    counterPickPh: 'Rechercher des decks adverses', counterSelected: 'Adversaires choisis',
    counterPrompt: 'Choisis des adversaires pour voir les decks avec les meilleurs % de victoires contre eux.',
    counterAvg: '% vict. moy.', counterNoData: 'Aucune donnée',
    counterRemove: name => `Retirer « ${name} »`,
    helpLabel: 'Données et termes', helpTitle: 'Données et termes',
    helpSections: [
      ['À propos des données', [
        'Agrégation automatique des résultats des tournois Limitless toutes les 6 heures (2 h, 8 h, 14 h, 20 h JST)',
        'Les types de decks suivent la classification Limitless',
        'Les decks utilisés par moins de 10 joueurs ne sont pas affichés',
      ]],
      ['Taux d’utilisation', [
        'Part des joueurs du tournoi, dans ce format, qui ont utilisé le deck',
      ]],
      ['% de victoires', [
        'Victoires ÷ (victoires + défaites + nuls). Les nuls comptent au dénominateur',
      ]],
      ['% de victoires espéré', [
        'Chaque % de victoires en matchup est pondéré par le taux d’utilisation du deck adverse',
        'Plus élevé quand le deck bat les decks rencontrés le plus souvent',
        'Le % en matchup vaut (victoires + 1) ÷ (parties + 2) : on ajoute une victoire et une défaite pour le rapprocher de 50 %. Moins il y a de parties, plus il est proche de 50 %',
        'Les miroirs comptent pour 50 %',
      ]],
      ['Valeur de référence (Réf.)', [
        'Affichée pour les decks avec 19 joueurs ou moins, ou moins de 30 parties',
        'Les données sont limitées : ne prends pas le chiffre au pied de la lettre',
      ]],
      ['Liste de référence', [
        'Choisie selon le nombre de tops avec la même liste, la taille du tournoi et le % de victoires',
        'Touche ▼ pour passer d’une liste primée à l’autre pour le même deck',
      ]],
      ['Cartes à tester / à retirer', [
        'Les cartes à tester sont toutes les cartes jouées absentes de la liste de référence. Les cartes en 1 exemplaire dans la liste de référence mais à 1,5 en moyenne ou plus sont aussi incluses',
        'Les cartes à retirer sont celles utilisées à 90 % ou moins, ou dont le nombre moyen est inférieur d’au moins 0,5 à celui de la liste de référence',
      ]],
      ['Matrice des matchups', [
        '◎ 65 % et plus, ○ de 55 % à moins de 65 %, △ de 45 % à moins de 55 %, ▲ de 35 % à moins de 45 %, × moins de 35 %',
        'Moins de 10 parties : affichage hachuré avec bordure en pointillés',
        'La colonne de droite est le % de victoires total',
      ]],
      ['Recherche de contres', [
        'Touche « Contres » à côté de la recherche du classement et choisis 1 à 3 decks adverses que tu veux battre',
        'Les decks sont classés par % de victoires contre tous les adversaires choisis. Le % moyen vaut victoires totales ÷ (victoires + défaites), nuls exclus',
        'Le classement ajoute une victoire et une défaite pour que les matchups avec très peu de parties ne montent pas trop haut',
        'Les matchups de moins de 10 parties sont affichés en transparence comme valeurs de référence. Les adversaires choisis eux-mêmes (miroirs) sont exclus des résultats',
      ]],
      ['Mon espace', [
        'Tes decks et enregistrements sont stockés sur cet appareil',
        'Exporte-les avant de changer d’appareil',
      ]],
      ['Ajouter à l’écran d’accueil', [
        'iPhone (Safari) : bouton Partager → « Sur l’écran d’accueil »',
        'Android (Chrome) : Menu (︙) → « Ajouter à l’écran d’accueil »',
        'Ouvrir depuis l’écran d’accueil fonctionne comme une application',
      ]],
    ],
  },
de: {
    title: 'Poké Pocket Deck-Suche', refresh: 'Aktualisieren', home: 'Zur Startseite', homeBtn: 'Start', pastEnv: 'Alte Formate', currentEnv: 'Aktuelles Format',
    last7: 'Letzte 7 Tage', notGenerated: ' (nicht erstellt)', tournaments: n => n + ' Turniere', players: n => n + ' Spieler',
    updated: 'Aktualisiert', refreshedMsg: 'Auf neueste Daten aktualisiert', limitlessResults: 'Limitless-Ergebnisse', top4: 'Top 4', entries: n => n + ' Einträge',
    tabShare: 'Nutzung', tabWin: 'Siegquote', tabExp: 'Erw. Quote', tabMatrix: 'Matrix', tabPrizes: 'Neue Top 4',
    deckSearchPh: 'Decks suchen', clearSearch: 'Suche löschen',
    share: 'Nutzung', winRate: 'Siegquote', expWin: 'Erwartete Siegquote', expected: 'Erw.', expWinShort: 'Erw. Siegquote', ref: 'Ref.',
    rank: n => '#' + n, back: '‹ Zurück',
    buildTab: 'Deck & Wechsel', matchTab: 'Matchups',
    noDecks: 'Keine Decks gefunden', tryOther: 'Andere Suche versuchen.',
    record: (w, l, d) => `${w}S ${l}N ${d}U`,
    countOf: (a, b) => `${a} / ${b} Decks`, totalCount: b => `${b} Decks`,
    loadFail: 'Daten konnten nicht geladen werden',
    loadFailSub: 'data/index.json wurde evtl. noch nicht erstellt, oder die Verbindung ist fehlgeschlagen.',
    reload: 'Neu laden', envNotGen: name => name + ' wurde noch nicht erstellt',
    envNotGenSub: 'Für dieses Format gibt es noch keine Daten. Bitte ein anderes Format wählen.',
    today: 'Heute', yesterday: 'Gestern',
    noPrizes: 'Noch keine neuen Top 4', noPrizesSub: 'Ergebnisse von gestern und heute erscheinen hier nach der Auswertung.',
    cardsCount: n => '×' + n,
    addDeck: 'Deck hinzufügen', none: 'Keine', games: n => n + ' Spiele',
    corner: 'Gegner →<br>Du ↓', totalWin: 'Gesamt<br>Quote',
    legend: '<br>Schraffierte / gestrichelte Zellen: unter 10 Spiele (Referenz). Gesamtquote gegen die anderen gezeigten Decks.',
    orMore: '%+', range: (a, b) => `${a}–${b}%`, under: n => 'Unter ' + n + '%',
    repBuild: 'Muster-Deckliste', adopt: 'Einsatz', avg: 'Ø', inBuild: n => 'Im Deck ×' + n,
    repListLabel: 'Top-Liste wählen', repBadge: 'Muster',
    repLoading: 'Top-Listen werden geladen…',
    repNone: 'Die Liste der platzierten Decks ist noch nicht verfügbar. Sie erscheint nach dem nächsten automatischen Update.',
    repFail: 'Top-Listen konnten nicht geladen werden. Bitte erneut öffnen.',
    buildWin: 'Listenquote', listsPrize: (l, pr) => `${l} Listen · ${pr} Platzierungen`,
    placingOf: (players, placing) => `#${placing} von ${players}`,
    energyPick: 'Energie (1–3 wählen)', reset: 'Zurücksetzen', makeQr: 'QR erstellen',
    candidates: 'Wechseloptionen', cutCandidates: 'Streichkandidaten', otherCards: 'Weitere Karten',
    cardSearchPh: 'Karten suchen', loadingCards: 'Kartenliste wird geladen…',
    noCards: 'Keine Karten gefunden', trainer: 'Trainer', pokemon: 'Pokémon',
    byGames: 'Nach Spielen', byWin: 'Nach Siegquote', favored: 'Im Vorteil', unfavored: 'Im Nachteil', matchCount: n => n,
    noMatchData: 'Keine Matchup-Daten', close: 'Schließen', savePng: 'PNG speichern', qrLongPress: 'QR-Code lange drücken zum Speichern',
    zoomLabel: name => name + ' vergrößern', energyAlt: name => name + '-Energie',
    decrease: 'Verringern', increase: 'Erhöhen', add: 'Hinzufügen',
    qrError: name => `QR kann nicht erstellt werden: Keine QR-Nummer für „${name}“ registriert`,
    mypage: 'Meine Seite', profile: 'Profil', overallWin: 'Gesamtsiegquote',
    myDecks: 'Meine Decks', newDeck: '+ Neues Deck', noMyDecks: 'Noch keine Decks',
    noMyDecksSub: 'Tippe auf ☆ im Ranking, erstelle ein Deck oder speichere es auf einer Deckseite.',
    recordMatch: 'Spiel eintragen', win: 'Sieg', lose: 'Niederlage', draw: 'Unentschieden',
    opponent: 'Gegnerdeck', oppSearchPh: 'Gegnerdeck suchen', other: 'Sonstige',
    oppMemoPh: 'Name des Gegnerdecks (Notiz)', recorded: 'Eingetragen',
    deckNamePh: 'Deckname', save: 'Speichern', saveToMy: 'Speichern: Meine Seite',
    edit: 'Bearbeiten', deleteDeck: 'Deck löschen', confirmDeleteDeck: 'Dieses Deck und seine Spielergebnisse löschen?',
    matchupTable: 'Matchups nach Gegner', history: 'Spielverlauf', noMatches: 'Noch keine Spiele eingetragen',
    settings: 'Einstellungen', appVersion: 'Version', language: 'Sprache', darkMode: 'Dunkelmodus', exportData: 'Export', importData: 'Import',
    importConfirm: (d, m) => `${d} Decks und ${m} Spiele importieren? Aktuelle Daten werden ersetzt.`,
    importFail: 'Import fehlgeschlagen. Bitte Datei prüfen.',
    imported: 'Importiert', needName: 'Bitte Decknamen eingeben',
    needCards: 'Bitte mindestens eine Karte hinzufügen', deleteMatch: 'Eintrag löschen',
    decksCount: n => n + ' Decks', matchesCount: n => n + ' Spiele',
    editDeck: 'Deck bearbeiten', newDeckTitle: 'Neues Deck', vs: 'vs',
    savedDeck: 'Gespeichert', total: 'Gesamt', cardsInDeck: 'Deckliste',
    fav: 'Favorit', favOn: 'Gespeichert',
    favAdd: name => `„${name}“ zu Favoriten hinzufügen`,
    favRemove: name => `„${name}“ aus Favoriten entfernen`,
    confirmFavRemove: (name, n) => `„${name}“ hat ${n} ${n === 1 ? 'eingetragenes Spiel' : 'eingetragene Spiele'}. Beim Entfernen aus den Favoriten werden Deck und Ergebnisse gelöscht. Fortfahren?`,
    exportImportNote: 'Deine Decks und Ergebnisse sind auf diesem Gerät gespeichert. Exportiere sie vor einem Geräte- oder Browserwechsel und importiere sie auf dem neuen Gerät, um sie zu übernehmen.',
    myBadge: 'MEIN', envDecks: 'Meta-Decks',
    myMatrixNote: '<br>Die „MEIN“-Zeile/-Spalte wird aus deinen eigenen Spielergebnissen berechnet.',
    qrRegister: 'Per QR registrieren',
    qrScanNote: 'Scanne einen Deck-QR-Code aus dem Spiel oder wähle ein Bild, z. B. einen Screenshot.',
    qrCamera: 'Mit Kamera scannen', qrStopCamera: 'Kamera stoppen',
    qrFromImage: 'Aus Bild lesen', qrScanning: 'Gesamten QR-Code ins Bild bringen…',
    qrLoading: 'Wird gelesen…', qrRescan: 'Erneut scannen',
    qrReadFail: 'QR-Code konnte nicht gelesen werden. Versuche es bei gutem Licht erneut, mit dem ganzen QR-Code groß im Bild.',
    qrNotDeck: 'Dieser QR-Code ist kein Poké-Pocket-Deck-QR-Code. Bitte den QR-Code auf einer Deckseite scannen.',
    qrUnknownCard: nr => `Kartennummer ${nr} ist noch nicht registriert, daher kann dieses Deck nicht gespeichert werden. Sie stammt evtl. aus einer neuen Erweiterung.`,
    qrCameraFail: 'Kamera konnte nicht verwendet werden. Prüfe die Kameraberechtigung oder lies stattdessen ein Bild ein.',
    qrPreview: 'Gescanntes Deck', qrDeckName: 'QR-Deck',
    qrDuplicate: name => `Ein Deck mit gleicher Liste, „${name}“, ist bereits registriert.`,
    qrDuplicateConfirm: name => `Ein Deck mit gleicher Liste, „${name}“, ist bereits registriert. Trotzdem als separates Deck registrieren?`,
    counterSearch: 'Konter', counterTitle: 'Konter-Suche',
    counterNote: 'Wähle 1–3 Gegnerdecks, die du schlagen willst',
    counterPickPh: 'Gegnerdecks suchen', counterSelected: 'Gewählte Gegner',
    counterPrompt: 'Wähle Gegner, um die Decks mit den besten Siegquoten gegen sie zu sehen.',
    counterAvg: 'Ø Siegquote', counterNoData: 'Keine Daten',
    counterRemove: name => `„${name}“ entfernen`,
    helpLabel: 'Zu Daten & Begriffen', helpTitle: 'Zu Daten & Begriffen',
    helpSections: [
      ['Zu den Daten', [
        'Alle 6 Stunden automatisch aus Limitless-Turnierergebnissen ausgewertet (2:00, 8:00, 14:00, 20:00 JST)',
        'Decktypen folgen der Limitless-Einteilung',
        'Decks mit weniger als 10 Spielern werden nicht angezeigt',
      ]],
      ['Nutzungsrate', [
        'Anteil der Turnierspieler in diesem Format, die das Deck gespielt haben',
      ]],
      ['Siegquote', [
        'Siege ÷ (Siege + Niederlagen + Unentschieden). Unentschieden zählen im Nenner mit',
      ]],
      ['Erwartete Siegquote', [
        'Jede Matchup-Siegquote, gewichtet mit der Nutzungsrate des Gegnerdecks',
        'Höher, wenn das Deck die am häufigsten gespielten Decks schlägt',
        'Die Matchup-Siegquote ist (Siege + 1) ÷ (Spiele + 2): Ein Sieg und eine Niederlage werden addiert, um sie Richtung 50% zu ziehen. Matchups mit weniger Spielen liegen näher an 50%',
        'Mirror-Matches zählen als 50%',
      ]],
      ['Referenzwert (Ref.)', [
        'Bei Decks mit höchstens 19 Spielern oder weniger als 30 Spielen angezeigt',
        'Die Datenbasis ist klein, also die Zahl nicht für bare Münze nehmen',
      ]],
      ['Muster-Deckliste', [
        'Ausgewählt nach Anzahl der Platzierungen mit gleicher Liste, Turniergröße und Siegquote',
        'Mit ▼ zwischen platzierten Listen desselben Decks wechseln',
      ]],
      ['Wechsel- / Streichkandidaten', [
        'Wechselkandidaten sind alle gespielten Karten, die nicht in der Musterliste sind. Auch Karten mit 1 Exemplar in der Musterliste, aber im Schnitt 1,5 oder mehr, sind enthalten',
        'Streichkandidaten sind Karten mit höchstens 90% Einsatz oder deren Durchschnittszahl mindestens 0,5 unter der Zahl in der Musterliste liegt',
      ]],
      ['Matchup-Matrix', [
        '◎ 65%+, ○ 55% bis unter 65%, △ 45% bis unter 55%, ▲ 35% bis unter 45%, × unter 35%',
        'Unter 10 Spielen schraffiert mit gestricheltem Rahmen',
        'Die rechteste Spalte ist die Gesamtsiegquote',
      ]],
      ['Konter-Suche', [
        'Tippe neben dem Suchfeld im Ranking auf „Konter“ und wähle 1–3 Gegnerdecks, die du schlagen willst',
        'Decks werden nach Siegquote gegen alle gewählten Gegner sortiert. Die durchschnittliche Siegquote ist Siege gesamt ÷ (Siege + Niederlagen), ohne Unentschieden',
        'Bei der Sortierung werden ein Sieg und eine Niederlage addiert, damit Matchups mit sehr wenigen Spielen nicht zu hoch steigen',
        'Matchups unter 10 Spielen werden blass als Referenzwerte gezeigt. Die gewählten Gegner selbst (Mirror) sind von den Ergebnissen ausgeschlossen',
      ]],
      ['Meine Seite', [
        'Deine Decks und Ergebnisse sind auf diesem Gerät gespeichert',
        'Vor einem Gerätewechsel exportieren',
      ]],
      ['Zum Home-Bildschirm hinzufügen', [
        'iPhone (Safari): Teilen-Button → „Zum Home-Bildschirm“',
        'Android (Chrome): Menü (︙) → „Zum Startbildschirm hinzufügen“',
        'Vom Home-Bildschirm geöffnet, funktioniert es wie eine App',
      ]],
    ],
  },
  es: {
    title: 'Buscador de barajas Poké Pocket', refresh: 'Actualizar', home: 'Volver al inicio', homeBtn: 'Inicio', pastEnv: 'Formatos pasados', currentEnv: 'Formato actual',
    last7: 'Últimos 7 días', notGenerated: ' (sin generar)', tournaments: n => n + ' torneos', players: n => n + ' jugadores',
    updated: 'Actualizado', refreshedMsg: 'Datos actualizados', limitlessResults: 'Resultados de torneos Limitless', top4: 'Top 4', entries: n => n + ' resultados',
    tabShare: 'Por uso', tabWin: 'Por % vict.', tabExp: 'Por % esperado', tabMatrix: 'Matriz', tabPrizes: 'Últimos Top 4',
    deckSearchPh: 'Buscar barajas', clearSearch: 'Borrar búsqueda',
    share: 'Uso', winRate: '% victorias', expWin: '% victorias esperado', expected: 'Esperado', expWinShort: '% esperado', ref: 'Ref.',
    rank: n => '#' + n, back: '‹ Volver',
    buildTab: 'Lista y cambios', matchTab: 'Matchups',
    noDecks: 'No se han encontrado barajas', tryOther: 'Prueba con otra búsqueda.',
    record: (w, l, d) => `${w}V ${l}D ${d}E`,
    countOf: (a, b) => `${a} / ${b} barajas`, totalCount: b => `${b} barajas`,
    loadFail: 'No se han podido cargar los datos',
    loadFailSub: 'Es posible que data/index.json aún no se haya generado o que la conexión haya fallado.',
    reload: 'Recargar', envNotGen: name => name + ' aún no se ha generado',
    envNotGenSub: 'Los datos de este formato aún no se han generado. Elige otro formato.',
    today: 'Hoy', yesterday: 'Ayer',
    noPrizes: 'Aún no hay Top 4 recientes', noPrizesSub: 'Los resultados de ayer y hoy aparecerán aquí cuando se agreguen.',
    cardsCount: n => '×' + n,
    addDeck: 'Añadir baraja', none: 'Ninguna', games: n => n + ' partidas',
    corner: 'Rival →<br>Tú ↓', totalWin: 'Total<br>% vict.',
    legend: '<br>Casillas rayadas / con borde discontinuo: menos de 10 partidas (referencia). El % total es contra las demás barajas mostradas.',
    orMore: '%+', range: (a, b) => `${a}–${b}%`, under: n => 'Menos del ' + n + '%',
    repBuild: 'Lista de referencia', adopt: 'Uso', avg: 'Media', inBuild: n => 'En la lista ×' + n,
    repListLabel: 'Elegir una lista premiada', repBadge: 'Modelo',
    repLoading: 'Cargando listas premiadas…',
    repNone: 'La lista de barajas premiadas aún no está disponible. Aparecerá tras la próxima actualización automática.',
    repFail: 'No se ha podido cargar la lista de barajas premiadas. Inténtalo de nuevo.',
    buildWin: '% vict. lista', listsPrize: (l, pr) => `${l} listas · ${pr} tops`,
    placingOf: (players, placing) => `#${placing} de ${players}`,
    energyPick: 'Energía (elige 1–3)', reset: 'Restablecer', makeQr: 'Generar QR',
    candidates: 'Cartas a probar', cutCandidates: 'Cartas a quitar', otherCards: 'Otras cartas',
    cardSearchPh: 'Buscar cartas', loadingCards: 'Cargando cartas…',
    noCards: 'No se han encontrado cartas', trainer: 'Entrenador', pokemon: 'Pokémon',
    byGames: 'Por partidas', byWin: 'Por % vict.', favored: 'Favorable', unfavored: 'Desfavorable', matchCount: n => n,
    noMatchData: 'Sin datos de matchup', close: 'Cerrar', savePng: 'Guardar PNG', qrLongPress: 'Mantén pulsado el QR para guardarlo',
    zoomLabel: name => 'Ampliar ' + name, energyAlt: name => 'Energía ' + name,
    decrease: 'Reducir', increase: 'Aumentar', add: 'Añadir',
    qrError: name => `No se puede generar el QR: no hay número QR registrado para «${name}»`,
    mypage: 'Mi página', profile: 'Perfil', overallWin: '% victorias total',
    myDecks: 'Mis barajas', newDeck: '+ Nueva baraja', noMyDecks: 'Aún no tienes barajas',
    noMyDecksSub: 'Pulsa ☆ en la clasificación, crea una o guárdala desde una pantalla de lista.',
    recordMatch: 'Registrar partida', win: 'Victoria', lose: 'Derrota', draw: 'Empate',
    opponent: 'Baraja rival', oppSearchPh: 'Buscar baraja rival', other: 'Otra',
    oppMemoPh: 'Nombre de la baraja rival (nota)', recorded: 'Registrado',
    deckNamePh: 'Nombre de la baraja', save: 'Guardar', saveToMy: 'Guardar: Mi página',
    edit: 'Editar', deleteDeck: 'Eliminar baraja', confirmDeleteDeck: '¿Eliminar esta baraja y sus partidas registradas?',
    matchupTable: 'Matchups por rival', history: 'Historial de partidas', noMatches: 'Aún no hay partidas registradas',
    settings: 'Ajustes', appVersion: 'Versión', language: 'Idioma', darkMode: 'Modo oscuro', exportData: 'Exportar', importData: 'Importar',
    importConfirm: (d, m) => `¿Importar ${d} barajas y ${m} partidas? Los datos actuales se sustituirán.`,
    importFail: 'No se ha podido importar. Comprueba el archivo.',
    imported: 'Importado', needName: 'Escribe un nombre para la baraja',
    needCards: 'Añade al menos una carta', deleteMatch: 'Eliminar registro',
    decksCount: n => n + ' barajas', matchesCount: n => n + ' partidas',
    editDeck: 'Editar baraja', newDeckTitle: 'Nueva baraja', vs: 'vs',
    savedDeck: 'Guardado', total: 'Total', cardsInDeck: 'Lista',
    fav: 'Favorita', favOn: 'Guardada',
    favAdd: name => `Añadir «${name}» a favoritas`,
    favRemove: name => `Quitar «${name}» de favoritas`,
    confirmFavRemove: (name, n) => `«${name}» tiene ${n} partida${n === 1 ? '' : 's'} registrada${n === 1 ? '' : 's'}. Al quitarla de favoritas se eliminarán la baraja y sus registros. ¿Continuar?`,
    exportImportNote: 'Tus barajas y registros se guardan en este dispositivo. Expórtalos antes de cambiar de dispositivo o navegador e impórtalos en el nuevo para conservarlos.',
    myBadge: 'YO', envDecks: 'Barajas meta',
    myMatrixNote: '<br>La fila/columna «YO» se calcula a partir de tus propias partidas.',
    qrRegister: 'Registrar desde QR',
    qrScanNote: 'Escanea el código QR de una baraja del juego o elige una imagen, como una captura de pantalla.',
    qrCamera: 'Escanear con la cámara', qrStopCamera: 'Detener cámara',
    qrFromImage: 'Leer desde imagen', qrScanning: 'Encadra todo el código QR…',
    qrLoading: 'Leyendo…', qrRescan: 'Escanear de nuevo',
    qrReadFail: 'No se ha podido leer el código QR. Inténtalo de nuevo con buena luz y con todo el QR grande en el encuadre.',
    qrNotDeck: 'Este código QR no es de una baraja de Poké Pocket. Escanea el QR de una pantalla de baraja.',
    qrUnknownCard: nr => `La carta n.º ${nr} aún no está registrada, así que esta baraja no se puede guardar. Puede ser de una expansión nueva.`,
    qrCameraFail: 'No se ha podido usar la cámara. Comprueba el permiso o lee desde una imagen.',
    qrPreview: 'Baraja escaneada', qrDeckName: 'Baraja QR',
    qrDuplicate: name => `Ya hay registrada una baraja con la misma lista: «${name}».`,
    qrDuplicateConfirm: name => `Ya hay registrada una baraja con la misma lista: «${name}». ¿Registrarla igualmente como baraja aparte?`,
    counterSearch: 'Counters', counterTitle: 'Buscar counters',
    counterNote: 'Elige 1–3 barajas rivales a las que quieras ganar',
    counterPickPh: 'Buscar barajas rivales', counterSelected: 'Rivales elegidos',
    counterPrompt: 'Elige rivales para ver las barajas con mejor % de victorias contra ellos.',
    counterAvg: '% vict. medio', counterNoData: 'Sin datos',
    counterRemove: name => `Quitar «${name}»`,
    helpLabel: 'Datos y términos', helpTitle: 'Datos y términos',
    helpSections: [
      ['Sobre los datos', [
        'Se agregan automáticamente desde los resultados de torneos Limitless cada 6 horas (2:00, 8:00, 14:00, 20:00 JST)',
        'Los tipos de baraja siguen la clasificación de Limitless',
        'No se muestran las barajas usadas por menos de 10 jugadores',
      ]],
      ['Tasa de uso', [
        'Porcentaje de jugadores del torneo en ese formato que usaron la baraja',
      ]],
      ['% de victorias', [
        'Victorias ÷ (victorias + derrotas + empates). Los empates cuentan en el denominador',
      ]],
      ['% de victorias esperado', [
        'Cada % de victorias en un matchup se pondera según la tasa de uso de la baraja rival',
        'Es mayor cuando la baraja gana a las barajas que más te encuentras',
        'El % en un matchup es (victorias + 1) ÷ (partidas + 2): se añade una victoria y una derrota para acercarlo al 50%. Cuantas menos partidas, más cerca del 50%',
        'Los mirrors cuentan como 50%',
      ]],
      ['Valor de referencia (Ref.)', [
        'Se muestra en barajas con 19 jugadores o menos, o con menos de 30 partidas',
        'Hay pocos datos, así que no tomes la cifra al pie de la letra',
      ]],
      ['Lista de referencia', [
        'Se elige por número de tops con la misma lista, tamaño del torneo y % de victorias',
        'Pulsa ▼ para cambiar entre listas premiadas de la misma baraja',
      ]],
      ['Cartas a probar / a quitar', [
        'Las cartas a probar son todas las cartas jugadas que no están en la lista de referencia. También se incluyen las que llevan 1 copia en la lista de referencia pero una media de 1,5 o más',
        'Las cartas a quitar son las de uso del 90% o menos, o cuya media es al menos 0,5 menor que en la lista de referencia',
      ]],
      ['Matriz de matchups', [
        '◎ 65% o más, ○ del 55% a menos del 65%, △ del 45% a menos del 55%, ▲ del 35% a menos del 45%, × menos del 35%',
        'Menos de 10 partidas se muestra rayado con borde discontinuo',
        'La columna de la derecha es el % de victorias total',
      ]],
      ['Buscar counters', [
        'Pulsa «Counters» junto al buscador de la clasificación y elige 1–3 barajas rivales a las que quieras ganar',
        'Las barajas se ordenan por % de victorias contra todos los rivales elegidos. El % medio es victorias totales ÷ (victorias + derrotas), sin empates',
        'La ordenación añade una victoria y una derrota para que los matchups con muy pocas partidas no suban demasiado',
        'Los matchups con menos de 10 partidas se muestran atenuados como valores de referencia. Los propios rivales elegidos (mirrors) se excluyen de los resultados',
      ]],
      ['Mi página', [
        'Tus barajas y registros se guardan en este dispositivo',
        'Expórtalos antes de cambiar de dispositivo',
      ]],
      ['Añadir a la pantalla de inicio', [
        'iPhone (Safari): botón Compartir → «Añadir a pantalla de inicio»',
        'Android (Chrome): Menú (︙) → «Añadir a pantalla de inicio»',
        'Al abrirlo desde la pantalla de inicio funciona como una app',
      ]],
    ],
  },
it: {
    title: 'Ricerca mazzi Poké Pocket', refresh: 'Aggiorna', home: 'Torna alla home', homeBtn: 'Home', pastEnv: 'Formati passati', currentEnv: 'Formato attuale',
    last7: 'Ultimi 7 giorni', notGenerated: ' (non generato)', tournaments: n => n + ' tornei', players: n => n + ' giocatori',
    updated: 'Aggiornato', refreshedMsg: 'Aggiornato con i dati più recenti', limitlessResults: 'Risultati tornei Limitless', top4: 'Top 4', entries: n => n + ' risultati',
    tabShare: 'Per uso', tabWin: 'Per vittorie', tabExp: 'Vitt. attese', tabMatrix: 'Matrice', tabPrizes: 'Ultime Top 4',
    deckSearchPh: 'Cerca mazzi', clearSearch: 'Cancella ricerca',
    share: 'Uso', winRate: '% vittorie', expWin: 'Vittorie attese', expected: 'Attese', expWinShort: 'Vitt. attese', ref: 'Rif.',
    rank: n => '#' + n, back: '‹ Indietro',
    buildTab: 'Mazzo e cambi', matchTab: 'Matchup',
    noDecks: 'Nessun mazzo trovato', tryOther: 'Prova una ricerca diversa.',
    record: (w, l, d) => `${w}V ${l}S ${d}P`,
    countOf: (a, b) => `${a} / ${b} mazzi`, totalCount: b => `${b} mazzi`,
    loadFail: 'Impossibile caricare i dati',
    loadFailSub: 'data/index.json potrebbe non essere ancora stato generato, oppure la connessione è fallita.',
    reload: 'Ricarica', envNotGen: name => name + ' non è ancora stato generato',
    envNotGenSub: 'I dati per questo formato non sono ancora stati generati. Scegli un altro formato.',
    today: 'Oggi', yesterday: 'Ieri',
    noPrizes: 'Ancora nessuna Top 4 recente', noPrizesSub: 'I risultati di ieri e oggi appariranno qui dopo l’elaborazione.',
    cardsCount: n => '×' + n,
    addDeck: 'Aggiungi mazzo', none: 'Nessuno', games: n => n + ' partite',
    corner: 'Avv. →<br>Tu ↓', totalWin: 'Totale<br>% vitt.',
    legend: '<br>Celle tratteggiate / con bordo tratteggiato: meno di 10 partite (riferimento). La % totale è contro gli altri mazzi mostrati.',
    orMore: '%+', range: (a, b) => `${a}–${b}%`, under: n => 'Sotto ' + n + '%',
    repBuild: 'Mazzo rappresentativo', adopt: 'Uso', avg: 'Media', inBuild: n => 'Nel mazzo ×' + n,
    repListLabel: 'Scegli una lista premiata', repBadge: 'Rappr.',
    repLoading: 'Caricamento liste premiate…',
    repNone: 'L’elenco delle liste premiate non è ancora disponibile. Apparirà dopo il prossimo aggiornamento automatico.',
    repFail: 'Impossibile caricare l’elenco delle liste premiate. Prova a riaprirlo.',
    buildWin: '% vitt. lista', listsPrize: (l, pr) => `${l} liste · ${pr} piazzamenti`,
    placingOf: (players, placing) => `#${placing} su ${players}`,
    energyPick: 'Energia (scegli 1–3)', reset: 'Ripristina', makeQr: 'Genera QR',
    candidates: 'Possibili cambi', cutCandidates: 'Carte da togliere', otherCards: 'Altre carte',
    cardSearchPh: 'Cerca carte', loadingCards: 'Caricamento elenco carte…',
    noCards: 'Nessuna carta trovata', trainer: 'Allenatore', pokemon: 'Pokémon',
    byGames: 'Per partite', byWin: 'Per vittorie', favored: 'Favorevole', unfavored: 'Sfavorevole', matchCount: n => n,
    noMatchData: 'Nessun dato sui matchup', close: 'Chiudi', savePng: 'Salva PNG', qrLongPress: 'Tieni premuto il QR per salvarlo',
    zoomLabel: name => 'Ingrandisci ' + name, energyAlt: name => 'Energia ' + name,
    decrease: 'Diminuisci', increase: 'Aumenta', add: 'Aggiungi',
    qrError: name => `Impossibile generare il QR: nessun numero QR registrato per «${name}»`,
    mypage: 'La mia pagina', profile: 'Profilo', overallWin: '% vittorie totale',
    myDecks: 'I miei mazzi', newDeck: '+ Nuovo mazzo', noMyDecks: 'Ancora nessun mazzo',
    noMyDecksSub: 'Tocca ☆ nella classifica, creane uno o salvalo da una schermata mazzo.',
    recordMatch: 'Registra partita', win: 'Vittoria', lose: 'Sconfitta', draw: 'Pareggio',
    opponent: 'Mazzo avversario', oppSearchPh: 'Cerca mazzo avversario', other: 'Altro',
    oppMemoPh: 'Nome mazzo avversario (nota)', recorded: 'Registrato',
    deckNamePh: 'Nome mazzo', save: 'Salva', saveToMy: 'Salva: la mia pagina',
    edit: 'Modifica', deleteDeck: 'Elimina mazzo', confirmDeleteDeck: 'Eliminare questo mazzo e i suoi risultati?',
    matchupTable: 'Matchup per avversario', history: 'Cronologia partite', noMatches: 'Nessuna partita registrata',
    settings: 'Impostazioni', appVersion: 'Versione', language: 'Lingua', darkMode: 'Modalità scura', exportData: 'Esporta', importData: 'Importa',
    importConfirm: (d, m) => `Importare ${d} mazzi e ${m} partite? I dati attuali saranno sostituiti.`,
    importFail: 'Importazione non riuscita. Controlla il file.',
    imported: 'Importato', needName: 'Inserisci un nome per il mazzo',
    needCards: 'Aggiungi almeno una carta', deleteMatch: 'Elimina registrazione',
    decksCount: n => n + ' mazzi', matchesCount: n => n + ' partite',
    editDeck: 'Modifica mazzo', newDeckTitle: 'Nuovo mazzo', vs: 'vs',
    savedDeck: 'Salvato', total: 'Totale', cardsInDeck: 'Mazzo',
    fav: 'Preferito', favOn: 'Salvato',
    favAdd: name => `Aggiungi «${name}» ai preferiti`,
    favRemove: name => `Rimuovi «${name}» dai preferiti`,
    confirmFavRemove: (name, n) => `«${name}» ha ${n} ${n === 1 ? 'partita registrata' : 'partite registrate'}. Rimuovendolo dai preferiti, il mazzo e i risultati saranno eliminati. Continuare?`,
    exportImportNote: 'I tuoi mazzi e risultati sono salvati su questo dispositivo. Esportali prima di cambiare dispositivo o browser, poi importali sul nuovo dispositivo per trasferirli.',
    myBadge: 'MIO', envDecks: 'Mazzi meta',
    myMatrixNote: '<br>La riga/colonna «MIO» è calcolata dai tuoi risultati.',
    qrRegister: 'Registra da QR',
    qrScanNote: 'Scansiona un codice QR mazzo dal gioco, oppure scegli un’immagine come uno screenshot.',
    qrCamera: 'Scansiona con fotocamera', qrStopCamera: 'Ferma fotocamera',
    qrFromImage: 'Leggi da immagine', qrScanning: 'Inquadra tutto il codice QR…',
    qrLoading: 'Lettura…', qrRescan: 'Scansiona di nuovo',
    qrReadFail: 'Impossibile leggere il codice QR. Riprova con buona luce, con tutto il QR grande nell’inquadratura.',
    qrNotDeck: 'Questo codice QR non è un QR mazzo di Poké Pocket. Scansiona il codice QR di una schermata mazzo.',
    qrUnknownCard: nr => `Il numero carta ${nr} non è ancora registrato, quindi questo mazzo non può essere salvato. Potrebbe provenire da una nuova espansione.`,
    qrCameraFail: 'Impossibile usare la fotocamera. Controlla il permesso della fotocamera oppure leggi da un’immagine.',
    qrPreview: 'Mazzo scansionato', qrDeckName: 'Mazzo QR',
    qrDuplicate: name => `Un mazzo con la stessa lista, «${name}», è già registrato.`,
    qrDuplicateConfirm: name => `Un mazzo con la stessa lista, «${name}», è già registrato. Registrarlo comunque come mazzo separato?`,
    counterSearch: 'Counter', counterTitle: 'Ricerca counter',
    counterNote: 'Scegli 1–3 mazzi avversari da battere',
    counterPickPh: 'Cerca mazzi avversari', counterSelected: 'Avversari scelti',
    counterPrompt: 'Scegli gli avversari per vedere i mazzi con le migliori % di vittorie contro di loro.',
    counterAvg: '% vitt. media', counterNoData: 'Nessun dato',
    counterRemove: name => `Rimuovi «${name}»`,
    helpLabel: 'Dati e termini', helpTitle: 'Dati e termini',
    helpSections: [
      ['Sui dati', [
        'Elaborati automaticamente dai risultati dei tornei Limitless ogni 6 ore (2:00, 8:00, 14:00, 20:00 JST)',
        'I tipi di mazzo seguono la classificazione Limitless',
        'I mazzi usati da meno di 10 giocatori non vengono mostrati',
      ]],
      ['Tasso di utilizzo', [
        'Quota dei giocatori del torneo in quel formato che hanno usato il mazzo',
      ]],
      ['% di vittorie', [
        'Vittorie ÷ (vittorie + sconfitte + pareggi). I pareggi contano nel denominatore',
      ]],
      ['Vittorie attese', [
        'Ogni % di vittorie nei matchup, ponderata con il tasso di utilizzo del mazzo avversario',
        'Più alta quando il mazzo batte i mazzi incontrati più spesso',
        'La % di vittorie nel matchup è (vittorie + 1) ÷ (partite + 2), aggiungendo una vittoria e una sconfitta per avvicinarla al 50%. I matchup con meno partite restano più vicini al 50%',
        'I mirror contano come 50%',
      ]],
      ['Valore di riferimento (Rif.)', [
        'Mostrato per mazzi con 19 giocatori o meno, oppure meno di 30 partite',
        'I dati sono limitati, quindi non prendere il numero alla lettera',
      ]],
      ['Mazzo rappresentativo', [
        'Scelto in base al numero di piazzamenti con la stessa lista, alla dimensione del torneo e alla % di vittorie',
        'Tocca ▼ per passare tra le liste premiate dello stesso mazzo',
      ]],
      ['Possibili cambi / carte da togliere', [
        'I possibili cambi sono tutte le carte giocate non presenti nella lista rappresentativa. Sono incluse anche le carte con 1 copia nella lista rappresentativa ma una media di 1,5 o più',
        'Le carte da togliere sono quelle con utilizzo pari o inferiore al 90%, oppure con numero medio inferiore di almeno 0,5 rispetto alla lista rappresentativa',
      ]],
      ['Matrice dei matchup', [
        '◎ 65%+, ○ da 55% a meno del 65%, △ da 45% a meno del 55%, ▲ da 35% a meno del 45%, × sotto il 35%',
        'Meno di 10 partite mostrato tratteggiato con bordo tratteggiato',
        'La colonna più a destra è la % di vittorie totale',
      ]],
      ['Ricerca counter', [
        'Tocca «Counter» accanto alla casella di ricerca della classifica e scegli 1–3 mazzi avversari da battere',
        'I mazzi sono ordinati per % di vittorie contro tutti gli avversari scelti. La % media è vittorie totali ÷ (vittorie + sconfitte), esclusi i pareggi',
        'L’ordinamento aggiunge una vittoria e una sconfitta, così i matchup con pochissime partite non salgono troppo',
        'I matchup con meno di 10 partite sono mostrati sbiaditi come valori di riferimento. Gli avversari scelti stessi (mirror) sono esclusi dai risultati',
      ]],
      ['La mia pagina', [
        'I tuoi mazzi e risultati sono salvati su questo dispositivo',
        'Esporta prima di cambiare dispositivo',
      ]],
      ['Aggiungi alla schermata Home', [
        'iPhone (Safari): pulsante Condividi → «Aggiungi alla schermata Home»',
        'Android (Chrome): Menu (︙) → «Aggiungi a schermata Home»',
        'Aperto dalla schermata Home, funziona come un’app',
      ]],
    ],
  },
  pt: {
    title: 'Busca de Decks Poké Pocket', refresh: 'Atualizar', home: 'Voltar ao início', homeBtn: 'Início', pastEnv: 'Formatos antigos', currentEnv: 'Formato atual',
    last7: 'Últimos 7 dias', notGenerated: ' (não gerado)', tournaments: n => n + ' torneios', players: n => n + ' jogadores',
    updated: 'Atualizado', refreshedMsg: 'Atualizado com os dados mais recentes', limitlessResults: 'Resultados de torneios Limitless', top4: 'Top 4', entries: n => n + ' registros',
    tabShare: 'Uso', tabWin: 'Vit. %', tabExp: 'Vit. esp.', tabMatrix: 'Matriz', tabPrizes: 'Top 4',
    deckSearchPh: 'Buscar decks', clearSearch: 'Limpar busca',
    share: 'Uso', winRate: 'Vitórias', expWin: 'Vitória esperada', expected: 'Esp.', expWinShort: 'Vit. esp.', ref: 'Ref.',
    rank: n => '#' + n, back: '‹ Voltar',
    buildTab: 'Lista e trocas', matchTab: 'Confrontos',
    noDecks: 'Nenhum deck encontrado', tryOther: 'Tente outra busca.',
    record: (w, l, d) => `${w}V ${l}D ${d}E`,
    countOf: (a, b) => `${a} / ${b} decks`, totalCount: b => `${b} decks`,
    loadFail: 'Não foi possível carregar os dados',
    loadFailSub: 'data/index.json pode ainda não ter sido gerado, ou a conexão falhou.',
    reload: 'Recarregar', envNotGen: name => name + ' ainda não foi gerado',
    envNotGenSub: 'Os dados deste formato ainda não foram gerados. Escolha outro formato.',
    today: 'Hoje', yesterday: 'Ontem',
    noPrizes: 'Ainda não há Top 4 recente', noPrizesSub: 'Os resultados de ontem e hoje aparecerão aqui após a coleta.',
    cardsCount: n => '×' + n,
    addDeck: 'Adicionar deck', none: 'Nenhum', games: n => n + ' partidas',
    corner: 'Oponente →<br>Você ↓', totalWin: 'Vit. %<br>total',
    legend: '<br>Células hachuradas / tracejadas: menos de 10 partidas (referência). A % total é contra os outros decks exibidos.',
    orMore: '%+', range: (a, b) => `${a}–${b}%`, under: n => 'Menos de ' + n + '%',
    repBuild: 'Lista representativa', adopt: 'Uso', avg: 'Média', inBuild: n => 'Na lista ×' + n,
    repListLabel: 'Escolher lista premiada', repBadge: 'Repr.',
    repLoading: 'Carregando listas premiadas…',
    repNone: 'A lista de listas premiadas ainda não está disponível. Ela aparecerá após a próxima atualização automática.',
    repFail: 'Não foi possível carregar as listas premiadas. Tente abrir novamente.',
    buildWin: 'Vit. % da lista', listsPrize: (l, pr) => `${l} listas · ${pr} premiações`,
    placingOf: (players, placing) => `#${placing} de ${players}`,
    energyPick: 'Energia (escolha 1–3)', reset: 'Redefinir', makeQr: 'Gerar QR',
    candidates: 'Opções de troca', cutCandidates: 'Opções de corte', otherCards: 'Outras cartas',
    cardSearchPh: 'Buscar cartas', loadingCards: 'Carregando lista de cartas…',
    noCards: 'Nenhuma carta encontrada', trainer: 'Treinador', pokemon: 'Pokémon',
    byGames: 'Por partidas', byWin: 'Por vit. %', favored: 'Favorável', unfavored: 'Desfavorável', matchCount: n => n,
    noMatchData: 'Sem dados de confronto', close: 'Fechar', savePng: 'Salvar PNG', qrLongPress: 'Pressione e segure o QR para salvar',
    zoomLabel: name => 'Ampliar ' + name, energyAlt: name => 'Energia ' + name,
    decrease: 'Diminuir', increase: 'Aumentar', add: 'Adicionar',
    qrError: name => `Não foi possível gerar o QR: nenhum número de QR registrado para “${name}”`,
    mypage: 'Minha página', profile: 'Perfil', overallWin: 'Vitórias no geral',
    myDecks: 'Meus decks', newDeck: '+ Novo deck', noMyDecks: 'Nenhum deck ainda',
    noMyDecksSub: 'Toque em ☆ no ranking, crie um deck ou salve a partir de uma lista.',
    recordMatch: 'Registrar partida', win: 'Vitória', lose: 'Derrota', draw: 'Empate',
    opponent: 'Deck oponente', oppSearchPh: 'Buscar deck oponente', other: 'Outro',
    oppMemoPh: 'Nome do deck oponente (anotação)', recorded: 'Registrado',
    deckNamePh: 'Nome do deck', save: 'Salvar', saveToMy: 'Salvar na minha página',
    edit: 'Editar', deleteDeck: 'Excluir deck', confirmDeleteDeck: 'Excluir este deck e seus registros de partidas?',
    matchupTable: 'Confrontos por oponente', history: 'Histórico de partidas', noMatches: 'Nenhuma partida registrada ainda',
    settings: 'Configurações', appVersion: 'Versão', language: 'Idioma', darkMode: 'Modo escuro', exportData: 'Exportar', importData: 'Importar',
    importConfirm: (d, m) => `Importar ${d} decks e ${m} partidas? Os dados atuais serão substituídos.`,
    importFail: 'Não foi possível importar. Verifique o arquivo.',
    imported: 'Importado', needName: 'Informe um nome para o deck',
    needCards: 'Adicione pelo menos uma carta', deleteMatch: 'Excluir registro',
    decksCount: n => n + ' decks', matchesCount: n => n + ' partidas',
    editDeck: 'Editar deck', newDeckTitle: 'Novo deck', vs: 'vs.',
    savedDeck: 'Salvo', total: 'Total', cardsInDeck: 'Lista',
    fav: 'Favorito', favOn: 'Salvo',
    favAdd: name => `Adicionar “${name}” aos favoritos`,
    favRemove: name => `Remover “${name}” dos favoritos`,
    confirmFavRemove: (name, n) => `“${name}” tem ${n} registro${n === 1 ? '' : 's'} de partida. Remover dos favoritos excluirá o deck e seus registros. Continuar?`,
    exportImportNote: 'Seus decks e registros ficam salvos neste aparelho. Exporte antes de trocar de aparelho ou navegador e importe no novo aparelho para levá-los com você.',
    myBadge: 'MEU', envDecks: 'Decks do meta',
    myMatrixNote: '<br>A linha/coluna “MEU” é calculada a partir dos seus próprios registros.',
    qrRegister: 'Registrar por QR',
    qrScanNote: 'Leia um QR code de deck do jogo ou escolha uma imagem, como uma captura de tela.',
    qrCamera: 'Ler com a câmera', qrStopCamera: 'Parar câmera',
    qrFromImage: 'Ler de imagem', qrScanning: 'Enquadre todo o QR code…',
    qrLoading: 'Lendo…', qrRescan: 'Ler novamente',
    qrReadFail: 'Não foi possível ler um QR code. Tente de novo em local bem iluminado, com todo o QR code grande no quadro.',
    qrNotDeck: 'Este QR code não é de um deck do Poké Pocket. Leia o QR code da tela de um deck.',
    qrUnknownCard: nr => `A carta número ${nr} ainda não está registrada, então este deck não pode ser salvo. Pode ser de uma nova expansão.`,
    qrCameraFail: 'Não foi possível usar a câmera. Verifique a permissão da câmera ou leia de uma imagem.',
    qrPreview: 'Deck lido', qrDeckName: 'Deck QR',
    qrDuplicate: name => `Um deck com a mesma lista, “${name}”, já está registrado.`,
    qrDuplicateConfirm: name => `Um deck com a mesma lista, “${name}”, já está registrado. Registrar mesmo assim como um deck separado?`,
    counterSearch: 'Counters', counterTitle: 'Busca de counters',
    counterNote: 'Escolha de 1 a 3 decks oponentes que você quer vencer',
    counterPickPh: 'Buscar decks oponentes', counterSelected: 'Oponentes selecionados',
    counterPrompt: 'Escolha oponentes para ver os decks com as melhores % de vitória contra eles.',
    counterAvg: 'Vit. % média', counterNoData: 'Sem dados',
    counterRemove: name => `Remover “${name}”`,
    helpLabel: 'Sobre os dados e termos', helpTitle: 'Sobre os dados e termos',
    helpSections: [
      ['Sobre os dados', [
        'Coletados automaticamente dos resultados de torneios Limitless a cada 6 horas (2:00, 8:00, 14:00, 20:00 JST)',
        'Os tipos de deck seguem a classificação da Limitless',
        'Decks usados por menos de 10 jogadores não são exibidos',
      ]],
      ['Taxa de uso', [
        'Parcela dos jogadores do torneio naquele formato que usaram o deck',
      ]],
      ['% de vitórias', [
        'Vitórias ÷ (vitórias + derrotas + empates). Os empates entram no denominador',
      ]],
      ['% de vitória esperada', [
        'Cada % de vitória em confronto é ponderada pela taxa de uso do deck oponente',
        'É maior quando o deck vence os decks enfrentados com mais frequência',
        'A % em confronto é (vitórias + 1) ÷ (partidas + 2), somando uma vitória e uma derrota para puxá-la para 50%. Confrontos com menos partidas ficam mais perto de 50%',
        'Espelhos (mirror) contam como 50%',
      ]],
      ['Valor de referência (Ref.)', [
        'Exibido em decks com 19 jogadores ou menos, ou menos de 30 partidas',
        'Os dados são limitados, então não leve o número ao pé da letra',
      ]],
      ['Lista representativa', [
        'Escolhida pelo número de premiações com a mesma lista, tamanho do torneio e % de vitórias',
        'Toque em ▼ para alternar entre listas premiadas do mesmo deck',
      ]],
      ['Opções de troca / corte', [
        'As opções de troca são todas as cartas jogadas que não estão na lista representativa. Cartas com 1 cópia na lista representativa, mas média de 1,5 ou mais, também entram',
        'As opções de corte são cartas com uso de 90% ou menos, ou cuja média é pelo menos 0,5 menor que a quantidade na lista representativa',
      ]],
      ['Matriz de confrontos', [
        '◎ 65% ou mais, ○ 55% a menos de 65%, △ 45% a menos de 55%, ▲ 35% a menos de 45%, × menos de 35%',
        'Menos de 10 partidas: hachurado com borda tracejada',
        'A coluna da direita é a % de vitórias total',
      ]],
      ['Busca de counters', [
        'Toque em “Counters” ao lado da busca do ranking e escolha de 1 a 3 decks oponentes que você quer vencer',
        'Os decks são ordenados pela % de vitórias contra todos os oponentes selecionados. A % média é o total de vitórias ÷ (vitórias + derrotas), sem empates',
        'A ordenação soma uma vitória e uma derrota para confrontos com pouquíssimas partidas não subirem demais',
        'Confrontos com menos de 10 partidas aparecem esmaecidos como referência. Os próprios oponentes selecionados (espelhos) ficam fora dos resultados',
      ]],
      ['Minha página', [
        'Seus decks e registros ficam salvos neste aparelho',
        'Exporte antes de trocar de aparelho',
      ]],
      ['Adicionar à tela inicial', [
        'iPhone (Safari): botão Compartilhar → “Adicionar à Tela de Início”',
        'Android (Chrome): Menu (︙) → “Adicionar à tela inicial”',
        'Abrir pela tela inicial funciona como um app',
      ]],
    ],
  },
  ko: {
    title: 'Poké Pocket 덱 검색', refresh: '새로고침', home: '홈으로 돌아가기', homeBtn: '홈', pastEnv: '과거 환경', currentEnv: '현재 환경',
    last7: '최근 7일', notGenerated: ' (미생성)', tournaments: n => n + '개 대회', players: n => n + '명',
    updated: '업데이트', refreshedMsg: '최신 데이터로 업데이트했습니다', limitlessResults: 'Limitless 대회 결과', top4: 'TOP 4', entries: n => n + '건',
    tabShare: '사용률순', tabWin: '승률순', tabExp: '기대승률순', tabMatrix: '매트릭스', tabPrizes: '최신 입상',
    deckSearchPh: '덱 검색', clearSearch: '검색 지우기',
    share: '사용률', winRate: '승률', expWin: '환경 기대승률', expected: '기대', expWinShort: '기대승률', ref: '참고',
    rank: n => n + '위', back: '‹ 뒤로',
    buildTab: '구축·교체 후보', matchTab: '상성표',
    noDecks: '해당하는 덱이 없습니다', tryOther: '검색 조건을 바꿔 보세요.',
    record: (w, l, d) => `${w}승 ${l}패 ${d}무`,
    countOf: (a, b) => `${a}건 / 전체 ${b}건`, totalCount: b => `전체 ${b}건`,
    loadFail: '데이터를 불러오지 못했습니다',
    loadFailSub: 'data/index.json이 아직 생성되지 않았거나 통신에 실패했습니다.',
    reload: '다시 불러오기', envNotGen: name => name + '은(는) 아직 생성되지 않았습니다',
    envNotGenSub: '이 환경의 집계 데이터는 아직 생성되지 않았습니다. 다른 환경을 선택해 주세요.',
    today: '오늘', yesterday: '어제',
    noPrizes: '최신 입상이 아직 없습니다', noPrizesSub: '어제와 오늘의 대회 결과가 집계되면 표시됩니다.',
    cardsCount: n => n + '장',
    addDeck: '덱 추가', none: '없음', games: n => n + '전',
    corner: '상대 →<br>자신 ↓', totalWin: '합산<br>승률',
    legend: '<br>빗금+점선 테두리는 10전 미만(참고값). 합산 승률은 표시 중인 다른 덱과의 합계입니다.',
    orMore: '% 이상', range: (a, b) => `${a}% 이상 ${b}% 미만`, under: n => n + '% 미만',
    repBuild: '대표 구축', adopt: '채용률', avg: '평균', inBuild: n => '구축 내 ' + n + '장',
    repListLabel: '입상 구축에서 선택', repBadge: '대표',
    repLoading: '입상 구축을 불러오는 중…',
    repNone: '입상 구축 목록이 아직 없습니다. 다음 자동 집계 후 표시됩니다.',
    repFail: '입상 구축 목록을 불러오지 못했습니다. 다시 열어 보세요.',
    buildWin: '구축 승률', listsPrize: (l, pr) => `사용 ${l}·입상 ${pr}`,
    placingOf: (players, placing) => `${players}명 중 ${placing}위`,
    energyPick: '에너지 선택 (1~3종)', reset: '되돌리기', makeQr: 'QR 코드 생성',
    candidates: '교체 후보', cutCandidates: '뺄 후보', otherCards: '그 밖의 카드',
    cardSearchPh: '카드 검색', loadingCards: '카드 목록을 불러오는 중…',
    noCards: '해당하는 카드가 없습니다', trainer: '트레이너', pokemon: '포켓몬',
    byGames: '경기 수순', byWin: '승률순', favored: '유리', unfavored: '불리', matchCount: n => n,
    noMatchData: '대전 데이터가 없습니다', close: '닫기', savePng: 'PNG 저장', qrLongPress: 'QR을 길게 눌러도 저장할 수 있습니다',
    zoomLabel: name => name + ' 확대', energyAlt: name => name + ' 에너지',
    decrease: '줄이기', increase: '늘리기', add: '추가',
    qrError: name => `“${name}”의 QR용 번호가 등록되지 않아 생성할 수 없습니다`,
    mypage: '마이페이지', profile: '프로필', overallWin: '종합 승률',
    myDecks: '내 덱', newDeck: '+ 새 덱 등록', noMyDecks: '아직 덱이 없습니다',
    noMyDecksSub: '랭킹의 ☆, 새 덱 등록, 또는 구축 화면에서 저장할 수 있습니다.',
    recordMatch: '전적 기록', win: '승리', lose: '패배', draw: '무승부',
    opponent: '상대 덱', oppSearchPh: '상대 덱 검색', other: '기타',
    oppMemoPh: '상대 덱 이름 (메모)', recorded: '기록했습니다',
    deckNamePh: '덱 이름', save: '저장', saveToMy: '마이페이지에 저장',
    edit: '편집', deleteDeck: '덱 삭제', confirmDeleteDeck: '이 덱과 전적을 삭제하시겠습니까?',
    matchupTable: '상대별 상성', history: '대전 기록', noMatches: '아직 대전 기록이 없습니다',
    settings: '설정', appVersion: '버전', language: '언어', darkMode: '다크 모드', exportData: '내보내기', importData: '가져오기',
    importConfirm: (d, m) => `덱 ${d}건·전적 ${m}건을 불러옵니다. 현재 데이터는 교체됩니다. 계속하시겠습니까?`,
    importFail: '불러오지 못했습니다. 파일을 확인해 주세요.',
    imported: '불러왔습니다', needName: '덱 이름을 입력해 주세요',
    needCards: '카드를 1장 이상 넣어 주세요', deleteMatch: '기록 삭제',
    decksCount: n => '덱 ' + n + '건', matchesCount: n => n + '전',
    editDeck: '덱 편집', newDeckTitle: '새 덱 등록', vs: 'vs',
    savedDeck: '저장했습니다', total: '합계', cardsInDeck: '구축',
    fav: '즐겨찾기', favOn: '등록됨',
    favAdd: name => `“${name}”을(를) 즐겨찾기에 등록`,
    favRemove: name => `“${name}”의 즐겨찾기 해제`,
    confirmFavRemove: (name, n) => `“${name}”에는 전적이 ${n}건 있습니다. 즐겨찾기를 해제하면 덱과 전적이 삭제됩니다. 계속하시겠습니까?`,
    exportImportNote: '덱과 전적은 이 기기에 저장되어 있습니다. 기기나 브라우저를 바꾸기 전에 내보내고, 새 기기에서 가져오면 이어서 사용할 수 있습니다.',
    myBadge: '마이', envDecks: '환경 덱',
    myMatrixNote: '<br>“마이” 행·열은 자신의 전적으로 계산합니다.',
    qrRegister: 'QR로 등록',
    qrScanNote: '게임 내 덱 QR 코드를 읽습니다. 카메라로 읽거나 스크린샷 같은 이미지를 선택해 주세요.',
    qrCamera: '카메라로 읽기', qrStopCamera: '카메라 중지',
    qrFromImage: '이미지에서 읽기', qrScanning: 'QR 코드 전체가 들어오게 비춰 주세요…',
    qrLoading: '읽는 중…', qrRescan: '다시 읽기',
    qrReadFail: 'QR 코드를 읽지 못했습니다. 밝은 곳에서 QR 전체가 크게 들어오게 하여 다시 시도해 주세요.',
    qrNotDeck: '이 QR 코드는 Poké Pocket 덱 QR이 아닙니다. 덱 화면의 QR 코드를 읽어 주세요.',
    qrUnknownCard: nr => `카드 번호 ${nr}가 등록되지 않아 이 덱은 등록할 수 없습니다. 새 확장팩의 카드일 수 있습니다.`,
    qrCameraFail: '카메라를 사용할 수 없었습니다. 카메라 권한을 확인하거나 이미지에서 읽어 주세요.',
    qrPreview: '읽은 덱', qrDeckName: 'QR 덱',
    qrDuplicate: name => `같은 구축의 “${name}”이(가) 이미 등록되어 있습니다.`,
    qrDuplicateConfirm: name => `같은 구축의 “${name}”이(가) 이미 등록되어 있습니다. 그래도 별도 덱으로 등록하시겠습니까?`,
    counterSearch: '대책 검색', counterTitle: '대책 검색',
    counterNote: '이기고 싶은 상대 덱을 1~3개 선택해 주세요',
    counterPickPh: '상대 덱 검색', counterSelected: '선택 중인 상대',
    counterPrompt: '상대를 선택하면 그 상대에게 강한 덱을 승률순으로 표시합니다.',
    counterAvg: '평균 승률', counterNoData: '데이터 없음',
    counterRemove: name => `“${name}” 제외`,
    helpLabel: '데이터와 용어 설명', helpTitle: '데이터와 용어 설명',
    helpSections: [
      ['데이터에 대하여', [
        'Limitless 대회 결과에서 6시간마다 자동 집계합니다 (2시·8시·14시·20시 JST)',
        '덱 타입 분류는 Limitless 기준입니다',
        '사용자 10명 미만인 덱은 표시되지 않습니다',
      ]],
      ['사용률', [
        '그 환경의 대회 참가자 중 해당 덱을 사용한 사람의 비율입니다',
      ]],
      ['승률', [
        '승리 ÷ (승리 + 패배 + 무승부)입니다. 무승부도 분모에 들어갑니다',
      ]],
      ['환경 기대승률', [
        '대면별 승률을 상대 덱의 사용률에 따라 가중 평균한 값입니다',
        '자주 만나는 덱을 이길수록 높아집니다',
        '대면 승률은 (승리 + 1) ÷ (경기 수 + 2)로, 1승 1패를 더해 50%에 가깝게 조정합니다. 경기 수가 적은 대면일수록 50%에 가까워집니다',
        '미러전은 50%로 계산합니다',
      ]],
      ['참고값', [
        '사용자 19명 이하이거나 30전 미만인 덱에 표시됩니다',
        '데이터가 적으므로 숫자를 그대로 믿지 마세요',
      ]],
      ['대표 구축', [
        '같은 구축으로 입상한 수·대회 규모·승률로 선택합니다',
        '▼에서 같은 덱의 입상 구축을 바꿔 볼 수 있습니다',
      ]],
      ['교체 후보·뺄 후보', [
        '교체 후보는 대표 구축에 없는 채용 카드 전체입니다. 대표 구축 1장이면서 평균 1.5장 이상인 카드도 섞여 있습니다',
        '뺄 후보는 채용률 90% 이하이거나, 평균 장수가 대표 구축보다 0.5장 이상 적은 카드입니다',
      ]],
      ['상성 매트릭스', [
        '◎ 65% 이상, ○ 55% 이상 65% 미만, △ 45% 이상 55% 미만, ▲ 35% 이상 45% 미만, × 35% 미만',
        '10전 미만은 빗금+점선으로 표시됩니다',
        '오른쪽 끝은 합산 승률입니다',
      ]],
      ['대책 검색', [
        '랭킹 검색창 옆의 “대책 검색”에서 이기고 싶은 상대 덱을 1~3개 선택할 수 있습니다',
        '선택한 상대 전체에 대한 승률이 높은 순으로 덱을 정렬합니다. 평균 승률은 합계 승리 ÷ (승리 + 패배)로, 무승부는 제외합니다',
        '경기 수가 적은 대면이 지나치게 상위에 오지 않도록 1승 1패를 더해 조정합니다',
        '10전 미만인 대면은 참고값으로 옅게 표시합니다. 선택한 상대 자체(미러전)는 결과에서 제외합니다',
      ]],
      ['마이페이지', [
        '덱과 전적은 이 기기에 저장되어 있습니다',
        '기기를 바꾸기 전에 내보내 주세요',
      ]],
      ['홈 화면에 추가', [
        'iPhone (Safari): 공유 버튼 → “홈 화면에 추가”',
        'Android (Chrome): 메뉴 (︙) → “홈 화면에 추가”',
        '홈 화면에서 열면 앱처럼 사용할 수 있습니다',
      ]],
    ],
  },
  'zh-TW': {
    title: 'Poké Pocket 牌組搜尋', refresh: '更新', home: '回到首頁', homeBtn: '首頁', pastEnv: '過去環境', currentEnv: '目前環境',
    last7: '近7天', notGenerated: '（尚未產生）', tournaments: n => n + '場賽事', players: n => n + '人',
    updated: '更新', refreshedMsg: '已更新至最新資料', limitlessResults: 'Limitless 賽事結果', top4: '四強', entries: n => n + '筆',
    tabShare: '使用率', tabWin: '勝率', tabExp: '預期勝率', tabMatrix: '矩陣', tabPrizes: '最新四強',
    deckSearchPh: '搜尋牌組', clearSearch: '清除搜尋',
    share: '使用率', winRate: '勝率', expWin: '環境預期勝率', expected: '預期', expWinShort: '預期勝率', ref: '參考',
    rank: n => '第' + n + '名', back: '‹ 返回',
    buildTab: '構築・替換', matchTab: '對局表',
    noDecks: '找不到符合的牌組', tryOther: '請換個搜尋條件試試。',
    record: (w, l, d) => `${w}勝 ${l}敗 ${d}和`,
    countOf: (a, b) => `${a}筆 / 共${b}筆`, totalCount: b => `共${b}筆`,
    loadFail: '無法載入資料',
    loadFailSub: 'data/index.json 可能尚未產生，或連線失敗。',
    reload: '重新載入', envNotGen: name => name + ' 尚未產生',
    envNotGenSub: '此環境的統計資料尚未產生，請選擇其他環境。',
    today: '今天', yesterday: '昨天',
    noPrizes: '尚無最新四強', noPrizesSub: '昨天與今天的賽事結果統計完成後會顯示於此。',
    cardsCount: n => n + '張',
    addDeck: '新增牌組', none: '無', games: n => n + '場',
    corner: '對手 →<br>自己 ↓', totalWin: '合計<br>勝率',
    legend: '<br>斜線＋虛線框為未滿10場（參考值）。合計勝率為對顯示中其他牌組的總和。',
    orMore: '%以上', range: (a, b) => `${a}%以上${b}%未滿`, under: n => '未滿' + n + '%',
    repBuild: '代表牌表', adopt: '採用率', avg: '平均', inBuild: n => '構築內 ' + n + '張',
    repListLabel: '從入圍牌表選擇', repBadge: '代表',
    repLoading: '正在載入入圍牌表…',
    repNone: '尚無入圍牌表清單，將於下次自動統計後顯示。',
    repFail: '無法載入入圍牌表清單，請再開啟一次試試。',
    buildWin: '牌表勝率', listsPrize: (l, pr) => `使用${l}・入圍${pr}`,
    placingOf: (players, placing) => `${players}人中第${placing}名`,
    energyPick: '選擇能量（1～3種）', reset: '還原', makeQr: '產生 QR Code',
    candidates: '替換候選', cutCandidates: '移除候選', otherCards: '其他卡片',
    cardSearchPh: '搜尋卡片', loadingCards: '正在載入卡片清單…',
    noCards: '找不到符合的卡片', trainer: '訓練家', pokemon: '寶可夢',
    byGames: '依場數', byWin: '依勝率', favored: '有利', unfavored: '不利', matchCount: n => n,
    noMatchData: '沒有對局資料', close: '關閉', savePng: '儲存 PNG', qrLongPress: '長按 QR Code 也可儲存',
    zoomLabel: name => '放大' + name, energyAlt: name => name + '能量',
    decrease: '減少', increase: '增加', add: '新增',
    qrError: name => `「${name}」尚未登錄 QR 編號，無法產生`,
    mypage: '我的頁面', profile: '個人檔案', overallWin: '總勝率',
    myDecks: '我的牌組', newDeck: '＋ 新增牌組', noMyDecks: '尚無牌組',
    noMyDecksSub: '可從排行榜的☆、新增牌組，或構築畫面儲存。',
    recordMatch: '記錄戰績', win: '勝', lose: '敗', draw: '和局',
    opponent: '對手牌組', oppSearchPh: '搜尋對手牌組', other: '其他',
    oppMemoPh: '對手牌組名稱（備註）', recorded: '已記錄',
    deckNamePh: '牌組名稱', save: '儲存', saveToMy: '儲存至我的頁面',
    edit: '編輯', deleteDeck: '刪除牌組', confirmDeleteDeck: '要刪除此牌組與其戰績嗎？',
    matchupTable: '各對手對局', history: '對局紀錄', noMatches: '尚無對局紀錄',
    settings: '設定', appVersion: '版本', language: '語言', darkMode: '深色模式', exportData: '匯出', importData: '匯入',
    importConfirm: (d, m) => `將匯入${d}副牌組與${m}筆戰績，目前資料會被取代，確定嗎？`,
    importFail: '無法匯入，請確認檔案。',
    imported: '已匯入', needName: '請輸入牌組名稱',
    needCards: '請至少加入1張卡片', deleteMatch: '刪除紀錄',
    decksCount: n => '牌組 ' + n + '副', matchesCount: n => n + '場',
    editDeck: '編輯牌組', newDeckTitle: '新增牌組', vs: 'vs',
    savedDeck: '已儲存', total: '合計', cardsInDeck: '構築',
    fav: '收藏', favOn: '已收藏',
    favAdd: name => `將「${name}」加入收藏`,
    favRemove: name => `取消收藏「${name}」`,
    confirmFavRemove: (name, n) => `「${name}」有${n}筆戰績。取消收藏將刪除牌組與戰績，確定嗎？`,
    exportImportNote: '牌組與戰績保存在此裝置中。更換裝置或瀏覽器前請先匯出，再於新裝置匯入即可延續使用。',
    myBadge: '我的', envDecks: '主流牌組',
    myMatrixNote: '<br>「我的」列與欄依自己的戰績計算。',
    qrRegister: '從 QR 登錄',
    qrScanNote: '讀取遊戲內的牌組 QR Code。可用相機讀取，或選擇螢幕截圖等圖片。',
    qrCamera: '用相機讀取', qrStopCamera: '停止相機',
    qrFromImage: '從圖片讀取', qrScanning: '請讓整個 QR Code 入鏡…',
    qrLoading: '讀取中…', qrRescan: '重新讀取',
    qrReadFail: '無法讀取 QR Code。請在明亮處讓整個 QR Code 大幅入鏡後再試一次。',
    qrNotDeck: '此 QR Code 不是 Poké Pocket 的牌組 QR Code，請讀取牌組畫面的 QR Code。',
    qrUnknownCard: nr => `卡片編號 ${nr} 尚未登錄，無法登錄此牌組，可能是新擴充包的卡片。`,
    qrCameraFail: '無法使用相機。請確認相機權限，或改從圖片讀取。',
    qrPreview: '讀取的牌組', qrDeckName: 'QR 牌組',
    qrDuplicate: name => `相同構築的「${name}」已登錄。`,
    qrDuplicateConfirm: name => `相同構築的「${name}」已登錄，仍要登錄為另一副牌組嗎？`,
    counterSearch: '對策搜尋', counterTitle: '對策搜尋',
    counterNote: '請選擇1～3個想擊敗的對手牌組',
    counterPickPh: '搜尋對手牌組', counterSelected: '已選對手',
    counterPrompt: '選擇對手後，會依勝率顯示對其強勢的牌組。',
    counterAvg: '平均勝率', counterNoData: '無資料',
    counterRemove: name => `移除「${name}」`,
    helpLabel: '資料與用語說明', helpTitle: '資料與用語說明',
    helpSections: [
      ['關於資料', [
        '每6小時自動統計 Limitless 賽事結果（2時・8時・14時・20時 JST）',
        '牌組類型的分類依循 Limitless',
        '使用者未滿10人的牌組不會顯示',
      ]],
      ['使用率', [
        '該環境賽事參賽者中，使用該牌組者所占比例',
      ]],
      ['勝率', [
        '勝 ÷（勝＋敗＋和）。和局也計入分母',
      ]],
      ['環境預期勝率', [
        '將各對局勝率依對手牌組的使用率加權計算',
        '越能擊敗經常遇到的牌組，數值越高',
        '對局勝率為（勝＋1）÷（場數＋2），加入1勝1敗使其趨近50%。場數越少的對局越接近50%',
        '鏡像對局以50%計算',
      ]],
      ['參考值', [
        '使用者19人以下，或未滿30場的牌組會標示',
        '資料較少，請勿照單全收該數字',
      ]],
      ['代表牌表', [
        '依相同構築的入圍次數、賽事規模與勝率選出',
        '點選▼可切換查看同一牌組的入圍牌表',
      ]],
      ['替換候選・移除候選', [
        '替換候選為代表牌表中沒有的全部採用卡片。代表牌表為1張但平均1.5張以上的卡片也會混入',
        '移除候選為採用率90%以下，或平均張數比代表牌表少0.5張以上的卡片',
      ]],
      ['對局矩陣', [
        '◎65%以上、○55%以上65%未滿、△45%以上55%未滿、▲35%以上45%未滿、×未滿35%',
        '未滿10場以斜線＋虛線顯示',
        '最右欄為合計勝率',
      ]],
      ['對策搜尋', [
        '從排行榜搜尋欄旁的「對策搜尋」，可選擇1～3個想擊敗的對手牌組',
        '依對所有已選對手的勝率由高至低排列牌組。平均勝率為總勝場 ÷（勝＋敗），不含和局',
        '排列時加入1勝1敗調整，避免場數過少的對局排名過高',
        '未滿10場的對局以淡色標示為參考值。已選對手本身（鏡像對局）會從結果中排除',
      ]],
      ['我的頁面', [
        '牌組與戰績保存在此裝置中',
        '更換裝置前請先匯出',
      ]],
      ['加入主畫面', [
        'iPhone（Safari）：分享按鈕 →「加入主畫面」',
        'Android（Chrome）：選單（︙）→「新增至主畫面」',
        '從主畫面開啟即可如 App 般使用',
      ]],
    ],
  },
};
/* 環境（拡張）名の各言語表記。出典: flibustier/pokemon-tcg-pocket-database の sets.json
   （英語名は PocketDecks の expansions.json とも一致を確認）。コードも併記する。 */
const ENV_NAMES = {
  "ja": { last7: "直近7日", c2: "銀海の伝説", c1: "デュアルフュージョン", b4b: "ハイクラスパックMEGA", b4a: "ロケット団の野望", b4: "天空の支配者", b3b: "ミラクルデイズ", b3a: "進撃パラドックス", b3: "波動ビート", b2b: "シャイニングメガ", b2a: "パルデアワンダー", b2: "夢幻パレード", b1a: "紅蓮ブレイズ", b1: "メガライジング", a4b: "ハイクラスパックex", a4a: "未知なる水域", a4: "空と海の導き", a3b: "イーブイガーデン", a3a: "異次元クライシス", a3: "双天の守護者", a2b: "シャイニングハイ", a2a: "超克の光", a2: "時空の激闘", a1a: "幻のいる島", a1: "最強の遺伝子" },
  "en": { last7: "Last 7 days", c2: "Legend of the Silver Ocean", c1: "Dual Fusion", b4b: "Deluxe Pack: Mega", b4a: "Team Rocket’s Ambition", b4: "Ruler of the Skies", b3b: "Everyday Wonders", b3a: "Paradox Drive", b3: "Pulsing Aura", b2b: "Mega Shine", b2a: "Paldean Wonders", b2: "Fantastical Parade", b1a: "Crimson Blaze", b1: "Mega Rising", a4b: "Deluxe Pack: ex", a4a: "Secluded Springs", a4: "Wisdom of Sea and Sky", a3b: "Eevee Grove", a3a: "Extradimensional Crisis", a3: "Celestial Guardians", a2b: "Shining Revelry", a2a: "Triumphant Light", a2: "Space-Time Smackdown", a1a: "Mythical Island", a1: "Genetic Apex" },
  "fr": { last7: "7 derniers jours", c2: "Légende des Océans d’Argent", c1: "Fusion Double", b4b: "Booster de Luxe Méga", b4a: "L’Ambition de la Team Rocket", b4: "Domination Céleste", b3b: "Jours Heureux", b3a: "Propulsion Paradoxe", b3: "Aura Palpitante", b2b: "Méga-Rayonnement", b2a: "Merveilles de Paldea", b2: "Parade Onirique", b1a: "Embrasement Écarlate", b1: "Méga-Ascension", a4b: "Booster de Luxe ex", a4a: "Source Secrète", a4: "Sagesse entre Ciel et Mer", a3b: "La Clairière d'Évoli", a3a: "Crise Interdimensionnelle", a3: "Gardiens Astraux", a2b: "Réjouissances Rayonnantes", a2a: "Lumière Triomphale", a2: "Choc Spatio-Temporel", a1a: "L'Île Fabuleuse", a1: "Puissance Génétique" },
  "de": { last7: "Letzte 7 Tage", c2: "Legende des Silbernen Meeres", c1: "Duale Fusion", b4b: "Deluxepack: Mega", b4a: "Team Rockets Pläne", b4: "Herrscher der Lüfte", b3b: "Wunder des Alltags", b3a: "Paradoxansturm", b3: "Pulsierende Aura", b2b: "Mega-Schillern", b2a: "Wundervolles Paldea", b2: "Traumhafte Parade", b1a: "Feuerrote Flammen", b1: "Mega-Aufstieg", a4b: "Deluxepack-ex", a4a: "Verborgene Quelle", a4: "Weisheit von Meer und Himmel", a3b: "Evoli-Hain", a3a: "Dimensionale Krise", a3: "Hüter des Firmaments", a2b: "Glänzendes Festival", a2a: "Licht des Triumphs", a2: "Kollision von Raum und Zeit", a1a: "Mysteriöse Insel", a1: "Unschlagbare Gene" },
  "es": { last7: "Últimos 7 días", c2: "La Leyenda del Mar Plateado", c1: "Fusión Dual", b4b: "Sobre Deluxe Mega", b4a: "La Ambición del Team Rocket", b4: "Dominador de los Cielos", b3b: "Maravillas Cotidianas", b3a: "Impulso Paradójico", b3: "Aura Pulsante", b2b: "Megavariocolor", b2a: "Encantos de Paldea", b2: "Desfile de Ensueño", b1a: "Fuego Carmesí", b1: "Megaascenso", a4b: "Sobre Deluxe ex", a4a: "Manantial Oculto", a4: "Saber Marino y Celeste", a3b: "Arboleda de Eevee", a3a: "Crisis Dimensional", a3: "Guardianes Celestiales", a2b: "Festival Brillante", a2a: "Luz Triunfal", a2: "Pugna Espaciotemporal", a1a: "La Isla Singular", a1: "Genes Formidables" },
  "it": { last7: "Ultimi 7 giorni", c2: "La Leggenda del Mare Argentato", c1: "Fusione Duale", b4b: "Busta Deluxe Mega", b4a: "I Loschi Piani del Team Rocket", b4: "Sovrano dei Cieli", b3b: "Giorni Giocondi", b3a: "Assalto dei Paradossi", b3: "Aura Pulsante", b2b: "Mega Splendore", b2a: "Meraviglie di Paldea", b2: "Parata Fantasmagorica", b1a: "Fiamme Cremisi", b1: "Mega Ascesa", a4b: "Busta Deluxe ex", a4a: "Sorgenti Recondite", a4: "La Via del Cielo e del Mare", a3b: "Il Bosco di Eevee", a3a: "Crisi Ultradimensionale", a3: "Guardiani Astrali", a2b: "Tripudio Splendente", a2a: "Luce Trionfale", a2: "Scontro Spaziotemporale", a1a: "L'Isola Misteriosa", a1: "Geni Supremi" },
  "pt": { last7: "Últimos 7 dias", c2: "Lenda do Oceano Prateado", c1: "Fusão Dupla", b4b: "Pacote Deluxe Mega", b4a: "Ambições da Equipe Rocket", b4: "Mestre dos Céus", b3b: "Encantos Cotidianos", b3a: "Impulso Paradoxal", b3: "Aura Pulsante", b2b: "Mega Brilho", b2a: "Maravilhas de Paldea", b2: "Desfile Onírico", b1a: "Chama Carmesim", b1: "Mega Ascensão", a4b: "Pacote Deluxe ex", a4a: "Nascentes Reclusas", a4: "Sabedoria dos Céus e Mares", a3b: "Bosque dos Eevee", a3a: "Crise Extradimensional", a3: "Guardiões Celestiais", a2b: "Festival Brilhante", a2a: "Luz Triunfante", a2: "Embate do Tempo e Espaço", a1a: "Ilha Mítica", a1: "Dominação Genética" },
  "ko": { last7: "최근 7일", c2: "은빛 바다의 전설", c1: "듀얼 퓨전", b4b: "하이클래스팩 MEGA", b4a: "로켓단의 야망", b4: "천공의 지배자", b3b: "미라클 데이즈", b3a: "진격 패러독스", b3: "파동 비트", b2b: "샤이닝 메가", b2a: "팔데아 원더", b2: "몽환 퍼레이드", b1a: "홍련 블레이즈", b1: "메가라이징", a4b: "하이클래스팩 ex", a4a: "미지의 수역", a4: "하늘과 바다의 인도", a3b: "이브이 가든", a3a: "이차원 크라이시스", a3: "쌍천의 수호자", a2b: "샤이닝 하이", a2a: "초극의 빛", a2: "시공의 격투", a1a: "환상이 있는 섬", a1: "최강의 유전자" },
  "zh-TW": { last7: "最近7天", c2: "銀海傳說", c1: "雙元融合", b4b: "高級擴充包 MEGA", b4a: "火箭隊的野心", b4: "天空主宰", b3b: "奇跡日常", b3a: "進擊悖謬", b3: "波導奏動", b2b: "超級異彩", b2a: "帕底亞驚奇", b2: "幻夢遊行", b1a: "紅蓮烈焰", b1: "超級崛起", a4b: "高級擴充包 ex", a4a: "未知水域", a4: "天與海的指引", a3b: "伊布花園", a3a: "異次元危機", a3: "雙天之守護者", a2b: "嗨放異彩", a2a: "超克之光", a2: "時空激鬥", a1a: "幻遊島", a1: "最強的基因" },
};
const ENV_EN = ENV_NAMES.en;
function initialTheme() {
  try {
    const saved = localStorage.getItem('theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch (e) {}
  return 'light'; // 新規利用者は白（light）で開始。保存済みの選択は維持する
}
function initialLang() {
  try {
    const q = normalizeLang(new URLSearchParams(location.search).get('lang'));
    if (q) return q;
    const saved = normalizeLang(localStorage.getItem('lang'));
    if (saved) return saved;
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
  langMenuOpen: false,  // タイトル行の言語メニューが開いているか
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

const APP_VERSION = 'v72';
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
const langInfo = () => LANGS.find(l => l.code === S.lang) || LANGS[0];
const num = v => (v ?? 0).toLocaleString(langInfo().locale);
function fmtDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  return new Intl.DateTimeFormat(langInfo().locale, {
    timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(d);
}

const isEn = () => S.lang === 'en';
const t = key => (STR[S.lang] && STR[S.lang][key]) ?? STR.en[key] ?? STR.ja[key] ?? key;
/* 多言語カード名辞書（日英以外）。言語を切り替えた時に遅延読み込みする。
   未読み込み・未収録のカードは英語名にフォールバックする。 */
let cardNamesI18n = null;       // { langs: [...], names: { 'A1-1': [...] } }
let cardNamesI18nLoading = false;
function loadCardNamesI18n() {
  if (cardNamesI18n || cardNamesI18nLoading) return;
  if (S.lang === 'ja' || S.lang === 'en') return;
  cardNamesI18nLoading = true;
  fetchJson('data/card-names-i18n.json')
    .then(data => { cardNamesI18n = data; })
    .catch(() => { cardNamesI18n = { langs: [], names: {} }; })
    .finally(() => {
      cardNamesI18nLoading = false;
      render(); renderZoom(); renderHelp(); renderCounter(); updateSearchCount();
    });
}
function cardName(card) {
  if (!card) return '';
  if (S.lang === 'ja') return card.nameJp || card.nameEn || '';
  if (S.lang === 'en') return card.nameEn || card.nameJp || '';
  if (cardNamesI18n && card.set && card.number != null) {
    const idx = cardNamesI18n.langs.indexOf(S.lang);
    const names = cardNamesI18n.names[card.set + '-' + card.number];
    if (idx >= 0 && names && names[idx]) return names[idx];
  }
  return card.nameEn || card.nameJp || '';
}
/* デッキ名: 日本語は nameJp。それ以外は顔カード（メイン順）の表示言語名を + でつなぐ。
   nameEn はLimitless表記順で主軸が後ろに来ることがあるため（例: ルギアex+カメックス）。
   構成数は日本語名の + の数に合わせる（単体デッキは1枚だけ）。 */
function deckName(deck) {
  if (!deck) return '';
  if (S.lang === 'ja') return deck.nameJp || deck.nameEn || '';
  const parts = deck.nameJp ? deck.nameJp.split('+').length : 1;
  const face = (deck.face || []).slice(0, parts).map(c => cardName(c)).filter(Boolean);
  if (face.length) return face.join(' + ');
  return deck.nameEn || deck.nameJp || '';
}
function deckNameEnOf(deck) {
  const parts = deck.nameJp ? deck.nameJp.split('+').length : 1;
  const face = (deck.face || []).slice(0, parts).map(c => c.nameEn).filter(Boolean);
  return face.length ? face.join(' + ') : (deck.nameEn || '');
}
function energyName(jp) {
  const e = energyByJp[jp];
  if (!e) return jp;
  return S.lang === 'ja' ? e.jp : (e.names[S.lang] || e.names.en);
}
function langBtnHtml() {
  const options = LANGS.map(l =>
    `<option value="${l.code}" ${S.lang === l.code ? 'selected' : ''}>${esc(l.label)}</option>`).join('');
  return `<select id="lang-select" class="lang-select" aria-label="${esc(t('language'))}">${options}</select>`;
}
/* タイトル行の言語切り替え（🌐＋現在の言語）。タップで9言語のリスト。
   マイページ設定のプルダウン（langBtnHtml）も残し、どちらも setLang で同期する。 */
function langMenuHtml() {
  const cur = langInfo();
  const items = LANGS.map(l =>
    `<button class="lang-menu-item ${S.lang === l.code ? 'active' : ''}" role="option" aria-selected="${S.lang === l.code}" data-action="lang-pick" data-key="${l.code}"><span class="lang-menu-check">${S.lang === l.code ? '✓' : ''}</span>${esc(l.label)}</button>`).join('');
  return `<div class="lang-menu-wrap"><button class="icon-btn lang-btn" data-action="lang-menu" aria-haspopup="listbox" aria-expanded="${S.langMenuOpen}" aria-label="${esc(t('language'))}" title="${esc(t('language'))}">🌐<span>${esc(cur.short || cur.label)}</span><span class="lang-caret">▾</span></button>` +
    `<div class="lang-menu" role="listbox" aria-label="${esc(t('language'))}" ${S.langMenuOpen ? '' : 'hidden'}>${items}</div></div>`;
}
function setLangMenuOpen(open) {
  S.langMenuOpen = open;
  const menu = document.querySelector('.lang-menu');
  const btn = document.querySelector('.lang-btn');
  if (menu) menu.hidden = !open;
  if (btn) btn.setAttribute('aria-expanded', String(open));
}
function titleRowHtml() {
  return `<div class="title-row"><div class="app-title">${esc(t('title'))}</div>` +
    `<a class="icon-btn x-btn" href="https://x.com/jjjjaaawwwww" target="_blank" rel="noopener" aria-label="X @jjjjaaawwwww" title="@jjjjaaawwwww"><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M18.9 2H22l-6.8 7.8L23.2 22h-6.3l-4.9-6.4L6.4 22H3.3l7.3-8.3L2.8 2h6.4l4.4 5.9L18.9 2zm-1.1 18h1.7L7.1 3.9H5.3L17.8 20z"/></svg></a>` +
    `<button class="icon-btn help-btn" data-action="help-open" aria-label="${esc(t('helpLabel'))}" title="${esc(t('helpLabel'))}">?</button>` +
    `<button class="icon-btn" data-action="home" aria-label="${esc(t('home'))}" title="${esc(t('home'))}">${esc(t('homeBtn'))}</button>` +
    `<button class="icon-btn" data-action="refresh" aria-label="${esc(t('refresh'))}" title="${esc(t('refresh'))}">${esc(t('refresh'))}</button>` +
    langMenuHtml() + `</div>`;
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
function setLang(lang) {
  S.langMenuOpen = false;
  const next = normalizeLang(lang);
  if (!next || next === S.lang) return;
  S.lang = next;
  try { localStorage.setItem('lang', S.lang); } catch (e) {}
  applyLang();
  loadCardNamesI18n();
  render(); renderZoom(); renderHelp(); renderCounter(); updateSearchCount();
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
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\s・+＋\-ー'’]/g, '');
}
/* 検索対象: 日英名に加えて表示言語のデッキ名・顔カード名も含める */
function deckSearchHay(deck) {
  return [deck.nameJp, deck.nameEn, deckName(deck),
    ...(deck.face || []).flatMap(c => [c.nameJp, c.nameEn, cardName(c)])]
    .map(normalizeSearch).join('|');
}
function cardSearchMatch(card, q) {
  return normalizeSearch(card.nameJp).includes(q)
    || normalizeSearch(card.nameEn).includes(q)
    || normalizeSearch(cardName(card)).includes(q);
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
  /* ポルトガル語画像は B4b 以降が pt-br、それ以前が pt（実測）。両方を候補に入れる */
  const imgLangs = [langInfo().img, langInfo().imgAlt].filter(Boolean);
  if (card.set && /^(B4b|C)/.test(card.set)) imgLangs.reverse();
  const localized = (card.set && card.number != null)
    ? imgLangs.map(l => `https://game.pokemontcgpocket.app/${l}/tcgp/${card.set}/${String(card.number).padStart(3, '0')}/low.webp`)
    : [];
  const candidates = [...new Set([...localized, card.imageJp, card.imageEn].filter(Boolean))];
  const src = candidates[0] || '';
  const fb = candidates.slice(1).join('|');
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
  cardNamesI18n = null; loadCardNamesI18n();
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
  const base = (ENV_NAMES[S.lang] && ENV_NAMES[S.lang][e.key])
    || ENV_NAMES.en[e.key] || e.label;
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
    return deckSearchHay(deck).includes(q);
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
  if (card.avg != null) parts.push(t('avg') + ' ' + (Math.round(card.avg * 10) / 10) + ({ ja: '枚', ko: '장', 'zh-TW': '張' }[S.lang] || ''));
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
      <img src="assets/energy-${e.file}.png" alt="">${esc(energyName(e.jp))}</button>`;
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
      const sub = [c.adoptPct != null ? t('adopt') + ' ' + pct1(c.adoptPct) : '', c.avg != null ? t('avg') + ' ' + (Math.round(c.avg * 10) / 10) + ({ ja: '枚', ko: '장', 'zh-TW': '張' }[S.lang] || '') : ''].filter(Boolean).join(' ・ ');
      h += candRowHtml(deck, c, sub);
    }
    h += '</div>';
  }
  const cut = [...(deck.cut || [])].filter(c => (c.adoptPct ?? 0) <= 90 || (c.avg != null && c.count != null && c.avg <= c.count - 0.5)).sort((a, b) => (a.adoptPct ?? 0) - (b.adoptPct ?? 0));
  if (cut.length) {
    h += `<div class="section"><h2>${esc(t('cutCandidates'))}</h2>`;
    for (const c of cut) {
      registerCard(c);
      const sub = [c.adoptPct != null ? t('adopt') + ' ' + pct1(c.adoptPct) : '', c.avg != null ? t('avg') + ' ' + (Math.round(c.avg * 10) / 10) + ({ ja: '枚', ko: '장', 'zh-TW': '張' }[S.lang] || '') : ''].filter(Boolean).join(' ・ ');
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
  const hits = S.catalog.filter(c => cardSearchMatch(c, q)).slice(0, 30);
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
  const deck = S.snap?._byKey.get(m.oppKey);
  if (deck) return deckName(deck);
  if ((m.oppFace || []).length) {
    const parts = m.oppNameJp ? m.oppNameJp.split('+').length : 1;
    const face = m.oppFace.slice(0, parts).map(c => cardName(c)).filter(Boolean);
    if (face.length && S.lang !== 'ja') return face.join(' + ');
  }
  return S.lang === 'ja' ? (m.oppNameJp || m.oppNameEn || t('other'))
    : (m.oppNameEn || m.oppNameJp || t('other'));
}
function flashHtml() {
  return S.myFlash ? `<div class="my-flash">${esc(S.myFlash)}</div>` : '';
}

/* --- 相手デッキ選択（検索付きプルダウン） --- */
function oppCandidates() {
  const decks = S.snap ? S.snap._sorted.share : [];
  const q = normalizeSearch(S.oppQuery);
  const list = !q ? decks : decks.filter(d => deckSearchHay(d).includes(q));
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
    : deckName({ nameJp: S.oppSel.nameJp, nameEn: S.oppSel.nameEn, face: S.oppSel.face });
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
      <img src="assets/energy-${e.file}.png" alt="">${esc(energyName(e.jp))}</button>`;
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
  const hits = S.catalog.filter(c => cardSearchMatch(c, q)).slice(0, 30);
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
/* 排出パック名（拡大表示用）。出典は ENV_NAMES と同じ sets.json（日本語のプロモ表記のみ従来通り） */
const PACK_NAMES = {
  "ja": { "C2": "銀海の伝説", "C1": "デュアルフュージョン", "B4b": "ハイクラスパックMEGA", "B4a": "ロケット団の野望", "B4": "天空の支配者", "B3b": "ミラクルデイズ", "B3a": "進撃パラドックス", "B3": "波動ビート", "B2b": "シャイニングメガ", "B2a": "パルデアワンダー", "B2": "夢幻パレード", "B1a": "紅蓮ブレイズ", "B1": "メガライジング", "A4b": "ハイクラスパックex", "A4a": "未知なる水域", "A4": "空と海の導き", "A3b": "イーブイガーデン", "A3a": "異次元クライシス", "A3": "双天の守護者", "A2b": "シャイニングハイ", "A2a": "超克の光", "A2": "時空の激闘", "A1a": "幻のいる島", "A1": "最強の遺伝子", "P-A": "プロモパックA", "P-B": "プロモパックB", "P-C": "プロモパックC", "SP1": "はじまりのパートナー" },
  "en": { "C2": "Legend of the Silver Ocean", "C1": "Dual Fusion", "B4b": "Deluxe Pack: Mega", "B4a": "Team Rocket’s Ambition", "B4": "Ruler of the Skies", "B3b": "Everyday Wonders", "B3a": "Paradox Drive", "B3": "Pulsing Aura", "B2b": "Mega Shine", "B2a": "Paldean Wonders", "B2": "Fantastical Parade", "B1a": "Crimson Blaze", "B1": "Mega Rising", "A4b": "Deluxe Pack: ex", "A4a": "Secluded Springs", "A4": "Wisdom of Sea and Sky", "A3b": "Eevee Grove", "A3a": "Extradimensional Crisis", "A3": "Celestial Guardians", "A2b": "Shining Revelry", "A2a": "Triumphant Light", "A2": "Space-Time Smackdown", "A1a": "Mythical Island", "A1": "Genetic Apex", "P-A": "Promo A", "P-B": "Promo B", "P-C": "Promo C", "SP1": "Special Pack: First Partners" },
  "fr": { "C2": "Légende des Océans d’Argent", "C1": "Fusion Double", "B4b": "Booster de Luxe Méga", "B4a": "L’Ambition de la Team Rocket", "B4": "Domination Céleste", "B3b": "Jours Heureux", "B3a": "Propulsion Paradoxe", "B3": "Aura Palpitante", "B2b": "Méga-Rayonnement", "B2a": "Merveilles de Paldea", "B2": "Parade Onirique", "B1a": "Embrasement Écarlate", "B1": "Méga-Ascension", "A4b": "Booster de Luxe ex", "A4a": "Source Secrète", "A4": "Sagesse entre Ciel et Mer", "A3b": "La Clairière d'Évoli", "A3a": "Crise Interdimensionnelle", "A3": "Gardiens Astraux", "A2b": "Réjouissances Rayonnantes", "A2a": "Lumière Triomphale", "A2": "Choc Spatio-Temporel", "A1a": "L'Île Fabuleuse", "A1": "Puissance Génétique", "P-A": "Promo-A", "P-B": "Promo-B", "P-C": "Promo-C", "SP1": "Premiers Partenaires" },
  "de": { "C2": "Legende des Silbernen Meeres", "C1": "Duale Fusion", "B4b": "Deluxepack: Mega", "B4a": "Team Rockets Pläne", "B4": "Herrscher der Lüfte", "B3b": "Wunder des Alltags", "B3a": "Paradoxansturm", "B3": "Pulsierende Aura", "B2b": "Mega-Schillern", "B2a": "Wundervolles Paldea", "B2": "Traumhafte Parade", "B1a": "Feuerrote Flammen", "B1": "Mega-Aufstieg", "A4b": "Deluxepack-ex", "A4a": "Verborgene Quelle", "A4": "Weisheit von Meer und Himmel", "A3b": "Evoli-Hain", "A3a": "Dimensionale Krise", "A3": "Hüter des Firmaments", "A2b": "Glänzendes Festival", "A2a": "Licht des Triumphs", "A2": "Kollision von Raum und Zeit", "A1a": "Mysteriöse Insel", "A1": "Unschlagbare Gene", "P-A": "PROMO-A", "P-B": "PROMO-B", "P-C": "PROMO-C", "SP1": "Erste Partner" },
  "es": { "C2": "La Leyenda del Mar Plateado", "C1": "Fusión Dual", "B4b": "Sobre Deluxe Mega", "B4a": "La Ambición del Team Rocket", "B4": "Dominador de los Cielos", "B3b": "Maravillas Cotidianas", "B3a": "Impulso Paradójico", "B3": "Aura Pulsante", "B2b": "Megavariocolor", "B2a": "Encantos de Paldea", "B2": "Desfile de Ensueño", "B1a": "Fuego Carmesí", "B1": "Megaascenso", "A4b": "Sobre Deluxe ex", "A4a": "Manantial Oculto", "A4": "Saber Marino y Celeste", "A3b": "Arboleda de Eevee", "A3a": "Crisis Dimensional", "A3": "Guardianes Celestiales", "A2b": "Festival Brillante", "A2a": "Luz Triunfal", "A2": "Pugna Espaciotemporal", "A1a": "La Isla Singular", "A1": "Genes Formidables", "P-A": "Promo-A", "P-B": "Promo-B", "P-C": "Promo-C", "SP1": "Primeros Compañeros" },
  "it": { "C2": "La Leggenda del Mare Argentato", "C1": "Fusione Duale", "B4b": "Busta Deluxe Mega", "B4a": "I Loschi Piani del Team Rocket", "B4": "Sovrano dei Cieli", "B3b": "Giorni Giocondi", "B3a": "Assalto dei Paradossi", "B3": "Aura Pulsante", "B2b": "Mega Splendore", "B2a": "Meraviglie di Paldea", "B2": "Parata Fantasmagorica", "B1a": "Fiamme Cremisi", "B1": "Mega Ascesa", "A4b": "Busta Deluxe ex", "A4a": "Sorgenti Recondite", "A4": "La Via del Cielo e del Mare", "A3b": "Il Bosco di Eevee", "A3a": "Crisi Ultradimensionale", "A3": "Guardiani Astrali", "A2b": "Tripudio Splendente", "A2a": "Luce Trionfale", "A2": "Scontro Spaziotemporale", "A1a": "L'Isola Misteriosa", "A1": "Geni Supremi", "P-A": "Promo-A", "P-B": "Promo-B", "P-C": "Promo-C", "SP1": "Primi Amici" },
  "pt": { "C2": "Lenda do Oceano Prateado", "C1": "Fusão Dupla", "B4b": "Pacote Deluxe Mega", "B4a": "Ambições da Equipe Rocket", "B4": "Mestre dos Céus", "B3b": "Encantos Cotidianos", "B3a": "Impulso Paradoxal", "B3": "Aura Pulsante", "B2b": "Mega Brilho", "B2a": "Maravilhas de Paldea", "B2": "Desfile Onírico", "B1a": "Chama Carmesim", "B1": "Mega Ascensão", "A4b": "Pacote Deluxe ex", "A4a": "Nascentes Reclusas", "A4": "Sabedoria dos Céus e Mares", "A3b": "Bosque dos Eevee", "A3a": "Crise Extradimensional", "A3": "Guardiões Celestiais", "A2b": "Festival Brilhante", "A2a": "Luz Triunfante", "A2": "Embate do Tempo e Espaço", "A1a": "Ilha Mítica", "A1": "Dominação Genética", "P-A": "Promo-A", "P-B": "Promo-B", "P-C": "Promo-C", "SP1": "Parceiros Iniciais" },
  "ko": { "C2": "은빛 바다의 전설", "C1": "듀얼 퓨전", "B4b": "하이클래스팩 MEGA", "B4a": "로켓단의 야망", "B4": "천공의 지배자", "B3b": "미라클 데이즈", "B3a": "진격 패러독스", "B3": "파동 비트", "B2b": "샤이닝 메가", "B2a": "팔데아 원더", "B2": "몽환 퍼레이드", "B1a": "홍련 블레이즈", "B1": "메가라이징", "A4b": "하이클래스팩 ex", "A4a": "미지의 수역", "A4": "하늘과 바다의 인도", "A3b": "이브이 가든", "A3a": "이차원 크라이시스", "A3": "쌍천의 수호자", "A2b": "샤이닝 하이", "A2a": "초극의 빛", "A2": "시공의 격투", "A1a": "환상이 있는 섬", "A1": "최강의 유전자", "P-A": "PROMO-A", "P-B": "PROMO-B", "P-C": "PROMO-C", "SP1": "첫 파트너" },
  "zh-TW": { "C2": "銀海傳說", "C1": "雙元融合", "B4b": "高級擴充包 MEGA", "B4a": "火箭隊的野心", "B4": "天空主宰", "B3b": "奇跡日常", "B3a": "進擊悖謬", "B3": "波導奏動", "B2b": "超級異彩", "B2a": "帕底亞驚奇", "B2": "幻夢遊行", "B1a": "紅蓮烈焰", "B1": "超級崛起", "A4b": "高級擴充包 ex", "A4a": "未知水域", "A4": "天與海的指引", "A3b": "伊布花園", "A3a": "異次元危機", "A3": "雙天之守護者", "A2b": "嗨放異彩", "A2a": "超克之光", "A2": "時空激鬥", "A1a": "幻遊島", "A1": "最強的基因", "P-A": "PROMO-A", "P-B": "PROMO-B", "P-C": "PROMO-C", "SP1": "最初的夥伴" },
};
function packName(set) {
  return (PACK_NAMES[S.lang] && PACK_NAMES[S.lang][set]) || PACK_NAMES.en[set] || '';
}
function zoomSubName(card) {
  const sub = S.lang === 'en' ? (card.nameJp || '') : (card.nameEn || '');
  return sub && sub !== cardName(card) ? sub : '';
}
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
    <div class="zoom-sub">${esc(zoomSubName(card))}${card.set && card.number != null ? ' ・ ' + esc(card.set) + '-' + esc(card.number) : ''}${card.set && packName(card.set) ? ' ・ ' + esc(packName(card.set)) : ''}${card.adoptPct != null ? ' ・ ' + t('adopt') + ' ' + pct1(card.adoptPct) : ''}</div>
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
    return deckSearchHay(deck).includes(q);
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
  if (S.langMenuOpen && !e.target.closest('.lang-menu-wrap')) setLangMenuOpen(false);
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
    case 'lang': break; // マイページの言語選択は #lang-select の change で処理する
    case 'lang-menu': setLangMenuOpen(!S.langMenuOpen); break;
    case 'lang-pick': setLangMenuOpen(false); setLang(actEl.dataset.key); break;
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
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && S.langMenuOpen) setLangMenuOpen(false);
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
  if (e.target.id === 'lang-select') setLang(e.target.value);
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
/* 画像フォールバック: 表示言語版 → 日本語版 → 英語版 → 名前タイル */
document.addEventListener('error', e => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement)) return;
  if (img.dataset.fallback) {
    const [next, ...rest] = img.dataset.fallback.split('|');
    if (rest.length) img.dataset.fallback = rest.join('|'); else delete img.dataset.fallback;
    img.src = next;
    return;
  }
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
  loadCardNamesI18n();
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
