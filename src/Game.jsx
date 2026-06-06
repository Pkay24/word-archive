import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { HelpCircle, BarChart3, Calendar, X, ChevronLeft, ChevronRight, Shuffle, Share2, Moon, Sun, Home } from 'lucide-react';
import { ANSWERS, VALID, MAX_INDEX } from './words';
import { dateForIndex, isoForIndex, indexForIso, clamp } from './date';
import { loadJSON, saveJSON } from './storage';

/* proper Wordle evaluation with correct duplicate-letter handling */
function evaluate(guess, answer) {
  const res = Array(5).fill('absent');
  const counts = {};
  for (const ch of answer) counts[ch] = (counts[ch] || 0) + 1;
  for (let i = 0; i < 5; i++) if (guess[i] === answer[i]) { res[i] = 'correct'; counts[guess[i]]--; }
  for (let i = 0; i < 5; i++) {
    if (res[i] === 'correct') continue;
    if (counts[guess[i]] > 0) { res[i] = 'present'; counts[guess[i]]--; }
  }
  return res;
}

const WIN_MSG = ['Genius', 'Magnificent', 'Impressive', 'Splendid', 'Great', 'Phew'];
const KEYS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const EMPTY_STATS = { played: 0, wins: 0, streak: 0, maxStreak: 0, dist: [0, 0, 0, 0, 0, 0] };

