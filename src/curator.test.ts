import { describe, expect, it, vi } from "vitest";
import { curateFromRelayPayload } from "./curator.js";
import type { ResolvedCuratorSettings } from "./env.js";
import type { DiscordRelayPayload } from "./protocol.js";
import type { PlaylistPrivacyStatus, YouTubePlaylistApi } from "./youtube/client.js";

const defaultSettings: ResolvedCuratorSettings = {
  allPlaylistId: "PLHEbFjNzOVCc-OrDBV7OMv9gbqDFZaPmj",
  allPlaylistTitle: "本日のおすすめ曲まとめ",
  allPlaylistPrivacy: "public",
  monthlyTitleTemplate: "本日のおすすめ曲まとめ {YYYY}.{MM}",
  monthlyPrivacy: "public",
  timeZone: "Asia/Tokyo",
  replyMode: "reply",
};

function makePayload(content: string, createdAt = "2026-12-01T01:00:00.000Z"): DiscordRelayPayload {
  return {
    event: "message",
    route: "youtube-playlist",
    guildId: "g1",
    channelId: "c1",
    parentChannelId: null,
    message: {
      id: "m1",
      content,
      embeds: [],
      createdAt,
    },
  };
}

function makeFakeYouTube(overrides: Partial<YouTubePlaylistApi> = {}): YouTubePlaylistApi {
  return {
    listMyPlaylists: vi.fn().mockResolvedValue([]),
    createPlaylist: vi.fn(async (title: string, _privacy: PlaylistPrivacyStatus) => ({
      id: title === "本日のおすすめ曲まとめ" ? "PL-all-new" : "PL-dec-2026",
      title,
    })),
    isVideoInPlaylist: vi.fn().mockResolvedValue(false),
    addVideoToPlaylist: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe("curateFromRelayPayload", () => {
  it("returns ignored when message contains no YouTube video URLs", async () => {
    const yt = makeFakeYouTube();
    const outcome = await curateFromRelayPayload(
      makePayload("雑談メッセージ"),
      yt,
      defaultSettings
    );

    expect(outcome).toEqual({ kind: "ignored" });
    expect(yt.listMyPlaylists).not.toHaveBeenCalled();
  });

  it("creates both all-time and monthly playlists when neither exists and skips duplicate checks", async () => {
    const yt = makeFakeYouTube();
    const outcome = await curateFromRelayPayload(
      makePayload("おすすめ https://music.youtube.com/watch?v=dQw4w9WgXcQ"),
      yt,
      defaultSettings
    );

    expect(yt.createPlaylist).toHaveBeenNthCalledWith(1, "本日のおすすめ曲まとめ", "public");
    expect(yt.createPlaylist).toHaveBeenNthCalledWith(
      2,
      "本日のおすすめ曲まとめ 2026.12",
      "public"
    );
    expect(yt.isVideoInPlaylist).not.toHaveBeenCalled();
    expect(yt.addVideoToPlaylist).toHaveBeenCalledWith("PL-all-new", "dQw4w9WgXcQ");
    expect(yt.addVideoToPlaylist).toHaveBeenCalledWith("PL-dec-2026", "dQw4w9WgXcQ");

    expect(outcome.kind).toBe("curated");
    if (outcome.kind === "curated") {
      expect(outcome.allPlaylistId).toBe("PL-all-new");
      expect(outcome.createdAllPlaylist).toBe(true);
      expect(outcome.createdMonthlyPlaylist).toBe(true);
      expect(outcome.response).toEqual({
        reaction: "✅",
        reply: {
          mode: "reply",
          content: [
            "すべて・2026.12 のプレイリストを作成しました！",
            "すべて https://music.youtube.com/playlist?list=PL-all-new",
            "月別 https://music.youtube.com/playlist?list=PL-dec-2026",
          ].join("\n"),
        },
      });
    }
  });

  it("reuses existing allPlaylistId and creates only the monthly playlist", async () => {
    const yt = makeFakeYouTube({
      listMyPlaylists: vi.fn().mockResolvedValue([
        {
          id: "PLHEbFjNzOVCc-OrDBV7OMv9gbqDFZaPmj",
          title: "すべて",
        },
      ]),
    });

    const outcome = await curateFromRelayPayload(
      makePayload("おすすめ https://music.youtube.com/watch?v=dQw4w9WgXcQ"),
      yt,
      defaultSettings
    );

    expect(yt.createPlaylist).toHaveBeenCalledTimes(1);
    expect(yt.createPlaylist).toHaveBeenCalledWith("本日のおすすめ曲まとめ 2026.12", "public");
    expect(yt.addVideoToPlaylist).toHaveBeenCalledWith(
      "PLHEbFjNzOVCc-OrDBV7OMv9gbqDFZaPmj",
      "dQw4w9WgXcQ"
    );
    expect(yt.addVideoToPlaylist).toHaveBeenCalledWith("PL-dec-2026", "dQw4w9WgXcQ");

    expect(outcome.kind).toBe("curated");
    if (outcome.kind === "curated") {
      expect(outcome.createdAllPlaylist).toBe(false);
      expect(outcome.createdMonthlyPlaylist).toBe(true);
      expect(outcome.response).toEqual({
        reaction: "✅",
        reply: {
          mode: "reply",
          content: [
            "2026.12 のプレイリストを作成しました！",
            "すべて https://music.youtube.com/playlist?list=PLHEbFjNzOVCc-OrDBV7OMv9gbqDFZaPmj",
            "月別 https://music.youtube.com/playlist?list=PL-dec-2026",
          ].join("\n"),
        },
      });
    }
  });

  it("matches allPlaylistTitle when allPlaylistId is not owned and returns only reaction when both exist", async () => {
    const yt = makeFakeYouTube({
      listMyPlaylists: vi.fn().mockResolvedValue([
        { id: "PL-all-by-title", title: "本日のおすすめ曲まとめ" },
        { id: "PL-existing", title: "本日のおすすめ曲まとめ 2026.12" },
      ]),
    });

    const outcome = await curateFromRelayPayload(
      makePayload("https://youtu.be/11111111111"),
      yt,
      defaultSettings
    );

    expect(yt.createPlaylist).not.toHaveBeenCalled();
    expect(yt.addVideoToPlaylist).toHaveBeenCalledWith("PL-all-by-title", "11111111111");
    expect(yt.addVideoToPlaylist).toHaveBeenCalledWith("PL-existing", "11111111111");
    expect(outcome.kind).toBe("curated");
    if (outcome.kind === "curated") {
      expect(outcome.allPlaylistId).toBe("PL-all-by-title");
      expect(outcome.createdAllPlaylist).toBe(false);
      expect(outcome.createdMonthlyPlaylist).toBe(false);
      expect(outcome.response).toEqual({ reaction: "✅" });
    }
  });

  it("creates only the all-time playlist and replies when monthly already exists", async () => {
    const yt = makeFakeYouTube({
      listMyPlaylists: vi
        .fn()
        .mockResolvedValue([{ id: "PL-existing-dec", title: "本日のおすすめ曲まとめ 2026.12" }]),
    });

    const outcome = await curateFromRelayPayload(
      makePayload("https://youtu.be/11111111111"),
      yt,
      defaultSettings
    );

    expect(yt.createPlaylist).toHaveBeenCalledTimes(1);
    expect(yt.createPlaylist).toHaveBeenCalledWith("本日のおすすめ曲まとめ", "public");
    expect(outcome.kind).toBe("curated");
    if (outcome.kind === "curated") {
      expect(outcome.createdAllPlaylist).toBe(true);
      expect(outcome.createdMonthlyPlaylist).toBe(false);
      expect(outcome.response).toEqual({
        reaction: "✅",
        reply: {
          mode: "reply",
          content: [
            "すべてのプレイリストを作成しました！",
            "すべて https://music.youtube.com/playlist?list=PL-all-new",
            "月別 https://music.youtube.com/playlist?list=PL-existing-dec",
          ].join("\n"),
        },
      });
    }
  });

  it("skips duplicate videos already present in playlists", async () => {
    const yt = makeFakeYouTube({
      listMyPlaylists: vi.fn().mockResolvedValue([
        { id: "PLHEbFjNzOVCc-OrDBV7OMv9gbqDFZaPmj", title: "すべて" },
        { id: "PL-existing", title: "本日のおすすめ曲まとめ 2026.12" },
      ]),
      isVideoInPlaylist: vi.fn().mockResolvedValue(true),
    });

    const outcome = await curateFromRelayPayload(
      makePayload("https://youtu.be/11111111111"),
      yt,
      defaultSettings
    );

    expect(yt.addVideoToPlaylist).not.toHaveBeenCalled();
    expect(outcome.kind).toBe("curated");
    if (outcome.kind === "curated") {
      expect(outcome.addedToAllCount).toBe(0);
      expect(outcome.addedToMonthlyCount).toBe(0);
      expect(outcome.response).toEqual({ reaction: "✅" });
    }
  });

  it("inserts multi-URL messages in reverse order so the first URL ends up at the top", async () => {
    const yt = makeFakeYouTube({
      listMyPlaylists: vi.fn().mockResolvedValue([
        { id: "PLHEbFjNzOVCc-OrDBV7OMv9gbqDFZaPmj", title: "すべて" },
        { id: "PL-existing", title: "本日のおすすめ曲まとめ 2026.12" },
      ]),
    });

    await curateFromRelayPayload(
      makePayload("1曲目 https://youtu.be/11111111111 2曲目 https://youtu.be/22222222222"),
      yt,
      defaultSettings
    );

    expect(yt.addVideoToPlaylist).toHaveBeenNthCalledWith(
      1,
      "PLHEbFjNzOVCc-OrDBV7OMv9gbqDFZaPmj",
      "22222222222"
    );
    expect(yt.addVideoToPlaylist).toHaveBeenNthCalledWith(2, "PL-existing", "22222222222");
    expect(yt.addVideoToPlaylist).toHaveBeenNthCalledWith(
      3,
      "PLHEbFjNzOVCc-OrDBV7OMv9gbqDFZaPmj",
      "11111111111"
    );
    expect(yt.addVideoToPlaylist).toHaveBeenNthCalledWith(4, "PL-existing", "11111111111");
  });
});
