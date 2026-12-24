# Kaze — LiquidUI (`ROR_LIQ`) Anime Streaming Site

Built with **React 19 + Vite + TypeScript**, using the real **`liquidui/react`** package from `github:Leo66Gao/Liquid-Glass#5ae4668709c453adfbcff84da6ffa8b18c5a45fa` (exact commit documented in `ROR_LIQ.md`), **Jikan API v4**, **AniList GraphQL ID bridge**, and **VidNest (`vidnest.fun`)** embeds.

## Run locally

```bash
npm install
npm run dev
```

## Build for production

```bash
npm run build
npm run preview
```

## Stack & Verified APIs
- **UI**: `liquidui/react` (`GlassScene`, `GlassSurface`, `GlassButton`, `GlassToggleButton`, `GlassSegmented`, `GlassSelect`, `GlassSearchField`, `GlassTabBar`, `GlassPopover`, `GlassSheet`, `GlassDialog`, `GlassPageControl`, `GlassSwitch`, `GlassSlider`, `GlassNotice`, `GlassGroup`, `preloadGlassEngine`).
- **Anime Metadata**: [Jikan REST API v4](https://api.jikan.moe/v4) with throttled queue (420ms spacing), 429 retry, and response cache.
- **ID Bridge**: `https://graphql.anilist.co` maps Jikan `mal_id` → AniList ID required by VidNest.
- **Video Streaming**: [VidNest](https://vidnest.fun)
  - `https://vidnest.fun/anime/[ANILIST_ID]/[EPISODE]/[sub|dub|hindi]?server=...`
  - `https://vidnest.fun/animepahe/[ANILIST_ID]/[EPISODE]/[sub|dub]`
