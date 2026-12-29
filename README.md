# ポケポケデッキ検索（GitHub Pages版）

ポケモンカードゲーム ポケット（ポケポケ）の大会結果を集計して、環境ごとのデッキ使用率・勝率・代表構築・相性表を見られる静的Webサイトです。

- 大会データは [Limitless TCG](https://play.limitlesstcg.com/) の公開APIから取得します
- サーバーは不要で、GitHub Pages にそのまま置けます
- データは GitHub Actions が毎日朝8時（日本時間）に自動で集計・更新します

## 構成

```
.
├── index.html / app.js / style.css   フロントエンド（画面）
├── manifest.webmanifest / sw.js      PWA用
├── assets/                           アイコン・エネルギー画像など
├── data/
│   ├── index.json                    環境一覧と生成状況（画面はまずこれを読む）
│   ├── env-{key}.json                環境ごとの集計結果（例: env-c2.json, env-last7.json）
│   ├── cards.json                    全カード検索用カタログ
│   ├── cards-fallback.json           カードDB取得失敗時のフォールバック
│   ├── jp-names.json                 カード英語名 → 日本語名の辞書
│   └── jp-overrides.json             デッキ表示の例外設定（メイン順・エネルギーなど）
├── scripts/
│   ├── aggregate.mjs                 集計スクリプト（Node.js、依存パッケージなし）
│   ├── build-jp-names.mjs            日本語名辞書の更新スクリプト
│   └── environments.json             環境（拡張パック）の定義
└── .github/workflows/
    ├── aggregate.yml                 毎日の自動集計＋デプロイ
    └── pages.yml                     プッシュ時のデプロイ
```

カード画像ファイル自体はリポジトリに含めず、外部URLを直接参照します。

## GitHub への公開手順

1. このフォルダの中身を GitHub のリポジトリにプッシュします（ブランチは `main` 推奨）。
2. リポジトリの **Settings → Pages** を開き、**Build and deployment → Source** を **「GitHub Actions」** にします。
3. **Settings → Actions → General** で Actions が有効になっていることを確認します。
   - あわせて **Workflow permissions** が「Read and write permissions」になっているか確認してください（集計結果を自動コミットするために必要です）。
4. **Actions** タブから「GitHub Pages デプロイ」を手動実行（Run workflow）するか、何かプッシュするとサイトが公開されます。公開URLは Settings → Pages に表示されます。
5. 以後は毎日朝8時（JST）に「データ集計」ワークフローが自動で走り、データが変わっていれば自動コミット＆再デプロイされます。手動で今すぐ更新したいときは Actions タブから「データ集計（毎日自動更新）」を Run workflow してください。

> 補足: GitHub の仕様で、Actions が自動コミットしたプッシュでは他のワークフローが起動しません。そのためデータ更新時のデプロイは `aggregate.yml` の中で行っています。人がプッシュしたときは `pages.yml` がデプロイします。

## ローカルで集計を実行する

Node.js 18 以上が必要です（追加インストールは不要です）。

```bash
# 現在環境＋直近7日＋未生成の過去環境（最大2つ）を集計
node scripts/aggregate.mjs

# 現在環境だけ
node scripts/aggregate.mjs --env current

# 直近7日だけ
node scripts/aggregate.mjs --env last7

# 特定の環境（生成済みの過去環境はスキップされます）
node scripts/aggregate.mjs --env c1

# 生成済みでも再計算する
node scripts/aggregate.mjs --env c1 --force

# 未生成の過去環境を全部生成する（大会数が多く時間がかかります）
node scripts/aggregate.mjs --env all-missing-past --max-past 0

# 大会ごとの採用/除外理由を表示する
node scripts/aggregate.mjs --env current --verbose
```

生成されるファイルは `data/index.json`、`data/env-{key}.json`、`data/cards.json` です。画面の確認は、簡易サーバーで開いてください（`file://` で直接開くとJSONが読めない場合があります）。

```bash
npx serve .        # または python3 -m http.server
```

### 集計の仕様（本体アプリに合わせています）

- 対象大会: 期間内・カスタムフォーマット以外・参加者24人以上・デッキリスト公開率95%以上
- デッキ分類: Limitless のデッキ名の単語をソートしたものをキーにして、表記順の違いを同一視
- 表示デッキ: 使用10人以上で、8位以内に入賞した構築があるもの
- 代表構築: 同じ構築ごとに「入賞回数 × 大会規模 × 勝率」でスコア化して選定
  （`score = (0.5 + 勝率) × Σ入賞時 sqrt(参加者数) × (9 - 順位)`）
- 相性表: 対戦表（pairings）から対面別の勝敗を集計（ミラー戦は合計勝敗にのみ含む）
- 現在環境と直近7日は毎回再計算し、過去環境は生成済みJSONを再利用します
  （自動実行では未生成の過去環境を1回に最大2つずつ生成するので、初回は約2週間で全環境が揃います）

APIにはレート制限（50回/5分）があるため、過去環境の初回生成では「429 レート制限。◯秒待って再試行します」と表示されて待つことがあります。異常ではないので、そのまま待ってください。

## 新しい拡張パックが出たときの手順

1. **`scripts/environments.json` に新しい環境を追加**します。配列の先頭側（直近7日の次）に足し、`current` を新しい環境だけ `true` にします。前の環境には `endDate`（新弾発売日の前日）を入れます。

   ```json
   {
     "key": "c3",
     "code": "C3",
     "label": "新しいパック名",
     "startDate": "2027-01-29",
     "endDate": null,
     "current": true
   }
   ```

   `key` は小文字のコード（`c3` など）で、`data/env-c3.json` のファイル名になります。

2. **新カードの日本語名を `data/jp-names.json` に追加**します（英語名 → 日本語名）。辞書にないカードは英語名のまま表示されます。本体アプリの出力JSONがある場合は、次のコマンドでまとめて取り込めます（既存の訳は上書きされません）。

   ```bash
   node scripts/build-jp-names.mjs path/to/reference.json
   ```

3. **表示がおかしいデッキは `data/jp-overrides.json` で例外設定**します。キーはデッキ分類キー（デッキ名の単語をソートしたもの）です。

   ```json
   {
     "decks": {
       "Blastoise Suicune ex": { "face": ["Lugia ex", "Blastoise", "Suicune ex"] },
       "Dragonair Mega Rayquaza ex": { "energy": ["炎", "雷"] }
     },
     "cards": {}
   }
   ```

   - `face`: 表示する3枚（メイン・相方・核カード）。2枚だけ指定すると3枚目は自動で補われます
   - `nameJp` / `nameEn`: デッキ名を直接指定
   - `energy`: エネルギー表示を直接指定（`草 炎 水 雷 超 闘 悪 鋼`）
   - `cards`: カード英語名 → 日本語名（`jp-names.json` より優先）

4. 集計を実行して確認します。

   ```bash
   node scripts/aggregate.mjs --env current --verbose
   ```

カードDBは集計のたびに外部URLから取得するので、新弾のカードも自動で取り込まれます（取得に失敗したときは `data/cards-fallback.json` を使います）。

## データの形式（フロントエンド向けメモ）

`data/index.json`:

```json
{
  "generatedAt": "2026-12-29T04:09:39.686Z",
  "environments": [
    { "key": "last7", "code": "", "label": "直近7日", "startDate": "2026-12-22",
      "endDate": "2026-12-29", "current": false, "available": true,
      "tournaments": 29, "players": 2244, "fetchedAt": "..." }
  ]
}
```

`available: false` の環境はまだ集計されていないので、画面では選べないようにしてください。

`data/env-{key}.json`（スナップショット）:

```json
{
  "key": "c2", "periodKey": "gh-c2", "code": "C2", "label": "銀海の伝説",
  "startDate": "2026-12-16", "endDate": "2026-12-29", "fetchedAt": "...",
  "tournaments": 40, "players": 3301,
  "decks": [
    {
      "key": "Magnezone Miraidon ex",
      "nameEn": "Miraidon ex Magnezone",
      "nameJp": "ミライドンex+ジバコイル",
      "short": null,
      "count": 298, "sharePct": 9.0, "winPct": 52.7,
      "mw": 856, "ml": 768, "md": 37,
      "energy": ["雷"],
      "face": [ /* カード3枚 */ ],
      "rep": { "cards": [ /* 代表構築 */ ], "player": "...", "tournament": "...",
               "date": "2026-12-21", "placing": 1, "players": 57,
               "wins": 9, "losses": 2, "ties": 0 },
      "others": [ /* 代表構築にない採用カード（採用率順） */ ],
      "cut": [ /* 代表構築内で採用率80%未満のカード */ ],
      "matchups": [ { "opponent": "相手デッキのkey", "w": 50, "l": 29, "d": 0 } ],
      "build": { "lists": 56, "prize": 8, "maxPrizePlayers": 165, "score": 395.3, "winPct": 51.8 }
    }
  ]
}
```

カードオブジェクト:

```json
{
  "nameEn": "Miraidon ex", "nameJp": "ミライドンex", "kind": "pokemon",
  "count": 2, "adoptPct": 100, "avg": 1.8,
  "set": "B3a", "number": 19, "imageKey": "card/B3a-19",
  "imageUrl": "https://game.pokemontcgpocket.app/ja/tcgp/B3a/019/low.webp",
  "imageJp": "https://game.pokemontcgpocket.app/ja/tcgp/B3a/019/low.webp",
  "imageEn": "https://limitlesstcg.nyc3.digitaloceanspaces.com/pocket/B3a/B3a_019_EN.webp",
  "qrNr": 1834
}
```

- `imageUrl` は日本語画像の直リンクです（高解像度は `low.webp` を `high.webp` に替えてください）
- `qrNr` はゲーム内デッキビルダーの番号で、QRコード生成に使えます（トレーナーは1000000超）
- `data/cards.json` は全カードのカタログで、`{nameEn, nameJp, kind, set, number, qrNr, imageJp, imageEn}` の配列です（同名の別印刷も別行）

## 出典・注意

- 大会データ: [Limitless TCG](https://play.limitlesstcg.com/)
- カードDB: [PocketDecks/pokemon-tcg-pocket-cards](https://github.com/PocketDecks/pokemon-tcg-pocket-cards)
- 本サイトは非公式のファンプロジェクトです。ポケモン・ポケモンカードゲーム ポケットの権利は各権利者に帰属します。
