// Scene tab: a full-screen mood picture chosen by the DM, with the dice on top.
import { save, activeGame, emit } from './store.js';
import { esc, openSheet, toast } from './ui.js';
import * as Session from './session.js';
import * as Dice from './dice.js';
import * as Adventure from './adventure.js';

// Backdrop pictures: scenes/<id>-day.jpg and scenes/<id>-night.jpg (1280×720), with small copies in
// scenes/thumbs/ for the picker. Painted backgrounds by willYEE (CC0). The gradient shows while loading.
// img: use another scene's pictures. fixed: always that time of day.
const g3 = (a, b, c) => `linear-gradient(180deg,${a} 0%,${b} 55%,${c} 100%)`;
export const SCENES = [
  { id: 'none', name: 'The adventure awaits', mood: '', g: g3('#1b1624', '#2a2236', '#120f18') },
  // Towns
  { id: 'tavern', name: 'Tavern', mood: 'Warm fire, cheap ale and loud stories.', g: g3('#2b1a0e', '#5c3616', '#1e130b') },
  { id: 'inn', name: 'Inn Room', mood: 'A soft bed, a locked door, and a quiet night… maybe.', g: g3('#2b1a0e', '#4a3220', '#1a120b') },
  { id: 'village', name: 'Village Square', mood: 'A well, a few cottages, and neighbours who notice everything.', g: g3('#2a2418', '#5a4a30', '#1a160e') },
  { id: 'city', name: 'Market Street', mood: 'Crowds, coin and cutpurses. Every stall has a rumor.', g: g3('#2b2233', '#4d3c3c', '#1c1820') },
  { id: 'smithy', name: 'Blacksmith', mood: 'Hammer on anvil, sparks and the smell of hot iron.', g: g3('#2a140c', '#5a2c16', '#140a06') },
  { id: 'gate', name: 'City Gate', mood: 'Guards, tolls and travellers from far away.', g: g3('#1d1f2a', '#40414e', '#121218') },
  { id: 'snow', name: 'Snowy Village', mood: 'Smoke from chimneys, snow to the knees, and wolves in the hills.', g: g3('#1d2836', '#56667a', '#121822') },
  { id: 'coast', name: 'Harbor', mood: 'Salt spray, gulls, and sails on the horizon.', g: g3('#0e2a3a', '#2f6074', '#0e1b26') },
  { id: 'ship', name: 'Ship Deck', mood: 'Creaking ropes, rolling waves, nowhere to run.', g: g3('#0e2232', '#2a4e66', '#0a1620') },
  // Grand places
  { id: 'castle', name: 'Throne Room', mood: 'Banners, cold stone and courtly whispers.', g: g3('#1d1a2e', '#3f3557', '#141221') },
  { id: 'garden', name: 'Palace Garden', mood: 'Fountains, roses, and secrets whispered behind hedges.', g: g3('#16261a', '#3a5a3a', '#0e160f') },
  { id: 'library', name: 'Ancient Library', mood: 'Dust, candlelight and books that should stay closed.', g: g3('#22180e', '#4a3620', '#140e08') },
  { id: 'magetower', name: 'Mage Tower', mood: 'Star charts, bubbling potions, and a view over the clouds.', g: g3('#1a1a32', '#3a3a6a', '#10101e') },
  { id: 'temple', name: 'Mountain Temple', mood: 'Old stone above the clouds. The gods feel close here.', g: g3('#1d2b44', '#55607a', '#1a1d2a') },
  // The wild
  { id: 'forest', name: 'Forest Path', mood: 'Old trees crowd the path. Something watches from the green.', g: g3('#0f2418', '#24452b', '#0d1610') },
  { id: 'elven', name: 'Elven Village', mood: 'Lanterns in the treetops and songs older than kingdoms.', g: g3('#10261c', '#2a5a40', '#0a1610') },
  { id: 'mountain', name: 'Mountain Pass', mood: 'Thin air, howling wind, and a long way down.', g: g3('#1d2b44', '#4a536e', '#2a2733') },
  { id: 'swamp', name: 'Swamp', mood: 'Mud, mist and things moving under the water.', g: g3('#16201a', '#34402a', '#0c120c') },
  { id: 'desert', name: 'Desert Ruins', mood: 'Endless dunes and the bones of an old empire.', g: g3('#3a2512', '#9c6630', '#2a1a0c') },
  { id: 'skyisles', name: 'Floating Islands', mood: 'Islands adrift in the sky. Don’t look down.', g: g3('#1a2a44', '#4a6a9a', '#10182a') },
  // Danger
  { id: 'dungeon', name: 'Dungeon', mood: 'Damp stone, dripping water, and doors best left closed.', g: g3('#15161a', '#2e3138', '#0d0e11') },
  { id: 'cave', name: 'Crystal Cave', mood: 'Glowing crystals light a path into the deep.', g: g3('#0b1a1f', '#14424a', '#070d10') },
  { id: 'graveyard', name: 'Misty Graveyard', mood: 'Leaning stones, cold fog, and footsteps that aren’t yours.', g: g3('#14161c', '#2e3240', '#0a0b0e') },
  { id: 'dark', name: 'Dark Domain', mood: 'The air is cold and wrong. Even the shadows seem afraid.', g: g3('#0b0710', '#2c0f20', '#050307'), img: 'graveyard', fixed: 'night' },
  { id: 'battle', name: 'Battlefield', mood: 'Smoke, steel and the roar of the fray.', g: g3('#2a0e0e', '#5a2a1a', '#140707') },
];

