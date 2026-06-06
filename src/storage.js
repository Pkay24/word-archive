// Persistence backed by localStorage (real browser env, unlike the in-chat
// prototype). Same promise-shaped API the component already used, so the call
// sites with await/.then keep working. All access is guarded: private-mode or
// disabled storage degrades to in-memory rather than throwing.

const mem = {};
const hasLS = (() => {
  try {
    const k = '__wa_test__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
})();

export const store = {
  get(k) {
    if (hasLS) {
      try {
        const v = localStorage.getItem(k);
        return Promise.resolve(v == null ? null : { value: v });
      } catch { /* fall through */ }
    }
    return Promise.resolve(k in mem ? { value: mem[k] } : null);
  },
  set(k, v) {
    if (hasLS) {
      try { localStorage.setItem(k, v); return Promise.resolve({ value: v }); } catch { /* fall through */ }
    }
    mem[k] = v;
    return Promise.resolve({ value: v });
  },
};

export async function loadJSON(k, fallback) {
  const r = await store.get(k);
  if (!r) return fallback;
  try { return JSON.parse(r.value); } catch { return fallback; }
}

export const saveJSON = (k, v) => store.set(k, JSON.stringify(v));
