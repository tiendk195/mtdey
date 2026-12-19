# MTDEY

MTDEY is a lightweight, serverless movie streaming front end — theatrical releases, single films, series and animation from every region, with Vietnamese subtitles — built with vanilla HTML/CSS/JavaScript. It stores no video itself: the browser fetches catalog data from third-party movie APIs and plays HLS streams directly from their CDNs.

## Features

| Area | Details |
|---|---|
| Home | Rotating hero (5 theatrical picks), 10 curated rails by type / country / genre, skeleton loaders |
| Catalog | Filter by type (theatrical / single / series / animation / TV shows), country, year; sort by newest / year; load-more pagination |
| Search | Keyword search with pagination; falls back to the diacritic-stripped query when the exact one finds nothing |
| Detail | Poster, original title, year, quality, runtime, genres, countries, full synopsis, cast, directors, related movies |
| Player | Server (Vietsub / dubbing) and episode pickers, previous / next episode, hls.js playback, automatic failover to a healthy server when one dies, embed-iframe fallback, retry / switch-server UI, playback speed, HLS quality selector, Picture-in-Picture, keyboard shortcuts, skip intro, auto-next countdown |
| Continue watching | Remembers movie / server / episode / playback position, shows a "Continue" rail on the home page and resumes at the exact second |
| History page | Full watch history (`#/lich-su`) with progress bars, per-item delete and bulk clear |
| Sharing metadata | Open Graph / Twitter cards plus JSON-LD `Movie` structured data on detail pages |
| Favorites | Heart button on detail pages and a "Yêu thích" rail on the home page (`localStorage`); share button uses the Web Share API or copies the link |
| Theme | Dark / light toggle in the top bar, remembered per device (defaults to the system preference) |
| Performance | hls.js is fetched only when a source needs it, preconnect hints for the APIs and poster hosts, skeletons instead of layout jumps, immutable caching for `?v=` assets |
| PWA | Web app manifest and a service worker that caches the app shell (the movie APIs, RoPhim proxy and video streams are never cached) |
| Offline | "Tải offline" in the player saves an episode's HLS playlist, key and segments in the Cache API; the hls.js loader plays them back with no network. Downloaded episodes are marked ⤓ in the episode list. Native HLS (Safari) cannot read the Cache API, so offline playback needs hls.js |
| RoPhim source | Extra relay-friendly source (`#/rophim`): homepage collections, its own search box, detail and episodes played through the official embed player |

## How it works

### Data sources

All catalog data comes from two third-party providers (declared at the top of `web/app.js` in `CFG.providers`):

```js
providers: [
  { id: 'kk', base: 'https://phimapi.com' },       // primary
  { id: 'ng', base: 'https://phim.nguonc.com' }    // fallback
]
```

- List / search / detail requests hit the primary first and fall back to the secondary provider on failure. To switch sources, edit `CFG.providers` — nothing else needs to change.
- Posters and thumbnails are resolved against `https://phimimg.com` (`CDN` constant in `app.js`).
- `m3u8` video streams are **always played directly by the viewer's browser** — never proxied. Proxying would saturate the host's bandwidth and datacenter IPs are usually blocked by CDN hotlink protection, while the viewer's residential IP plays fine.
- `web/.api-proxy` is only consumed by an internal reverse-proxy deploy flow; static hosting (including the Render blueprint) ignores it.

### RoPhim (relay-friendly source)

RoPhim (`rophimz.vc`) is an optional extra source reachable through networks where the main stream CDNs are blocked (for example iCloud Private Relay). It has no CORS headers, so the app reaches it through two paths tried in order: (1) the `/ro/*` static rewrite to the current domain in `render.yaml` (fast path), and (2) the `minhtiendey-proxy` service (`proxy/server.py`, Python stdlib only), which tries the candidate domains from its `DOMAINS` env var, follows redirects server-side and remembers the live host — so when RoPhim moves domains again (it moved from `rophimz.id` to `rophimz.vc` in Dec 2026), the RoPhim tab keeps working without a code change. **Blueprint note:** sync/apply the blueprint once in the Render dashboard so Render creates the `minhtiendey-proxy` service; until then the app simply uses the static `/ro` rewrite. If Render assigns the proxy a different URL than `https://minhtiendey-proxy.onrender.com`, update `RO_PROXY` in `web/app.js`:

- `#/rophim` lists hot movies (`/ro/baseapi/api/v1/movies/hot`).
- Detail pages use prefixed slugs (`#/phim/ro:<slug>`): the movie object is read from the Next.js RSC payload of `/ro/phim/<slug>`, episodes come from `/ro/baseapi/api/v1/episodes/by-idMovie/<id>`.
- Playback uses the official embed player (`https://api.clubc.org/embed/<episodeId>`), so playback position cannot be tracked for these titles.

### Continue watching

Progress lives in `localStorage` under the key `mtdey_continue_v1` — it never leaves the viewer's device. Each entry stores the movie identity (`slug`, `name`, `poster`, `year`), the position (`sIdx`, `eIdx`, `time`, `duration`), and episode metadata. Rules:

1. Progress is written every 5 seconds while playing, plus on pause, player close and episode end.
2. Sessions shorter than 5 seconds are discarded (accidental clicks are not recorded).
3. A single film watched past 97% is considered finished and removed from history.
4. A series episode watched past 97% advances the stored pointer to the next episode at second 0.
5. At most 60 entries are kept; the most recent sits first. The home rail shows the latest 12, the full list lives on `#/lich-su`.
6. On resume, the player seeks to the stored second after `loadedmetadata` and shows "Resuming from 12:34". Positions within 8 seconds of the end are ignored.
7. Embed-iframe playback (providers that disallow direct `m3u8`) cannot expose playback position, so progress is only tracked for HLS playback.

