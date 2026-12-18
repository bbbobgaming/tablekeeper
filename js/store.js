// App state, saved to this device's localStorage.
//
// Several tabs can be open at once (e.g. a DM tab and a player tab while testing).
// Each tab "owns" the game it has open: when saving, it re-reads what other tabs saved
// and only overwrites its own game (and that game's character), plus anything it created
// or renamed. The open game is remembered per tab.
const KEY = 'tablekeeper.v1';
const TAB_KEY = 'tablekeeper.tab.activeGame';

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

/* ---------- Tiny event bus ---------- */
const bus = new EventTarget();
export const emit = (type, detail) => bus.dispatchEvent(new CustomEvent(type, { detail }));
export const on = (type, fn) => bus.addEventListener(type, (e) => fn(e.detail));

const emptyCombat = () => ({ round: 1, activeId: null, list: [] });

const defaults = () => ({
  version: 2,
  games: [],
  activeGameId: null,
  characters: [],
  homebrew: [], // Item Workshop items (this device, all games)
  adventures: [], // Adventure Workshop adventures (this device, all games)
  bestiary: [], // saved monsters for your adventures
  history: [],
  diceMode: 'normal',
});

/** A saved game. role: 'dm' | 'player'. A player game owns one character (charId). */
export function newGame({ name, role }) {
  const now = Date.now();
  return {
    id: uid(), name, role, createdAt: now, playedAt: now, scene: 'none', charId: null, combat: emptyCombat(),
    room: null, // table code when connected
    clientId: uid(), // stable id for this player at the DM's table
    players: {}, // DM: what each connected player last reported
    unstable: false, // DM: unknown power switch
  };
}

/**
 * Upgrade data saved by version 1 (no games) so nothing is lost.
 * Safe to run every load: any character without a game gets its own player game,
 * and a leftover version-1 combat becomes a DM game.
 */
function migrate(s) {
  s.games = Array.isArray(s.games) ? s.games : [];
  const owned = new Set(s.games.map((g) => g.charId).filter(Boolean));
  for (const c of s.characters || []) {
    if (owned.has(c.id)) continue;
    const g = newGame({ name: `${c.name || 'My'}’s adventure`, role: 'player' });
    g.charId = c.id;
    s.games.push(g);
  }
  if (s.combat) {
    if (s.combat.list?.length) {
      const g = newGame({ name: 'My encounter', role: 'dm' });
      g.combat = s.combat;
      s.games.push(g);
    }
    delete s.combat;
  }
  for (const g of s.games) {
    g.clientId = g.clientId || uid();
    g.players = g.players || {};
    delete g.tableDice;
  }
  delete s.activeCharId;
  s.version = 2;
  return s;
}

function readStored() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return saved ? migrate({ ...defaults(), ...saved }) : null;
  } catch {
    return null;
  }
}

export const state = readStored() || defaults();
{
  const tabGame = sessionStorage.getItem(TAB_KEY);
  if (tabGame !== null) state.activeGameId = tabGame || null;
  if (!state.games.some((g) => g.id === state.activeGameId)) state.activeGameId = null;
}

export function activeGame() {
  return state.games.find((g) => g.id === state.activeGameId) || null;
}

/* ---------- Ownership tracking for multi-tab saving ---------- */
const touched = new Set();
const deleted = new Set();
/** Mark a game or character as changed by this tab (so this tab's copy wins). */
export const touch = (id) => { if (id) { touched.add(id); deleted.delete(id); } }; // saved again: no longer deleted
export const markDeleted = (id) => { if (id) { deleted.add(id); touched.delete(id); } };

function mergeList(mine, theirs, own) {
  const out = theirs.filter((x) => !deleted.has(x.id)).map((x) => (own.has(x.id) ? (mine.find((m) => m.id === x.id) || x) : x));
  for (const m of mine) if (own.has(m.id) && !deleted.has(m.id) && !out.some((x) => x.id === m.id)) out.push(m);
  return out;
}

/** Combine what other tabs saved with what this tab owns. */
function mergeStored() {
  const latest = readStored();
  if (!latest) return;
  const own = new Set(touched);
  const g = activeGame();
  if (g) { own.add(g.id); if (g.charId) own.add(g.charId); }
  state.games = mergeList(state.games, latest.games, own);
  state.characters = mergeList(state.characters, latest.characters, own);
  state.homebrew = mergeList(state.homebrew || [], latest.homebrew || [], own);
  state.adventures = mergeList(state.adventures || [], latest.adventures || [], own);
  state.bestiary = mergeList(state.bestiary || [], latest.bestiary || [], own);
  const seen = new Set();
  state.history = [...state.history, ...latest.history]
    .filter((r) => (seen.has(r.id) ? false : seen.add(r.id)))
    .sort((a, b) => b.at - a.at)
    .slice(0, 300);
}

let timer = null;
function flush() {
  clearTimeout(timer);
  timer = null;
  try {
    mergeStored();
    localStorage.setItem(KEY, JSON.stringify(state));
    sessionStorage.setItem(TAB_KEY, state.activeGameId || '');
    touched.clear();
  } catch (e) {
    console.error('Could not save', e);
  }
}

/** Save soon (debounced so typing doesn't write on every keystroke). */
export function save() {
  clearTimeout(timer);
  timer = setTimeout(flush, 200);
  emit('saved');
}

/** Remember which game this tab has open. */
export function setActiveGame(id) {
  state.activeGameId = id;
  sessionStorage.setItem(TAB_KEY, id || '');
  save();
}

addEventListener('pagehide', () => timer && flush());
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && timer && flush());

// Another tab saved: take in its changes (keeping our own game) and refresh lists.
addEventListener('storage', (e) => {
  if (e.key !== KEY) return;
  mergeStored();
  emit('refresh', 'games');
});
