import { MAX_INDEX } from './words';

// Puzzle #1 (index 0) = 2021-06-19, anchored at UTC midnight.
export const EPOCH = Date.UTC(2021, 5, 19);
export const DAY = 86400000;

// ---------------------------------------------------------------------------
// Daily rollover behaviour.
//   'local' -> each user's daily puzzle follows THEIR local calendar date.
//              New puzzle appears at the player's local midnight. Recommended:
//              natural feel, and sharing is unaffected because shared links
//              always carry an explicit puzzle number (/p/N).
//   'utc'   -> every user worldwide flips to the new puzzle at the same instant
//              (00:00 UTC). Perfectly synchronised, but rolls over mid-day for
//              most of the world.
// This is the ONLY switch that affects timezone behaviour. Flip it and nothing
// else changes.
// ---------------------------------------------------------------------------
export const DAILY_MODE = 'local';

export const clamp = (i) => Math.max(0, Math.min(MAX_INDEX, i));

export function indexForToday() {
  if (DAILY_MODE === 'utc') {
    return clamp(Math.floor((Date.now() - EPOCH) / DAY));
  }
  const n = new Date();
  const t = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate());
  return clamp(Math.round((t - EPOCH) / DAY));
}

export function dateForIndex(i) {
  return new Date(EPOCH + i * DAY).toLocaleDateString(undefined, {
    year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC',
  });
}

export const isoForIndex = (i) => new Date(EPOCH + i * DAY).toISOString().slice(0, 10);

export function indexForIso(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return clamp(Math.round((Date.UTC(y, m - 1, d) - EPOCH) / DAY));
}
