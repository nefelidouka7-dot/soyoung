/**
 * TikTok videos on product pages. The admin pastes share links; we store the
 * canonical form (https://www.tiktok.com/@user/video/<id>) and embed the
 * official TikTok player by id.
 */

export const MAX_TIKTOK_VIDEOS = 6;

const CANONICAL =
  /^https?:\/\/(?:www\.|m\.)?tiktok\.com\/@([\w.-]+)\/video\/(\d{8,25})/i;
const SHORT_HOSTS = new Set(["vm.tiktok.com", "vt.tiktok.com"]);

/** "https://www.tiktok.com/@soyoung.gr/video/123…?is_from_webapp=1" → canonical, or null. */
export function canonicalTiktokUrl(input: string): string | null {
  const m = input.trim().match(CANONICAL);
  return m ? `https://www.tiktok.com/@${m[1]}/video/${m[2]}` : null;
}

export function tiktokVideoId(url: string): string | null {
  return url.match(CANONICAL)?.[2] ?? null;
}

export function tiktokAuthor(url: string): string | null {
  return url.match(CANONICAL)?.[1] ?? null;
}

/** Short share links (vm.tiktok.com/…, tiktok.com/t/…) that redirect to a video. */
export function isTiktokShortLink(input: string): boolean {
  try {
    const u = new URL(input.trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    const host = u.hostname.toLowerCase();
    if (SHORT_HOSTS.has(host)) return true;
    return (
      (host === "tiktok.com" || host === "www.tiktok.com") &&
      u.pathname.startsWith("/t/")
    );
  } catch {
    return false;
  }
}

function isTiktokHost(hostname: string) {
  const h = hostname.toLowerCase();
  return h === "tiktok.com" || h.endsWith(".tiktok.com");
}

/**
 * Turns any TikTok video link into its canonical URL. Short links are
 * followed hop by hop, and only ever to TikTok's own hosts.
 */
export async function resolveTiktokUrl(input: string): Promise<string | null> {
  const direct = canonicalTiktokUrl(input);
  if (direct) return direct;
  if (!isTiktokShortLink(input)) return null;

  let current = input.trim();
  for (let hop = 0; hop < 4; hop++) {
    let res: Response;
    try {
      res = await fetch(current, {
        method: "GET",
        redirect: "manual",
        signal: AbortSignal.timeout(5000),
        headers: { "user-agent": "Mozilla/5.0 (compatible; SoYoungShop/1.0)" },
        cache: "no-store",
      });
    } catch {
      return null;
    }
    const location = res.headers.get("location");
    if (!location) return null;
    let next: URL;
    try {
      next = new URL(location, current);
    } catch {
      return null;
    }
    if (!isTiktokHost(next.hostname)) return null;
    const canonical = canonicalTiktokUrl(next.toString());
    if (canonical) return canonical;
    current = next.toString();
  }
  return null;
}

/**
 * Official TikTok embed player for one video: autoplay, muted, looping and
 * without TikTok's controls (the page draws its own sound button).
 */
export function tiktokPlayerSrc(id: string) {
  const params = new URLSearchParams({
    autoplay: "1",
    muted: "1",
    loop: "1",
    controls: "0",
    native_context_menu: "0",
    closed_caption: "0",
    music_info: "0",
    description: "0",
    rel: "0",
  });
  return `https://www.tiktok.com/player/v1/${id}?${params}`;
}

export type TiktokPreview = {
  url: string;
  id: string;
  author: string | null;
  title: string | null;
  thumbnailUrl: string | null;
};

/** Thumbnail and caption via TikTok's public oEmbed; cached, never throws. */
export async function getTiktokPreview(url: string): Promise<TiktokPreview | null> {
  const id = tiktokVideoId(url);
  if (!id) return null;
  const base: TiktokPreview = {
    url,
    id,
    author: tiktokAuthor(url),
    title: null,
    thumbnailUrl: null,
  };
  try {
    const res = await fetch(
      `https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`,
      { next: { revalidate: 60 * 60 * 6 }, signal: AbortSignal.timeout(4000) }
    );
    if (!res.ok) return base;
    const data = (await res.json()) as {
      title?: unknown;
      author_unique_id?: unknown;
      thumbnail_url?: unknown;
    };
    const thumb =
      typeof data.thumbnail_url === "string" &&
      data.thumbnail_url.startsWith("https://")
        ? data.thumbnail_url
        : null;
    return {
      ...base,
      title: typeof data.title === "string" ? data.title.slice(0, 200) : null,
      author:
        typeof data.author_unique_id === "string"
          ? data.author_unique_id
          : base.author,
      thumbnailUrl: thumb,
    };
  } catch {
    return base;
  }
}
