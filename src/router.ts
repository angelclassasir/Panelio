export type Route =
  | { name: "home" }
  | { name: "series"; slug: string }
  | { name: "reader"; series: string; chapter: string }
  | { name: "notFound"; path: string };

/** Parses a location hash (#/s/<slug>/<chapter>) into a route. */
export function parseRoute(hash: string): Route {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;

  let segments: string[];
  try {
    segments = raw
      .split("/")
      .filter((segment) => segment.length > 0)
      .map((segment) => decodeURIComponent(segment));
  } catch {
    return { name: "notFound", path: raw };
  }

  if (segments.length === 0) return { name: "home" };

  const [root, seriesSlug, chapterSlug] = segments;
  if (root === "s" && seriesSlug !== undefined) {
    if (segments.length === 2) return { name: "series", slug: seriesSlug };
    if (segments.length === 3 && chapterSlug !== undefined) {
      return { name: "reader", series: seriesSlug, chapter: chapterSlug };
    }
  }

  return { name: "notFound", path: segments.join("/") };
}

/** Calls `render` on every hash change and once on startup. */
export function startRouter(render: () => void): void {
  window.addEventListener("hashchange", render);
  render();
}