### Player controls

| Control | How |
|---|---|
| Play / pause | Space |
| Seek ±5 s | Arrow right / left |
| Next / previous episode | `n` / `p` (same as the footer buttons) |
| Fullscreen | `f` |
| Close player | Escape |
| Speed | Chips in the "Tuỳ chọn" row (0.5×–2×), applied per episode |
| Quality | Chips built from the HLS manifest (`Auto` or a fixed height); only shown for hls.js playback |
| Picture-in-Picture | Button in the "Tuỳ chọn" row (hidden when the browser lacks support) |
| Skip intro | Button over the video during the opening of long episodes (jumps 85 s) |
| Auto-next | Countdown overlay after an episode ends (10 s); "Xem ngay" or "Huỷ" |

Shortcuts are ignored while typing in a form field and during embed-iframe playback.

### Rendering & routing

- Hash-based router (`#/`, `#/ds?...`, `#/tim-kiem?q=...`, `#/phim/<slug>`, `#/lich-su`, `#/rophim`) — six views toggled in `index.html`, one `app.js` renders into them.
- All interpolation goes through `esc()` (HTML entity escaping), so third-party API strings can never inject markup.
- `hls.min.js` (hls.js **v1.5.17**, Apache-2.0) is vendored locally so playback has no CDN dependency of its own.

## Project structure

```
├── web/                  ← the entire site (deploy this directory)
│   ├── index.html        page shell: topbar, views, footer, player modal
│   ├── app.js            all logic: config, normalizers, API layer, history, views, player, router
│   ├── style.css         cinematic dark / amber theme, responsive
│   ├── hls.min.js        hls.js v1.5.17 (vendored)
│   ├── og-image.png      1200×630 social sharing card
│   ├── favicon.svg
│   ├── manifest.webmanifest  PWA manifest
│   ├── sw.js             service worker: app-shell cache, never the APIs or streams
│   ├── icon-180.png      apple-touch-icon
│   ├── icon-192.png      PWA icon
│   ├── icon-512.png      PWA icon (also maskable)
│   └── .api-proxy        provider list for internal reverse-proxy deploys (ignored by static hosting)
├── deploy.sh             one-shot nginx + Let's Encrypt installer for Ubuntu VPS
├── render.yaml           Render blueprint (static site) — used by "New → Blueprint"
├── LICENSE               MIT
└── README.md
```

## Installation

### Deploy on Render (blueprint)

1. Push this repository to GitHub.
2. In the Render dashboard: **New + → Blueprint**, select the repository, then **Apply Services**.
3. `render.yaml` provisions a free static service publishing `./web` with hardened headers (`Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-cache` on `index.html`). No build step; the only route is the `/ro/*` RoPhim proxy rewrite.

### Deploy on any static host (Netlify / Vercel / Cloudflare Pages / GitHub Pages)

Upload the contents of `web/` — no build step, no Node required. Hidden files matter: include `.api-proxy` if you keep the internal proxy flow.

### Deploy on a VPS (nginx + SSL)

```bash
scp -r web/ user@your-vps:/var/www/mtdey/
ssh user@your-vps
sudo bash deploy.sh mtdey.your-domain.com
```

`deploy.sh` installs nginx and certbot if missing, syncs `web/` to `/var/www/mtdey`, writes the site config (long-lived caching for static assets, `no-cache` for HTML, gzip) and obtains a Let's Encrypt certificate.

### Run locally

```bash
cd web
python3 -m http.server 8080
# open http://localhost:8080
```

Any static file server works; there is no build or dependency install step.

## Configuration

| Constant | Location | Purpose |
|---|---|---|
| `CFG.providers` | `web/app.js` | Catalog / search / stream providers (primary + fallback) |
| `CFG.perPage` | `web/app.js` | Grid page size for load-more |
| `CFG.heroCount`, `CFG.heroRotate` | `web/app.js` | Hero size and rotation interval (ms) |
| `CFG.playTimeout` | `web/app.js` | Seconds-to-first-frame budget before a source is declared dead (ms) |
| `CFG.speeds` | `web/app.js` | Playback-speed chips |
| `CFG.skipIntroSec` | `web/app.js` | Seconds jumped by the skip-intro button |
| `CFG.nextCountdown` | `web/app.js` | Auto-next countdown length (s) |
| `CDN` | `web/app.js` | Base URL for relative poster paths |
| `HIST.KEY`, `HIST.MAX` | `web/app.js` | localStorage key and history cap |
| Save interval | `web/app.js` | Search for `now - (PL.lastSave || 0) < 5000` to change the 5 s cadence |

Cache busting: bump the `?v=` query on `style.css` / `app.js` in `index.html` when shipping changes.

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Grid of posters with no images | Poster CDN changed its path scheme — check the `img()` helper and `CDN` constant |
| Black screen on play | The stream CDN is blocking your network; try mobile data or "Switch server" |
| Blank page, no movies | Primary API is down — the code falls back to provider 2; if both are dead, replace the domains in `CFG.providers` |
| "Continue" rail missing | The browser blocks `localStorage` (private mode), or the episode plays via embed iframe (no progress tracking) |
| Code changes not visible | Bump the `?v=` cache-buster on `style.css` / `app.js` in `index.html` |
| Movie titles showing Chinese text | The provider lacks a Vietnamese title for that title — not a site bug |

## Limitations

- No video is stored or transcoded anywhere; when a provider removes a title, that title disappears.
- No accounts — watch history lives only on the device it was made on.
- Content availability and legality are the responsibility of the third-party providers.

## License

Released under the [MIT License](LICENSE).
hls.js is vendored under the [Apache License 2.0](https://github.com/video-dev/hls.js/blob/master/LICENSE).
