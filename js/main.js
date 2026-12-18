// App entry: games home, role-based tabs, global roll buttons, offline support.
import { activeGame, on } from './store.js';
import { rollAndShow, initMode } from './dice.js';
import * as Games from './games.js';
import * as Scene from './scene.js';
import * as Character from './character.js';
import * as Combat from './combat.js';
import * as Rules from './rules.js';
import * as Party from './party.js';
import * as Story from './adventure.js';
import * as Session from './session.js';
import './intervene.js';

const ICONS = {
  scene: '<path d="M3 18 9 9l4 6 3-4 5 7z"/><circle cx="16.5" cy="6.5" r="2"/>',
  character: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
  story: '<path d="M6 3h11a2 2 0 0 1 2 2v12"/><path d="M6 3a2 2 0 0 0-2 2v2h4"/><path d="M8 5v14a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-2H11v2a2 2 0 0 1-2 2"/><path d="M11 8h5M11 11.5h5"/>',
  combat: '<path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2"/><path d="M14.5 6.5 18 3h3v3l-3.5 3.5M5 14l4 4M7 17l-3 3M3 19l2 2"/>',
  party: '<circle cx="8" cy="9" r="3"/><circle cx="16.5" cy="9" r="3"/><path d="M2.5 20c0-3.3 2.5-5.5 5.5-5.5s5.5 2.2 5.5 5.5M12 15.2c1.2-.5 2.8-.7 4.5-.7 3 0 5.5 2.2 5.5 5.5"/>',
  rules: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
};

const VIEWS = {
  games: { mod: Games, title: 'Tablekeeper' },
  scene: { mod: Scene, title: 'Scene' },
  character: { mod: Character, title: 'Character' },
  story: { mod: Story, title: 'Story' },
  combat: { mod: Combat, title: 'Combat' },
  party: { mod: Party, title: 'Party' },
  rules: { mod: Rules, title: 'Rules' },
};
const TABS = { player: ['scene', 'character', 'rules'], dm: ['scene', 'story', 'combat', 'party', 'rules'] };

for (const [name, v] of Object.entries(VIEWS)) {
  v.el = document.getElementById(`view-${name}`);
  v.mod.init(v.el);
}
initMode();

const tabbar = document.querySelector('.tabbar');
const gamesBtn = document.getElementById('games-btn');
gamesBtn.addEventListener('click', () => { location.hash = '#games'; });

function renderTabs(role, current) {
  tabbar.innerHTML = TABS[role].map((t) => `
    <a href="#${t}" data-view="${t}" class="${t === current ? 'active' : ''}" ${t === current ? 'aria-current="page"' : ''}>
      <svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[t]}</svg><span>${VIEWS[t].title}</span>
    </a>`).join('');
}

// Remember how far down the Story tab was scrolled, so coming back keeps your place.
const scrollMem = {};
let shown = null;

function show() {
  if (shown) scrollMem[shown] = window.scrollY;
  const g = activeGame();
  let name = location.hash.slice(1);
  if (!g || name === 'games' || !VIEWS[name]) name = g && name !== 'games' ? 'scene' : 'games';
  if (g && name !== 'games' && !TABS[g.role].includes(name)) name = 'scene';

  if (name !== 'scene') Scene.setDiceOpen(false);
  document.body.dataset.view = name;
  for (const [n, v] of Object.entries(VIEWS)) v.el.hidden = n !== name;

  const inGame = name !== 'games';
  tabbar.hidden = !inGame;
  gamesBtn.hidden = !inGame;
  if (inGame) renderTabs(g.role, name);
  document.getElementById('view-title').textContent = inGame ? g.name : 'Tablekeeper';
  document.getElementById('view-role').textContent = inGame ? (g.role === 'dm' ? 'DM' : 'Player') : '';
  document.getElementById('view-role').className = `role-badge small ${inGame ? g.role : ''}`;
  document.getElementById('view-role').hidden = !inGame;

  Session.ensure(g);
  const keep = name === 'story' && shown !== 'story' ? scrollMem.story || 0 : 0;
  VIEWS[name].mod.render();
  window.scrollTo(0, keep);
  shown = name;
}

// Something changed elsewhere (another tab, the DM, a player): redraw the visible tab.
on('refresh', (view) => {
  if (document.body.dataset.view !== view) return;
  const active = document.activeElement;
  if (active && /INPUT|TEXTAREA|SELECT/.test(active.tagName) && VIEWS[view].el.contains(active)) return; // don't interrupt typing
  VIEWS[view].mod.render();
});

addEventListener('hashchange', show);
show();

// Any element with data-roll="1d20+5" (e.g. monster stat blocks) rolls when tapped.
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-roll]');
  if (b) rollAndShow(b.dataset.roll, b.dataset.label || '', { useMode: !b.dataset.nomode });
});

// Offline support needs a secure origin (https or localhost).
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('sw.js').catch((err) => console.warn('Service worker not registered', err));
}
