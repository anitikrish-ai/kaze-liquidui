import type {
  AnimeItem,
  AudioMode,
  CharacterInfo,
  EpisodeInfo,
  GenreOption,
  ProviderMode,
  ScheduleDay,
} from "./types";

export const JIKAN_BASE = "https://api.jikan.moe/v4";
export const ANILIST_GQL = "https://graphql.anilist.co";
export const ANIZIP_BASE = "https://api.ani.zip";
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

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 7000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Throttled Jikan REST API v4 fetch queue with 429 retry, timeout, and cache.
 */
export function jikanFetch<T = { data: unknown; pagination?: { has_next_page?: boolean } }>(
  path: string,
  retries = 1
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
        const res = await fetchWithTimeout(url, {}, 7000);
        if (res.status === 429 && attempt < retries) {
          await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
          continue;
        }
        if (!res.ok) throw new Error(`Jikan HTTP ${res.status}`);
        const json = (await res.json()) as T;
        apiCache.set(url, json);
        return json;
      } catch (err) {
        if (attempt === retries) throw err;
        await new Promise((r) => setTimeout(r, 700));
      }
    }
    throw new Error("Jikan request failed");
  };

  const next = requestChain.then(run, run);
  requestChain = next.catch(() => undefined);
  return next;
}

interface AniListMedia {
  id: number;
  idMal?: number | null;
  title?: { english?: string | null; romaji?: string | null };
  averageScore?: number | null;
  episodes?: number | null;
  format?: string | null;
  status?: string | null;
  seasonYear?: number | null;
  description?: string | null;
  genres?: string[];
  studios?: { nodes?: { name: string }[] };
  coverImage?: { extraLarge?: string; large?: string };
  siteUrl?: string;
}

function normalizeAniListMedia(m: AniListMedia): AnimeItem {
  const cleanDesc = (m.description || "").replace(/<[^>]+>/g, "").trim();
  return {
    mal_id: m.idMal || m.id,
    anilist_id: m.id,
    title: m.title?.romaji || m.title?.english || "Untitled Anime",
    title_english: m.title?.english || m.title?.romaji || "Untitled Anime",
    score: m.averageScore ? m.averageScore / 10 : null,
    episodes: m.episodes ?? null,
    type: m.format || "TV",
    status: m.status || null,
    year: m.seasonYear ?? null,
    synopsis: cleanDesc || null,
    url: m.siteUrl || (m.idMal ? `https://myanimelist.net/anime/${m.idMal}` : undefined),
    genres: (m.genres || []).map((name) => ({ name })),
    studios: (m.studios?.nodes || []).map((s) => ({ name: s.name })),
    images: {
      jpg: {
        large_image_url: m.coverImage?.extraLarge || m.coverImage?.large || "",
        image_url: m.coverImage?.large || m.coverImage?.extraLarge || "",
      },
    },
  };
}

async function anilistQuery<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const cacheKey = `al:${query}:${JSON.stringify(variables)}`;
  if (apiCache.has(cacheKey)) return apiCache.get(cacheKey) as T;

  const res = await fetchWithTimeout(
    ANILIST_GQL,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query, variables }),
    },
    8000
  );
  if (!res.ok) throw new Error(`AniList HTTP ${res.status}`);
  const json = (await res.json()) as { data: T };
  apiCache.set(cacheKey, json.data);
  return json.data;
}

const ANILIST_MEDIA_FIELDS = `
  id idMal format status seasonYear episodes averageScore siteUrl description(asHtml: false)
  title { english romaji }
  coverImage { extraLarge large }
  genres
  studios(isMain: true) { nodes { name } }
`;

/**
 * Loads Home feeds from Jikan v4 first, failing over seamlessly to AniList GraphQL
 * whenever Jikan returns 504/429 or times out.
 */
