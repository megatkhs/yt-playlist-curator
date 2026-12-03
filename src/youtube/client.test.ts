import { describe, expect, it, vi } from "vitest";
import { YouTubeClient } from "./client.js";

describe("YouTubeClient", () => {
  const oauth = {
    clientId: "cid",
    clientSecret: "csec",
    refreshToken: "rtok",
  };

  it("exchanges refresh token once and lists all playlists across paginated responses", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: "access-1" }), { status: 200 })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            nextPageToken: "page-2",
            items: [{ id: "PL-old", snippet: { title: "本日のおすすめ曲まとめ 2026.11" } }],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [{ id: "PL-dec", snippet: { title: "本日のおすすめ曲まとめ 2026.12" } }],
          }),
          { status: 200 }
        )
      );

    const client = new YouTubeClient(oauth, fetchFn);
    const playlists = await client.listMyPlaylists();

    expect(playlists).toEqual([
      { id: "PL-old", title: "本日のおすすめ曲まとめ 2026.11" },
      { id: "PL-dec", title: "本日のおすすめ曲まとめ 2026.12" },
    ]);
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it("creates a public playlist and adds a video", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: "access-1" }), { status: 200 })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: "PL-new",
            snippet: { title: "本日のおすすめ曲まとめ 2026.12" },
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "item-1" }), { status: 200 }));

    const client = new YouTubeClient(oauth, fetchFn);
    const created = await client.createPlaylist("本日のおすすめ曲まとめ 2026.12", "public");
    await client.addVideoToPlaylist(created.id, "dQw4w9WgXcQ");

    expect(created).toEqual({ id: "PL-new", title: "本日のおすすめ曲まとめ 2026.12" });
    const createCallBody = JSON.parse(String(fetchFn.mock.calls[1]?.[1]?.body));
    expect(createCallBody).toEqual({
      snippet: { title: "本日のおすすめ曲まとめ 2026.12", description: "" },
      status: { privacyStatus: "public" },
    });
    const addCallBody = JSON.parse(String(fetchFn.mock.calls[2]?.[1]?.body));
    expect(addCallBody).toEqual({
      snippet: {
        playlistId: "PL-new",
        position: 0,
        resourceId: { kind: "youtube#video", videoId: "dQw4w9WgXcQ" },
      },
    });
  });

  it("checks whether a video already exists in a playlist", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: "access-1" }), { status: 200 })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ items: [{ id: "dup" }] }), { status: 200 })
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ items: [] }), { status: 200 }));

    const client = new YouTubeClient(oauth, fetchFn);
    expect(await client.isVideoInPlaylist("PL-1", "11111111111")).toBe(true);
    expect(await client.isVideoInPlaylist("PL-1", "22222222222")).toBe(false);
  });

  it("never binds `this` to YouTubeClient when invoking fetch", async () => {
    let callCount = 0;
    const strictFetch: typeof fetch = function (this: unknown) {
      if (this !== undefined && this !== globalThis) {
        throw new TypeError("Illegal invocation");
      }
      callCount++;
      if (callCount === 1 || callCount === 3) {
        return Promise.resolve(
          new Response(JSON.stringify({ access_token: "access-1" }), { status: 200 })
        );
      }
      return Promise.resolve(new Response(JSON.stringify({ items: [] }), { status: 200 }));
    };

    const customClient = new YouTubeClient(oauth, strictFetch);
    expect(await customClient.isVideoInPlaylist("PL-1", "11111111111")).toBe(false);

    vi.stubGlobal("fetch", strictFetch);
    try {
      const defaultClient = new YouTubeClient(oauth);
      expect(await defaultClient.isVideoInPlaylist("PL-1", "11111111111")).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
