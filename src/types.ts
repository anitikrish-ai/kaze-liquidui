export type ViewId = "home" | "discover" | "schedule" | "watchlist";
export type AudioMode = "sub" | "dub" | "hindi";
export type ProviderMode = "anime" | "animepahe";
export type GlassAppearance = "dark" | "light" | "auto";
export type WatchStatus = "plan" | "watching" | "completed";
export type FormatFilter = "all" | "TV" | "Movie" | "OVA";
export type ScheduleDay =
  | "monday"
  | "tuesday"
  | "wednesday"
  | "thursday"
  | "friday"
  | "saturday"
  | "sunday";

export interface AnimeItem {
  mal_id: number;
  anilist_id?: number;
  title: string;
  title_english?: string | null;
  score?: number | null;
  rank?: number | null;
  episodes?: number | null;
  type?: string | null;
  status?: string | null;
  year?: number | null;
  synopsis?: string | null;
  url?: string;
  aired?: { prop?: { from?: { year?: number | null } } };
  genres?: { mal_id?: number; name: string }[];
  studios?: { name: string }[];
  images?: {
    jpg?: {
      image_url?: string;
      large_image_url?: string;
    };
  };
}

export interface EpisodeInfo {
  mal_id: number;
  title?: string;
}

export interface CharacterInfo {
  role?: string;
  character?: {
    name?: string;
    images?: { jpg?: { image_url?: string } };
  };
}

export interface GenreOption {
  mal_id: number;
  name: string;
}

export interface WatchlistEntry {
  mal_id: number;
  title: string;
  image: string;
  score: number | null;
  type: string;
  episodes: number | null;
  year: number | string;
  synopsis: string;
  url: string;
  watchStatus?: WatchStatus;
  addedAt: number;
}

export interface HistoryEntry {
  mal_id: number;
  anilist_id: number;
  title: string;
  image: string;
  episode: number;
  audio: AudioMode;
  provider: ProviderMode;
  totalEps: number;
  updatedAt: number;
}

export interface AppSettings {
  appearance: GlassAppearance;
  accent: string;
  tintAmount: number;
  specular: boolean;
  hideEpTitles: boolean;
  defaultAudio: AudioMode;
  defaultProvider: ProviderMode;
  defaultServer: string;
}