export const sceneById = (id) => SCENES.find((s) => s.id === id) || SCENES[0];
export const timeOf = (g) => (g?.time === 'night' ? 'night' : 'day');
const file = (s, time, dir = '') => `scenes/${dir}${s.img || s.id}-${s.fixed || time}.jpg`;
const bgCSS = (s, time) => (s.id === 'none' ? s.g : `url("${file(s, time)}") center / cover no-repeat, ${s.g}`);
const thumbCSS = (s, time) => (s.id === 'none' ? s.g : `url("${file(s, time, 'thumbs/')}") center / cover no-repeat, ${s.g}`);

const bgEl = document.getElementById('scene-bg');
let root = null;

export function init(el) {
  root = el;
  root.addEventListener('click', onClick);
  Dice.onRoll(() => { if (document.body.dataset.view === 'scene') renderLast(); });
}

export function render() {
  const g = activeGame();
  const sc = sceneById(g?.scene);
  bgEl.style.background = bgCSS(sc, timeOf(g));
  const isDM = g?.role === 'dm';
  root.innerHTML = `
    <div class="scene-wrap">
      ${isDM ? `<div class="scene-tools">
        ${sc.id !== 'none' && !sc.fixed ? `<button class="btn small" data-act="time">${timeOf(g) === 'night' ? '🌙 Night' : '☀ Day'}</button>` : ''}
        <button class="btn small" data-act="pick">🖼 Change scene</button>
      </div>` : ''}
      ${narrationHTML(g, isDM)}
      <div class="scene-caption">
        <h2>${esc(sc.name)}</h2>
        ${sc.mood ? `<p>${esc(sc.mood)}</p>` : ''}
        ${!isDM && sc.id === 'none' ? `<p class="muted">${g.room ? 'Waiting for your DM to set the scene.' : 'Your DM sets the scene once you join their table.'}</p>` : ''}
        ${isDM && sc.id === 'none' ? '<p class="muted">Tap “Change scene” to set the mood for your players.</p>' : ''}
      </div>
      ${tableCard(g)}
      <button class="scene-last" id="scene-last" data-act="dice" hidden></button>
    </div>
    <button class="dice-fab" data-act="dice" aria-label="Open dice">
      <svg viewBox="0 0 24 24" aria-hidden="true">${Dice.DIE_SHAPES[20]}<path d="M12 7.5 16.5 15h-9z"/></svg>
    </button>
    <div class="dice-panel" id="dice-panel" hidden>
      <div class="dice-panel-inner">
        <div class="row between dice-panel-head">
          <h2>Dice</h2>
          <button class="icon-btn" data-act="close-dice" aria-label="Close dice">✕</button>
        </div>
        <div id="dice-body"></div>
      </div>
    </div>`;
  Dice.mountPanel(root.querySelector('#dice-body'));
  setDiceOpen(document.body.classList.contains('dice-open'));
  renderLast();
}

/** Read-aloud text the DM chose to share. Players read it; the DM sees what is shared. */
function narrationHTML(g, isDM) {
  const n = g?.narration;
  if (!n) return '';
  if (isDM) return `<div class="narr-chip">📣 Players see: <b>${esc(n.title)}</b> <button class="btn small" data-act="unsend">Hide</button></div>`;
  return `
    <div class="narration">
      <button class="narr-head" data-act="story-toggle"><span>📜 ${esc(n.title)}</span><span class="muted small">tap to fold</span></button>
      <div class="narr-body">${Adventure.paras(n.text)}</div>
    </div>`;
}

