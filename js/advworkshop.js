// Adventure Workshop: write your own adventures (or edit a copy of a starter one) scene by scene.
// Changes save as you type. Adventures live on this device and can be exported / imported as files.
import { state, save, uid, touch, markDeleted } from './store.js';
import { esc, toast, openSheet, downloadFile } from './ui.js';
import { SCENES } from './scene.js';
import { itemById, homebrew, saveHomebrew, TYPES } from './items.js';
import { pickItem } from './itempicker.js';
import { monsterOf, pickMonster, bestiary, saveMonster } from './bestiary.js';

export const myAdventures = () => (state.adventures = state.adventures || []);

export function saveAdventure(a) {
  const list = myAdventures();
  if (!a.id) a.id = `ua-${uid()}`;
  a.mine = true;
  const i = list.findIndex((x) => x.id === a.id);
  if (i >= 0) list[i] = a; else list.push(a);
  touch(a.id);
  save();
  return a;
}

export function deleteAdventure(id) {
  state.adventures = myAdventures().filter((a) => a.id !== id);
  markDeleted(id);
  save();
}

export const newScene = (n = 1) => ({
  id: `s-${uid()}`, title: `Scene ${n}`, backdrop: 'none', time: 'day', read: '', notes: [], checks: [], ifs: [], encounter: null, loot: null, next: [],
});

export function newAdventure() {
  const first = newScene(1);
  return saveAdventure({ title: 'My adventure', level: '1', players: '3–5', length: 'about 2 hours', tone: '', pitch: '', story: '', tips: [], scenes: [first] });
}

/** A copy of any adventure that you can change. */
export function copyAdventure(src) {
  const a = structuredClone(src);
  delete a.id;
  a.title = `${src.title} (my copy)`;
  return saveAdventure(a);
}

/** Make an imported or old adventure safe to run and edit. */
function tidy(a) {
  const str = (v) => (v == null ? '' : String(v));
  const list = (v) => (Array.isArray(v) ? v.map(str).filter(Boolean) : str(v).split('\n').map((x) => x.trim()).filter(Boolean));
  a.title = str(a.title) || 'Untitled adventure';
  for (const k of ['level', 'players', 'length', 'tone', 'pitch', 'story']) a[k] = str(a[k]);
  a.tips = list(a.tips);
  a.scenes = (Array.isArray(a.scenes) ? a.scenes : []).map((s, i) => ({
    id: str(s.id) || `s-${uid()}`,
    title: str(s.title) || `Scene ${i + 1}`,
    backdrop: SCENES.some((x) => x.id === s.backdrop) ? s.backdrop : 'none',
    time: s.time === 'night' ? 'night' : 'day',
    read: str(s.read),
    notes: list(s.notes),
    checks: (s.checks || []).map((c) => ({ skill: str(c.skill), dc: Number(c.dc) || 10, what: str(c.what) })),
    ifs: (s.ifs || []).map((x) => ({ if: str(x.if), then: str(x.then) })),
    encounter: s.encounter?.foes ? { foes: s.encounter.foes.map((f) => ({ m: str(f.m), n: Math.max(1, Number(f.n) || 1) })), note: str(s.encounter.note) } : null,
    loot: s.loot ? { items: (s.loot.items || []).map((x) => ({ id: str(x.id), qty: Math.max(1, Number(x.qty) || 1) })), coins: { ...(s.loot.coins || {}) }, note: str(s.loot.note) } : null,
    next: (s.next || []).map((n) => ({ to: str(n.to), label: str(n.label) })),
  }));
  if (!a.scenes.length) a.scenes.push(newScene(1));
  return a;
}

/* ---------- Files ---------- */

export function exportAdventure(a) {
  const monsters = [];
  const items = [];
  for (const s of a.scenes) {
    for (const f of s.encounter?.foes || []) {
      const m = bestiary().find((x) => x.id === f.m);
      if (m && !monsters.includes(m)) monsters.push(m);
    }
    for (const x of s.loot?.items || []) {
      const it = homebrew().find((h) => h.id === x.id);
      if (it && !items.includes(it)) items.push(it);
    }
  }
  const { mine, ...adv } = a;
  const name = `${a.title.replace(/[^\w-]+/g, '_').slice(0, 40) || 'adventure'}.tkadventure.json`;
  downloadFile(name, JSON.stringify({ tablekeeperAdventure: 1, adventure: adv, monsters, items }, null, 2));
}

/**
 * Read an adventure file. Accepts our export, or the built-in format { adventures: [...], monsters: {...} }.
 * Returns the adventures added.
 */
