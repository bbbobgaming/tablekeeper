// Dice engine, roll animation, and the dice panel (opened from the Scene tab).
import { state, save } from './store.js';
import { esc, toast, clamp } from './ui.js';

const MAX_DICE = 100;
const MAX_SIDES = 1000;
const HISTORY_MAX = 50;

/* ---------- Engine ---------- */

/** Fair random integer 1..n using the browser's crypto RNG. */
export function rnd(n) {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / n) * n;
  let x;
  do { crypto.getRandomValues(buf); x = buf[0]; } while (x >= limit);
  return (x % n) + 1;
}

/**
 * Parse "2d6+3", "d20", "4d6kh3", "1d20-1", "d%".
 * Returns [{sign, count, sides, keep}|{sign, value}].
 */
export function parse(expr) {
  const s = String(expr).toLowerCase().replace(/\s+/g, '');
  if (!s) throw new Error('Enter a roll, like 2d6+3');
  const re = /([+-]?)(?:(\d*)d(\d+|%)(?:(kh|kl)(\d+))?|(\d+))/y;
  const terms = [];
  let pos = 0;
  while (pos < s.length) {
    re.lastIndex = pos;
    const m = re.exec(s);
    if (!m || !m[0] || (pos > 0 && !m[1])) throw new Error(`Can't read "${expr}"`);
    const sign = m[1] === '-' ? -1 : 1;
    if (m[6] !== undefined) {
      terms.push({ sign, value: +m[6] });
    } else {
      const count = m[2] === '' ? 1 : +m[2];
      const sides = m[3] === '%' ? 100 : +m[3];
      if (count < 1 || count > MAX_DICE) throw new Error(`Use 1–${MAX_DICE} dice`);
      if (sides < 1 || sides > MAX_SIDES) throw new Error(`Dice need 1–${MAX_SIDES} sides`);
      const keep = m[4] ? { mode: m[4], n: clamp(+m[5], 1, count) } : null;
      terms.push({ sign, count, sides, keep });
    }
    pos = re.lastIndex;
  }
  return terms;
}

/** Which dice count: all of them, or the highest/lowest n. */
function keptOf(rolls, keep) {
  if (!keep) return rolls.map((_, i) => i);
  return rolls.map((v, i) => [v, i])
    .sort((a, b) => (keep.mode === 'kh' ? b[0] - a[0] : a[0] - b[0]))
    .slice(0, keep.n)
    .map((x) => x[1]);
}

/** Roll an expression. mode 'adv'/'dis' applies when the roll has exactly one plain d20. */
export function roll(expr, { mode = 'normal', label = '' } = {}) {
  const terms = parse(expr);
  const d20s = terms.filter((t) => t.sides === 20);
  const useMode = mode !== 'normal' && d20s.length === 1 && d20s[0].count === 1 && !d20s[0].keep;
  let total = 0;
  let natural = null;
  const parts = [];

  for (const t of terms) {
    if (t.value !== undefined) {
      total += t.sign * t.value;
      parts.push({ sign: t.sign, value: t.value });
      continue;
    }
    let count = t.count;
    let keep = t.keep;
    if (useMode && t.sides === 20) {
      count = 2;
      keep = { mode: mode === 'adv' ? 'kh' : 'kl', n: 1 };
    }
    const rolls = Array.from({ length: count }, () => rnd(t.sides));
    const kept = keptOf(rolls, keep);
    const sub = kept.reduce((s, i) => s + rolls[i], 0);
    total += t.sign * sub;
    if (t.sides === 20 && kept.length === 1) natural = rolls[kept[0]];
    parts.push({ sign: t.sign, die: `d${t.sides}`, rolls, kept, keep });
  }

  return {
    id: Date.now() + Math.random(),
    expr: String(expr).replace(/\s+/g, ''),
    label,
    mode: useMode ? mode : 'normal',
    total,
    parts,
    notes: [],
    natural: d20s.length === 1 ? natural : null,
    at: Date.now(),
  };
}

