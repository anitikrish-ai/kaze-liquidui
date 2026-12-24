import { useCallback, useEffect, useState, type CSSProperties } from "react";
import {
  GlassButton,
  GlassDialog,
  GlassDialogAction,
  GlassDialogActions,
  GlassDialogClose,
  GlassDialogDescription,
  GlassDialogPopup,
  GlassDialogTitle,
  GlassNotice,
  GlassPageControl,
  GlassScene,
  GlassSearchField,
  GlassSegmented,
  GlassSegmentedItem,
  GlassSelect,
  GlassSelectGroup,
  GlassSelectLabel,
  GlassSelectOption,
  GlassSelectPopup,
  GlassSelectTrigger,
  GlassSurface,
  GlassTab,
  GlassTabBar,
  GlassToggleButton,
} from "liquidui/react";
import {
  fetchDiscoverAnime,
  fetchGenresList,
  fetchHomeFeeds,
  fetchScheduleAnime,
  getAnimeImage,
  getAnimeTitle,
  readStorage,
  writeStorage,
} from "./api";
import { BookmarkIcon, DiscoverIcon, HomeIcon, PlayIcon, ScheduleIcon } from "./components/Icons";
import { PlayerSheet } from "./components/PlayerSheet";
import { SettingsPopover } from "./components/SettingsPopover";
import type {
  AnimeItem,
  AppSettings,
  AudioMode,
  FormatFilter,
  GenreOption,
  HistoryEntry,
  ProviderMode,
  ScheduleDay,
  ViewId,
  WatchStatus,
  WatchlistEntry,
} from "./types";

const DAYS: ScheduleDay[] = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

// Grounded strictly on IDs verified from https://vidnest.fun/ docs
const FALLBACK_ANIME: AnimeItem[] = [
  {
    mal_id: 52991,
    anilist_id: 154587,
    title: "Frieren: Beyond Journey's End",
    title_english: "Frieren: Beyond Journey's End",
    score: 9.3,
    episodes: 28,
    type: "TV",
    year: 2023,
    genres: [{ name: "Adventure" }, { name: "Drama" }, { name: "Fantasy" }],
    synopsis:
      "After a ten-year quest to defeat the Demon King, elven mage Frieren begins a new journey to understand humanity.",
  },
  {
    mal_id: 16498,
    anilist_id: 16498,
    title: "Shingeki no Kyojin",
    title_english: "Attack on Titan",
    score: 8.55,
    episodes: 25,
    type: "TV",
    year: 2013,
    genres: [{ name: "Action" }, { name: "Drama" }, { name: "Suspense" }],
    synopsis:
      "Humanity lives behind giant concentric walls protecting them from Titans until a colossal breach changes everything.",
  },
];

function SkeletonRow({ count = 12 }: { count?: number }) {
  return (
    <div className="anime-grid">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton" />
      ))}
    </div>
  );
}

