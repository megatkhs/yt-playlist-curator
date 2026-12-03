# @megatkhs/yt-playlist-curator

[discord-relay](../discord-relay) からの Webhook を受け取り、メッセージ中の YouTube URL を **「すべて」プレイリスト** と **「月別」プレイリスト** に自動登録する Cloudflare Workers アプリです（`cf` CLI + `cloudflare.config.ts` 構成）。

## 動作仕様

1. `POST /webhook` で `discord-relay` のイベントを受信し、GCE の Google OIDC ID トークンを検証（`cf dev` の `development` モード時は `cloudflare.config.ts` により自動でスキップ）
2. メッセージ本文・Embed から YouTube 動画 ID を抽出（`youtube.com/watch` / `music.youtube.com/watch` / `youtu.be` / `shorts` / `live` 対応）
   - 動画 URL が 1 件も無ければ **`204 No Content`** を返却（Bot が `⏳` を外して無視）
3. 「すべて」プレイリスト（`ALL_PLAYLIST_ID` または `ALL_PLAYLIST_TITLE`、デフォルト: **`本日のおすすめ曲まとめ`**）と、`Asia/Tokyo` 基準の年月の「月別」プレイリスト（デフォルト: **`本日のおすすめ曲まとめ YYYY.MM`**）を認証済みアカウント配下から検索し、見つからないものは **`public`** で自動作成
4. 「すべて」と「月別」の両プレイリストに重複チェック付きで動画を追加
5. レスポンス返却:
   - 通常追加時: `{ "reaction": "✅" }` のみ
   - **いずれかのプレイリストを新規作成したときのみ**: プレイリスト URL を返信

     ```text
     すべて・2026.12 のプレイリストを作成しました！
     すべて https://music.youtube.com/playlist?list=...
     月別 https://music.youtube.com/playlist?list=...
     ```

---

## セットアップ

### 1. YouTube OAuth2 リフレッシュトークンの取得（初回のみ）

1. Google Cloud Console で **YouTube Data API v3** を有効化
2. OAuth 2.0 クライアント ID を作成（リダイレクト URI に `http://127.0.0.1:8788/callback` を追加）
3. `.dev.vars` に `YOUTUBE_CLIENT_ID` と `YOUTUBE_CLIENT_SECRET` を設定するか環境変数で渡して、付属スクリプトでリフレッシュトークンを取得:

```bash
# .dev.vars を作成して YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET を記入済みの場合
pnpm run oauth:token

# 環境変数で直接渡す場合
YOUTUBE_CLIENT_ID=... YOUTUBE_CLIENT_SECRET=... pnpm run oauth:token
```

### 2. ローカル開発（`cf dev` + `discord-relay`）

```bash
pnpm install
cp .dev.vars.example .dev.vars
# .dev.vars に YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET / YOUTUBE_REFRESH_TOKEN を設定
pnpm run dev
```

`discord-relay` 側の `routes.jsonc` をローカルの Worker（例: `http://localhost:5173/webhook` や `cf dev` が出力するローカル URL）に向け、`.env` で `AUTH_MODE=none` を設定すると手元でそのまま疎通確認できます（`cf dev` は `development` モードで動くため自動で `SKIP_AUTH=true` になります。ローカルで OIDC 検証自体を試したい場合は `pnpm exec cf dev --mode production` を使ってください）。

### 3. Cloudflare へのデプロイ（`cf` CLI）

1. [cloudflare.config.ts](./cloudflare.config.ts) の `OIDC_AUDIENCE`・`ALLOWED_SERVICE_ACCOUNT_EMAIL`・`ALL_PLAYLIST_ID` を環境に合わせて編集
2. `cf` CLI で認証し、シークレットを登録してデプロイ:

```bash
pnpm exec cf auth login
pnpm exec cf workers secrets update YOUTUBE_CLIENT_ID --text "<client-id>"
pnpm exec cf workers secrets update YOUTUBE_CLIENT_SECRET --text "<client-secret>"
pnpm exec cf workers secrets update YOUTUBE_REFRESH_TOKEN --text "<refresh-token>"
pnpm run deploy
```

### 4. `discord-relay` 側のルート設定例（`routes.jsonc`）

```jsonc
{
  "name": "youtube-playlist",
  "trigger": {
    "type": "message",
    "channelIds": ["YOUR_CHANNEL_ID"],
    "match": "(youtube\\.com/(watch|shorts|live)|youtu\\.be/)"
  },
  "webhookUrl": "https://yt-playlist-curator.megatkhs.com/webhook",
  "timeoutMs": 20000
}
```

---

## コマンド一覧

```bash
pnpm run dev          # cf dev（ローカル開発サーバー）
pnpm run build        # cf build
pnpm run deploy       # cf deploy
pnpm run cf-typegen   # cf workers types
pnpm run test         # Vitest ユニットテスト
pnpm run check-types  # TypeScript 型チェック
pnpm run check        # Biome リント・フォーマットチェック
pnpm run fix          # Biome 自動修正
```
