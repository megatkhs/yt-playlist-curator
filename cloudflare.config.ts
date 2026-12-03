import { bindings, defineConfig } from "cf/config";

export default defineConfig(({ mode }) => ({
  worker: {
    name: "yt-playlist-curator",
    compatibilityDate: "2026-12-01",
    entrypoint: "./src/index.ts",
    domains: ["yt-playlist-curator.megatkhs.com"],
    observability: {
      enabled: true,
    },
    env: {
      // Expected OIDC audience (normally this Worker's origin, e.g. https://yt-curator.megatkhs.com)
      OIDC_AUDIENCE: bindings.text("https://yt-playlist-curator.megatkhs.com"),
      // Allowed GCE service account email embedded in the Google OIDC token
      ALLOWED_SERVICE_ACCOUNT_EMAIL: bindings.text(
        "discord-relay@megatkhs-discord-relay.iam.gserviceaccount.com"
      ),
      // Optional fixed ID for the all-time ("すべて") playlist. If empty or not owned by the
      // authenticated YouTube account, falls back to finding/creating ALL_PLAYLIST_TITLE.
      ALL_PLAYLIST_ID: bindings.text("PLHEbFjNzOVCc-OrDBV7OMv9gbqDFZaPmj"),
      // Title & privacy status used when finding/creating the all-time ("すべて") playlist
      ALL_PLAYLIST_TITLE: bindings.text("本日のおすすめ曲まとめ"),
      ALL_PLAYLIST_PRIVACY: bindings.text("public"),
      // Monthly playlist title template ({YYYY} and {MM} are replaced in TIMEZONE)
      MONTHLY_PLAYLIST_TITLE_TEMPLATE: bindings.text("本日のおすすめ曲まとめ {YYYY}.{MM}"),
      // Privacy status for newly created monthly playlists: "public" | "unlisted" | "private"
      MONTHLY_PLAYLIST_PRIVACY: bindings.text("public"),
      // Timezone used to determine the month boundary
      TIMEZONE: bindings.text("Asia/Tokyo"),
      // Reply mode when a new monthly playlist is created: "reply" | "thread" | "channel"
      REPLY_MODE: bindings.text("reply"),
      // `cf dev` runs in "development" mode (skipping OIDC auth); `cf build` / `cf deploy` runs in
      // "production" mode (enforcing OIDC auth). Use `cf dev --mode production` to test OIDC locally.
      SKIP_AUTH: bindings.text(mode === "development" ? "true" : "false"),

      // Required secrets (set locally in .dev.vars, or remotely via `cf workers secrets update`)
      YOUTUBE_CLIENT_ID: bindings.secret(),
      YOUTUBE_CLIENT_SECRET: bindings.secret(),
      YOUTUBE_REFRESH_TOKEN: bindings.secret(),
    },
  },
}));