export function importAdventures(data, builtinIds = []) {
  const advs = data.adventure ? [data.adventure] : Array.isArray(data.adventures) ? data.adventures : Array.isArray(data) ? data : null;
  if (!advs?.length) throw new Error('not an adventure file');
  // Monsters: our list form, or the built-in keyed form.
  const mons = Array.isArray(data.monsters) ? data.monsters : Object.entries(data.monsters || {}).map(([k, m]) => ({ ...m, id: k }));
  const rename = {};
  for (const m of mons) {
    if (!m?.name) continue;
    const id = String(m.id || '');
    if (monsterOf(id) && !bestiary().some((x) => x.id === id)) continue; // same key as a starter monster: use the starter one
    rename[id] = saveMonster({ ...m, id: id.startsWith('mon-') || id.startsWith('srd-') ? id : `mon-${id || uid()}` }).id;
  }
  for (const it of data.items || []) if (it?.name && TYPES[it.type]) saveHomebrew({ ...it });
  const added = [];
  for (const raw of advs) {
    if (!raw || !Array.isArray(raw.scenes)) continue;
    const a = tidy(structuredClone(raw));
    if (!a.id || builtinIds.includes(a.id)) delete a.id;
    for (const s of a.scenes) for (const f of s.encounter?.foes || []) if (rename[f.m]) f.m = rename[f.m];
    added.push(saveAdventure(a));
  }
  if (!added.length) throw new Error('no scenes');
  return added;
}

/* ---------- Editor ---------- */

let openIdx = 0;

const field = (label, path, val, extra = '') => `<label class="field"><span>${label}</span><input data-f="${path}" value="${esc(val)}" ${extra}></label>`;
const area = (label, path, val, rows = 3, hint = '', listy = false) => `<label class="field"><span>${label}${hint ? ` <small class="muted">${hint}</small>` : ''}</span><textarea data-f="${path}" ${listy ? 'data-list="1"' : ''} rows="${rows}">${esc(listy ? (val || []).join('\n') : val)}</textarea></label>`;

export function editorHTML(a) {
  if (openIdx >= a.scenes.length) openIdx = a.scenes.length - 1;
  return `
    <div class="ws-top">
      <button class="btn small" data-ws="done">‹ Done</button>
      <span class="muted small">Saved as you type</span>
      <button class="btn small" data-ws="run">▶ Run it</button>
    </div>
    <div class="card">
      <h3 class="ws-h">✎ Adventure</h3>
      ${field('Title', 'title', a.title)}
      ${field('One-line pitch', 'pitch', a.pitch, 'placeholder="Goblins stole the village bell…"')}
      <div class="grid2">
        ${field('Level', 'level', a.level)}
        ${field('Players', 'players', a.players)}
        ${field('Length', 'length', a.length)}
        ${field('Feel', 'tone', a.tone, 'placeholder="Comedy, spooky…"')}
      </div>
      ${area('The whole story (DM only)', 'story', a.story, 4, 'what is really going on')}
      ${area('Tips for the DM', 'tips', a.tips, 3, 'one per line', true)}
    </div>
    <h3 class="section">Scenes <span class="hint">tap a scene to open it</span></h3>
    ${a.scenes.map((s, i) => sceneEditor(a, s, i)).join('')}
    <button class="btn block" data-ws="add-scene">＋ Add scene</button>`;
}

