# Word Archive — installable PWA

A daily 5-letter word puzzle plus a full archive of every past puzzle. Backend-free:
every puzzle's word is computed deterministically from its number, so it's identical
on every device with no server.

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173  (try /p/247 too)
npm run build      # production build into dist/
npm run preview    # serve the production build locally
```

Requires Node 18+.

## Deploy (gets you a shareable link)

Push to a Git repo and import it on **Vercel** or **Netlify** — zero config, the
included `vercel.json` / `public/_redirects` handle clean-path routing. You get a
live HTTPS URL; open it on a phone and "Add to Home Screen" to install it as an app
on iOS and Android.

For GitHub Pages (no SPA rewrites), switch links to hash style — see "Routing" below.

## How it works

**Deterministic puzzles.** Puzzle #1 = 2021-06-19. The word for puzzle *N* is
`ANSWERS[N-1]` from `src/words.js`, in the game's original release order. Same
number → same word, everywhere, forever. No randomness, no server, nothing to sync.

**Daily vs archive.**
- `/` → today's **Daily** puzzle, resolved on the device (see timezone note).
- `/p/247` → an explicit puzzle. Every **share link uses this form**, so a friend
  always lands on the exact same word no matter their timezone.

**Timezone behaviour.** Controlled by one switch in `src/date.js`:
- `DAILY_MODE = 'local'` (default) — the daily follows each player's local date;
  new puzzle at their local midnight. For a few hours around midnight, players in
  different timezones may be on numbers ±1 apart on the *cold* daily. Sharing is
  unaffected because shared links carry the explicit number.
- `DAILY_MODE = 'utc'` — everyone flips to the new daily at the same instant
  (00:00 UTC).

**Sharing.** The Share button outputs the spoiler-free emoji grid + a `/p/N` link.
Uses the native share sheet (`navigator.share`) on mobile, clipboard on desktop.

**Offline + installable.** `vite-plugin-pwa` precaches the whole build (including the
embedded word list), so it works fully offline once loaded and installs to the home
screen with its own icon and fullscreen launch.

**Storage.** Per-puzzle progress and aggregate stats live in `localStorage`
(`src/storage.js`), with an in-memory fallback if storage is blocked.

## Project layout

```
src/
  words.js     auto-generated word data (answers + valid-guess dictionary)
  date.js      epoch, puzzle<->date math, DAILY_MODE switch
  storage.js   localStorage with safe fallback
  Game.jsx     board, keyboard, animations, modals, sharing
  App.jsx      URL <-> puzzle routing (deep links)
  main.jsx     React entry
  index.css    global reset + safe-area handling
public/
  icon-192.png, icon-512.png, favicon.svg, _redirects
vite.config.js  PWA manifest + service worker
vercel.json     SPA rewrite for clean paths
```

## Routing

Default is clean paths (`/p/247`), which need the SPA rewrite (included for
Vercel/Netlify; Vite dev handles it automatically). To host somewhere without
rewrites (e.g. GitHub Pages), switch to hash routing: in `App.jsx` read
`window.location.hash` instead of `pathname`, and build share links as
`origin + '/#/p/' + n`.

## Notes

Fan-made archive that plays like the classic daily word game; not affiliated with
or endorsed by any commercial word game. Words follow the original release order.
Because the answer order was later reshuffled by the current publisher, recent
real-world dates may differ from that publisher's actual answer for the day.
