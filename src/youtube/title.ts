export const DEFAULT_ALL_PLAYLIST_TITLE = "本日のおすすめ曲まとめ";
export const DEFAULT_MONTHLY_TITLE_TEMPLATE = "本日のおすすめ曲まとめ {YYYY}.{MM}";
export const DEFAULT_TIMEZONE = "Asia/Tokyo";

export interface YearMonthParts {
  year: string;
  month: string;
}

export function getYearMonthInTimezone(
  date: Date = new Date(),
  timeZone: string = DEFAULT_TIMEZONE
): YearMonthParts {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
  });
  const parts = formatter.formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;

  if (!year || !month) {
    throw new Error(`Failed to format year/month for timezone "${timeZone}"`);
  }

  return { year, month };
}

export function formatMonthlyPlaylistTitle(
  date: Date = new Date(),
  template: string = DEFAULT_MONTHLY_TITLE_TEMPLATE,
  timeZone: string = DEFAULT_TIMEZONE
): { title: string; year: string; month: string } {
  const { year, month } = getYearMonthInTimezone(date, timeZone);
  const title = template.replaceAll("{YYYY}", year).replaceAll("{MM}", month);
  return { title, year, month };
}

export function buildYouTubeMusicPlaylistUrl(playlistId: string): string {
  return `https://music.youtube.com/playlist?list=${playlistId}`;
}
