const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
const URL_CANDIDATE_REGEX = /https?:\/\/[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]+/gi;

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
]);

const SHORT_HOSTS = new Set(["youtu.be", "www.youtu.be"]);

function isValidVideoId(value: string | null | undefined): value is string {
  return typeof value === "string" && VIDEO_ID_REGEX.test(value);
}

function stripTrailingPunctuation(rawUrl: string): string {
  return rawUrl.replace(/[.,!?;:)\]]+$/, "");
}

export function extractYouTubeVideoId(rawUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(stripTrailingPunctuation(rawUrl));
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase();

  if (SHORT_HOSTS.has(host)) {
    const firstSegment = url.pathname.split("/").filter(Boolean)[0];
    return isValidVideoId(firstSegment) ? firstSegment : null;
  }

  if (YOUTUBE_HOSTS.has(host)) {
    const segments = url.pathname.split("/").filter(Boolean);
    const first = segments[0];

    if (first === "watch" || segments.length === 0) {
      const v = url.searchParams.get("v");
      return isValidVideoId(v) ? v : null;
    }

    if (first === "shorts" || first === "live" || first === "embed" || first === "v") {
      const candidate = segments[1];
      return isValidVideoId(candidate) ? candidate : null;
    }
  }

  return null;
}

export function extractYouTubeVideoIds(texts: readonly (string | null | undefined)[]): string[] {
  const seen = new Set<string>();
  const ids: string[] = [];

  for (const text of texts) {
    if (!text) {
      continue;
    }
    const matches = text.match(URL_CANDIDATE_REGEX);
    if (!matches) {
      continue;
    }
    for (const candidate of matches) {
      const videoId = extractYouTubeVideoId(candidate);
      if (videoId && !seen.has(videoId)) {
        seen.add(videoId);
        ids.push(videoId);
      }
    }
  }

  return ids;
}
