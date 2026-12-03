import { describe, expect, it } from "vitest";
import { buildYouTubeMusicPlaylistUrl, formatMonthlyPlaylistTitle } from "./title.js";

describe("formatMonthlyPlaylistTitle", () => {
  it("formats month boundaries in Asia/Tokyo timezone", () => {
    // 2026-11-30T15:30:00Z is 2026-12-01T00:30:00+09:00 (JST)
    const utcNov30Night = new Date("2026-11-30T15:30:00Z");
    const result = formatMonthlyPlaylistTitle(utcNov30Night);

    expect(result).toEqual({
      title: "本日のおすすめ曲まとめ 2026.12",
      year: "2026",
      month: "12",
    });
  });

  it("supports custom title templates", () => {
    const date = new Date("2026-01-05T03:00:00Z");
    const result = formatMonthlyPlaylistTitle(date, "Music {YYYY}-{MM}", "Asia/Tokyo");
    expect(result.title).toBe("Music 2026-01");
  });
});

describe("buildYouTubeMusicPlaylistUrl", () => {
  it("builds a YouTube Music playlist URL", () => {
    expect(buildYouTubeMusicPlaylistUrl("PL123")).toBe(
      "https://music.youtube.com/playlist?list=PL123"
    );
  });
});