export function breakdownHTML(r) {
  return r.parts.map((p, idx) => {
    const sign = p.sign < 0 ? '− ' : idx ? '+ ' : '';
    if (p.value !== undefined) return `${sign}${p.value}`;
    const keptSet = new Set(p.kept);
    const dice = p.rolls.map((v, i) => (keptSet.has(i) ? `<b>${v}</b>` : `<s>${v}</s>`)).join(', ');
    return `${sign}${p.rolls.length}${p.die} [${dice}]`;
  }).join(' ');
}

export const flagOf = (r) => (r.natural === 20 ? 'crit' : r.natural === 1 ? 'fumble' : '');

/* ---------- Roll modifiers (character traits plug in here) ---------- */

let modifierProvider = null;
/** fn(ctx) => [{label, mod}] — ctx: {kind, ability, skill} */
export function setModifierProvider(fn) { modifierProvider = fn; }

/* ---------- Unknown power (the DM changes a player's roll) ---------- */

let interceptHook = null;
/**
 * fn(roll) => null, or { landed(): Promise<faces|null> } to get a chance to change the roll
 * after the dice land. Used by the table connection.
 */
export function setInterceptHook(fn) { interceptHook = fn; }

/** Sides of every die in a roll, in order: [6, 6, 6] */
export const diceSides = (r) => r.parts.filter((p) => p.die).flatMap((p) => p.rolls.map(() => +p.die.slice(1)));

/** A copy of a roll with its dice replaced by the given faces (keep-highest/lowest still applies). */
export function withFaces(r, faces) {
  const out = structuredClone(r);
  let i = 0;
  let total = 0;
  for (const p of out.parts) {
    if (p.value !== undefined) { total += p.sign * p.value; continue; }
    p.rolls = p.rolls.map(() => faces[i++]);
    p.kept = keptOf(p.rolls, p.keep);
    total += p.sign * p.kept.reduce((a, k) => a + p.rolls[k], 0);
  }
  out.total = total;
  out.id = Date.now() + Math.random();
  const d20 = out.parts.filter((p) => p.die === 'd20');
  out.natural = d20.length === 1 && d20[0].kept.length === 1 ? d20[0].rolls[d20[0].kept[0]] : null;
  return out;
}

/** Lowest and highest total this roll could have. */
export function totalRange(r) {
  let min = 0;
  let max = 0;
  for (const p of r.parts) {
    if (p.value !== undefined) { min += p.sign * p.value; max += p.sign * p.value; continue; }
    const n = p.kept.length;
    const sides = +p.die.slice(1);
    if (p.sign > 0) { min += n; max += n * sides; } else { min -= n * sides; max -= n; }
  }
  return { min, max };
}

