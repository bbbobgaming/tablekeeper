// Live table session: connects the DM's game with the players' games.
//
// DM -> players: welcome, scene, whose turn it is, trait triggers, unknown power on/off and re-rolls.
// Players -> DM: character summary (HP, AC, traits, slots…), each roll as it starts, and the result.
import { save, activeGame, on, emit, uid } from './store.js';
import { createHost, createGuest, makeCode } from './net.js';
import * as Dice from './dice.js';
import { activeChar, initMod } from './character.js';
import { traitByKey, effectText } from './traits.js';
import { items, addItem, removeItem, itemLine } from './items.js';
import { showToast, toast, esc } from './ui.js';

let host = null;
let guest = null;
let gameId = null;
let status = 'off'; // off | connecting | online | open | local-only | code-busy | closed
let unstable = false; // player: the DM has unknown power switched on
let live = null; // player: the roll the DM may still step into { rid, intervened, settled, faces, resolve }
let turn = null; // player: last turn message
let wakeLock = null;

export const isHost = () => !!host;
export const isGuest = () => !!guest;
export const currentTurn = () => turn;
export const tableStatus = () => status;
export const isPlayerOnline = (id) => !!host?.isOnline(id);
export const playerVia = (id) => host?.via(id) || null;

/* ---------- Status dot in the app bar ---------- */
function setStatus(s) {
  status = s;
  const dot = document.getElementById('net-dot');
  if (dot) {
    const g = activeGame();
    dot.hidden = !g?.room;
    const online = s === 'online' || s === 'open' || s === 'local-only';
    dot.className = `net-dot ${online ? 'on' : s === 'connecting' || s === 'code-busy' ? 'wait' : 'off'}`;
    dot.title = {
      online: guest?.via === 'local' ? 'Connected (same device)' : 'Connected to the DM',
      open: `Table open · code ${g?.room}`,
      'local-only': 'Table open on this device only (other devices can’t reach it right now)',
      connecting: 'Connecting to the table…',
      'code-busy': 'Opening the table…',
      closed: 'The DM closed the table',
      off: '',
    }[s] || '';
  }
  emit('refresh', 'scene');
  emit('refresh', 'party');
}

