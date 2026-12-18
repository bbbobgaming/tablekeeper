// Games home: saved games, each played as DM or as a player.
import { state, save, newGame, setActiveGame, touch, markDeleted } from './store.js';
import { esc, openSheet, confirmSheet, toast } from './ui.js';
import { sceneById } from './scene.js';

let root = null;

export function init(el) {
  root = el;
  root.addEventListener('click', onClick);
}

function subtitle(g) {
  if (g.role === 'player') {
    const c = state.characters.find((x) => x.id === g.charId);
    return c ? `${esc(c.name)} · ${esc(c.race)} ${esc(c.cls.split(' (')[0])} ${c.level}` : 'No character yet';
  }
  const n = g.combat?.list?.length || 0;
  return `${esc(sceneById(g.scene).name)}${n ? ` · ${n} in combat` : ''}`;
}

const when = (t) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export function render() {
  const games = [...state.games].sort((a, b) => b.playedAt - a.playedAt);
  root.innerHTML = `
    <div class="games-hero">
      <h2>Your games</h2>
      <p class="muted">Each game is saved on this phone. Pick up where you left off, or start a new one as the DM or as a player.</p>
      <button class="btn primary block" data-act="new">＋ New game</button>
    </div>
    ${games.length ? `<div class="game-list">${games.map((g) => `
      <div class="game-card" data-id="${g.id}">
        <button class="game-main" data-act="open">
          <span class="role-badge ${g.role}">${g.role === 'dm' ? 'DM' : 'Player'}</span>
          <span class="game-text">
            <b>${esc(g.name)}</b>
            <small>${subtitle(g)}</small>
            <small class="muted">Last played ${when(g.playedAt)}</small>
          </span>
        </button>
        <button class="icon-btn" data-act="more" aria-label="Options for ${esc(g.name)}">⋯</button>
      </div>`).join('')}</div>` : '<div class="empty"><p>No games yet.</p></div>'}
    <footer class="credits">
      <b>Credits</b>
      <p>Built with <a href="https://claude.ai" target="_blank" rel="noopener">Claude</a>, an AI by Anthropic.</p>
      <p>Item icons: <a href="https://nikoichu.itch.io/pixel-icons" target="_blank" rel="noopener">1-bit Pixel Icons</a> by Nikoichu (CC0).</p>
      <p>Scene backdrops: <a href="https://willyee.itch.io/fantasy-visual-novel-backgrounds" target="_blank" rel="noopener">Fantasy Visual Novel Backgrounds</a> by willYEE (CC0).</p>
      <p>Rules text and monster stats: System Reference Document 5.1 by Wizards of the Coast, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC-BY-4.0</a>.</p>
      <p>Spell and monster lookups: <a href="https://www.dnd5eapi.co" target="_blank" rel="noopener">D&amp;D 5e SRD API</a>.</p>
      <p>Tablekeeper is an unofficial fan tool, not affiliated with or endorsed by Wizards of the Coast.</p>
    </footer>`;
}

/** Open a game and go to its first tab. */
export function openGame(g, hash) {
  g.playedAt = Date.now();
  setActiveGame(g.id);
  const target = hash || (g.role === 'player' && !g.charId ? '#character' : '#scene');
  if (location.hash === target) dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = target;
}

function onClick(e) {
  const t = e.target.closest('button');
  if (!t) return;
  const card = t.closest('.game-card');
  const g = card ? state.games.find((x) => x.id === card.dataset.id) : null;
  if (t.dataset.act === 'new') newGameSheet();
  else if (t.dataset.act === 'open') openGame(g);
  else if (t.dataset.act === 'more') gameMenu(g);
}

function newGameSheet() {
  let role = 'player';
  openSheet({
    title: 'New game',
    html: `
      <label class="field"><span>Game name</span><input name="name" placeholder="Curse of the Old Mill" autocomplete="off"></label>
      <div class="field mt"><span>I am the…</span></div>
      <div class="role-pick">
        <button type="button" class="role-opt on" data-role="player"><b>Player</b><small>Play one hero: character sheet, dice, rules.</small></button>
        <button type="button" class="role-opt" data-role="dm"><b>Dungeon Master</b><small>Run the game: scenes, combat tracker, monsters.</small></button>
      </div>`,
    actions: [
      { label: 'Cancel' },
      { label: 'Create', kind: 'primary', onClick: (d) => {
        const name = d.querySelector('[name=name]').value.trim() || (role === 'dm' ? 'New campaign' : 'New adventure');
        const g = newGame({ name, role });
        state.games.push(g);
        touch(g.id);
        save();
        setTimeout(() => openGame(g), 0);
      } },
    ],
    onMount: (d) => {
      d.querySelector('[name=name]').focus();
      d.querySelectorAll('[data-role]').forEach((b) => {
        b.onclick = () => {
          role = b.dataset.role;
          d.querySelectorAll('[data-role]').forEach((x) => x.classList.toggle('on', x === b));
        };
      });
    },
  });
}

function gameMenu(g) {
  openSheet({
    title: g.name,
    html: `
      <label class="field"><span>Game name</span><input name="name" value="${esc(g.name)}"></label>
      <button type="button" class="btn block danger mt" data-m="delete">Delete game</button>`,
    actions: [
      { label: 'Cancel' },
      { label: 'Save', kind: 'primary', onClick: (d) => {
        g.name = d.querySelector('[name=name]').value.trim() || g.name;
        touch(g.id);
        save();
        render();
      } },
    ],
    onMount: (d) => {
      d.querySelector('[data-m=delete]').onclick = async () => {
        d.close();
        const extra = g.role === 'player' && g.charId ? ' Its character will be deleted too. Export it first if you want to keep it.' : '';
        if (!(await confirmSheet('Delete game?', `“${g.name}” will be removed from this phone.${extra}`, { okLabel: 'Delete', danger: true }))) return;
        state.games = state.games.filter((x) => x !== g);
        markDeleted(g.id);
        if (g.charId) { state.characters = state.characters.filter((c) => c.id !== g.charId); markDeleted(g.charId); }
        if (state.activeGameId === g.id) setActiveGame(null);
        save();
        render();
        toast('Game deleted');
      };
    },
  });
}
