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
  getAnimeTitle,
  jikanFetch,
  resolveAnilistId,
} from "../api";
import type { AnimeItem, AudioMode, CharacterInfo, EpisodeInfo, ProviderMode } from "../types";

interface PlayerSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  anime: AnimeItem | null;
  initialEpisode: number;
  initialAudio: AudioMode;
  initialProvider: ProviderMode;
  initialServer: string;
  anilistMap: Record<string, number>;
  onSaveAnilistId: (malId: number, anilistId: number) => void;
  isSaved: boolean;
  onToggleSave: (anime: AnimeItem) => void;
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
  anilistMap,
  onSaveAnilistId,
  isSaved,
  onToggleSave,
  onRecordHistory,
  onNotify,
}: PlayerSheetProps) {
  const [episode, setEpisode] = useState(initialEpisode);
  const [audio, setAudio] = useState<AudioMode>(initialAudio);
  const [provider, setProvider] = useState<ProviderMode>(initialProvider);
  const [server, setServer] = useState(initialServer);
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

    jikanFetch<{ data: AnimeItem }>(`/anime/${anime.mal_id}/full`)
      .then((res) => {
        if (!cancelled && res.data) setFullAnime(res.data);
      })
      .catch(() => undefined);

    jikanFetch<{ data: EpisodeInfo[] }>(`/anime/${anime.mal_id}/episodes?page=1`)
      .then((res) => {
        if (!cancelled && res.data) setEpisodes(res.data);
      })
      .catch(() => undefined);

    jikanFetch<{ data: CharacterInfo[] }>(`/anime/${anime.mal_id}/characters`)
      .then((res) => {
        if (!cancelled && res.data) setCharacters(res.data.slice(0, 12));
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, anime?.mal_id]);

  const activeAnime = fullAnime ?? anime;
  const totalEps = Math.max(episodes.length, activeAnime?.episodes ?? 12, episode);
  const streamUrl = buildVidNestUrl({ anilistId, episode, audio, provider, server });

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

  return (
    <>
      <GlassSheet open={open} onOpenChange={onOpenChange}>
        <GlassSheetPopup detents={[0.92, 1]} width={980}>
          <div style={{ padding: "12px 20px 28px", overflowY: "auto", maxHeight: "88dvh" }}>
            <div className="section-head" style={{ marginBottom: 12 }}>
              <GlassSheetTitle>
                {getAnimeTitle(activeAnime)} · EP {episode}
              </GlassSheetTitle>
              <GlassGroup spacing={8} style={{ display: "flex", gap: 6 }}>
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
                <div
                  style={{
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 12,
                    padding: 20,
                    textAlign: "center",
                  }}
                >
                  <div>
                    {resolvingId
                      ? "Resolving AniList ID for VidNest…"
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
                >
                  Prev
                </GlassButton>
                <GlassButton
                  variant="prominent"
                  disabled={episode >= totalEps}
                  onClick={() => setEpisode((e) => Math.min(totalEps, e + 1))}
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
              </div>
            </div>

            <div className="section-head" style={{ marginBottom: 8 }}>
              <h3 className="section-title" style={{ fontSize: 16 }}>
                Episodes ({totalEps})
              </h3>
            </div>
            <div className="episodes-grid">
              {Array.from({ length: Math.min(totalEps, 200) }, (_, idx) => {
                const ep = idx + 1;
                const info = episodes.find((e) => e.mal_id === ep);
                return (
                  <button
                    key={ep}
                    type="button"
                    className={`ep-item ${ep === episode ? "active" : ""}`}
                    onClick={() => setEpisode(ep)}
                    aria-label={`Play episode ${ep}`}
                  >
                    <div>EP {ep}</div>
                    {info?.title && (
                      <div
                        style={{
                          fontSize: 10.5,
                          opacity: 0.78,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {info.title}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            <h3 className="section-title" style={{ fontSize: 16, marginBottom: 6 }}>
              Synopsis
            </h3>
            <p style={{ fontSize: 13.5, lineHeight: 1.55, opacity: 0.85, marginTop: 0 }}>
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