/* ---------- Keep the screen awake while at the table ---------- */
async function keepAwake(onOff) {
  try {
    if (onOff && 'wakeLock' in navigator && document.visibilityState === 'visible' && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!onOff && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch { /* not allowed right now */ }
}
document.addEventListener('visibilitychange', () => { if (host || guest) keepAwake(true); });

/* ---------- Start / stop ---------- */

/** Called whenever the open game changes: connect, reconnect or disconnect as needed. */
export function ensure(g) {
  if (!g) { stop(); return; }
  const wanted = g.room ? `${g.id}:${g.room}` : null;
  if (gameId === wanted) return;
  stop();
  if (!wanted) return;
  gameId = wanted;
  if (g.role === 'dm') startHost(g); else startGuest(g);
}

function stop() {
  host?.close();
  guest?.close();
  host = null;
  guest = null;
  gameId = null;
  turn = null;
  unstable = false;
  live = null;
  keepAwake(false);
  setStatus('off');
}

/* ================= DM side ================= */

export function openTable() {
  const g = activeGame();
  if (!g.room) g.room = makeCode();
  save();
  ensure(g);
}

export function closeTable() {
  const g = activeGame();
  g.room = null;
  save();
  ensure(g);
}

function startHost(g) {
  setStatus('code-busy');
  host = createHost(g.room, {
    onJoin: (id) => { host.send(id, welcome(id)); emitParty(); },
    onLeave: () => emitParty(),
    onStatus: (s) => setStatus(s),
    onMessage: (id, msg) => hostMessage(id, msg),
  });
  setStatus('open');
  keepAwake(true);
}

function welcome(id) {
  const g = activeGame();
  return { t: 'welcome', game: g.name, scene: g.scene, time: g.time || 'day', turn: turnFor(id), unstable: !!g.unstable, narration: g.narration || null };
}

function turnFor(id) {
  const c = activeGame().combat;
  const cur = c.list.find((x) => x.id === c.activeId);
  if (!cur) return { t: 'turn', active: false };
  const order = c.list.map((x) => x.name);
  return { t: 'turn', active: true, yours: cur.clientId === id, name: cur.name, round: c.round, order };
}

function emitParty() { emit('refresh', 'party'); }

function hostMessage(id, msg) {
  const g = activeGame();
  if (!g || g.role !== 'dm') return;
  const p = (g.players[id] = g.players[id] || { rolls: [] });
  if (msg.t === 'hello' || msg.t === 'state') {
    if (msg.summary) Object.assign(p, msg.summary, { lastSeen: Date.now() });
    // Keep linked combatants in step with the player's own sheet.
    const linked = g.combat.list.find((x) => x.clientId === id);
    if (linked && msg.summary) {
      linked.name = msg.summary.name;
      linked.hp = msg.summary.hp.cur;
      linked.maxHp = msg.summary.hp.max;
      linked.ac = msg.summary.ac;
      emit('refresh', 'combat');
    }
    save();
    emitParty();
  } else if (msg.t === 'roll') {
    p.rolls = [msg.r, ...(p.rolls || [])].slice(0, 12);
    p.lastSeen = Date.now();
    save();
    emitParty();
  } else if (msg.t === 'rolling') {
    if (g.unstable) emit('rolling', { id, name: p.name || 'A player', rid: msg.rid, r: msg.r, ms: msg.ms });
  } else if (msg.t === 'settled') {
    emit('settled', { id, rid: msg.rid });
  } else if (msg.t === 'taken') {
    if (msg.item) {
      stash(g).items.push({ ...msg.item, qty: msg.qty, used: msg.used || 0, sid: uid() });
      toast(`${msg.item.name}${msg.qty > 1 ? ` ×${msg.qty}` : ''} is in your stash`);
    } else toast('That item was already gone');
    save();
    emitParty();
  } else if (msg.t === 'taken-coins') {
    const s2 = stash(g).coins;
    for (const [k, v] of Object.entries(msg.coins || {})) s2[k] = (s2[k] || 0) + v;
    toast(`Took ${coinText(msg.coins)}: it's in your stash`);
    save();
    emitParty();
  } else if (msg.t === 'intervene-ok') {
    emit('intervene-ok', { id, rid: msg.rid, ok: msg.ok });
  }
}

// DM changed the scene / the turn order: tell everyone.
on('scene', () => {
  if (!host) return;
  host.broadcast({ t: 'scene', id: activeGame().scene, time: activeGame().time || 'day' });
});
on('turn', () => {
  if (!host) return;
  const g = activeGame();
  for (const id of Object.keys(g.players)) if (host.isOnline(id)) host.send(id, turnFor(id));
});

/** DM: show read-aloud text on every player's Scene tab (null hides it). */
export function narrate(n) {
  const g = activeGame();
  g.narration = n ? { ...n, at: Date.now() } : null;
  save();
  host?.broadcast({ t: 'narrate', n: g.narration });
}

/** DM: switch unknown power on or off for the whole table. */
export function setUnstable(onOff) {
  const g = activeGame();
  g.unstable = !!onOff;
  save();
  host?.broadcast({ t: 'unstable', on: g.unstable });
  emitParty();
}

/** DM tapped Intervene on a player's roll. */
export function intervene(id, rid) {
  host?.send(id, { t: 'intervene', rid });
}

/** DM chose the faces (or null to let the roll stand). */
export function sendSurge(id, rid, faces) {
  host?.send(id, { t: 'surge', rid, faces });
}

/* ---------- Items and coins (DM) ---------- */

const COIN_KEYS = ['pp', 'gp', 'ep', 'sp', 'cp'];
export const coinText = (c) => COIN_KEYS.filter((k) => c?.[k]).map((k) => `${c[k]} ${k}`).join(', ') || 'nothing';

/** The DM's stash: items and coins taken from players, waiting to be sent on. */
export function stash(g = activeGame()) {
  g.stash = g.stash || { items: [], coins: {} };
  g.stash.coins = g.stash.coins || {};
  return g.stash;
}

const online = (id) => {
  if (host?.isOnline(id)) return true;
  toast(`${activeGame().players[id]?.name || 'That player'} isn’t connected right now`);
  return false;
};

export function giveItem(id, def, qty = 1, used = 0) {
  if (!online(id)) return false;
  host.send(id, { t: 'give', item: def, qty, used });
  return true;
}

export function takeItem(id, itemUid, qty = 1) {
  if (!online(id)) return false;
  host.send(id, { t: 'take', uid: itemUid, qty });
  return true;
}

export function giveCoins(id, coins) {
  if (!online(id)) return false;
  host.send(id, { t: 'coins', coins });
  return true;
}

export function takeCoins(id, coins) {
  if (!online(id)) return false;
  host.send(id, { t: 'take-coins', coins });
  return true;
}

/** Send something from the stash to a player. */
export function sendFromStash(id, sid, qty) {
  const st = stash();
  const it = st.items.find((x) => x.sid === sid);
  if (!it) return false;
  const n = Math.min(it.qty, Math.max(1, qty | 0));
  const { sid: _s, qty: _q, used, ...def } = it;
  if (!giveItem(id, def, n, used)) return false;
  it.qty -= n;
  if (it.qty <= 0) st.items = st.items.filter((x) => x !== it);
  save();
  emitParty();
  return true;
}

export function sendStashCoins(id, coins) {
  const st = stash().coins;
  const sendable = {};
  for (const k of COIN_KEYS) sendable[k] = Math.min(st[k] || 0, Math.max(0, coins[k] | 0));
  if (!Object.values(sendable).some(Boolean)) return false;
  if (!giveCoins(id, sendable)) return false;
  for (const k of COIN_KEYS) st[k] = (st[k] || 0) - sendable[k];
  save();
  emitParty();
  return true;
}

export function addToStash(def, qty = 1) {
  stash().items.push({ ...def, qty, used: 0, sid: uid() });
  save();
  emitParty();
}

export function discardFromStash(sid) {
  const st = stash();
  st.items = st.items.filter((x) => x.sid !== sid);
  save();
  emitParty();
}

export function forgetPlayer(id) {
  const g = activeGame();
  delete g.players[id];
  save();
  emitParty();
}

/* ================= Player side ================= */

export function joinTable(code) {
  const g = activeGame();
  g.room = code.trim().toUpperCase();
  save();
  ensure(g);
}

export function leaveTable() {
  const g = activeGame();
  g.room = null;
  save();
  ensure(g);
}

function summary() {
  const c = activeChar();
  if (!c) return null;
  return {
    name: c.name,
    cls: c.cls,
    level: c.level,
    race: c.race,
    concept: c.concept || '',
    hp: { ...c.hp },
    ac: c.ac,
    initMod: initMod(c),
    traits: (c.traits || []).map((t) => ({ key: t.key, active: !!t.active })),
    slots: c.slots.map((s) => ({ max: s.max, used: s.used })),
    death: { ...c.death },
    coins: { ...c.coins },
    items: items(c).map((i) => ({ uid: i.uid, id: i.id, base: i.base, armor: i.armor, rarity: i.rarity, name: i.name, qty: i.qty, type: i.type, equipped: !!i.equipped, line: itemLine(i) })),
  };
}

function startGuest(g) {
  turn = null;
  guest = createGuest(g.room, g.clientId, {
    onStatus: (s) => setStatus(s),
    onMessage: (msg) => guestMessage(msg),
  });
  guest.setHello({ summary: summary() });
  keepAwake(true);
}

function sendState() {
  if (!guest?.via) return;
  const s = summary();
  guest.setHello({ summary: s });
  guest.send({ t: 'state', summary: s });
}

let stateTimer = null;
on('saved', () => {
  if (!guest) return;
  clearTimeout(stateTimer);
  stateTimer = setTimeout(sendState, 400);
});

Dice.onRoll((r) => {
  if (!guest?.via) return;
  guest.send({
    t: 'roll',
    r: { label: r.label, expr: r.expr, total: r.total, natural: r.natural, notes: r.notes, mode: r.mode, surged: !!r.surged, realTotal: r.realTotal, at: r.at, faces: Dice.diceSides(r).length ? r.parts.filter((p) => p.die).flatMap((p) => p.rolls) : [] },
  });
});

function guestMessage(msg) {
  const g = activeGame();
  if (!g || g.role !== 'player') return;
  switch (msg.t) {
    case 'welcome':
      g.scene = msg.scene;
      g.time = msg.time || 'day';
      g.dmGame = msg.game;
      unstable = !!msg.unstable;
      g.narration = msg.narration || null;
      save();
      sendState();
      handleTurn(msg.turn);
      emit('refresh', 'scene');
      break;
    case 'scene':
      g.scene = msg.id;
      g.time = msg.time || 'day';
      save();
      emit('refresh', 'scene');
      break;
    case 'narrate': {
      const fresh = msg.n && msg.n.at !== g.narration?.at;
      g.narration = msg.n || null;
      save();
      emit('refresh', 'scene');
      if (fresh && document.body.dataset.view !== 'scene') showToast(`<b>📜 ${esc(msg.n.title)}</b><div class="rt-break muted">Your DM shared the story. Open the Scene tab to read it.</div>`, 'trait', 5000);
      break;
    }
    case 'unstable':
      unstable = !!msg.on;
      toast(unstable ? '✦ An unknown power watches over your dice…' : 'The unknown power has left');
      break;
    case 'intervene': {
      const ok = !!live && live.rid === msg.rid && !live.settled;
      if (ok) live.intervened = true;
      guest.send({ t: 'intervene-ok', rid: msg.rid, ok });
      break;
    }
    case 'surge':
      if (live && live.rid === msg.rid) {
        live.faces = Array.isArray(msg.faces) ? msg.faces : null;
        live.resolve?.(live.faces);
      }
      break;
    case 'turn':
      handleTurn(msg);
      break;
    case 'give': {
      const c = activeChar();
      if (!c || !msg.item?.name) break;
      const it = addItem(c, msg.item, Math.max(1, msg.qty | 0));
      if (msg.used) it.used = msg.used;
      save();
      showToast(`<div class="rt-label">Your DM gave you</div><div class="trait-pop" style="color:var(--gold-2)">${esc(msg.item.name)}${msg.qty > 1 ? ` ×${msg.qty}` : ''}</div><div class="rt-break">${esc(itemLine(msg.item) || msg.item.text || '')}</div><div class="rt-break muted">It’s in your Bag. Tap to close</div>`, 'give', 6000);
      navigator.vibrate?.(100);
      emit('refresh', 'character');
      break;
    }
    case 'take': {
      const c = activeChar();
      const before = c && items(c).find((i) => i.uid === msg.uid);
      const got = c ? removeItem(c, msg.uid, msg.qty) : null;
      guest.send({ t: 'taken', item: got?.def || null, qty: got?.qty || 0, used: got?.used || 0 });
      if (got) {
        save();
        toast(`Your DM took ${before.name}${got.qty > 1 ? ` ×${got.qty}` : ''}`, 3500);
        emit('refresh', 'character');
      }
      break;
    }
    case 'coins': case 'take-coins': {
      const c = activeChar();
      if (!c) break;
      const sign = msg.t === 'coins' ? 1 : -1;
      const moved = {};
      for (const [k, v] of Object.entries(msg.coins || {})) {
        const n = sign > 0 ? Math.max(0, v | 0) : Math.min(c.coins[k] || 0, Math.max(0, v | 0));
        c.coins[k] = (c.coins[k] || 0) + sign * n;
        if (n) moved[k] = n;
      }
      if (sign < 0) guest.send({ t: 'taken-coins', coins: moved });
      save();
      if (Object.keys(moved).length) toast(`${sign > 0 ? 'Your DM gave you' : 'Your DM took'} ${coinText(moved)}`, 3500);
      emit('refresh', 'character');
      break;
    }
    case 'trait': {
      const c = activeChar();
      const tr = c?.traits?.find((t) => t.key === msg.key);
      if (!tr) break;
      tr.active = !!msg.on;
      save();
      const def = traitByKey(msg.key);
      if (msg.on) showToast(`<div class="rt-label">The DM triggered your trait</div><div class="trait-pop">${esc(def.name)}</div><div class="rt-break">${esc(effectText(def))}</div>`, 'trait', 5000);
      else toast(`${def.name} wore off`);
      navigator.vibrate?.(120);
      emit('refresh', 'character');
      break;
    }
    default:
  }
}

function handleTurn(msg) {
  const prev = turn;
  turn = msg && msg.active ? msg : null;
  const isNew = turn?.yours && (!prev?.yours || prev.round !== turn.round || prev.name !== turn.name);
  if (isNew) yourTurnPopup();
  emit('refresh', 'scene');
}

function yourTurnPopup() {
  const c = activeChar();
  showToast(`<div class="turn-pop">⚔ Your turn!</div><div class="rt-break">${esc(c?.name || '')} · Round ${turn.round}</div><div class="rt-break muted">Tap to close</div>`, 'turn', 8000);
  navigator.vibrate?.([200, 100, 200]);
}

// Unknown power: tell the DM a roll has started; if they tap Intervene while the dice are
// still rolling, wait (visibly) for their numbers and surge the dice to them.
const wait = (ms) => new Promise((res) => setTimeout(res, ms));
const LATE_TAP_MS = 400; // a tap can take a moment to arrive
const DM_WAIT_MS = 45000; // give up if the DM never answers

Dice.setInterceptHook((r) => {
  if (!guest?.via || !unstable) return null;
  const me = { rid: uid(), intervened: false, settled: false, faces: undefined, resolve: null };
  live = me;
  guest.send({ t: 'rolling', rid: me.rid, ms: Dice.ROLL_MS, r: { label: r.label, expr: r.expr, total: r.total, mode: r.mode, natural: r.natural, parts: r.parts } });
  return {
    async landed() {
      await wait(LATE_TAP_MS);
      if (!me.intervened) {
        me.settled = true;
        guest?.send({ t: 'settled', rid: me.rid });
        if (live === me) live = null;
        return null;
      }
      Dice.stageBanner('✦ An unknown power is intervening… ✦', 'gather');
      navigator.vibrate?.(80);
      const faces = me.faces !== undefined ? me.faces : await new Promise((res) => {
        me.resolve = res;
        setTimeout(() => res(null), DM_WAIT_MS);
      });
      if (live === me) live = null;
      const ok = Array.isArray(faces) && faces.length === Dice.diceSides(r).length
        && faces.every((f, k) => Number.isInteger(f) && f >= 1 && f <= Dice.diceSides(r)[k]);
      if (!ok) Dice.stageBanner('The unknown power fades away.', '');
      return ok ? faces : null;
    },
  };
});