export function App() {
  const [settings, setSettings] = useState<AppSettings>(() =>
    readStorage<AppSettings>("kaze_settings_v1", {
      appearance: "dark",
      accent: "#ff5a36",
      tintAmount: 0.5,
      specular: true,
      hideEpTitles: false,
      defaultAudio: "sub",
      defaultProvider: "anime",
      defaultServer: "auto",
    })
  );

  const [view, setView] = useState<ViewId>("home");
  const [apiSource, setApiSource] = useState<"jikan" | "anilist" | "fallback">("jikan");
  const [heroIndex, setHeroIndex] = useState(0);
  const [formatFilter, setFormatFilter] = useState<FormatFilter>("all");
  const [watchlistFilter, setWatchlistFilter] = useState<"all" | WatchStatus>("all");

  const [trending, setTrending] = useState<AnimeItem[]>([]);
  const [season, setSeason] = useState<AnimeItem[]>([]);
  const [popular, setPopular] = useState<AnimeItem[]>([]);
  const [loadingHome, setLoadingHome] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const [genre, setGenre] = useState("");
  const [sort, setSort] = useState("popularity");
  const [status, setStatus] = useState("");
  const [genres, setGenres] = useState<GenreOption[]>([]);
  const [discoverItems, setDiscoverItems] = useState<AnimeItem[]>([]);
  const [discoverPage, setDiscoverPage] = useState(1);
  const [discoverHasNext, setDiscoverHasNext] = useState(false);
  const [loadingDiscover, setLoadingDiscover] = useState(false);

  const [scheduleDay, setScheduleDay] = useState<ScheduleDay>(
    DAYS[(new Date().getDay() + 6) % 7]
  );
  const [scheduleItems, setScheduleItems] = useState<AnimeItem[]>([]);
  const [loadingSchedule, setLoadingSchedule] = useState(false);

  const [anilistMap, setAnilistMap] = useState<Record<string, number>>(() =>
    readStorage("kaze_anilist_map_v1", { "52991": 154587, "16498": 16498 })
  );
  const [watchlist, setWatchlist] = useState<Record<string, WatchlistEntry>>(() =>
    readStorage("kaze_watchlist_v1", {})
  );
  const [history, setHistory] = useState<Record<string, HistoryEntry>>(() =>
    readStorage("kaze_history_v1", {})
  );
  const [watchedMap, setWatchedMap] = useState<Record<string, number[]>>(() =>
    readStorage("kaze_watched_eps_v1", {})
  );

  const [playerOpen, setPlayerOpen] = useState(false);
  const [selectedAnime, setSelectedAnime] = useState<AnimeItem | null>(null);
  const [startEp, setStartEp] = useState(1);
  const [startAudio, setStartAudio] = useState<AudioMode>(settings.defaultAudio);
  const [startProvider, setStartProvider] = useState<ProviderMode>(settings.defaultProvider);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const showNotice = useCallback((msg: string) => setNotice(msg), []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 2600);
    return () => clearTimeout(t);
  }, [notice]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      writeStorage("kaze_settings_v1", next);
      return next;
    });
  }, []);

  // Load Home feeds (Jikan v4 with automatic AniList GraphQL failover)
  useEffect(() => {
    let active = true;
    setLoadingHome(true);
    fetchHomeFeeds()
      .then((res) => {
        if (!active) return;
        setTrending(res.trending);
        setSeason(res.season);
        setPopular(res.popular);
        setApiSource(res.source);
        if (res.source === "anilist") {
          showNotice("Jikan timed out — switched to AniList live feed");
        }
      })
      .catch(() => {
        if (!active) return;
        setTrending(FALLBACK_ANIME);
        setApiSource("fallback");
        showNotice("Live APIs unreachable — showing starter titles");
      })
      .finally(() => {
        if (active) setLoadingHome(false);
      });
    return () => {
      active = false;
    };
  }, [showNotice]);

  useEffect(() => {
    if (view !== "discover" || genres.length > 0) return;
    fetchGenresList().then(setGenres);
  }, [view, genres.length]);

  const loadDiscover = useCallback(
    (page: number, append: boolean) => {
      setLoadingDiscover(true);
      const genreName = genres.find((g) => String(g.mal_id) === genre)?.name;
      fetchDiscoverAnime({ q: searchQuery, genre, genreName, sort, status, page })
        .then((res) => {
          setDiscoverPage(page);
          setDiscoverHasNext(res.hasNextPage);
          setApiSource(res.source);
          setDiscoverItems((prev) => (append ? [...prev, ...res.data] : res.data));
        })
        .catch(() => showNotice("Search unavailable right now — please retry"))
        .finally(() => setLoadingDiscover(false));
    },
    [genre, genres, searchQuery, showNotice, sort, status]
  );

  useEffect(() => {
    if (view !== "discover") return;
    const t = setTimeout(() => loadDiscover(1, false), 320);
    return () => clearTimeout(t);
  }, [view, searchQuery, genre, sort, status, loadDiscover]);

  useEffect(() => {
    if (view !== "schedule") return;
    let active = true;
    setLoadingSchedule(true);
    fetchScheduleAnime(scheduleDay)
      .then((list) => {
        if (active) setScheduleItems(list);
      })
      .catch(() => showNotice("Schedule unavailable right now"))
      .finally(() => {
        if (active) setLoadingSchedule(false);
      });
    return () => {
      active = false;
    };
  }, [view, scheduleDay, showNotice]);

  const openAnime = (
    anime: AnimeItem,
    ep = 1,
    audio: AudioMode = settings.defaultAudio,
    provider: ProviderMode = settings.defaultProvider
  ) => {
    setSelectedAnime(anime);
    setStartEp(ep);
    setStartAudio(audio);
    setStartProvider(provider);
    setPlayerOpen(true);
  };

  const openRandomAnime = () => {
    const pool = [...trending, ...season, ...popular];
    if (!pool.length) return;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    showNotice(`Picked "${getAnimeTitle(pick)}"`);
    openAnime(pick);
  };

  const toggleWatchlist = (a: AnimeItem) => {
    const key = String(a.mal_id);
    setWatchlist((prev) => {
      const next = { ...prev };
      if (next[key]) {
        delete next[key];
        showNotice(`Removed "${getAnimeTitle(a)}"`);
      } else {
        next[key] = {
          mal_id: a.mal_id,
          title: getAnimeTitle(a),
          image: getAnimeImage(a),
          score: a.score ?? null,
          type: a.type ?? "TV",
          episodes: a.episodes ?? null,
          year: a.year ?? a.aired?.prop?.from?.year ?? "",
          synopsis: a.synopsis ?? "",
          url: a.url ?? `https://myanimelist.net/anime/${a.mal_id}`,
          watchStatus: "plan",
          addedAt: Date.now(),
        };
        showNotice(`Saved "${getAnimeTitle(a)}"`);
      }
      writeStorage("kaze_watchlist_v1", next);
      return next;
    });
  };

  const changeWatchStatus = (malId: number, nextStatus: WatchStatus) => {
    const key = String(malId);
    setWatchlist((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev, [key]: { ...prev[key], watchStatus: nextStatus } };
      writeStorage("kaze_watchlist_v1", next);
      return next;
    });
    showNotice(`Status updated to ${nextStatus}`);
  };

  const toggleWatchedEpisode = (malId: number, ep: number) => {
    const key = String(malId);
    setWatchedMap((prev) => {
      const current = new Set(prev[key] ?? []);
      if (current.has(ep)) current.delete(ep);
      else current.add(ep);
      const next = { ...prev, [key]: Array.from(current).sort((a, b) => a - b) };
      writeStorage("kaze_watched_eps_v1", next);
      return next;
    });
  };

  const markAllWatched = (malId: number, total: number, mark: boolean) => {
    const key = String(malId);
    setWatchedMap((prev) => {
      const next = {
        ...prev,
        [key]: mark ? Array.from({ length: Math.min(total, 300) }, (_, i) => i + 1) : [],
      };
      writeStorage("kaze_watched_eps_v1", next);
      return next;
    });
    showNotice(mark ? "Marked all episodes watched" : "Cleared watched progress");
  };

  const saveAnilistId = (malId: number, anilistId: number) => {
    setAnilistMap((prev) => {
      const next = { ...prev, [String(malId)]: anilistId };
      writeStorage("kaze_anilist_map_v1", next);
      return next;
    });
  };

  const recordHistory = (payload: {
    anime: AnimeItem;
    anilistId: number;
    episode: number;
    audio: AudioMode;
    provider: ProviderMode;
    totalEps: number;
  }) => {
    const entry: HistoryEntry = {
      mal_id: payload.anime.mal_id,
      anilist_id: payload.anilistId,
      title: getAnimeTitle(payload.anime),
      image: getAnimeImage(payload.anime),
      episode: payload.episode,
      audio: payload.audio,
      provider: payload.provider,
      totalEps: payload.totalEps,
      updatedAt: Date.now(),
    };
    setHistory((prev) => {
      const next = { ...prev, [String(entry.mal_id)]: entry };
      writeStorage("kaze_history_v1", next);
      return next;
    });
  };

  const exportBackup = () => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      watchlist,
      history,
      watchedMap,
      anilistMap,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "kaze-backup.json";
    a.click();
    URL.revokeObjectURL(url);
    showNotice("Exported kaze-backup.json");
  };

  const importBackup = (file: File) => {
    file
      .text()
      .then((text) => {
        const data = JSON.parse(text) as {
          watchlist?: Record<string, WatchlistEntry>;
          history?: Record<string, HistoryEntry>;
          watchedMap?: Record<string, number[]>;
          anilistMap?: Record<string, number>;
        };
        if (data.watchlist) {
          setWatchlist(data.watchlist);
          writeStorage("kaze_watchlist_v1", data.watchlist);
        }
        if (data.history) {
          setHistory(data.history);
          writeStorage("kaze_history_v1", data.history);
        }
        if (data.watchedMap) {
          setWatchedMap(data.watchedMap);
          writeStorage("kaze_watched_eps_v1", data.watchedMap);
        }
        if (data.anilistMap) {
          setAnilistMap(data.anilistMap);
          writeStorage("kaze_anilist_map_v1", data.anilistMap);
        }
        showNotice("Backup restored");
      })
      .catch(() => showNotice("Invalid backup JSON file"));
  };

  const heroItems = trending.slice(0, 5);
  const currentHero = heroItems[heroIndex] ?? heroItems[0];
  const continueItems = Object.values(history).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 6);

  const filteredTrending =
    formatFilter === "all"
      ? trending
      : trending.filter((a) => (a.type ?? "").toLowerCase() === formatFilter.toLowerCase());

  const allSavedItems = Object.values(watchlist).sort((a, b) => b.addedAt - a.addedAt);
  const filteredSaved =
    watchlistFilter === "all"
      ? allSavedItems
      : allSavedItems.filter((i) => (i.watchStatus ?? "plan") === watchlistFilter);

  const renderCard = (a: AnimeItem) => {
    const img = getAnimeImage(a);
    const title = getAnimeTitle(a);
    const isSaved = Boolean(watchlist[String(a.mal_id)]);
    const watchedCount = (watchedMap[String(a.mal_id)] ?? []).length;
    return (
      <button
        key={a.mal_id}
        type="button"
        className="anime-card"
        onClick={() => openAnime(a)}
        aria-label={`Watch ${title}`}
      >
        <div className="anime-card-media">
          {img ? (
            <img src={img} alt={title} loading="lazy" />
          ) : (
            <div style={{ height: "100%", display: "grid", placeItems: "center", padding: 12 }}>
              {title}
            </div>
          )}
          <div className="card-badge-row">
            {a.score ? <span className="card-pill">★ {a.score.toFixed(1)}</span> : <span />}
            {isSaved && <span className="card-pill saved">Saved</span>}
          </div>
        </div>
        <div className="anime-card-body">
          <div className="anime-card-title">{title}</div>
          <div className="anime-card-meta">
            <span>
              {watchedCount > 0 ? `${watchedCount}/` : ""}
              {a.episodes ? `${a.episodes} ep` : a.type ?? "TV"}
            </span>
            <span>{a.year ?? a.aired?.prop?.from?.year ?? ""}</span>
          </div>
        </div>
      </button>
    );
  };

  return (
    <GlassScene
      appearance={settings.appearance}
      material="regular"
      tintAmount={settings.tintAmount}
      specular={settings.specular}
      style={
        {
          minHeight: "100dvh",
          fontFamily: "-apple-system, BlinkMacSystemFont, system-ui, sans-serif",
          "--lg-accent": settings.accent,
        } as CSSProperties
      }
    >
      {/* Background MUST stay inside GlassScene per ROR_LIQ.md Rule 1 */}
      <img className="scene-backdrop" src="/backdrop.png" alt="" />
      <div className="scene-scrim" data-theme={settings.appearance} />

      <div className="app-shell" data-theme={settings.appearance}>
        <div className="top-nav-row">
          <div className="top-brand-group">
            <GlassButton variant="prominent" onClick={() => setView("home")}>
              <PlayIcon />
              <span>Kaze</span>
            </GlassButton>
            <span className="source-pill">
              <span className={`source-dot ${apiSource === "jikan" ? "" : "fallback"}`} />
              {apiSource === "jikan"
                ? "Jikan v4"
                : apiSource === "anilist"
                  ? "AniList Live"
                  : "Starter Mode"}
            </span>
          </div>

          <div className="top-controls">
            <GlassSearchField
              expandable
              label="Search anime"
              placeholder="Search anime…"
              value={searchQuery}
              onValueChange={(v) => {
                setSearchQuery(v);
                if (v.trim().length > 0 && view !== "discover") setView("discover");
              }}
            />
            <GlassButton onClick={openRandomAnime} aria-label="Pick random anime">
              Surprise
            </GlassButton>
            <SettingsPopover
              settings={settings}
              onChange={updateSettings}
              onExportBackup={exportBackup}
              onImportBackup={importBackup}
            />
          </div>
        </div>

        {view === "home" && (
          <>
            {currentHero && (
              <GlassSurface radius={30} floating className="hero-card">
                <div>
                  <div className="hero-eyebrow">Spotlight #{heroIndex + 1}</div>
                  <h1 className="hero-title">{getAnimeTitle(currentHero)}</h1>
                  <div className="hero-meta">
                    {currentHero.score && (
                      <span className="hero-score">★ {currentHero.score.toFixed(2)}</span>
                    )}
                    <span>{currentHero.episodes ? `${currentHero.episodes} Episodes` : "Ongoing"}</span>
                    {currentHero.year && <span>· {currentHero.year}</span>}
                    {currentHero.studios?.[0]?.name && <span>· {currentHero.studios[0].name}</span>}
                  </div>
                  {currentHero.genres && currentHero.genres.length > 0 && (
                    <div className="hero-genres">
                      {currentHero.genres.slice(0, 4).map((g) => (
                        <span key={g.name} className="genre-chip">
                          {g.name}
                        </span>
                      ))}
                    </div>
                  )}
                  <p className="hero-synopsis">{currentHero.synopsis}</p>
                  <div className="hero-actions">
                    <GlassButton variant="prominent" onClick={() => openAnime(currentHero)}>
                      <PlayIcon />
                      <span>Watch Now</span>
                    </GlassButton>
                    <GlassToggleButton
                      aria-label="Save spotlight anime to watchlist"
                      pressed={Boolean(watchlist[String(currentHero.mal_id)])}
                      onPressedChange={() => toggleWatchlist(currentHero)}
                    >
                      {watchlist[String(currentHero.mal_id)] ? "Saved" : "Watchlist"}
                    </GlassToggleButton>
                  </div>
                  {heroItems.length > 1 && (
                    <div style={{ marginTop: 18 }}>
                      <GlassPageControl
                        count={heroItems.length}
                        value={heroIndex}
                        onValueChange={setHeroIndex}
                      />
                    </div>
                  )}
                </div>
                {getAnimeImage(currentHero) && (
                  <button
                    type="button"
                    className="hero-poster-btn"
                    onClick={() => openAnime(currentHero)}
                    aria-label={`Play ${getAnimeTitle(currentHero)}`}
                  >
                    <img
                      className="hero-poster"
                      src={getAnimeImage(currentHero)}
                      alt={getAnimeTitle(currentHero)}
                    />
                  </button>
                )}
              </GlassSurface>
            )}

            {continueItems.length > 0 && (
              <section className="section-block">
                <div className="section-head">
                  <h2 className="section-title">Continue Watching</h2>
                  <GlassButton
                    onClick={() => {
                      setHistory({});
                      writeStorage("kaze_history_v1", {});
                      showNotice("Watch history cleared");
                    }}
                  >
                    Clear History
                  </GlassButton>
                </div>
                <div className="continue-grid">
                  {continueItems.map((h) => (
                    <button
                      key={h.mal_id}
                      type="button"
                      className="continue-card"
                      onClick={() =>
                        openAnime(
                          {
                            mal_id: h.mal_id,
                            anilist_id: h.anilist_id,
                            title: h.title,
                            images: { jpg: { large_image_url: h.image, image_url: h.image } },
                            episodes: h.totalEps,
                          },
                          h.episode,
                          h.audio,
                          h.provider
                        )
                      }
                    >
                      {h.image && <img src={h.image} alt={h.title} />}
                      <div className="continue-info">
                        <div className="continue-title">{h.title}</div>
                        <div className="continue-sub">
                          Episode {h.episode} · {h.audio.toUpperCase()}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section className="section-block">
              <div className="section-head">
                <h2 className="section-title">Trending Airing</h2>
                <div className="player-group">
                  <GlassSegmented
                    kind="radio"
                    aria-label="Filter trending format"
                    value={formatFilter}
                    onValueChange={(v) => setFormatFilter(v as FormatFilter)}
                  >
                    <GlassSegmentedItem value="all">All</GlassSegmentedItem>
                    <GlassSegmentedItem value="TV">TV</GlassSegmentedItem>
                    <GlassSegmentedItem value="Movie">Movie</GlassSegmentedItem>
                    <GlassSegmentedItem value="OVA">OVA</GlassSegmentedItem>
                  </GlassSegmented>
                  <GlassButton onClick={() => setView("discover")}>Explore All</GlassButton>
                </div>
              </div>
              {loadingHome ? (
                <SkeletonRow count={12} />
              ) : (
                <div className="anime-grid">
                  {(filteredTrending.length > 0 ? filteredTrending : trending).map(renderCard)}
                </div>
              )}
            </section>

            {(loadingHome || season.length > 0) && (
              <section className="section-block">
                <div className="section-head">
                  <h2 className="section-title">Current Season</h2>
                  <span className="section-sub">Airing now</span>
                </div>
                {loadingHome ? (
                  <SkeletonRow count={6} />
                ) : (
                  <div className="anime-grid">{season.map(renderCard)}</div>
                )}
              </section>
            )}

            {(loadingHome || popular.length > 0) && (
              <section className="section-block">
                <div className="section-head">
                  <h2 className="section-title">Most Popular</h2>
                  <span className="section-sub">All-time favorites</span>
                </div>
                {loadingHome ? (
                  <SkeletonRow count={6} />
                ) : (
                  <div className="anime-grid">{popular.map(renderCard)}</div>
                )}
              </section>
            )}
          </>
        )}

        {view === "discover" && (
          <>
            <GlassSurface radius={22} className="filter-row">
              <GlassSelect value={genre} onValueChange={setGenre} placeholder="All Genres">
                <GlassSelectTrigger aria-label="Filter by genre" />
                <GlassSelectPopup>
                  <GlassSelectGroup>
                    <GlassSelectLabel>Genre</GlassSelectLabel>
                    <GlassSelectOption value="">All Genres</GlassSelectOption>
                    {genres.map((g) => (
                      <GlassSelectOption key={g.mal_id} value={String(g.mal_id)}>
                        {g.name}
                      </GlassSelectOption>
                    ))}
                  </GlassSelectGroup>
                </GlassSelectPopup>
              </GlassSelect>

              <GlassSelect value={sort} onValueChange={setSort} placeholder="Sort">
                <GlassSelectTrigger aria-label="Sort anime" />
                <GlassSelectPopup>
                  <GlassSelectGroup>
                    <GlassSelectLabel>Sort By</GlassSelectLabel>
                    <GlassSelectOption value="popularity">Most Popular</GlassSelectOption>
                    <GlassSelectOption value="score">Highest Rated</GlassSelectOption>
                    <GlassSelectOption value="favorites">Most Favorited</GlassSelectOption>
                    <GlassSelectOption value="start_date">Newest</GlassSelectOption>
                  </GlassSelectGroup>
                </GlassSelectPopup>
              </GlassSelect>

              <GlassSelect value={status} onValueChange={setStatus} placeholder="Any Status">
                <GlassSelectTrigger aria-label="Airing status" />
                <GlassSelectPopup>
                  <GlassSelectGroup>
                    <GlassSelectLabel>Status</GlassSelectLabel>
                    <GlassSelectOption value="">Any Status</GlassSelectOption>
                    <GlassSelectOption value="airing">Airing</GlassSelectOption>
                    <GlassSelectOption value="complete">Completed</GlassSelectOption>
                    <GlassSelectOption value="upcoming">Upcoming</GlassSelectOption>
                  </GlassSelectGroup>
                </GlassSelectPopup>
              </GlassSelect>

              <GlassButton
                onClick={() => {
                  setSearchQuery("");
                  setGenre("");
                  setSort("popularity");
                  setStatus("");
                }}
              >
                Reset
              </GlassButton>
            </GlassSurface>

            {loadingDiscover && discoverItems.length === 0 ? (
              <SkeletonRow count={12} />
            ) : (
              <div className="anime-grid">{discoverItems.map(renderCard)}</div>
            )}

            {discoverHasNext && (
              <div style={{ display: "flex", justifyContent: "center", marginTop: 22 }}>
                <GlassButton
                  variant="prominent"
                  disabled={loadingDiscover}
                  onClick={() => loadDiscover(discoverPage + 1, true)}
                >
                  {loadingDiscover ? "Loading…" : "Load More"}
                </GlassButton>
              </div>
            )}
          </>
        )}

        {view === "schedule" && (
          <section className="section-block">
            <div className="section-head">
              <h2 className="section-title">Weekly Airing Schedule</h2>
              <GlassSegmented
                kind="tabs"
                aria-label="Schedule weekday"
                value={scheduleDay}
                onValueChange={(v) => setScheduleDay(v as ScheduleDay)}
              >
                {DAYS.map((d) => (
                  <GlassSegmentedItem key={d} value={d}>
                    {d.slice(0, 3).toUpperCase()}
                  </GlassSegmentedItem>
                ))}
              </GlassSegmented>
            </div>
            {loadingSchedule ? (
              <SkeletonRow count={12} />
            ) : (
              <div className="anime-grid">{scheduleItems.map(renderCard)}</div>
            )}
          </section>
        )}

        {view === "watchlist" && (
          <section className="section-block">
            <div className="section-head">
              <h2 className="section-title">Saved Watchlist ({allSavedItems.length})</h2>
              <div className="player-group">
                <GlassSegmented
                  kind="radio"
                  aria-label="Filter watchlist status"
                  value={watchlistFilter}
                  onValueChange={(v) => setWatchlistFilter(v as "all" | WatchStatus)}
                >
                  <GlassSegmentedItem value="all">All</GlassSegmentedItem>
                  <GlassSegmentedItem value="plan">Plan</GlassSegmentedItem>
                  <GlassSegmentedItem value="watching">Watching</GlassSegmentedItem>
                  <GlassSegmentedItem value="completed">Done</GlassSegmentedItem>
                </GlassSegmented>
                {allSavedItems.length > 0 && (
                  <GlassButton onClick={() => setClearConfirmOpen(true)}>Clear All</GlassButton>
                )}
              </div>
            </div>
            {filteredSaved.length === 0 ? (
              <GlassSurface radius={24} style={{ padding: 36, textAlign: "center" }}>
                <p style={{ margin: "0 0 14px", opacity: 0.8 }}>
                  {allSavedItems.length === 0
                    ? "No anime saved yet. Save any show to find it here."
                    : "No anime in this status bucket yet."}
                </p>
                <GlassButton variant="prominent" onClick={() => setView("discover")}>
                  Browse Anime
                </GlassButton>
              </GlassSurface>
            ) : (
              <div className="anime-grid">
                {filteredSaved.map((i) =>
                  renderCard({
                    mal_id: i.mal_id,
                    title: i.title,
                    score: i.score,
                    type: i.type,
                    episodes: i.episodes,
                    year: typeof i.year === "number" ? i.year : undefined,
                    synopsis: i.synopsis,
                    url: i.url,
                    images: { jpg: { large_image_url: i.image, image_url: i.image } },
                  })
                )}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Floating Bottom LiquidUI GlassTabBar */}
      <div className="tab-bar-dock">
        <GlassTabBar
          aria-label="Main navigation"
          value={view}
          onValueChange={(v) => setView(v as ViewId)}
          minimizeOnScroll
        >
          <GlassTab value="home" label="Home" icon={<HomeIcon />} />
          <GlassTab value="discover" label="Discover" icon={<DiscoverIcon />} />
          <GlassTab value="schedule" label="Schedule" icon={<ScheduleIcon />} />
          <GlassTab value="watchlist" label="Saved" icon={<BookmarkIcon filled={view === "watchlist"} />} />
        </GlassTabBar>
      </div>

      {notice && (
        <div className="notice-dock">
          <GlassNotice onDismiss={() => setNotice(null)}>{notice}</GlassNotice>
        </div>
      )}

      <PlayerSheet
        open={playerOpen}
        onOpenChange={setPlayerOpen}
        anime={selectedAnime}
        initialEpisode={startEp}
        initialAudio={startAudio}
        initialProvider={startProvider}
        initialServer={settings.defaultServer}
        hideEpTitles={settings.hideEpTitles}
        anilistMap={anilistMap}
        watchedEpisodes={selectedAnime ? watchedMap[String(selectedAnime.mal_id)] ?? [] : []}
        onToggleWatched={toggleWatchedEpisode}
        onMarkAllWatched={markAllWatched}
        onSaveAnilistId={saveAnilistId}
        isSaved={Boolean(selectedAnime && watchlist[String(selectedAnime.mal_id)])}
        watchStatus={
          (selectedAnime && watchlist[String(selectedAnime.mal_id)]?.watchStatus) ?? "plan"
        }
        onToggleSave={toggleWatchlist}
        onChangeWatchStatus={changeWatchStatus}
        onRecordHistory={recordHistory}
        onNotify={showNotice}
      />

      <GlassDialog role="alertdialog" open={clearConfirmOpen} onOpenChange={setClearConfirmOpen}>
        <GlassDialogPopup>
          <GlassDialogTitle>Clear Watchlist?</GlassDialogTitle>
          <GlassDialogDescription>
            This removes all saved anime from your local browser storage.
          </GlassDialogDescription>
          <GlassDialogActions>
            <GlassDialogClose>Cancel</GlassDialogClose>
            <GlassDialogAction
              variant="destructive"
              onClick={() => {
                setWatchlist({});
                writeStorage("kaze_watchlist_v1", {});
                showNotice("Watchlist cleared");
              }}
            >
              Clear
            </GlassDialogAction>
          </GlassDialogActions>
        </GlassDialogPopup>
      </GlassDialog>
    </GlassScene>
  );
}