export async function fetchHomeFeeds(): Promise<{
  trending: AnimeItem[];
  season: AnimeItem[];
  popular: AnimeItem[];
  source: "jikan" | "anilist";
}> {
  try {
    const [a, s, p] = await Promise.all([
      jikanFetch<{ data: AnimeItem[] }>("/top/anime?filter=airing&limit=12&sfw=true"),
      jikanFetch<{ data: AnimeItem[] }>("/seasons/now?limit=12&sfw=true"),
      jikanFetch<{ data: AnimeItem[] }>("/top/anime?filter=bypopularity&limit=12&sfw=true"),
    ]);
    if (a.data?.length) {
      return {
        trending: a.data,
        season: s.data ?? [],
        popular: p.data ?? [],
        source: "jikan",
      };
    }
    throw new Error("Empty Jikan response");
  } catch {
    const data = await anilistQuery<{
      trending: { media: AniListMedia[] };
      season: { media: AniListMedia[] };
      popular: { media: AniListMedia[] };
    }>(`
      query {
        trending: Page(page: 1, perPage: 12) {
          media(type: ANIME, sort: TRENDING_DESC, isAdult: false) { ${ANILIST_MEDIA_FIELDS} }
        }
        season: Page(page: 1, perPage: 12) {
          media(type: ANIME, status: RELEASING, sort: POPULARITY_DESC, isAdult: false) { ${ANILIST_MEDIA_FIELDS} }
        }
        popular: Page(page: 1, perPage: 12) {
          media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) { ${ANILIST_MEDIA_FIELDS} }
        }
      }
    `);
    return {
      trending: (data.trending?.media ?? []).map(normalizeAniListMedia),
      season: (data.season?.media ?? []).map(normalizeAniListMedia),
      popular: (data.popular?.media ?? []).map(normalizeAniListMedia),
      source: "anilist",
    };
  }
}

export async function fetchDiscoverAnime(opts: {
  q: string;
  genre: string;
  genreName?: string;
  sort: string;
  status: string;
  page: number;
}): Promise<{ data: AnimeItem[]; hasNextPage: boolean; source: "jikan" | "anilist" }> {
  try {
    const params = new URLSearchParams({
      sfw: "true",
      limit: "18",
      page: String(opts.page),
      order_by: opts.sort,
      sort: opts.sort === "popularity" ? "asc" : "desc",
    });
    if (opts.q.trim().length >= 2) params.set("q", opts.q.trim());
    if (opts.genre) params.set("genres", opts.genre);
    if (opts.status) params.set("status", opts.status);

    const res = await jikanFetch<{ data: AnimeItem[]; pagination?: { has_next_page?: boolean } }>(
      `/anime?${params.toString()}`
    );
    return {
      data: res.data ?? [],
      hasNextPage: Boolean(res.pagination?.has_next_page),
      source: "jikan",
    };
  } catch {
    const sortMap: Record<string, string> = {
      popularity: "POPULARITY_DESC",
      score: "SCORE_DESC",
      favorites: "FAVOURITES_DESC",
      start_date: "START_DATE_DESC",
    };
    const statusMap: Record<string, string> = {
      airing: "RELEASING",
      complete: "FINISHED",
      upcoming: "NOT_YET_RELEASED",
    };
    const vars: Record<string, unknown> = {
      page: opts.page,
      sort: [sortMap[opts.sort] || "POPULARITY_DESC"],
    };
    if (opts.q.trim().length >= 2) vars.search = opts.q.trim();
    if (opts.genreName) vars.genre = opts.genreName;
    if (opts.status && statusMap[opts.status]) vars.status = statusMap[opts.status];

    const data = await anilistQuery<{
      Page: { pageInfo: { hasNextPage: boolean }; media: AniListMedia[] };
    }>(
      `query ($page: Int, $search: String, $genre: String, $sort: [MediaSort], $status: MediaStatus) {
        Page(page: $page, perPage: 18) {
          pageInfo { hasNextPage }
          media(type: ANIME, search: $search, genre: $genre, sort: $sort, status: $status, isAdult: false) {
            ${ANILIST_MEDIA_FIELDS}
          }
        }
      }`,
      vars
    );
    return {
      data: (data.Page?.media ?? []).map(normalizeAniListMedia),
      hasNextPage: Boolean(data.Page?.pageInfo?.hasNextPage),
      source: "anilist",
    };
  }
}

