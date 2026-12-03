import { describe, expect, it, vi } from "vitest";
import { OidcAuthError } from "./auth/oidc.js";
import type { WorkerEnv } from "./env.js";
import { createWorkerHandler } from "./index.js";
import type { YouTubePlaylistApi } from "./youtube/client.js";

const baseEnv: WorkerEnv = {
  OIDC_AUDIENCE: "https://yt-playlist-curator.megatkhs.com",
  ALLOWED_SERVICE_ACCOUNT_EMAIL: "discord-relay@demo.iam.gserviceaccount.com",
  ALL_PLAYLIST_ID: "PLHEbFjNzOVCc-OrDBV7OMv9gbqDFZaPmj",
  ALL_PLAYLIST_TITLE: "本日のおすすめ曲まとめ",
  ALL_PLAYLIST_PRIVACY: "public",
  MONTHLY_PLAYLIST_TITLE_TEMPLATE: "本日のおすすめ曲まとめ {YYYY}.{MM}",
  MONTHLY_PLAYLIST_PRIVACY: "public",
  TIMEZONE: "Asia/Tokyo",
  REPLY_MODE: "reply",
  SKIP_AUTH: "false",
};

const dummyCtx = {} as ExecutionContext;

function makeFakeYouTube(): YouTubePlaylistApi {
  return {
    listMyPlaylists: vi.fn().mockResolvedValue([
      {
        id: "PLHEbFjNzOVCc-OrDBV7OMv9gbqDFZaPmj",
        title: "すべて",
      },
      {
        id: "PL-dec",
        title: "本日のおすすめ曲まとめ 2026.12",
      },
    ]),
    createPlaylist: vi.fn(),
    isVideoInPlaylist: vi.fn().mockResolvedValue(false),
    addVideoToPlaylist: vi.fn().mockResolvedValue(undefined),
  };
}

describe("Worker HTTP handler", () => {
  it("responds 200 on GET /health", async () => {
    const worker = createWorkerHandler();
    const res = await worker.fetch?.(
      new Request("https://yt.megatkhs.com/health"),
      baseEnv,
      dummyCtx
    );
    expect(res?.status).toBe(200);
    expect(await res?.json()).toEqual({ status: "ok" });
  });

  it("rejects unauthorized requests with 401 when OIDC verification fails", async () => {
    const worker = createWorkerHandler({
      verifyAuth: vi.fn().mockRejectedValue(new OidcAuthError("Invalid token")),
    });

    const res = await worker.fetch?.(
      new Request("https://yt.megatkhs.com/webhook", {
        method: "POST",
        body: JSON.stringify({}),
      }),
      baseEnv,
      dummyCtx
    );

    expect(res?.status).toBe(401);
  });

  it("returns 204 when verified request contains no YouTube URLs", async () => {
    const worker = createWorkerHandler({
      verifyAuth: vi.fn().mockResolvedValue({
        email: "discord-relay@demo.iam.gserviceaccount.com",
        subject: "123",
      }),
      createYouTubeClient: () => makeFakeYouTube(),
    });

    const res = await worker.fetch?.(
      new Request("https://yt.megatkhs.com/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid",
        },
        body: JSON.stringify({
          event: "message",
          route: "youtube-playlist",
          channelId: "c1",
          message: { id: "m1", content: "no link here" },
        }),
      }),
      baseEnv,
      dummyCtx
    );

    expect(res?.status).toBe(204);
  });

  it("curates video and returns 200 JSON when SKIP_AUTH is true", async () => {
    const yt = makeFakeYouTube();
    const verifyAuth = vi.fn();
    const worker = createWorkerHandler({
      verifyAuth,
      createYouTubeClient: () => yt,
    });

    const res = await worker.fetch?.(
      new Request("http://localhost:8787/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event: "message",
          route: "youtube-playlist",
          channelId: "c1",
          message: {
            id: "m1",
            content: "https://youtu.be/dQw4w9WgXcQ",
            createdAt: "2026-12-03T10:00:00.000Z",
          },
        }),
      }),
      { ...baseEnv, SKIP_AUTH: "true" },
      dummyCtx
    );

    expect(verifyAuth).not.toHaveBeenCalled();
    expect(res?.status).toBe(200);
    expect(await res?.json()).toEqual({ reaction: "✅" });
    expect(yt.addVideoToPlaylist).toHaveBeenCalledTimes(2);
  });
});
