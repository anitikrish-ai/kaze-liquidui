import { useEffect, useState } from "react";
import {
  GlassButton,
  GlassDialog,
  GlassDialogAction,
  GlassDialogActions,
  GlassDialogClose,
  GlassDialogDescription,
  GlassDialogPopup,
  GlassDialogTitle,
  GlassGroup,
  GlassSearchField,
  GlassSegmented,
  GlassSegmentedItem,
  GlassSelect,
  GlassSelectGroup,
  GlassSelectLabel,
  GlassSelectOption,
  GlassSelectPopup,
  GlassSelectTrigger,
  GlassSheet,
  GlassSheetClose,
  GlassSheetPopup,
  GlassSheetTitle,
  GlassToggleButton,
} from "liquidui/react";
import {
  VIDNEST_SERVERS,
  buildVidNestUrl,
  fetchAnimeDetails,
  getAnimeImage,
  getAnimeTitle,
  resolveAnilistId,
} from "../api";
import type {
  AnimeItem,
  AudioMode,
  CharacterInfo,
  EpisodeInfo,
  ProviderMode,
  WatchStatus,
} from "../types";

interface PlayerSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  anime: AnimeItem | null;
  initialEpisode: number;
  initialAudio: AudioMode;
  initialProvider: ProviderMode;
  initialServer: string;
  hideEpTitles: boolean;
  anilistMap: Record<string, number>;
  watchedEpisodes: number[];
  onToggleWatched: (malId: number, ep: number) => void;
  onMarkAllWatched: (malId: number, total: number, mark: boolean) => void;
  onSaveAnilistId: (malId: number, anilistId: number) => void;
  isSaved: boolean;
  watchStatus: WatchStatus;
  onToggleSave: (anime: AnimeItem) => void;
  onChangeWatchStatus: (malId: number, status: WatchStatus) => void;
  onRecordHistory: (payload: {
    anime: AnimeItem;
    anilistId: number;
    episode: number;
    audio: AudioMode;
    provider: ProviderMode;
    totalEps: number;
  }) => void;
  onNotify: (msg: string) => void;
}

