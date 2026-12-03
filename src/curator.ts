import type { ResolvedCuratorSettings } from "./env.js";
import type { DiscordRelayPayload, DiscordRelayResponse } from "./protocol.js";
import type {
  PlaylistPrivacyStatus,
  YouTubePlaylist,
  YouTubePlaylistApi,
} from "./youtube/client.js";
import { buildYouTubeMusicPlaylistUrl, formatMonthlyPlaylistTitle } from "./youtube/title.js";
import { extractYouTubeVideoIds } from "./youtube/url-parser.js";

export type CurationOutcome =
  | { kind: "ignored" }
  | {
      kind: "curated";
      videoIds: string[];
      allPlaylistId: string;
      allPlaylistTitle: string;
      createdAllPlaylist: boolean;
      monthlyPlaylistId: string;
      monthlyPlaylistTitle: string;
      createdMonthlyPlaylist: boolean;
      addedToAllCount: number;
      addedToMonthlyCount: number;
      response: DiscordRelayResponse;
    };

function parseMessageDate(rawCreatedAt: string | undefined, fallback: Date): Date {
  if (!rawCreatedAt) {
    return fallback;
  }
  const parsed = new Date(rawCreatedAt);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

async function addVideoIfNeeded(
  youtube: YouTubePlaylistApi,
  playlistId: string,
  videoId: string,
  isNewPlaylist: boolean
): Promise<boolean> {
  if (!isNewPlaylist && (await youtube.isVideoInPlaylist(playlistId, videoId))) {
    return false;
  }
  await youtube.addVideoToPlaylist(playlistId, videoId);
  return true;
}

async function resolveOrCreatePlaylist(
  youtube: YouTubePlaylistApi,
  existing: YouTubePlaylist | undefined,
  title: string,
  privacy: PlaylistPrivacyStatus
): Promise<{ playlist: YouTubePlaylist; created: boolean }> {
  if (existing) {
    return { playlist: existing, created: false };
  }
  const created = await youtube.createPlaylist(title, privacy);
  return { playlist: created, created: true };
}

function formatCreatedHeader(
  createdAll: boolean,
  createdMonthly: boolean,
  year: string,
  month: string
): string {
  if (createdAll && createdMonthly) {
    return `すべて・${year}.${month} のプレイリストを作成しました！`;
  }
  if (createdAll) {
    return "すべてのプレイリストを作成しました！";
  }
  return `${year}.${month} のプレイリストを作成しました！`;
}

export async function curateFromRelayPayload(
  payload: DiscordRelayPayload,
  youtube: YouTubePlaylistApi,
  settings: ResolvedCuratorSettings,
  now: Date = new Date()
): Promise<CurationOutcome> {
  const texts: (string | null | undefined)[] = [payload.message.content];
  for (const embed of payload.message.embeds) {
    texts.push(embed.url, embed.description);
  }

  const videoIds = extractYouTubeVideoIds(texts);
  if (videoIds.length === 0) {
    return { kind: "ignored" };
  }

  const targetDate = parseMessageDate(payload.message.createdAt, now);
  const {
    title: monthlyTitle,
    year,
    month,
  } = formatMonthlyPlaylistTitle(targetDate, settings.monthlyTitleTemplate, settings.timeZone);

  const myPlaylists = await youtube.listMyPlaylists();

  const existingAll =
    (settings.allPlaylistId
      ? myPlaylists.find((playlist) => playlist.id === settings.allPlaylistId)
      : undefined) ?? myPlaylists.find((playlist) => playlist.title === settings.allPlaylistTitle);

  const { playlist: allPlaylist, created: createdAllPlaylist } = await resolveOrCreatePlaylist(
    youtube,
    existingAll,
    settings.allPlaylistTitle,
    settings.allPlaylistPrivacy
  );

  const existingMonthly = myPlaylists.find((playlist) => playlist.title === monthlyTitle);
  const { playlist: monthlyPlaylist, created: createdMonthlyPlaylist } =
    await resolveOrCreatePlaylist(youtube, existingMonthly, monthlyTitle, settings.monthlyPrivacy);

  let addedToAllCount = 0;
  let addedToMonthlyCount = 0;

  // Insert in reverse order because each video is added at position 0 (top of the playlist).
  for (const videoId of [...videoIds].reverse()) {
    if (await addVideoIfNeeded(youtube, allPlaylist.id, videoId, createdAllPlaylist)) {
      addedToAllCount++;
    }
    if (await addVideoIfNeeded(youtube, monthlyPlaylist.id, videoId, createdMonthlyPlaylist)) {
      addedToMonthlyCount++;
    }
  }

  const response: DiscordRelayResponse = {
    reaction: "✅",
  };

  if (createdAllPlaylist || createdMonthlyPlaylist) {
    const lines = [
      formatCreatedHeader(createdAllPlaylist, createdMonthlyPlaylist, year, month),
      `すべて ${buildYouTubeMusicPlaylistUrl(allPlaylist.id)}`,
      `月別 ${buildYouTubeMusicPlaylistUrl(monthlyPlaylist.id)}`,
    ];

    response.reply = {
      mode: settings.replyMode,
      content: lines.join("\n"),
    };
  }

  return {
    kind: "curated",
    videoIds,
    allPlaylistId: allPlaylist.id,
    allPlaylistTitle: allPlaylist.title,
    createdAllPlaylist,
    monthlyPlaylistId: monthlyPlaylist.id,
    monthlyPlaylistTitle: monthlyPlaylist.title,
    createdMonthlyPlaylist,
    addedToAllCount,
    addedToMonthlyCount,
    response,
  };
}