function sceneEditor(a, s, i) {
  const p = `scenes.${i}`;
  const open = i === openIdx;
  const next = s.next?.[0];
  return `
    <div class="card ws-scene ${open ? 'open' : ''}">
      <button class="ws-scene-head" data-ws="toggle" data-i="${i}">
        <span><b>${i + 1}. ${esc(s.title)}</b></span>
        <span class="muted small">${open ? '▾' : '▸'}</span>
      </button>
      ${open ? `
      <div class="ws-scene-body">
        <div class="row wrap ws-move">
          <button class="btn small" data-ws="up" data-i="${i}" ${i ? '' : 'disabled'}>↑ Move up</button>
          <button class="btn small" data-ws="down" data-i="${i}" ${i < a.scenes.length - 1 ? '' : 'disabled'}>↓ Move down</button>
          <button class="btn small danger" data-ws="del-scene" data-i="${i}" ${a.scenes.length > 1 ? '' : 'disabled'}>Delete scene</button>
        </div>
        ${field('Scene title', `${p}.title`, s.title)}
        <div class="grid2">
          <label class="field"><span>Backdrop</span><select data-f="${p}.backdrop">${SCENES.map((b) => `<option value="${b.id}" ${b.id === s.backdrop ? 'selected' : ''}>${esc(b.id === 'none' ? 'No backdrop' : b.name)}</option>`).join('')}</select></label>
          <label class="field"><span>Time</span><select data-f="${p}.time"><option value="day" ${s.time !== 'night' ? 'selected' : ''}>☀ Day</option><option value="night" ${s.time === 'night' ? 'selected' : ''}>🌙 Night</option></select></label>
        </div>
        ${area('📖 Read aloud', `${p}.read`, s.read, 6, 'paste the boxed text; blank line = new paragraph')}
        ${area('🎯 DM notes', `${p}.notes`, s.notes, 4, 'one per line', true)}

        <h4 class="ws-sub">🎲 Checks</h4>
        ${s.checks.map((c, j) => `
          <div class="ws-row">
            <input data-f="${p}.checks.${j}.skill" value="${esc(c.skill)}" placeholder="Perception" aria-label="Skill">
            <input data-f="${p}.checks.${j}.dc" data-num="1" type="number" inputmode="numeric" value="${esc(c.dc)}" class="dc-in" aria-label="DC">
            <button class="icon-btn" data-ws="del" data-list="${p}.checks" data-j="${j}" aria-label="Remove check">✕</button>
            <input class="wide" data-f="${p}.checks.${j}.what" value="${esc(c.what)}" placeholder="What happens on a success">
          </div>`).join('')}
        <button class="btn small" data-ws="add-check" data-i="${i}">＋ Check</button>

        <h4 class="ws-sub">💡 If the players…</h4>
        ${s.ifs.map((x, j) => `
          <div class="ws-row">
            <input class="grow2" data-f="${p}.ifs.${j}.if" value="${esc(x.if)}" placeholder="If the players…">
            <button class="icon-btn" data-ws="del" data-list="${p}.ifs" data-j="${j}" aria-label="Remove tip">✕</button>
            <input class="wide" data-f="${p}.ifs.${j}.then" value="${esc(x.then)}" placeholder="…then this happens">
          </div>`).join('')}
        <button class="btn small" data-ws="add-if" data-i="${i}">＋ Tip</button>

        <h4 class="ws-sub">⚔ Encounter</h4>
        ${(s.encounter?.foes || []).map((f, j) => {
          const m = monsterOf(f.m);
          return `
          <div class="ws-row">
            <span class="grow2"><b>${esc(m?.name || 'Missing monster')}</b> <small class="muted">${m ? `AC ${m.ac} · HP ${m.hp}` : ''}</small></span>
            <input data-f="${p}.encounter.foes.${j}.n" data-num="1" type="number" inputmode="numeric" min="1" value="${f.n}" class="dc-in" aria-label="How many">
            <button class="icon-btn" data-ws="del-foe" data-i="${i}" data-j="${j}" aria-label="Remove monster">✕</button>
          </div>`;
        }).join('')}
        <button class="btn small" data-ws="add-foe" data-i="${i}">＋ Monster</button>
        ${s.encounter ? field('Encounter note', `${p}.encounter.note`, s.encounter.note, 'placeholder="For 3 players use 1 fewer…"') : ''}

        <h4 class="ws-sub">🎁 Loot</h4>
        ${(s.loot?.items || []).map((x, j) => `
          <div class="ws-row">
            <span class="grow2"><b>${esc(itemById(x.id)?.name || 'Missing item')}</b></span>
            <input data-f="${p}.loot.items.${j}.qty" data-num="1" type="number" inputmode="numeric" min="1" value="${x.qty}" class="dc-in" aria-label="Quantity">
            <button class="icon-btn" data-ws="del-loot" data-i="${i}" data-j="${j}" aria-label="Remove item">✕</button>
          </div>`).join('')}
        <button class="btn small" data-ws="add-loot" data-i="${i}">＋ Item</button>
        ${s.loot ? `
          <div class="grid3 mt">
            ${['gp', 'sp', 'cp'].map((k) => `<label class="field"><span>${k}</span><input data-f="${p}.loot.coins.${k}" data-num="1" type="number" inputmode="numeric" min="0" value="${s.loot.coins?.[k] || ''}"></label>`).join('')}
          </div>
          ${field('Loot note', `${p}.loot.note`, s.loot.note)}` : '<button class="btn small" data-ws="add-coins" data-i="' + i + '">＋ Coins</button>'}

        <h4 class="ws-sub">➡ Next</h4>
        <div class="ws-row">
          <select class="grow2" data-ws-next="${i}" aria-label="Next scene">
            <option value="">The end of the adventure</option>
            ${a.scenes.map((t, k) => (k === i ? '' : `<option value="${esc(t.id)}" ${next?.to === t.id ? 'selected' : ''}>${k + 1}. ${esc(t.title)}</option>`)).join('')}
          </select>
        </div>
        ${next ? field('Button text', `${p}.next.0.label`, next.label, 'placeholder="Go into the cave"') : ''}
      </div>` : ''}
    </div>`;
}