export function PlayerSheet({
  open,
  onOpenChange,
  anime,
  initialEpisode,
  initialAudio,
  initialProvider,
  initialServer,
  hideEpTitles,
  anilistMap,
  watchedEpisodes,
  onToggleWatched,
  onMarkAllWatched,
  onSaveAnilistId,
  isSaved,
  watchStatus,
  onToggleSave,
  onChangeWatchStatus,
  onRecordHistory,
  onNotify,
}: PlayerSheetProps) {
  const [episode, setEpisode] = useState(initialEpisode);
  const [audio, setAudio] = useState<AudioMode>(initialAudio);
  const [provider, setProvider] = useState<ProviderMode>(initialProvider);
  const [server, setServer] = useState(initialServer);
  const [epFilter, setEpFilter] = useState("");
  const [anilistId, setAnilistId] = useState<number | null>(null);
  const [resolvingId, setResolvingId] = useState(false);

  const [fullAnime, setFullAnime] = useState<AnimeItem | null>(null);
  const [episodes, setEpisodes] = useState<EpisodeInfo[]>([]);
  const [characters, setCharacters] = useState<CharacterInfo[]>([]);

  const [idDialogOpen, setIdDialogOpen] = useState(false);
  const [idDraft, setIdDraft] = useState("");

  useEffect(() => {
    if (!open || !anime) return;
    let cancelled = false;

    setEpisode(initialEpisode);
    setAudio(initialAudio);
    setProvider(initialProvider);
    setServer(initialServer);
    setEpFilter("");
    setFullAnime(anime);
    setEpisodes([]);
    setCharacters([]);

    const knownId = anime.anilist_id ?? anilistMap[String(anime.mal_id)] ?? null;
    if (knownId) {
      setAnilistId(knownId);
      setResolvingId(false);
    } else {
      setAnilistId(null);
      setResolvingId(true);
      resolveAnilistId(anime.mal_id).then((id) => {
        if (cancelled) return;
        setResolvingId(false);
        if (id) {
          setAnilistId(id);
          onSaveAnilistId(anime.mal_id, id);
        }
      });
    }

    fetchAnimeDetails(anime.mal_id).then((details) => {
      if (cancelled) return;
      if (details.full) setFullAnime(details.full);
      if (details.episodes.length) setEpisodes(details.episodes);
      if (details.characters.length) setCharacters(details.characters);
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, anime?.mal_id]);

  const activeAnime = fullAnime ?? anime;
  const totalEps = Math.max(episodes.length, activeAnime?.episodes ?? 12, episode);
  const streamUrl = buildVidNestUrl({ anilistId, episode, audio, provider, server });
  const poster = getAnimeImage(activeAnime);

  // Keyboard shortcuts: [ / ] for prev/next episode
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "[" && episode > 1) setEpisode((p) => p - 1);
      else if (e.key === "]" && episode < totalEps) setEpisode((p) => p + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, episode, totalEps]);

  useEffect(() => {
    if (open && activeAnime && anilistId) {
      onRecordHistory({ anime: activeAnime, anilistId, episode, audio, provider, totalEps });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeAnime?.mal_id, anilistId, episode, audio, provider]);

  const copyEmbed = () => {
    if (!streamUrl) return;
    const code = `<iframe src="${streamUrl}" frameBorder="0" scrolling="no" allowFullScreen></iframe>`;
    navigator.clipboard?.writeText(code).then(
      () => onNotify("Copied VidNest iframe embed"),
      () => onNotify("Copy failed — select URL manually")
    );
  };

  const allEpNumbers = Array.from({ length: Math.min(totalEps, 300) }, (_, idx) => idx + 1);
  const filteredEps = epFilter.trim()
    ? allEpNumbers.filter((ep) => {
        const q = epFilter.trim().toLowerCase();
        const title = episodes.find((e) => e.mal_id === ep)?.title?.toLowerCase() || "";
        return String(ep).includes(q) || (!hideEpTitles && title.includes(q));
      })
    : allEpNumbers;

  const isCurrentWatched = watchedEpisodes.includes(episode);

  return (
    <>
      <GlassSheet open={open} onOpenChange={onOpenChange}>
        <GlassSheetPopup detents={[0.92, 1]} width={1060}>
          <div className="sheet-inner">
            <div className="section-head" style={{ marginBottom: 12 }}>
              <GlassSheetTitle>
                {getAnimeTitle(activeAnime)} · EP {episode}
              </GlassSheetTitle>
              <GlassGroup spacing={8} style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {activeAnime && (
                  <GlassToggleButton
                    aria-label="Mark episode watched"
                    pressed={isCurrentWatched}
                    onPressedChange={() => onToggleWatched(activeAnime.mal_id, episode)}
                  >
                    {isCurrentWatched ? "Watched" : "Mark Watched"}
                  </GlassToggleButton>
                )}
                {activeAnime && (
                  <GlassToggleButton
                    aria-label="Save to watchlist"
                    pressed={isSaved}
                    onPressedChange={() => onToggleSave(activeAnime)}
                  >
                    {isSaved ? "Saved" : "Save"}
                  </GlassToggleButton>
                )}
                <GlassSheetClose>Close</GlassSheetClose>
              </GlassGroup>
            </div>

            <div className="player-frame">
              {streamUrl ? (
                <iframe
                  src={streamUrl}
                  title={`Watch ${getAnimeTitle(activeAnime)} Episode ${episode}`}
                  allowFullScreen
                  allow="autoplay; fullscreen; picture-in-picture"
                />
              ) : (
                <div className="player-placeholder">
                  <div>
                    {resolvingId
                      ? "Resolving AniList ID via AniList GraphQL / ani.zip…"
                      : "Could not auto-resolve AniList ID. Enter it manually to play."}
                  </div>
                  {!resolvingId && (
                    <GlassButton
                      variant="prominent"
                      onClick={() => {
                        setIdDraft(anilistId ? String(anilistId) : "");
                        setIdDialogOpen(true);
                      }}
                    >
                      Enter AniList ID
                    </GlassButton>
                  )}
                </div>
              )}
            </div>

            <div className="player-controls">
              <div className="player-group">
                <GlassSegmented
                  kind="radio"
                  aria-label="Audio language"
                  value={audio}
                  onValueChange={(v) => {
                    const next = v as AudioMode;
                    setAudio(next);
                    if (provider === "animepahe" && next === "hindi") {
                      setProvider("anime");
                      onNotify("Switched to VidNest for Hindi audio");
                    }
                  }}
                >
                  <GlassSegmentedItem value="sub">Sub</GlassSegmentedItem>
                  <GlassSegmentedItem value="dub">Dub</GlassSegmentedItem>
                  <GlassSegmentedItem value="hindi">Hindi</GlassSegmentedItem>
                </GlassSegmented>

                <GlassSegmented
                  kind="radio"
                  aria-label="Streaming provider"
                  value={provider}
                  onValueChange={(v) => setProvider(v as ProviderMode)}
                >
                  <GlassSegmentedItem value="anime">VidNest</GlassSegmentedItem>
                  <GlassSegmentedItem value="animepahe">AnimePahe</GlassSegmentedItem>
                </GlassSegmented>

                <GlassSelect value={server} onValueChange={setServer} placeholder="Server">
                  <GlassSelectTrigger aria-label="VidNest server" />
                  <GlassSelectPopup>
                    <GlassSelectGroup>
                      <GlassSelectLabel>VidNest Server</GlassSelectLabel>
                      {VIDNEST_SERVERS.map((s) => (
                        <GlassSelectOption key={s} value={s}>
                          {s === "auto" ? "Auto" : s[0].toUpperCase() + s.slice(1)}
                        </GlassSelectOption>
                      ))}
                    </GlassSelectGroup>
                  </GlassSelectPopup>
                </GlassSelect>
              </div>

              <div className="player-group">
                <GlassButton
                  disabled={episode <= 1}
                  onClick={() => setEpisode((e) => Math.max(1, e - 1))}
                  aria-label="Previous episode ([)"
                >
                  Prev
                </GlassButton>
                <GlassButton
                  variant="prominent"
                  disabled={episode >= totalEps}
                  onClick={() => setEpisode((e) => Math.min(totalEps, e + 1))}
                  aria-label="Next episode (])"
                >
                  Next Ep
                </GlassButton>
                <GlassButton
                  onClick={() => {
                    setIdDraft(anilistId ? String(anilistId) : "");
                    setIdDialogOpen(true);
                  }}
                >
                  {anilistId ? `AniList: ${anilistId}` : "Set ID"}
                </GlassButton>
                <GlassButton onClick={copyEmbed}>Copy Embed</GlassButton>
                {streamUrl && (
                  <GlassButton
                    onClick={() => window.open(streamUrl, "_blank", "noopener,noreferrer")}
                  >
                    Open Player
                  </GlassButton>
                )}
              </div>
            </div>

            <div className="player-split">
              <div style={{ minWidth: 0 }}>
                <div className="section-head" style={{ marginBottom: 10 }}>
                  <h3 className="section-title" style={{ fontSize: 16 }}>
                    Episodes ({watchedEpisodes.length}/{totalEps} watched)
                  </h3>
                  <div className="player-group">
                    <GlassSearchField
                      label="Filter episodes"
                      placeholder="Ep # or title…"
                      value={epFilter}
                      onValueChange={setEpFilter}
                    />
                    {activeAnime && (
                      <GlassButton
                        onClick={() =>
                          onMarkAllWatched(
                            activeAnime.mal_id,
                            totalEps,
                            watchedEpisodes.length < totalEps
                          )
                        }
                      >
                        {watchedEpisodes.length < totalEps ? "Mark All" : "Reset"}
                      </GlassButton>
                    )}
                  </div>
                </div>

                <div className="episodes-grid">
                  {filteredEps.map((ep) => {
                    const info = episodes.find((e) => e.mal_id === ep);
                    const watched = watchedEpisodes.includes(ep);
                    return (
                      <button
                        key={ep}
                        type="button"
                        className={`ep-item ${ep === episode ? "active" : ""}`}
                        onClick={() => setEpisode(ep)}
                        aria-label={`Play episode ${ep}`}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 4 }}>
                          <span>EP {ep}</span>
                          {watched && <span aria-label="Watched">✓</span>}
                        </div>
                        {!hideEpTitles && info?.title && <div className="ep-sub">{info.title}</div>}
                      </button>
                    );
                  })}
                </div>

                <h3 className="section-title" style={{ fontSize: 16, marginBottom: 6 }}>
                  Synopsis
                </h3>
                <p style={{ fontSize: 13.5, lineHeight: 1.58, opacity: 0.85, marginTop: 0 }}>
                  {activeAnime?.synopsis || "No synopsis available."}
                </p>

                {characters.length > 0 && (
                  <>
                    <h3 className="section-title" style={{ fontSize: 16, marginBottom: 8 }}>
                      Characters
                    </h3>
                    <div className="chars-strip">
                      {characters.map((c, idx) => (
                        <div key={`${c.character?.name ?? "char"}-${idx}`} className="char-item">
                          {c.character?.images?.jpg?.image_url && (
                            <img
                              src={c.character.images.jpg.image_url}
                              alt={c.character.name ?? "Character"}
                              loading="lazy"
                            />
                          )}
                          <div>{c.character?.name}</div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>

              <aside className="detail-aside">
                {poster && <img src={poster} alt={getAnimeTitle(activeAnime)} />}
                {isSaved && activeAnime && (
                  <GlassSelect
                    value={watchStatus}
                    onValueChange={(v) => onChangeWatchStatus(activeAnime.mal_id, v as WatchStatus)}
                    placeholder="Status"
                  >
                    <GlassSelectTrigger aria-label="Watchlist status" />
                    <GlassSelectPopup>
                      <GlassSelectGroup>
                        <GlassSelectLabel>List Status</GlassSelectLabel>
                        <GlassSelectOption value="plan">Plan to Watch</GlassSelectOption>
                        <GlassSelectOption value="watching">Watching</GlassSelectOption>
                        <GlassSelectOption value="completed">Completed</GlassSelectOption>
                      </GlassSelectGroup>
                    </GlassSelectPopup>
                  </GlassSelect>
                )}
                {activeAnime?.genres && activeAnime.genres.length > 0 && (
                  <div className="hero-genres" style={{ marginBottom: 2 }}>
                    {activeAnime.genres.slice(0, 5).map((g) => (
                      <span key={g.name} className="genre-chip">
                        {g.name}
                      </span>
                    ))}
                  </div>
                )}
                <div className="detail-stat-grid">
                  <div className="detail-stat">
                    <div className="detail-stat-label">Score</div>
                    <div className="detail-stat-val">
                      {activeAnime?.score ? `★ ${activeAnime.score.toFixed(2)}` : "—"}
                    </div>
                  </div>
                  <div className="detail-stat">
                    <div className="detail-stat-label">Type</div>
                    <div className="detail-stat-val">{activeAnime?.type || "TV"}</div>
                  </div>
                  <div className="detail-stat">
                    <div className="detail-stat-label">Episodes</div>
                    <div className="detail-stat-val">{activeAnime?.episodes || "Ongoing"}</div>
                  </div>
                  <div className="detail-stat">
                    <div className="detail-stat-label">Studio</div>
                    <div className="detail-stat-val" style={{ fontSize: 11.5 }}>
                      {activeAnime?.studios?.[0]?.name || "—"}
                    </div>
                  </div>
                </div>
              </aside>
            </div>
          </div>
        </GlassSheetPopup>
      </GlassSheet>

      <GlassDialog open={idDialogOpen} onOpenChange={setIdDialogOpen}>
        <GlassDialogPopup>
          <GlassDialogTitle>AniList Stream ID</GlassDialogTitle>
          <GlassDialogDescription>
            VidNest embeds require a numeric AniList ID. Enter one below to override.
          </GlassDialogDescription>
          <input
            className="id-input"
            type="number"
            min={1}
            value={idDraft}
            onChange={(e) => setIdDraft(e.target.value)}
            placeholder="e.g. 154587"
            aria-label="AniList ID"
          />
          <GlassDialogActions>
            <GlassDialogClose>Cancel</GlassDialogClose>
            <GlassDialogAction
              variant="primary"
              onClick={() => {
                const parsed = parseInt(idDraft, 10);
                if (!parsed || parsed < 1 || !anime) return;
                setAnilistId(parsed);
                onSaveAnilistId(anime.mal_id, parsed);
                onNotify(`Using AniList ID ${parsed}`);
              }}
            >
              Apply
            </GlassDialogAction>
          </GlassDialogActions>
        </GlassDialogPopup>
      </GlassDialog>
    </>
  );
}