const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1) - 1; [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** Dice faces that make the roll total exactly `target` (spread randomly), or null if impossible. */
export function facesForTotal(r, target) {
  const { min, max } = totalRange(r);
  if (!Number.isInteger(target) || target < min || target > max) return null;
  // Every counted die starts at its lowest contribution, then random dice go up one at a time.
  const slots = [];
  r.parts.forEach((p, pi) => {
    if (!p.die) return;
    const sides = +p.die.slice(1);
    for (let k = 0; k < p.kept.length; k++) slots.push({ pi, sides, v: p.sign > 0 ? 1 : sides, sign: p.sign });
  });
  let left = target - min;
  while (left > 0) {
    const open = slots.filter((x) => (x.sign > 0 ? x.v < x.sides : x.v > 1));
    const x = open[rnd(open.length) - 1];
    x.v += x.sign > 0 ? 1 : -1;
    left -= 1;
  }
  const faces = [];
  r.parts.forEach((p, pi) => {
    if (!p.die) return;
    const sides = +p.die.slice(1);
    const kept = slots.filter((x) => x.pi === pi).map((x) => x.v);
    const extra = p.rolls.length - kept.length;
    const lo = Math.min(...kept);
    const hi = Math.max(...kept);
    // Dropped dice must not beat the kept ones.
    const dropped = Array.from({ length: extra }, () => (p.keep?.mode === 'kl' ? hi - 1 + rnd(sides - hi + 1) : rnd(lo)));
    faces.push(...shuffle([...kept, ...dropped]));
  });
  return faces;
}

/* ---------- Roll mode (advantage / disadvantage for the next d20) ---------- */

const MODE_LABEL = { normal: 'Normal', adv: 'Advantage', dis: 'Disadvantage' };
const pill = document.getElementById('mode-pill');

export function setMode(m) {
  state.diceMode = m;
  save();
  pill.dataset.mode = m;
  pill.textContent = m === 'normal' ? 'Normal' : m === 'adv' ? 'ADV' : 'DIS';
  panel?.querySelectorAll('.seg.mode button').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
}
pill.addEventListener('click', () => {
  const order = ['normal', 'adv', 'dis'];
  const next = order[(order.indexOf(state.diceMode) + 1) % 3];
  setMode(next);
  toast(next === 'normal' ? 'Normal rolls' : `${MODE_LABEL[next]} on your next d20`);
});

/* ---------- Roll + show ---------- */

function pushHistory(r) {
  r.gameId = state.activeGameId;
  state.history.unshift(r);
  state.history.length = Math.min(state.history.length, HISTORY_MAX * 4);
  save();
}

const panelOpen = () => document.body.classList.contains('dice-open') && !document.getElementById('sheet').open;

/**
 * Roll, show the 2-second dice animation, then record it.
 * opts.ctx describes the roll ({kind:'attack'|'save'|'check'|'init'|'damage'|'death', ability, skill}) so traits can modify it.
 * opts.onDone(final) runs once the dice have landed (after any unknown power re-roll).
 * Returns the roll as first thrown, or null if the expression can't be read.
 */
export function rollAndShow(expr, label = '', { useMode = true, ctx = null, onDone = null } = {}) {
  let mods = [];
  if (ctx && modifierProvider) {
    try { mods = modifierProvider(ctx) || []; } catch (e) { console.warn(e); }
  }
  const extra = mods.reduce((s, m) => s + m.mod, 0);
  const full = extra ? `${expr}${extra > 0 ? '+' : ''}${extra}` : expr;
  let r;
  try {
    r = roll(full, { mode: useMode ? state.diceMode : 'normal', label });
  } catch (e) {
    toast(e.message);
    return null;
  }
  r.notes = mods.map((m) => `${m.label} ${m.mod > 0 ? '+' : '−'}${Math.abs(m.mod)}`);
  if (r.mode !== 'normal') setMode('normal');

  let ctrl = null;
  try { ctrl = interceptHook?.(r) || null; } catch (e) { console.warn(e); }
  playRoll(r, ctrl, onDone);
  return r;
}

async function playRoll(r, ctrl, onDone) {
  const shown = await throwDice(r);
  let final = r;
  if (ctrl) {
    let faces = null;
    try { faces = await ctrl.landed(); } catch (e) { console.warn(e); }
    if (faces) {
      final = withFaces(r, faces);
      final.surged = true;
      final.realTotal = r.total;
      final.notes = [...(r.notes || []), `Unknown power (rolled ${r.total})`];
      if (shown && stageToken === shown) await surgeDice(final);
    }
  }
  pushHistory(final);
  onRollListeners.forEach((fn) => fn(final));
  if (panelOpen()) { lastStats = null; renderResult(final); renderHistory(); }
  try { onDone?.(final); } catch (e) { console.warn(e); }
  if (shown && stageToken === shown) closeStageSoon();
}

const onRollListeners = [];
/** Get told about every roll (the Scene shows the last one). */
export const onRoll = (fn) => onRollListeners.push(fn);

/** Roll without showing or recording it (e.g. monster initiative). */
export function rollQuiet(expr) {
  return roll(expr);
}

export function rollCardHTML(r) {
  const modeTag = r.mode !== 'normal' ? ` <span class="tag ${r.mode}">${MODE_LABEL[r.mode]}</span>` : '';
  const label = r.label ? `${esc(r.label)} · ${esc(r.expr)}` : esc(r.expr);
  return `<div class="rt-label">${label}${modeTag}</div>
    <div class="rt-total">${r.total}</div>
    <div class="rt-break">${breakdownHTML(r)}</div>
    ${r.notes?.length ? `<div class="rt-notes">${r.notes.map(esc).join(' · ')}</div>` : ''}
    ${r.natural === 20 ? '<div class="rt-flag">Natural 20!</div>' : r.natural === 1 ? '<div class="rt-flag">Natural 1</div>' : ''}`;
}

/* ---------- Dice shapes + animation ---------- */

export const DIE_SHAPES = {
  4: '<path d="M12 3 21 19H3z"/>',
  6: '<rect x="4" y="4" width="16" height="16" rx="2"/>',
  8: '<path d="M12 2 21 12 12 22 3 12z"/>',
  10: '<path d="M12 2 21 10 12 22 3 10z"/>',
  12: '<path d="M12 2.5 21 9l-3.4 10.5H6.4L3 9z"/>',
  20: '<path d="M12 2.5 20.2 7.25v9.5L12 21.5 3.8 16.75v-9.5z"/>',
  100: '<circle cx="12" cy="12" r="9.5"/>',
};
const shapeOf = (s) => DIE_SHAPES[s] || DIE_SHAPES[s > 20 ? 100 : 6];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

function diceOf(r) {
  return r.parts.filter((p) => p.die).flatMap((p) => {
    const sides = +p.die.slice(1);
    const kept = new Set(p.kept);
    return p.rolls.map((v, i) => ({ sides, v, kept: kept.has(i) }));
  });
}

/* ---------- Roll stage: the 2-second dice animation every roll gets ---------- */

/** How long the dice tumble before they land. */
export const ROLL_MS = 2000;
const SURGE_MS = 1500;
const MAX_SHOWN = 12;

let stageEl = null;
let stageToken = 0;
let closeTimer = null;
let busy = false;
const hasPopover = typeof HTMLElement.prototype.showPopover === 'function';

function stage() {
  if (stageEl) return stageEl;
  stageEl = document.createElement('div');
  stageEl.id = 'roll-stage';
  if (hasPopover) stageEl.popover = 'manual';
  stageEl.innerHTML = `
    <div class="rs-box">
      <div class="rs-banner"></div>
      <div class="rs-tray"></div>
      <div class="rs-card"></div>
      <div class="rs-hint">Tap to close</div>
    </div>`;
  document.body.append(stageEl);
  stageEl.addEventListener('click', () => { if (!busy) closeStage(); });
  return stageEl;
}

function openStage() {
  const el = stage();
  clearTimeout(closeTimer);
  if (hasPopover) {
    try { el.hidePopover(); } catch { /* not open */ }
    el.showPopover(); // re-open so it sits above any open sheet
  } else el.classList.add('show');
  return el;
}

export function closeStage() {
  clearTimeout(closeTimer);
  stageToken += 1;
  busy = false;
  if (!stageEl) return;
  if (hasPopover) { try { stageEl.hidePopover(); } catch { /* not open */ } }
  stageEl.classList.remove('show');
}

/** The roll is finished: it stays up until the player taps it. */
function closeStageSoon() {
  busy = false;
  stageEl?.classList.add('done');
}

/** Show a line above the dice (e.g. "An unknown power is intervening…"). Pass '' to clear. */
export function stageBanner(html, cls = '') {
  if (!stageEl) return;
  const b = stageEl.querySelector('.rs-banner');
  b.innerHTML = html;
  b.className = `rs-banner ${cls}`;
  stageEl.querySelector('.rs-box').classList.toggle('charged', cls === 'gather');
}

let dieEls = [];
let dieState = [];

/** Throw the dice for a roll. Resolves with this throw's token once they land (0 if motion is reduced). */
async function throwDice(r) {
  const el = openStage();
  const token = ++stageToken;
  busy = true;
  el.classList.remove('done');
  el.querySelector('.rs-box').className = 'rs-box';
  stageBanner('');
  const card = el.querySelector('.rs-card');
  card.className = 'rs-card';
  card.innerHTML = `<div class="rt-label">${esc(r.label || r.expr)}</div><div class="rt-total muted">…</div>`;
  const dice = diceOf(r).slice(0, MAX_SHOWN);
  const tray = el.querySelector('.rs-tray');
  tray.innerHTML = dice.map((d) => `<div class="rs-die d${d.sides}"><svg viewBox="0 0 24 24" aria-hidden="true">${shapeOf(d.sides)}</svg><span>?</span></div>`).join('')
    + (diceOf(r).length > MAX_SHOWN ? `<div class="rs-more">+${diceOf(r).length - MAX_SHOWN} more</div>` : '');
  dieEls = [...tray.querySelectorAll('.rs-die')];
  dieState = [];
  if (dice.length) await animateDice(tray, dice, token, { ms: reduceMotion.matches ? 250 : ROLL_MS, fresh: true });
  if (stageToken !== token) return 0;
  showCard(card, r);
  return token;
}

/** The surge: dice jump up again from where they lie and land on the DM's numbers. */
async function surgeDice(final) {
  const el = stage();
  const token = stageToken;
  stageBanner('✦ The dice roll themselves again! ✦', 'surge');
  el.querySelector('.rs-box').classList.add('surging');
  navigator.vibrate?.([60, 40, 60, 40, 120]);
  const card = el.querySelector('.rs-card');
  card.innerHTML = '<div class="rt-label">The dice are moving on their own…</div><div class="rt-total muted">…</div>';
  const dice = diceOf(final).slice(0, MAX_SHOWN);
  if (dice.length) await animateDice(el.querySelector('.rs-tray'), dice, token, { ms: reduceMotion.matches ? 250 : SURGE_MS, fresh: false });
  if (stageToken !== token) return;
  el.querySelector('.rs-box').classList.remove('surging');
  showCard(card, final);
}

function showCard(card, r) {
  card.className = `rs-card ${flagOf(r)}`;
  card.innerHTML = rollCardHTML(r);
  const totalEl = card.querySelector('.rt-total');
  if (!totalEl || reduceMotion.matches) return;
  // Count up to the total.
  const end = r.total;
  const startAt = performance.now();
  const step = () => {
    const p = Math.min(1, (performance.now() - startAt) / 350);
    totalEl.textContent = Math.round(end * (1 - (1 - p) ** 3));
    if (p < 1) requestAnimationFrame(step);
  };
  step();
  if (r.natural === 20) navigator.vibrate?.([40, 30, 40]);
}

const rand = (a, b) => a + Math.random() * (b - a);

/**
 * Bouncing dice inside the tray. Speed decays so they always come to rest at `ms`.
 * fresh: thrown in from the bottom edge; otherwise they hop up from where they are.
 */
function animateDice(tray, dice, token, { ms, fresh }) {
  const W = tray.clientWidth;
  const H = tray.clientHeight;
  const S = dice.length > 8 ? 44 : dice.length > 4 ? 52 : 62;
  dieEls.forEach((e) => { e.style.width = `${S}px`; e.style.height = `${S}px`; e.className = e.className.replace(/ (landed|dropped)/g, ''); });
  const K = 4.2 / (ms / 1000); // speed falls to ~1.5% by the end
  const reach = K / (1 - Math.exp(-4.2)); // start speed that travels a given distance before stopping
  dice.forEach((d, i) => {
    const old = dieState[i];
    const x = fresh || !old ? rand(W * 0.1, W * 0.9 - S) : old.x;
    const y = fresh || !old ? H - S * 0.3 : old.y;
    // Aim for a random resting spot, plus a sideways kick that bounces off the walls.
    const tx = rand(0, W - S);
    const ty = rand(H * 0.12, H * 0.78 - S * 0.5);
    dieState[i] = {
      x, y,
      vx: (tx - x) * reach + rand(-1, 1) * W * 0.9,
      vy: (ty - y) * reach - (fresh ? 0 : rand(60, 160)),
      a: old?.a || rand(0, 360),
      va: rand(700, 1100) * (Math.random() < 0.5 ? -1 : 1),
      spin: 0,
      face: '?',
      settle: rand(-12, 12),
    };
  });
  const start = performance.now();
  let last = start;
  return new Promise((resolve) => {
    let done = false;
    const frame = (now) => {
      if (done) return;
      if (stageToken !== token) { done = true; return resolve(); }
      const t = Math.min(1, (now - start) / ms);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const damp = Math.exp(-K * dt);
      dieState.forEach((s, i) => {
        s.vx *= damp; s.vy *= damp; s.va *= damp;
        s.x += s.vx * dt; s.y += s.vy * dt;
        if (s.x < 0) { s.x = 0; s.vx = Math.abs(s.vx) * 0.75; }
        if (s.x > W - S) { s.x = W - S; s.vx = -Math.abs(s.vx) * 0.75; }
        if (s.y < 0) { s.y = 0; s.vy = Math.abs(s.vy) * 0.75; }
        if (s.y > H - S) { s.y = H - S; s.vy = -Math.abs(s.vy) * 0.75; }
        s.a += s.va * dt;
        s.spin += Math.abs(s.va * dt);
        // Show a new face every bit of spin, so numbers slow down with the dice.
        if (t < 0.85 && s.spin > 55) { s.spin = 0; s.face = rnd(dice[i].sides); }
        if (t >= 0.85) s.face = dice[i].v;
      });
      // Keep dice from sitting on top of each other.
      for (let i = 0; i < dieState.length; i++) {
        for (let j = i + 1; j < dieState.length; j++) {
          const A = dieState[i]; const B = dieState[j];
          const dx = B.x - A.x; const dy = B.y - A.y; const d = Math.hypot(dx, dy) || 1;
          if (d < S * 0.95) {
            const push = (S * 0.95 - d) / 2; const ux = dx / d; const uy = dy / d;
            A.x -= ux * push; A.y -= uy * push; B.x += ux * push; B.y += uy * push;
          }
        }
      }
      dieState.forEach((s, i) => {
        s.x = Math.max(0, Math.min(W - S, s.x)); s.y = Math.max(0, Math.min(H - S, s.y));
        let angle = s.a;
        if (t > 0.7) { // ease the die flat so its number is readable
          const e = (t - 0.7) / 0.3;
          const target = Math.round(s.a / 360) * 360 + s.settle;
          angle = s.a + (target - s.a) * (e * e * (3 - 2 * e));
        }
        const hop = 1 + 0.28 * Math.abs(Math.sin(t * Math.PI * 4)) * (1 - t) ** 2;
        const el = dieEls[i];
        el.style.transform = `translate(${s.x}px, ${s.y}px) rotate(${angle}deg) scale(${hop})`;
        el.lastChild.textContent = s.face;
      });
      if (t < 1) requestAnimationFrame(frame);
      else {
        done = true;
        dieState.forEach((s, i) => {
          const el = dieEls[i];
          el.classList.add(dice[i].kept ? 'landed' : 'dropped');
          el.lastChild.textContent = dice[i].v;
        });
        resolve();
      }
    };
    requestAnimationFrame(frame);
    // Hidden tabs pause animation frames: still land on time.
    setTimeout(() => frame(start + ms), ms + 60);
  });
}

/* ---------- Dice panel ---------- */

const DICE = [4, 6, 8, 10, 12, 20, 100];
const QUICK = ['1d20', '2d20kh1', '2d20kl1', '2d6', '4d6kh3', '1d100'];

let panel = null;
let count = 1;
let modifier = 0;
let lastStats = null;

/** Render the dice panel into a container (called by the Scene tab). */
export function mountPanel(el) {
  panel = el;
  panel.innerHTML = `
    <div class="card dice-result" id="dice-result"></div>

    <div class="seg mode" role="group" aria-label="Roll mode for the next d20">
      ${['normal', 'adv', 'dis'].map((m) => `<button type="button" data-mode="${m}" class="${state.diceMode === m ? 'on' : ''}">${MODE_LABEL[m]}</button>`).join('')}
    </div>

    <div class="row between" style="margin-bottom:12px">
      <div>
        <div class="stepper-label">How many</div>
        <div class="stepper"><button type="button" data-act="count" data-d="-1" aria-label="Fewer dice">−</button><output id="count-out">${count}</output><button type="button" data-act="count" data-d="1" aria-label="More dice">+</button></div>
      </div>
      <div>
        <div class="stepper-label">Modifier</div>
        <div class="stepper"><button type="button" data-act="mod" data-d="-1" aria-label="Lower modifier">−</button><output id="mod-out">${modifier >= 0 ? '+' : ''}${modifier}</output><button type="button" data-act="mod" data-d="1" aria-label="Raise modifier">+</button></div>
      </div>
    </div>

    <div class="dice-grid">
      ${DICE.map((d) => `<button type="button" class="die-btn d${d}" data-die="${d}"><svg viewBox="0 0 24 24" aria-hidden="true">${shapeOf(d)}</svg>d${d}</button>`).join('')}
      <button type="button" class="die-btn" data-act="stats" title="Roll 4d6, drop the lowest, six times"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>Stats</button>
    </div>

    <form class="expr-row" autocomplete="off">
      <input id="expr" type="text" placeholder="Type a roll: 2d6+3, 4d6kh3, d%" aria-label="Dice expression" enterkeyhint="go" autocapitalize="off" spellcheck="false">
      <button class="btn primary" type="submit">Roll</button>
    </form>
    <div class="chips mt">${QUICK.map((q) => `<button type="button" class="chip" data-expr="${q}">${q}</button>`).join('')}</div>

    <h3 class="section">History <button type="button" class="btn small" data-act="clear-history">Clear</button></h3>
    <div class="card list"><ul class="history" id="history"></ul></div>`;
  panel.addEventListener('click', onClick);
  panel.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = panel.querySelector('#expr');
    if (rollAndShow(input.value)) input.blur();
  });
  renderResult(gameHistory()[0]);
  renderHistory();
}

