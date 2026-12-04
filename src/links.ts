export function seriesHref(seriesSlug: string): string {
  return `#/s/${encodeURIComponent(seriesSlug)}`;
}

export function chapterHref(seriesSlug: string, chapterSlug: string): string {
  return `${seriesHref(seriesSlug)}/${encodeURIComponent(chapterSlug)}`;
}