function renderLast() {
  const el = root?.querySelector('#scene-last');
  const r = Dice.gameHistory()[0];
  if (!el) return;
  if (!r) { el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `<span>${esc(r.label || r.expr)}</span><b>${r.total}</b>`;
}

export function setDiceOpen(open) {
  document.body.classList.toggle('dice-open', open);
  const p = root?.querySelector('#dice-panel');
  if (p) p.hidden = !open;
}

function onClick(e) {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.dataset.act === 'dice') setDiceOpen(true);
  else if (t.dataset.act === 'close-dice') setDiceOpen(false);
  else if (t.dataset.act === 'pick') pickScene();
  else if (t.dataset.act === 'time') { setTime(timeOf(activeGame()) === 'night' ? 'day' : 'night'); }
  else if (t.dataset.act === 'unsend') { Session.narrate(null); render(); }
  else if (t.dataset.act === 'story-toggle') { t.closest('.narration').classList.toggle('folded'); }
  else if (t.dataset.act === 'join') joinSheet();
  else if (t.dataset.act === 'leave') { Session.leaveTable(); toast('You left the table'); }
  else if (t.dataset.act === 'party') location.hash = '#party';
}

/** DM: switch day / night for everyone at the table. */
export function setTime(time) {
  const g = activeGame();
  g.time = time === 'night' ? 'night' : 'day';
  save();
  render();
  emit('scene');
}

function pickScene() {
  const g = activeGame();
  const draw = (d) => {
    const time = timeOf(g);
    d.querySelectorAll('[data-time]').forEach((b) => b.classList.toggle('on', b.dataset.time === time));
    d.querySelector('.scene-grid').innerHTML = SCENES.map((s) => `
      <button type="button" class="scene-tile ${g.scene === s.id ? 'on' : ''}" data-scene="${s.id}" style="background:${thumbCSS(s, time).replace(/"/g, '&quot;')}">
        <span>${esc(s.id === 'none' ? 'No scene' : s.name)}</span>
      </button>`).join('');
  };
  openSheet({
    title: 'Choose the scene',
    html: `
      <div class="seg time-seg"><button type="button" data-time="day">☀ Day</button><button type="button" data-time="night">🌙 Night</button></div>
      <div class="scene-grid"></div>`,
    onMount: (d) => {
      draw(d);
      d.querySelector('form').addEventListener('click', (e) => {
        const tb = e.target.closest('[data-time]');
        if (tb) { setTime(tb.dataset.time); draw(d); return; }
        const b = e.target.closest('[data-scene]');
        if (!b) return;
        g.scene = b.dataset.scene;
        save();
        d.close();
        render();
        emit('scene');
      });
    },
  });
}

/* ---------- Table connection card ---------- */

function tableCard(g) {
  if (!g) return '';
  const st = Session.tableStatus();
  if (g.role === 'dm') {
    if (!g.room) return '<button class="table-chip" data-act="party">🔗 Open your table so players can join</button>';
    return `<button class="table-chip on" data-act="party">🔗 Table <b>${esc(g.room)}</b> · ${Object.keys(g.players || {}).filter((id) => Session.isPlayerOnline(id)).length} connected</button>`;
  }
  if (!g.room) return '<button class="table-chip" data-act="join">🔗 Join your DM’s table</button>';
  const t = Session.currentTurn();
  const state = st === 'online' ? `Connected to <b>${esc(g.dmGame || 'the table')}</b>` : st === 'closed' ? 'The DM closed the table' : 'Connecting to the table…';
  return `
    <div class="table-card">
      <div class="row between"><span>${state}</span><button class="btn small" data-act="leave">Leave</button></div>
      ${t ? `<div class="turn-banner ${t.yours ? 'yours' : ''}">${t.yours ? '⚔ It’s your turn!' : `Round ${t.round} · ${esc(t.name)}’s turn`}</div>` : ''}
    </div>`;
}

function joinSheet() {
  openSheet({
    title: 'Join a table',
    html: `
      <p class="muted" style="margin-top:0">Ask your DM for the table code. It’s on their Party tab.</p>
      <label class="field"><span>Table code</span><input name="code" maxlength="5" autocapitalize="characters" autocomplete="off" spellcheck="false" style="font-size:1.6rem;letter-spacing:.3em;text-transform:uppercase;text-align:center"></label>`,
    actions: [
      { label: 'Cancel' },
      { label: 'Join', kind: 'primary', onClick: (d) => {
        const code = d.querySelector('[name=code]').value.trim().toUpperCase();
        if (code.length < 4) { toast('Enter the code from your DM'); return false; }
        Session.joinTable(code);
      } },
    ],
    onMount: (d) => d.querySelector('input').focus(),
  });
}