export async function fetchScheduleAnime(day: ScheduleDay): Promise<AnimeItem[]> {
  try {
    const res = await jikanFetch<{ data: AnimeItem[] }>(`/schedules?filter=${day}&sfw=true`);
    if (res.data?.length) return res.data.slice(0, 18);
    throw new Error("Empty schedule");
  } catch {
    const data = await anilistQuery<{
      Page: { media: AniListMedia[] };
    }>(`
      query {
        Page(page: 1, perPage: 18) {
          media(type: ANIME, status: RELEASING, sort: POPULARITY_DESC, isAdult: false) {
            ${ANILIST_MEDIA_FIELDS}
          }
        }
      }
    `);
    return (data.Page?.media ?? []).map(normalizeAniListMedia);
  }
}

export async function fetchGenresList(): Promise<GenreOption[]> {
  try {
    const res = await jikanFetch<{ data: GenreOption[] }>("/genres/anime");
    if (res.data?.length) return res.data;
    throw new Error("Empty genres");
  } catch {
    return [
      { mal_id: 1, name: "Action" },
      { mal_id: 2, name: "Adventure" },
      { mal_id: 4, name: "Comedy" },
      { mal_id: 8, name: "Drama" },
      { mal_id: 10, name: "Fantasy" },
      { mal_id: 14, name: "Horror" },
      { mal_id: 7, name: "Mystery" },
      { mal_id: 22, name: "Romance" },
      { mal_id: 24, name: "Sci-Fi" },
      { mal_id: 36, name: "Slice of Life" },
      { mal_id: 30, name: "Sports" },
      { mal_id: 37, name: "Supernatural" },
      { mal_id: 41, name: "Suspense" },
    ];
  }
}

export async function fetchAnimeDetails(malId: number): Promise<{
  full: AnimeItem | null;
  episodes: EpisodeInfo[];
  characters: CharacterInfo[];
}> {
  const [full, episodes, characters] = await Promise.all([
    jikanFetch<{ data: AnimeItem }>(`/anime/${malId}/full`).then((r) => r.data).catch(() => null),
    jikanFetch<{ data: EpisodeInfo[] }>(`/anime/${malId}/episodes?page=1`)
      .then((r) => r.data ?? [])
      .catch(() => []),
    jikanFetch<{ data: CharacterInfo[] }>(`/anime/${malId}/characters`)
      .then((r) => (r.data ?? []).slice(0, 12))
      .catch(() => []),
  ]);
  return { full, episodes, characters };
}

/**
 * Bridges Jikan MyAnimeList ID -> AniList ID required by VidNest anime embeds.
 * Uses AniList GraphQL first, then api.ani.zip/mappings as a secondary fallback.
 */
export async function resolveAnilistId(malId: number): Promise<number | null> {
  try {
    const data = await anilistQuery<{ Media?: { id?: number } }>(
      "query ($idMal: Int) { Media(idMal: $idMal, type: ANIME) { id } }",
      { idMal: malId }
    );
    if (data?.Media?.id) return data.Media.id;
  } catch {
    // try ani.zip fallback below
  }

  try {
    const res = await fetchWithTimeout(`${ANIZIP_BASE}/mappings?mal_id=${malId}`, {}, 6000);
    if (res.ok) {
      const json = (await res.json()) as { mappings?: { anilist_id?: number } };
      if (json?.mappings?.anilist_id) return Number(json.mappings.anilist_id);
    }
  } catch {
    // unresolved
  }
  return null;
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