function renderResult(r) {
  const box = panel?.querySelector('#dice-result');
  if (!box) return;
  if (lastStats) {
    box.className = 'card dice-result';
    box.innerHTML = `<div class="rt-label">Ability scores (4d6, drop lowest)</div>
      <div class="stats-line">${lastStats.map((s) => `<b>${s}</b>`).join('')}</div>
      <div class="rt-break">Total ${lastStats.reduce((a, b) => a + b, 0)}</div>`;
    return;
  }
  if (!r) {
    box.className = 'card dice-result';
    box.innerHTML = '<div class="rt-label">Tap a die to roll</div><div class="rt-total muted">–</div>';
    return;
  }
  box.className = `card dice-result ${flagOf(r)}`;
  box.innerHTML = rollCardHTML(r);
}

function renderHistory() {
  const ul = panel?.querySelector('#history');
  if (!ul) return;
  const list = gameHistory();
  ul.innerHTML = list.length
    ? list.map((r) => `
      <li class="${flagOf(r)}">
        <div class="grow">
          <div class="h-label">${esc(r.label || r.expr)}${r.mode !== 'normal' ? ` <span class="tag ${r.mode}">${r.mode.toUpperCase()}</span>` : ''}</div>
          <div class="h-break">${r.label ? `${esc(r.expr)} · ` : ''}${breakdownHTML(r)}${r.notes?.length ? ` · ${r.notes.map(esc).join(', ')}` : ''}</div>
        </div>
        <div class="h-total">${r.total}</div>
      </li>`).join('')
    : '<li class="muted">No rolls yet.</li>';
}

