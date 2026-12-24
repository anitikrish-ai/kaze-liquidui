import type { AnimeItem, AudioMode, ProviderMode } from "./types";

export const JIKAN_BASE = "https://api.jikan.moe/v4";
export const ANILIST_GQL = "https://graphql.anilist.co";
export const VIDNEST_BASE = "https://vidnest.fun";

export const VIDNEST_SERVERS = [
  "auto",
  "lamda",
  "primesrc",
  "sigma",
  "alfa",
  "beta",
  "gama",
  "hexa",
  "delta",
  "catflix",
] as const;

const apiCache = new Map<string, unknown>();
let lastRequestAt = 0;
let requestChain: Promise<unknown> = Promise.resolve();

/**
 * Throttled Jikan REST API v4 fetch queue (3 req/s limit) with 429 retry and cache.
 */
export function jikanFetch<T = { data: unknown; pagination?: { has_next_page?: boolean } }>(
  path: string,
  retries = 2
): Promise<T> {
  const url = `${JIKAN_BASE}${path}`;
  if (apiCache.has(url)) {
    return Promise.resolve(apiCache.get(url) as T);
  }

  const run = async (): Promise<T> => {
    const wait = Math.max(0, 420 - (Date.now() - lastRequestAt));
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastRequestAt = Date.now();

    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const res = await fetch(url);
        if (res.status === 429 && attempt < retries) {
          await new Promise((r) => setTimeout(r, 1100 * (attempt + 1)));
          continue;
        }
        if (!res.ok) throw new Error(`Jikan HTTP ${res.status}`);
        const json = (await res.json()) as T;
        apiCache.set(url, json);
        return json;
      } catch (err) {
        if (attempt === retries) throw err;
        await new Promise((r) => setTimeout(r, 650));
      }
    }
    throw new Error("Jikan request failed");
  };

  const next = requestChain.then(run, run);
  requestChain = next.catch(() => undefined);
  return next;
}

/**
 * Bridges Jikan MyAnimeList ID -> AniList ID required by VidNest anime embeds.
 */
export async function resolveAnilistId(malId: number): Promise<number | null> {
  try {
    const res = await fetch(ANILIST_GQL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        query: "query ($idMal: Int) { Media(idMal: $idMal, type: ANIME) { id } }",
        variables: { idMal: malId },
      }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: { Media?: { id?: number } } };
    return json?.data?.Media?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * Builds the documented VidNest anime embed URL:
 *   https://vidnest.fun/anime/[ANILIST_ID]/[EPISODE]/[SUB_OR_DUB]?server=...
 *   https://vidnest.fun/animepahe/[ANILIST_ID]/[EPISODE]/[SUB_OR_DUB]
 */
export function buildVidNestUrl(params: {
  anilistId: number | null;
  episode: number;
  audio: AudioMode;
  provider: ProviderMode;
  server: string;
}): string {
  if (!params.anilistId) return "";
  const audio = params.provider === "animepahe" && params.audio === "hindi" ? "sub" : params.audio;
  let url = `${VIDNEST_BASE}/${params.provider}/${params.anilistId}/${params.episode}/${audio}`;
  if (params.provider === "anime" && params.server && params.server !== "auto") {
    url += `?server=${encodeURIComponent(params.server)}`;
  }
  return url;
}

export function getAnimeTitle(a: AnimeItem | null | undefined): string {
  return a?.title_english || a?.title || "Untitled Anime";
}

export function getAnimeImage(a: AnimeItem | null | undefined): string {
  return a?.images?.jpg?.large_image_url || a?.images?.jpg?.image_url || "";
}

export function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeStorage(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota / privacy errors
  }
}