export default function Game({ index, isDaily, onNavigate, onDaily }) {
  const [theme, setTheme] = useState('dark');
  const [guesses, setGuesses] = useState([]);
  const [evals, setEvals] = useState([]);
  const [cur, setCur] = useState('');
  const [status, setStatus] = useState('playing');
  const [lockedCount, setLockedCount] = useState(0);
  const [revealRow, setRevealRow] = useState(-1);
  const [revealCol, setRevealCol] = useState(0);
  const [shakeRow, setShakeRow] = useState(-1);
  const [toast, setToast] = useState('');
  const [modal, setModal] = useState(null);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [recorded, setRecorded] = useState(false);

  const answer = ANSWERS[index];
  const toastTimer = useRef(null);

  const showToast = useCallback((msg, ms = 1400) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), ms);
  }, []);

  useEffect(() => { loadJSON('stats', EMPTY_STATS).then(setStats); }, []);

  // load saved per-puzzle state whenever the puzzle changes
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const saved = await loadJSON('p:' + index, null);
      if (cancelled) return;
      if (saved) {
        setGuesses(saved.guesses);
        setEvals(saved.guesses.map((g) => evaluate(g, ANSWERS[index])));
        setStatus(saved.status);
        setLockedCount(saved.guesses.length);
        setRecorded(true);
      } else {
        setGuesses([]); setEvals([]); setStatus('playing'); setLockedCount(0); setRecorded(false);
      }
      setCur(''); setRevealRow(-1); setRevealCol(0); setModal(null);
    })();
    return () => { cancelled = true; };
  }, [index]);

  useEffect(() => {
    if (revealRow < 0) return;
    if (revealCol < 5) {
      const t = setTimeout(() => setRevealCol((c) => c + 1), 320);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => finalizeRow(), 360);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealRow, revealCol]);

  function finalizeRow() {
    const rowIdx = revealRow;
    setLockedCount(rowIdx + 1);
    setRevealRow(-1); setRevealCol(0);
    const won = guesses[rowIdx] === answer;
    const lost = !won && guesses.length >= 6;
    if (won || lost) {
      const finalStatus = won ? 'won' : 'lost';
      setStatus(finalStatus);
      saveJSON('p:' + index, { guesses, status: finalStatus });
      if (!recorded) {
        setRecorded(true);
        setStats((s) => {
          const next = {
            played: s.played + 1,
            wins: s.wins + (won ? 1 : 0),
            streak: won ? s.streak + 1 : 0,
            maxStreak: won ? Math.max(s.maxStreak, s.streak + 1) : s.maxStreak,
            dist: won ? s.dist.map((v, i) => (i === guesses.length - 1 ? v + 1 : v)) : s.dist,
          };
          saveJSON('stats', next);
          return next;
        });
      }
      setTimeout(() => { if (won) showToast(WIN_MSG[guesses.length - 1], 2000); else showToast(answer.toUpperCase(), 3000); }, 200);
      setTimeout(() => setModal('stats'), won ? 1600 : 1700);
    } else {
      saveJSON('p:' + index, { guesses, status: 'playing' });
    }
  }

  const onChar = useCallback((ch) => {
    if (status !== 'playing' || revealRow >= 0) return;
    setCur((c) => (c.length < 5 ? c + ch : c));
  }, [status, revealRow]);

  const onDelete = useCallback(() => {
    if (status !== 'playing' || revealRow >= 0) return;
    setCur((c) => c.slice(0, -1));
  }, [status, revealRow]);

  const onEnter = useCallback(() => {
    if (status !== 'playing' || revealRow >= 0) return;
    if (cur.length < 5) { setShakeRow(guesses.length); showToast('Not enough letters'); setTimeout(() => setShakeRow(-1), 600); return; }
    if (!VALID.has(cur)) { setShakeRow(guesses.length); showToast('Not in word list'); setTimeout(() => setShakeRow(-1), 600); return; }
    const newGuesses = [...guesses, cur];
    setGuesses(newGuesses);
    setEvals((e) => [...e, evaluate(cur, answer)]);
    setCur('');
    setRevealRow(newGuesses.length - 1);
    setRevealCol(0);
  }, [cur, guesses, status, revealRow, answer, showToast]);

  useEffect(() => {
    const handler = (e) => {
      if (modal) return;
      if (e.key === 'Enter') onEnter();
      else if (e.key === 'Backspace') onDelete();
      else if (/^[a-zA-Z]$/.test(e.key)) onChar(e.key.toLowerCase());
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onEnter, onDelete, onChar, modal]);

  const keyState = useMemo(() => {
    const m = {};
    const rank = { absent: 1, present: 2, correct: 3 };
    for (let r = 0; r < lockedCount; r++) {
      const g = guesses[r], ev = evals[r];
      if (!g || !ev) continue;
      for (let i = 0; i < 5; i++) {
        const c = g[i], st = ev[i];
        if (!m[c] || rank[st] > rank[m[c]]) m[c] = st;
      }
    }
    return m;
  }, [lockedCount, guesses, evals]);

  function tileFor(r, c) {
    if (r < lockedCount) return { letter: guesses[r][c], state: evals[r][c], reveal: false };
    if (r === revealRow) {
      if (c < revealCol) return { letter: guesses[r][c], state: evals[r][c], reveal: true };
      return { letter: guesses[r][c], state: 'tbd', reveal: false };
    }
    if (r === guesses.length && status === 'playing') {
      return { letter: cur[c] || '', state: cur[c] ? 'filled' : 'empty', reveal: false };
    }
    return { letter: '', state: 'empty', reveal: false };
  }

  const go = (i) => onNavigate(clamp(i));

  function share() {
    const dark = theme === 'dark';
    const sq = { correct: '🟩', present: '🟨', absent: dark ? '⬛' : '⬜' };
    const head = `Word Archive #${index + 1} ${status === 'won' ? guesses.length : 'X'}/6`;
    const grid = evals.map((row) => row.map((s) => sq[s]).join('')).join('\n');
    const link = `${window.location.origin}/p/${index + 1}`;
    const text = `${head}\n\n${grid}\n\n${link}`;
    if (navigator.share) {
      navigator.share({ text }).catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => showToast('Copied to clipboard')).catch(() => showToast('Copy failed'));
    } else {
      showToast('Sharing not supported');
    }
  }

  function copyLink() {
    const link = `${window.location.origin}/p/${index + 1}`;
    if (navigator.clipboard) navigator.clipboard.writeText(link).then(() => showToast('Link copied')).catch(() => showToast('Copy failed'));
    else showToast('Copy not supported');
  }

  const winPct = stats.played ? Math.round((stats.wins / stats.played) * 100) : 0;
  const maxDist = Math.max(1, ...stats.dist);

  return (
    <div className="wa-root" data-theme={theme}>
      <style>{CSS}</style>

      <header className="wa-header">
        <div className="wa-hgroup">
          <button className="wa-icon" onClick={() => setModal('help')} aria-label="How to play"><HelpCircle size={22} /></button>
          <button className="wa-icon" onClick={() => setModal('archive')} aria-label="Archive"><Calendar size={22} /></button>
        </div>
        <div className="wa-title">
          <h1>WORD ARCHIVE</h1>
          <span className="wa-sub">
            {isDaily && <span className="wa-pill">DAILY</span>}
            #{index + 1} · {dateForIndex(index)}
          </span>
        </div>
        <div className="wa-hgroup">
          {!isDaily && <button className="wa-icon" onClick={onDaily} aria-label="Today's puzzle"><Home size={22} /></button>}
          <button className="wa-icon" onClick={() => setModal('stats')} aria-label="Statistics"><BarChart3 size={22} /></button>
          <button className="wa-icon" onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))} aria-label="Theme">
            {theme === 'dark' ? <Sun size={22} /> : <Moon size={22} />}
          </button>
        </div>
      </header>

      <main className="wa-main">
        <div className="wa-board">
          {Array.from({ length: 6 }).map((_, r) => (
            <div key={r} className={'wa-row' + (shakeRow === r ? ' wa-shake' : '')}>
              {Array.from({ length: 5 }).map((_, c) => {
                const t = tileFor(r, c);
                return (
                  <div key={c} className={'wa-tile wa-' + t.state + (t.reveal ? ' wa-flip' : '') + (t.state === 'filled' ? ' wa-pop' : '')}>
                    <span>{(t.letter || '').toUpperCase()}</span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </main>

      <div className="wa-keyboard">
        {KEYS.map((row, ri) => (
          <div key={ri} className="wa-krow">
            {ri === 2 && <button className="wa-key wa-wide" onClick={onEnter}>Enter</button>}
            {row.split('').map((k) => (
              <button key={k} className={'wa-key wa-k-' + (keyState[k] || 'none')} onClick={() => onChar(k)}>{k}</button>
            ))}
            {ri === 2 && <button className="wa-key wa-wide" onClick={onDelete} aria-label="Delete">⌫</button>}
          </div>
        ))}
      </div>

      {toast && <div className="wa-toast">{toast}</div>}

      {modal && (
        <div className="wa-overlay" onClick={(e) => { if (e.target.classList.contains('wa-overlay')) setModal(null); }}>
          <div className="wa-modal">
            <button className="wa-close" onClick={() => setModal(null)}><X size={22} /></button>

            {modal === 'help' && (
              <div className="wa-mbody">
                <h2>How To Play</h2>
                <p className="wa-lead">Guess the hidden 5-letter word in 6 tries.</p>
                <ul className="wa-rules">
                  <li>Each guess must be a valid 5-letter word.</li>
                  <li>The color of the tiles changes to show how close your guess was.</li>
                </ul>
                <div className="wa-examples">
                  <ExampleRow word="CRANE" hi={0} hiState="correct" note={<><b>C</b> is in the word and in the correct spot.</>} />
                  <ExampleRow word="MOIST" hi={1} hiState="present" note={<><b>O</b> is in the word but in the wrong spot.</>} />
                  <ExampleRow word="LUCKY" hi={3} hiState="absent" note={<><b>K</b> is not in the word in any spot.</>} />
                </div>
                <p className="wa-foot">A fan-made archive that plays like the classic daily word game. Words follow the original release order — puzzle #1 is the first ever, June 19 2021. A new daily puzzle unlocks each day; the archive lets you play any past puzzle.</p>
              </div>
            )}

            {modal === 'stats' && (
              <div className="wa-mbody">
                <h2>Statistics</h2>
                <div className="wa-statgrid">
                  <Stat n={stats.played} l="Played" />
                  <Stat n={winPct} l="Win %" />
                  <Stat n={stats.streak} l="Current Streak" />
                  <Stat n={stats.maxStreak} l="Max Streak" />
                </div>
                <h3>Guess Distribution</h3>
                <div className="wa-dist">
                  {stats.dist.map((v, i) => {
                    const hot = status === 'won' && guesses.length - 1 === i;
                    return (
                      <div key={i} className="wa-distrow">
                        <span className="wa-distn">{i + 1}</span>
                        <div className="wa-bar" style={{ width: `${Math.max(7, (v / maxDist) * 100)}%`, background: hot ? 'var(--correct)' : 'var(--key)' }}>{v}</div>
                      </div>
                    );
                  })}
                </div>
                {(status === 'won' || status === 'lost') && (
                  <div className="wa-share">
                    <div className="wa-nextwrap">
                      <button className="wa-next" onClick={() => go(index + 1)} disabled={index >= MAX_INDEX}>Next <ChevronRight size={18} /></button>
                    </div>
                    <button className="wa-sharebtn" onClick={share}>Share <Share2 size={18} /></button>
                  </div>
                )}
              </div>
            )}

            {modal === 'archive' && (
              <ArchivePanel
                index={index}
                go={go}
                onToday={onDaily}
                onRandom={() => go(Math.floor(Math.random() * (MAX_INDEX + 1)))}
                copyLink={copyLink}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ExampleRow({ word, hi, hiState, note }) {
  return (
    <div className="wa-ex">
      <div className="wa-row wa-exrow">
        {word.split('').map((ch, i) => (
          <div key={i} className={'wa-tile wa-small ' + (i === hi ? 'wa-' + hiState : 'wa-tbd')}><span>{ch}</span></div>
        ))}
      </div>
      <p>{note}</p>
    </div>
  );
}

function Stat({ n, l }) {
  return (<div className="wa-stat"><div className="wa-statn">{n}</div><div className="wa-statl">{l}</div></div>);
}

function ArchivePanel({ index, go, onToday, onRandom, copyLink }) {
  const [num, setNum] = useState(index + 1);
  const [iso, setIso] = useState(isoForIndex(index));
  useEffect(() => { setNum(index + 1); setIso(isoForIndex(index)); }, [index]);
  return (
    <div className="wa-mbody">
      <h2>Puzzle Archive</h2>
      <p className="wa-lead">Play any puzzle from {dateForIndex(0)} onward. Share a link to challenge a friend to the exact same puzzle.</p>

      <div className="wa-navrow">
        <button className="wa-navbtn" onClick={() => go(index - 1)} disabled={index <= 0}><ChevronLeft size={18} /> Prev</button>
        <div className="wa-curnum">#{index + 1}</div>
        <button className="wa-navbtn" onClick={() => go(index + 1)} disabled={index >= MAX_INDEX}>Next <ChevronRight size={18} /></button>
      </div>

      <div className="wa-quick">
        <button className="wa-qbtn" onClick={onToday}><Calendar size={16} /> Daily</button>
        <button className="wa-qbtn" onClick={onRandom}><Shuffle size={16} /> Random</button>
        <button className="wa-qbtn" onClick={copyLink}><Share2 size={16} /> Link</button>
      </div>

      <div className="wa-field">
        <label>By puzzle number</label>
        <div className="wa-inline">
          <input type="number" min={1} max={MAX_INDEX + 1} value={num} onChange={(e) => setNum(e.target.value)} />
          <button className="wa-go" onClick={() => go((parseInt(num, 10) || 1) - 1)}>Go</button>
        </div>
      </div>

      <div className="wa-field">
        <label>By date</label>
        <div className="wa-inline">
          <input type="date" min={isoForIndex(0)} max={isoForIndex(MAX_INDEX)} value={iso} onChange={(e) => setIso(e.target.value)} />
          <button className="wa-go" onClick={() => go(indexForIso(iso))}>Go</button>
        </div>
      </div>
      <p className="wa-foot">{MAX_INDEX + 1} puzzles available.</p>
    </div>
  );
}

const CSS = `
.wa-root{--bg:#121213;--text:#fff;--muted:#818384;--border:#3a3a3c;--filled:#565758;--correct:#538d4e;--present:#b59f3b;--absent:#3a3a3c;--key:#818384;--keytext:#fff;--overlay:rgba(0,0,0,.6);--panel:#1a1a1b;
  min-height:100%;background:var(--bg);color:var(--text);display:flex;flex-direction:column;flex:1;font-family:'Libre Franklin',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;-webkit-font-smoothing:antialiased;user-select:none;}
.wa-root[data-theme=light]{--bg:#fff;--text:#1a1a1b;--muted:#787c7e;--border:#d3d6da;--filled:#878a8c;--correct:#6aaa64;--present:#c9b458;--absent:#787c7e;--key:#d3d6da;--keytext:#1a1a1b;--overlay:rgba(0,0,0,.4);--panel:#fff;}
.wa-header{display:flex;align-items:center;justify-content:space-between;padding:8px 14px;border-bottom:1px solid var(--border);}
.wa-hgroup{display:flex;gap:2px;flex:1;align-items:center;}
.wa-hgroup:last-child{justify-content:flex-end;}
.wa-title{text-align:center;}
.wa-title h1{margin:0;font-size:clamp(20px,5vw,30px);font-weight:800;letter-spacing:.16em;line-height:1;}
.wa-sub{font-size:11px;color:var(--muted);letter-spacing:.04em;display:inline-flex;align-items:center;gap:6px;}
.wa-pill{background:var(--correct);color:#fff;font-weight:800;font-size:9px;padding:2px 6px;border-radius:4px;letter-spacing:.08em;}
.wa-icon{background:none;border:none;color:var(--text);cursor:pointer;padding:6px;border-radius:6px;display:flex;}
.wa-icon:hover{background:var(--border);}
.wa-main{flex:1;display:flex;align-items:center;justify-content:center;padding:14px;}
.wa-board{display:grid;grid-template-rows:repeat(6,1fr);gap:5px;}
.wa-row{display:grid;grid-template-columns:repeat(5,1fr);gap:5px;}
.wa-tile{width:60px;height:60px;display:flex;align-items:center;justify-content:center;font-size:30px;font-weight:800;text-transform:uppercase;border:2px solid var(--border);box-sizing:border-box;color:var(--text);}
.wa-small{width:42px;height:42px;font-size:21px;}
.wa-filled{border-color:var(--filled);}
.wa-tbd{border-color:var(--filled);}
.wa-correct{background:var(--correct);border-color:var(--correct);color:#fff;}
.wa-present{background:var(--present);border-color:var(--present);color:#fff;}
.wa-absent{background:var(--absent);border-color:var(--absent);color:#fff;}
.wa-flip{animation:waflip .55s ease forwards;}
.wa-pop{animation:wapop .1s ease;}
@keyframes wapop{0%{transform:scale(.9)}50%{transform:scale(1.08)}100%{transform:scale(1)}}
@keyframes waflip{0%{transform:rotateX(0)}50%{transform:rotateX(-90deg)}100%{transform:rotateX(0)}}
.wa-shake{animation:washake .55s ease;}
@keyframes washake{10%,90%{transform:translateX(-2px)}20%,80%{transform:translateX(4px)}30%,50%,70%{transform:translateX(-7px)}40%,60%{transform:translateX(7px)}}
.wa-keyboard{padding:0 6px 16px;max-width:500px;width:100%;margin:0 auto;box-sizing:border-box;}
.wa-krow{display:flex;justify-content:center;gap:6px;margin-bottom:6px;}
.wa-key{flex:1;min-width:0;height:54px;border:none;border-radius:5px;background:var(--key);color:var(--keytext);font-size:14px;font-weight:700;text-transform:uppercase;cursor:pointer;transition:transform .05s;}
.wa-key:active{transform:scale(.94);}
.wa-wide{flex:1.5;font-size:12px;}
.wa-k-correct{background:var(--correct);color:#fff;}
.wa-k-present{background:var(--present);color:#fff;}
.wa-k-absent{background:var(--absent);color:#fff;}
.wa-toast{position:fixed;top:64px;left:50%;transform:translateX(-50%);background:var(--text);color:var(--bg);padding:13px 20px;border-radius:6px;font-weight:700;font-size:14px;z-index:50;animation:wafade .2s ease;box-shadow:0 4px 16px rgba(0,0,0,.3);text-align:center;}
@keyframes wafade{from{opacity:0;transform:translateX(-50%) translateY(-6px)}to{opacity:1}}
.wa-overlay{position:fixed;inset:0;background:var(--overlay);display:flex;align-items:center;justify-content:center;z-index:60;padding:16px;}
.wa-modal{background:var(--panel);border:1px solid var(--border);border-radius:12px;max-width:420px;width:100%;max-height:88vh;overflow-y:auto;position:relative;box-shadow:0 12px 40px rgba(0,0,0,.5);}
.wa-close{position:absolute;top:12px;right:12px;background:none;border:none;color:var(--text);cursor:pointer;padding:4px;z-index:2;}
.wa-mbody{padding:26px 26px 30px;}
.wa-mbody h2{margin:0 0 4px;font-size:16px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;text-align:center;}
.wa-mbody h3{font-size:13px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;text-align:center;margin:22px 0 10px;}
.wa-lead{text-align:center;color:var(--text);font-size:14px;margin:6px 0 16px;line-height:1.45;}
.wa-rules{font-size:14px;line-height:1.5;padding-left:18px;margin:0 0 18px;color:var(--text);}
.wa-rules li{margin-bottom:6px;}
.wa-examples{border-top:1px solid var(--border);border-bottom:1px solid var(--border);padding:14px 0;}
.wa-ex{margin-bottom:12px;}
.wa-exrow{display:flex;gap:4px;margin-bottom:6px;}
.wa-ex p{font-size:13px;margin:0;}
.wa-foot{font-size:12px;color:var(--muted);margin-top:16px;line-height:1.5;text-align:center;}
.wa-statgrid{display:flex;justify-content:center;gap:8px;margin:14px 0;}
.wa-stat{text-align:center;flex:1;}
.wa-statn{font-size:30px;font-weight:700;}
.wa-statl{font-size:11px;color:var(--muted);line-height:1.2;}
.wa-dist{display:flex;flex-direction:column;gap:5px;max-width:300px;margin:0 auto;}
.wa-distrow{display:flex;align-items:center;gap:8px;font-size:13px;}
.wa-distn{width:10px;font-weight:700;}
.wa-bar{color:#fff;text-align:right;padding:2px 8px;font-weight:700;font-size:12px;border-radius:2px;min-width:22px;box-sizing:border-box;transition:width .4s ease;}
.wa-share{display:flex;align-items:center;gap:14px;margin-top:24px;border-top:1px solid var(--border);padding-top:20px;}
.wa-nextwrap{flex:1;}
.wa-next{display:flex;align-items:center;gap:6px;background:none;border:none;color:var(--text);font-weight:700;font-size:15px;cursor:pointer;text-transform:uppercase;letter-spacing:.04em;}
.wa-next:disabled{color:var(--muted);cursor:default;}
.wa-sharebtn{display:flex;align-items:center;gap:8px;background:var(--correct);color:#fff;border:none;padding:12px 22px;border-radius:24px;font-weight:800;font-size:15px;cursor:pointer;text-transform:uppercase;letter-spacing:.04em;}
.wa-navrow{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:18px 0;}
.wa-navbtn{display:flex;align-items:center;gap:4px;background:var(--key);color:var(--keytext);border:none;padding:10px 12px;border-radius:8px;font-weight:700;font-size:13px;cursor:pointer;}
.wa-navbtn:disabled{opacity:.4;cursor:default;}
.wa-curnum{font-size:24px;font-weight:800;}
.wa-quick{display:flex;gap:8px;margin-bottom:18px;}
.wa-qbtn{flex:1;display:flex;align-items:center;justify-content:center;gap:6px;background:none;border:1px solid var(--border);color:var(--text);padding:11px 6px;border-radius:8px;font-weight:700;font-size:13px;cursor:pointer;}
.wa-qbtn:hover{border-color:var(--filled);}
.wa-field{margin-bottom:16px;}
.wa-field label{display:block;font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:.05em;margin-bottom:6px;}
.wa-inline{display:flex;gap:8px;}
.wa-inline input{flex:1;background:var(--bg);border:1px solid var(--border);color:var(--text);padding:10px 12px;border-radius:8px;font-size:15px;font-family:inherit;min-width:0;}
.wa-go{background:var(--text);color:var(--bg);border:none;padding:0 18px;border-radius:8px;font-weight:800;cursor:pointer;}
@media(max-width:420px){.wa-tile{width:52px;height:52px;font-size:26px;}.wa-key{height:50px;}}
@media(max-width:340px){.wa-tile{width:46px;height:46px;font-size:22px;}}
`;