function onClick(e) {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.dataset.die) {
    rollAndShow(`${count}d${t.dataset.die}${modifier ? (modifier > 0 ? '+' : '') + modifier : ''}`);
  } else if (t.dataset.expr) {
    rollAndShow(t.dataset.expr);
  } else if (t.dataset.mode) {
    setMode(t.dataset.mode);
  } else if (t.dataset.act === 'count') {
    count = clamp(count + +t.dataset.d, 1, 50);
    panel.querySelector('#count-out').textContent = count;
  } else if (t.dataset.act === 'mod') {
    modifier = clamp(modifier + +t.dataset.d, -20, 30);
    panel.querySelector('#mod-out').textContent = (modifier >= 0 ? '+' : '') + modifier;
  } else if (t.dataset.act === 'stats') {
    const rolls = Array.from({ length: 6 }, () => roll('4d6kh3'));
    lastStats = rolls.map((r) => r.total);
    pushHistory({ ...rolls[0], id: Date.now(), label: `Ability scores: ${lastStats.join(', ')}`, expr: '4d6kh3 ×6', total: lastStats.reduce((a, b) => a + b, 0), parts: rolls.flatMap((r) => r.parts), natural: null });
    renderResult();
    renderHistory();
  } else if (t.dataset.act === 'clear-history') {
    state.history = state.history.filter((r) => r.gameId !== state.activeGameId);
    save();
    lastStats = null;
    renderResult();
    renderHistory();
  }
}

/** This game's rolls, newest first. */
export const gameHistory = () => state.history.filter((r) => r.gameId === state.activeGameId).slice(0, HISTORY_MAX);

/** Set the pill's look from saved state on startup. */
export function initMode() { setMode(state.diceMode); }
