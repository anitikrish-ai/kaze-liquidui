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
  getAnimeImage,
  getAnimeTitle,
  jikanFetch,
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
  GenreOption,
  HistoryEntry,
  ProviderMode,
  ScheduleDay,
  ViewId,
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
    synopsis:
      "Humanity lives behind giant concentric walls protecting them from Titans until a colossal breach changes everything.",
  },
];

export function App() {
  const [settings, setSettings] = useState<AppSettings>(() =>
    readStorage<AppSettings>("kaze_settings_v1", {
      appearance: "dark",
      accent: "#ff5a36",
      tintAmount: 0.5,
      specular: true,
      defaultAudio: "sub",
      defaultProvider: "anime",
      defaultServer: "auto",
    })
  );

  const [view, setView] = useState<ViewId>("home");
  const [heroIndex, setHeroIndex] = useState(0);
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

  const [scheduleDay, setScheduleDay] = useState<ScheduleDay>(
    DAYS[(new Date().getDay() + 6) % 7]
  );
  const [scheduleItems, setScheduleItems] = useState<AnimeItem[]>([]);

  const [anilistMap, setAnilistMap] = useState<Record<string, number>>(() =>
    readStorage("kaze_anilist_map_v1", { "52991": 154587, "16498": 16498 })
  );
  const [watchlist, setWatchlist] = useState<Record<string, WatchlistEntry>>(() =>
    readStorage("kaze_watchlist_v1", {})
  );
  const [history, setHistory] = useState<Record<string, HistoryEntry>>(() =>
    readStorage("kaze_history_v1", {})
  );

  const [playerOpen, setPlayerOpen] = useState(false);
  const [selectedAnime, setSelectedAnime] = useState<AnimeItem | null>(null);
  const [startEp, setStartEp] = useState(1);
  const [startAudio, setStartAudio] = useState<AudioMode>(settings.defaultAudio);
  const [startProvider, setStartProvider] = useState<ProviderMode>(settings.defaultProvider);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
  }, []);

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

  // Load Home feeds from Jikan v4
  useEffect(() => {
    let active = true;
    setLoadingHome(true);
    Promise.all([
      jikanFetch<{ data: AnimeItem[] }>("/top/anime?filter=airing&limit=12&sfw=true"),
      jikanFetch<{ data: AnimeItem[] }>("/seasons/now?limit=12&sfw=true"),
      jikanFetch<{ data: AnimeItem[] }>("/top/anime?filter=bypopularity&limit=12&sfw=true"),
    ])
      .then(([a, s, p]) => {
        if (!active) return;
        setTrending(a.data ?? []);
        setSeason(s.data ?? []);
        setPopular(p.data ?? []);
      })
      .catch(() => {
        if (!active) return;
        setTrending(FALLBACK_ANIME);
        showNotice("Jikan API unavailable — showing starter titles");
      })
      .finally(() => {
        if (active) setLoadingHome(false);
      });
    return () => {
      active = false;
    };
  }, [showNotice]);

  // Load genres when opening Discover
  useEffect(() => {
    if (view !== "discover" || genres.length > 0) return;
    jikanFetch<{ data: GenreOption[] }>("/genres/anime")
      .then((res) => setGenres(res.data ?? []))
      .catch(() => undefined);
  }, [view, genres.length]);

  const fetchDiscover = useCallback(
    (page: number, append: boolean) => {
      const params = new URLSearchParams({
        sfw: "true",
        limit: "18",
        page: String(page),
        order_by: sort,
        sort: sort === "popularity" ? "asc" : "desc",
      });
      if (searchQuery.trim().length >= 3) params.set("q", searchQuery.trim());
      if (genre) params.set("genres", genre);
      if (status) params.set("status", status);

      jikanFetch<{ data: AnimeItem[]; pagination?: { has_next_page?: boolean } }>(
        `/anime?${params.toString()}`
      )
        .then((res) => {
          const list = res.data ?? [];
          setDiscoverPage(page);
          setDiscoverHasNext(Boolean(res.pagination?.has_next_page));
          setDiscoverItems((prev) => (append ? [...prev, ...list] : list));
        })
        .catch(() => showNotice("Jikan rate limit reached — please retry"));
    },
    [genre, searchQuery, showNotice, sort, status]
  );

  useEffect(() => {
    if (view !== "discover") return;
    const t = setTimeout(() => fetchDiscover(1, false), 380);
    return () => clearTimeout(t);
  }, [view, searchQuery, genre, sort, status, fetchDiscover]);

  // Load weekly schedule
  useEffect(() => {
    if (view !== "schedule") return;
    jikanFetch<{ data: AnimeItem[] }>(`/schedules?filter=${scheduleDay}&sfw=true&limit=18`)
      .then((res) => setScheduleItems(res.data ?? []))
      .catch(() => showNotice("Schedule unavailable right now"));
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
          addedAt: Date.now(),
        };
        showNotice(`Saved "${getAnimeTitle(a)}"`);
      }
      writeStorage("kaze_watchlist_v1", next);
      return next;
    });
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

  const heroItems = trending.slice(0, 5);
  const currentHero = heroItems[heroIndex] ?? heroItems[0];
  const continueItems = Object.values(history).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 6);
  const savedItems = Object.values(watchlist).sort((a, b) => b.addedAt - a.addedAt);

  const renderCard = (a: AnimeItem) => {
    const img = getAnimeImage(a);
    const title = getAnimeTitle(a);
    return (
      <button
        key={a.mal_id}
        type="button"
        className="anime-card"
        onClick={() => openAnime(a)}
        aria-label={`Watch ${title}`}
      >
        {img ? (
          <img src={img} alt={title} loading="lazy" />
        ) : (
          <div style={{ aspectRatio: "3 / 4.2", display: "grid", placeItems: "center", padding: 12 }}>
            {title}
          </div>
        )}
        <div className="anime-card-body">
          <div className="anime-card-title">{title}</div>
          <div className="anime-card-meta">
            <span>{a.episodes ? `${a.episodes} ep` : a.type ?? "TV"}</span>
            <span>{a.score ? `★ ${a.score.toFixed(1)}` : ""}</span>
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
          fontFamily: "-apple-system, system-ui, sans-serif",
          "--lg-accent": settings.accent,
        } as CSSProperties
      }
    >
      {/* Background MUST stay inside GlassScene per ROR_LIQ.md Rule 1 */}
      <img className="scene-backdrop" src="/backdrop.png" alt="" />
      <div className="scene-scrim" />

      <div className="app-shell" data-theme={settings.appearance}>
        <div className="top-nav-row">
          <GlassButton variant="prominent" onClick={() => setView("home")}>
            <PlayIcon />
            <span>Kaze</span>
          </GlassButton>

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
            <SettingsPopover settings={settings} onChange={updateSettings} />
          </div>
        </div>

        {view === "home" && (
          <>
            {currentHero && (
              <GlassSurface radius={28} floating className="hero-card">
                <div>
                  <h1 className="hero-title">{getAnimeTitle(currentHero)}</h1>
                  <div className="hero-meta">
                    {currentHero.score && <span>★ {currentHero.score.toFixed(2)}</span>}
                    <span>{currentHero.episodes ? `${currentHero.episodes} Episodes` : "Ongoing"}</span>
                    {currentHero.year && <span>{currentHero.year}</span>}
                  </div>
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
                  <img
                    className="hero-poster"
                    src={getAnimeImage(currentHero)}
                    alt={getAnimeTitle(currentHero)}
                    onClick={() => openAnime(currentHero)}
                  />
                )}
              </GlassSurface>
            )}

            {continueItems.length > 0 && (
              <section className="section-block">
                <div className="section-head">
                  <h2 className="section-title">Continue Watching</h2>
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
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 13.5 }}>{h.title}</div>
                        <div style={{ fontSize: 12, opacity: 0.72 }}>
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
                <h2 className="section-title">{loadingHome ? "Loading Trending…" : "Trending Airing"}</h2>
                <GlassButton onClick={() => setView("discover")}>Explore All</GlassButton>
              </div>
              <div className="anime-grid">{trending.map(renderCard)}</div>
            </section>

            {season.length > 0 && (
              <section className="section-block">
                <div className="section-head">
                  <h2 className="section-title">Current Season</h2>
                </div>
                <div className="anime-grid">{season.map(renderCard)}</div>
              </section>
            )}

            {popular.length > 0 && (
              <section className="section-block">
                <div className="section-head">
                  <h2 className="section-title">Most Popular</h2>
                </div>
                <div className="anime-grid">{popular.map(renderCard)}</div>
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

            <div className="anime-grid">{discoverItems.map(renderCard)}</div>
            {discoverHasNext && (
              <div style={{ display: "flex", justifyContent: "center", marginTop: 22 }}>
                <GlassButton
                  variant="prominent"
                  onClick={() => fetchDiscover(discoverPage + 1, true)}
                >
                  Load More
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
            <div className="anime-grid">{scheduleItems.map(renderCard)}</div>
          </section>
        )}

        {view === "watchlist" && (
          <section className="section-block">
            <div className="section-head">
              <h2 className="section-title">Saved Watchlist ({savedItems.length})</h2>
              {savedItems.length > 0 && (
                <GlassButton onClick={() => setClearConfirmOpen(true)}>Clear All</GlassButton>
              )}
            </div>
            {savedItems.length === 0 ? (
              <GlassSurface radius={24} style={{ padding: 36, textAlign: "center" }}>
                <p style={{ margin: "0 0 14px", opacity: 0.8 }}>
                  No anime saved yet. Save any show to find it here.
                </p>
                <GlassButton variant="prominent" onClick={() => setView("discover")}>
                  Browse Anime
                </GlassButton>
              </GlassSurface>
            ) : (
              <div className="anime-grid">
                {savedItems.map((i) =>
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
        anilistMap={anilistMap}
        onSaveAnilistId={saveAnilistId}
        isSaved={Boolean(selectedAnime && watchlist[String(selectedAnime.mal_id)])}
        onToggleSave={toggleWatchlist}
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
