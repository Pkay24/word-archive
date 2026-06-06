import { useState, useEffect, useCallback } from 'react';
import Game from './Game';
import { indexForToday, clamp } from './date';

// Resolve the current URL to a puzzle.
//   /p/247  -> puzzle #247 (explicit, timezone-independent). This is what every
//              shared link looks like, so a friend always lands on the exact
//              same word regardless of their timezone.
//   / or /daily -> today's daily (resolved on the opener's device per date.js).
function parseLocation() {
  const m = window.location.pathname.match(/^\/p\/(\d+)\/?$/);
  if (m) return { index: clamp(parseInt(m[1], 10) - 1), isDaily: false };
  return { index: indexForToday(), isDaily: true };
}

export default function App() {
  const [route, setRoute] = useState(parseLocation);

  // Back/forward navigation.
  useEffect(() => {
    const onPop = () => setRoute(parseLocation());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const onNavigate = useCallback((i) => {
    const idx = clamp(i);
    window.history.pushState({}, '', `/p/${idx + 1}`);
    setRoute({ index: idx, isDaily: false });
  }, []);

  const onDaily = useCallback(() => {
    window.history.pushState({}, '', '/');
    setRoute({ index: indexForToday(), isDaily: true });
  }, []);

  return (
    <Game
      key={route.index}
      index={route.index}
      isDaily={route.isDaily}
      onNavigate={onNavigate}
      onDaily={onDaily}
    />
  );
}
