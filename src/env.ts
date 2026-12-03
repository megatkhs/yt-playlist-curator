import type { PlaylistPrivacyStatus } from "./youtube/client.js";
import {
  DEFAULT_ALL_PLAYLIST_TITLE,
  DEFAULT_MONTHLY_TITLE_TEMPLATE,
  DEFAULT_TIMEZONE,
} from "./youtube/title.js";

export type ReplyMode = "reply" | "thread" | "channel";

export interface WorkerEnv {
  OIDC_AUDIENCE?: string;
  ALLOWED_SERVICE_ACCOUNT_EMAIL?: string;
  ALL_PLAYLIST_ID?: string;
  ALL_PLAYLIST_TITLE?: string;
  ALL_PLAYLIST_PRIVACY?: string;
  MONTHLY_PLAYLIST_TITLE_TEMPLATE?: string;
  MONTHLY_PLAYLIST_PRIVACY?: string;
  TIMEZONE?: string;
  REPLY_MODE?: string;
  SKIP_AUTH?: string;
  YOUTUBE_CLIENT_ID?: string;
  YOUTUBE_CLIENT_SECRET?: string;
  YOUTUBE_REFRESH_TOKEN?: string;
}

export interface ResolvedCuratorSettings {
  allPlaylistId: string | null;
  allPlaylistTitle: string;
  allPlaylistPrivacy: PlaylistPrivacyStatus;
  monthlyTitleTemplate: string;
  monthlyPrivacy: PlaylistPrivacyStatus;
  timeZone: string;
  replyMode: ReplyMode;
}

const VALID_PRIVACY = new Set<PlaylistPrivacyStatus>(["public", "unlisted", "private"]);
const VALID_REPLY_MODES = new Set<ReplyMode>(["reply", "thread", "channel"]);

function parsePrivacyStatus(
  raw: string | undefined,
  fallback: PlaylistPrivacyStatus
): PlaylistPrivacyStatus {
  const normalized = raw?.trim();
  if (normalized && VALID_PRIVACY.has(normalized as PlaylistPrivacyStatus)) {
    return normalized as PlaylistPrivacyStatus;
  }
  return fallback;
}

export function resolveCuratorSettings(env: WorkerEnv): ResolvedCuratorSettings {
  const monthlyPrivacy = parsePrivacyStatus(env.MONTHLY_PLAYLIST_PRIVACY, "public");
  const allPlaylistPrivacy = parsePrivacyStatus(env.ALL_PLAYLIST_PRIVACY, monthlyPrivacy);

  const rawReplyMode = env.REPLY_MODE?.trim() || "reply";
  const replyMode: ReplyMode = VALID_REPLY_MODES.has(rawReplyMode as ReplyMode)
    ? (rawReplyMode as ReplyMode)
    : "reply";

  const allPlaylistId = env.ALL_PLAYLIST_ID?.trim() || null;

  return {
    allPlaylistId,
    allPlaylistTitle: env.ALL_PLAYLIST_TITLE?.trim() || DEFAULT_ALL_PLAYLIST_TITLE,
    allPlaylistPrivacy,
    monthlyTitleTemplate:
      env.MONTHLY_PLAYLIST_TITLE_TEMPLATE?.trim() || DEFAULT_MONTHLY_TITLE_TEMPLATE,
    monthlyPrivacy,
    timeZone: env.TIMEZONE?.trim() || DEFAULT_TIMEZONE,
    replyMode,
  };
}