const getAt = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
function setAt(obj, path, val) {
  const keys = path.split('.');
  const last = keys.pop();
  const o = keys.reduce((x, k) => (x[k] ??= {}), obj);
  o[last] = val;
}

/** Typing in a field: save the value straight into the adventure. */
export function editorInput(e, a) {
  const t = e.target;
  if (t.dataset.f) {
    let v = t.value;
    if (t.dataset.list) v = v.split('\n').map((x) => x.trim()).filter(Boolean);
    else if (t.dataset.num) v = Math.max(0, Number(v) || 0);
    setAt(a, t.dataset.f, v);
    saveAdventure(a);
    if (/\.title$/.test(t.dataset.f)) {
      const head = t.closest('.ws-scene')?.querySelector('.ws-scene-head b');
      const i = Number(t.dataset.f.split('.')[1]);
      if (head) head.textContent = `${i + 1}. ${t.value}`;
    }
    return false;
  }
  if (t.dataset.wsNext !== undefined) {
    const s = a.scenes[Number(t.dataset.wsNext)];
    const to = t.value;
    s.next = to ? [{ to, label: s.next?.[0]?.label || `Go on to ${a.scenes.find((x) => x.id === to)?.title || 'the next scene'}` }] : [];
    saveAdventure(a);
    return true; // redraw (button text field appears or goes)
  }
  return false;
}

/** A button in the editor. Returns 'done' | 'run' | true (redraw) | false. */
export function editorClick(t, a, redraw) {
  const act = t.dataset.ws;
  const i = Number(t.dataset.i);
  const s = a.scenes[i];
  switch (act) {
    case 'done': return 'done';
    case 'run': return 'run';
    case 'toggle': openIdx = openIdx === i ? -1 : i; return true;
    case 'add-scene': {
      const last = a.scenes[a.scenes.length - 1];
      const ns = newScene(a.scenes.length + 1);
      if (last && !last.next.length) last.next = [{ to: ns.id, label: 'Go on' }];
      a.scenes.push(ns);
      openIdx = a.scenes.length - 1;
      saveAdventure(a);
      return true;
    }
    case 'up': case 'down': {
      const j = act === 'up' ? i - 1 : i + 1;
      [a.scenes[i], a.scenes[j]] = [a.scenes[j], a.scenes[i]];
      openIdx = j;
      saveAdventure(a);
      return true;
    }
    case 'del-scene':
      openSheet({
        title: 'Delete scene',
        html: `<p>Delete “${esc(s.title)}” and everything in it?</p>`,
        actions: [{ label: 'Keep it' }, { label: 'Delete', kind: 'danger', onClick: () => {
          a.scenes.splice(i, 1);
          for (const x of a.scenes) x.next = x.next.filter((n) => n.to !== s.id);
          openIdx = Math.max(0, i - 1);
          saveAdventure(a);
          redraw();
        } }],
      });
      return false;
    case 'del': {
      getAt(a, t.dataset.list).splice(Number(t.dataset.j), 1);
      saveAdventure(a);
      return true;
    }
    case 'add-check': s.checks.push({ skill: '', dc: 12, what: '' }); saveAdventure(a); return true;
    case 'add-if': s.ifs.push({ if: '', then: '' }); saveAdventure(a); return true;
    case 'add-foe':
      pickMonster({ onPick: (key) => {
        s.encounter = s.encounter || { foes: [], note: '' };
        const same = s.encounter.foes.find((f) => f.m === key);
        if (same) same.n += 1; else s.encounter.foes.push({ m: key, n: 1 });
        saveAdventure(a);
        redraw();
      } });
      return false;
    case 'del-foe':
      s.encounter.foes.splice(Number(t.dataset.j), 1);
      if (!s.encounter.foes.length && !s.encounter.note) s.encounter = null;
      saveAdventure(a);
      return true;
    case 'add-loot':
      pickItem({ title: 'Add loot', actionLabel: 'Add to scene', withHomebrew: true, onPick: (def, qty) => {
        s.loot = s.loot || { items: [], coins: {}, note: '' };
        s.loot.items.push({ id: def.id, qty: qty || 1 });
        saveAdventure(a);
        redraw();
      } });
      return false;
    case 'add-coins':
      s.loot = s.loot || { items: [], coins: {}, note: '' };
      saveAdventure(a);
      return true;
    case 'del-loot':
      s.loot.items.splice(Number(t.dataset.j), 1);
      saveAdventure(a);
      return true;
    default: return false;
  }
}

export const resetEditor = () => { openIdx = 0; };
export { tidy };
