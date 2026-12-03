export type PlaylistPrivacyStatus = "public" | "unlisted" | "private";

export interface YouTubeOAuthConfig {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}

export interface YouTubePlaylist {
  id: string;
  title: string;
}

export interface YouTubePlaylistApi {
  listMyPlaylists(): Promise<YouTubePlaylist[]>;
  createPlaylist(
    title: string,
    privacyStatus: PlaylistPrivacyStatus,
    description?: string
  ): Promise<YouTubePlaylist>;
  isVideoInPlaylist(playlistId: string, videoId: string): Promise<boolean>;
  addVideoToPlaylist(playlistId: string, videoId: string): Promise<void>;
}

const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const YOUTUBE_API_BASE = "https://www.googleapis.com/youtube/v3";

interface OAuthTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface PlaylistsListResponse {
  nextPageToken?: string;
  items?: Array<{
    id?: string;
    snippet?: {
      title?: string;
    };
  }>;
}

interface PlaylistInsertResponse {
  id?: string;
  snippet?: {
    title?: string;
  };
}

interface PlaylistItemsListResponse {
  items?: Array<{ id?: string }>;
}

export class YouTubeClient implements YouTubePlaylistApi {
  private readonly oauth: YouTubeOAuthConfig;
  private readonly fetchFn: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  private accessTokenPromise: Promise<string> | null = null;

  constructor(oauth: YouTubeOAuthConfig, fetchFn?: typeof fetch) {
    this.oauth = oauth;
    // Wrap fetch calls in arrow functions so `this` is never bound to YouTubeClient
    // (calling global `fetch` as `this.fetchFn(...)` throws `Illegal invocation` in workerd).
    this.fetchFn = fetchFn
      ? (input, init) => fetchFn(input, init)
      : (input, init) => globalThis.fetch(input, init);
  }

  private async getAccessToken(): Promise<string> {
    if (!this.accessTokenPromise) {
      this.accessTokenPromise = this.exchangeRefreshToken().catch((err) => {
        this.accessTokenPromise = null;
        throw err;
      });
    }
    return this.accessTokenPromise;
  }

  private async exchangeRefreshToken(): Promise<string> {
    const body = new URLSearchParams({
      client_id: this.oauth.clientId,
      client_secret: this.oauth.clientSecret,
      refresh_token: this.oauth.refreshToken,
      grant_type: "refresh_token",
    });

    const res = await this.fetchFn(TOKEN_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    });

    const data = (await res.json()) as OAuthTokenResponse;
    if (!res.ok || !data.access_token) {
      throw new Error(
        `Failed to refresh YouTube OAuth token (HTTP ${res.status}): ${
          data.error_description ?? data.error ?? "unknown error"
        }`
      );
    }

    return data.access_token;
  }

  private async apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
    const accessToken = await this.getAccessToken();
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${accessToken}`);
    if (init.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }

    const res = await this.fetchFn(`${YOUTUBE_API_BASE}${path}`, {
      ...init,
      headers,
    });

    if (!res.ok) {
      const errorText = await res.text();
      throw new Error(`YouTube API error on ${path} (HTTP ${res.status}): ${errorText}`);
    }

    return (await res.json()) as T;
  }

  async listMyPlaylists(): Promise<YouTubePlaylist[]> {
    const playlists: YouTubePlaylist[] = [];
    let pageToken: string | undefined;

    for (let page = 0; page < 20; page++) {
      const params = new URLSearchParams({
        part: "snippet",
        mine: "true",
        maxResults: "50",
      });
      if (pageToken) {
        params.set("pageToken", pageToken);
      }

      const data = await this.apiRequest<PlaylistsListResponse>(`/playlists?${params.toString()}`);

      for (const item of data.items ?? []) {
        if (item.id && item.snippet?.title !== undefined) {
          playlists.push({ id: item.id, title: item.snippet.title });
        }
      }

      if (!data.nextPageToken) {
        break;
      }
      pageToken = data.nextPageToken;
    }

    return playlists;
  }

  async createPlaylist(
    title: string,
    privacyStatus: PlaylistPrivacyStatus,
    description = ""
  ): Promise<YouTubePlaylist> {
    const data = await this.apiRequest<PlaylistInsertResponse>("/playlists?part=snippet,status", {
      method: "POST",
      body: JSON.stringify({
        snippet: {
          title,
          description,
        },
        status: {
          privacyStatus,
        },
      }),
    });

    if (!data.id) {
      throw new Error(`YouTube API did not return playlist ID when creating "${title}"`);
    }

    return {
      id: data.id,
      title: data.snippet?.title ?? title,
    };
  }

  async isVideoInPlaylist(playlistId: string, videoId: string): Promise<boolean> {
    const params = new URLSearchParams({
      part: "id",
      playlistId,
      videoId,
      maxResults: "1",
    });

    const data = await this.apiRequest<PlaylistItemsListResponse>(
      `/playlistItems?${params.toString()}`
    );

    return (data.items?.length ?? 0) > 0;
  }

  async addVideoToPlaylist(playlistId: string, videoId: string): Promise<void> {
    await this.apiRequest("/playlistItems?part=snippet", {
      method: "POST",
      body: JSON.stringify({
        snippet: {
          playlistId,
          position: 0,
          resourceId: {
            kind: "youtube#video",
            videoId,
          },
        },
      }),
    });
  }
}
