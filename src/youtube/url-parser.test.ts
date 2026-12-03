import { describe, expect, it } from "vitest";
import { extractYouTubeVideoId, extractYouTubeVideoIds } from "./url-parser.js";

describe("extractYouTubeVideoId", () => {
  it("extracts video IDs from standard, music, short, shorts, live, and embed URLs", () => {
    expect(extractYouTubeVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10s")).toBe(
      "dQw4w9WgXcQ"
    );
    expect(extractYouTubeVideoId("https://music.youtube.com/watch?v=abcDEF123_-&list=PL123")).toBe(
      "abcDEF123_-"
    );
    expect(extractYouTubeVideoId("https://youtu.be/dQw4w9WgXcQ?si=xyz")).toBe("dQw4w9WgXcQ");
    expect(extractYouTubeVideoId("https://youtube.com/shorts/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(extractYouTubeVideoId("https://m.youtube.com/live/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(extractYouTubeVideoId("https://www.youtube.com/embed/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });

  it("ignores non-YouTube URLs, playlists without a video ID, and invalid IDs", () => {
    expect(extractYouTubeVideoId("https://example.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(
      extractYouTubeVideoId(
        "https://music.youtube.com/playlist?list=PLHEbFjNzOVCc-OrDBV7OMv9gbqDFZaPmj"
      )
    ).toBeNull();
    expect(extractYouTubeVideoId("https://youtu.be/short")).toBeNull();
  });
});

describe("extractYouTubeVideoIds", () => {
  it("extracts multiple unique IDs across message content and embeds while preserving order", () => {
    const ids = extractYouTubeVideoIds([
      "今日のおすすめ https://music.youtube.com/watch?v=11111111111 と https://youtu.be/22222222222。",
      "https://www.youtube.com/watch?v=11111111111",
      "https://youtu.be/33333333333",
    ]);

    expect(ids).toEqual(["11111111111", "22222222222", "33333333333"]);
  });
});
