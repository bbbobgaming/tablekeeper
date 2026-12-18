// Starter adventures for new DMs: scene-by-scene read-aloud text, notes, checks,
// ready-made encounters and loot, plus your own adventures (Adventure Workshop). The DM's Story tab.
import { save, activeGame, emit } from './store.js';
import { esc, toast, openSheet } from './ui.js';
import { sceneById } from './scene.js';
const timeLabel = (t) => (t === 'night' ? '🌙 night' : '☀ day');
import { addCombatants } from './combat.js';
import { itemById } from './items.js';
import * as Session from './session.js';
import { monsterOf, setBuiltinMonsters, openBestiary } from './bestiary.js';
import {
  myAdventures, newAdventure, copyAdventure, deleteAdventure, exportAdventure, importAdventures,
  editorHTML, editorClick, editorInput, resetEditor,
} from './advworkshop.js';

let DATA = null;
let root = null;
fetch('data/adventures.json').then((r) => r.json()).catch(() => ({ adventures: [], monsters: {} }))
  .then((d) => { DATA = d; setBuiltinMonsters(d.monsters); if (document.body.dataset.view === 'story') render(); emit('refresh', 'combat'); });

/** Paragraphs from text with blank lines between them. */
export const paras = (t) => String(t || '').split(/\n\s*\n/).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');

const st = () => activeGame()?.adventure || null;
const allAdventures = () => [...(DATA?.adventures || []), ...myAdventures()];
const advOf = (s) => allAdventures().find((a) => a.id === s?.id) || null;
let editing = null; // id of the adventure open in the workshop

/** The adventure and scene the DM is on, or null. */
export function current() {
  const s = st();
  const adv = advOf(s);
  if (!adv) return null;
  const idx = Math.max(0, adv.scenes.findIndex((x) => x.id === s.at));
  return { s, adv, idx, sc: adv.scenes[idx] };
}

export function init(el) {
  root = el;
  root.addEventListener('click', onClick);
  root.addEventListener('input', (e) => {
    const a = editing && myAdventures().find((x) => x.id === editing);
    if (a && editorInput(e, a)) render();
  });
  root.addEventListener('change', onImport);
}

export function render() {
  if (!root) return;
  if (!DATA) { root.innerHTML = '<div class="empty"><p>Loading adventures…</p></div>'; return; }
  const draft = editing && myAdventures().find((x) => x.id === editing);
  if (editing && !draft) editing = null;
  if (draft) { root.innerHTML = editorHTML(draft); return; }
  const s = st();
  const adv = advOf(s);
  root.innerHTML = adv ? advHTML(adv, s) : listHTML();
  // Bring the current scene's chip into view in the scene strip.
  const strip = root.querySelector('.adv-steps');
  const on = strip?.querySelector('.chip.on');
  if (on) strip.scrollLeft = on.offsetLeft - strip.clientWidth / 2 + on.clientWidth / 2;
}

/** Thin bar shown on the Combat tab while an adventure is running. */
export function storyBarHTML() {
  const cur = current();
  if (!cur) return '';
  const { adv, idx, sc } = cur;
  const foes = (sc.encounter?.foes || []).map((f) => monsterOf(f.m)).filter(Boolean);
  return `
    <div class="story-bar">
      <div class="row between">
        <span>📜 Scene ${idx + 1} of ${adv.scenes.length}: <b>${esc(sc.title)}</b></span>
        <a class="btn small" href="#story">Back to story</a>
      </div>
      ${foes.length ? `<details><summary>How they fight</summary><ul>${foes.map((m) => `<li><b>${esc(m.name)}:</b> ${esc(m.tactic || 'No tip written.')}</li>`).join('')}</ul>
        ${sc.encounter.note ? `<p class="muted small">${esc(sc.encounter.note)}</p>` : ''}</details>` : ''}
    </div>`;
}

/* ---------- Choosing an adventure ---------- */

const advCard = (a, mine) => `
  <div class="card adv-card">
    <h3>${esc(a.title)}</h3>
    <div class="chips">${a.level ? `<span class="tag">Level ${esc(a.level)}</span>` : ''}${a.players ? `<span class="tag">${esc(a.players)} players</span>` : ''}${a.length ? `<span class="tag">${esc(a.length)}</span>` : ''}${a.tone ? `<span class="tag">${esc(a.tone)}</span>` : ''}<span class="tag">${a.scenes.length} scene${a.scenes.length === 1 ? '' : 's'}</span></div>
    ${a.pitch ? `<p>${esc(a.pitch)}</p>` : ''}
    <div class="row wrap">
      <button class="btn primary" data-act="start" data-id="${esc(a.id)}">Run this adventure</button>
      ${mine
        ? `<button class="btn small" data-act="edit" data-id="${esc(a.id)}">✎ Edit</button>
           <button class="btn small" data-act="export" data-id="${esc(a.id)}">⇩ Export</button>
           <button class="btn small danger" data-act="delete" data-id="${esc(a.id)}" aria-label="Delete ${esc(a.title)}">✕</button>`
        : `<button class="btn small" data-act="copy" data-id="${esc(a.id)}">✎ Copy to edit</button>`}
    </div>
  </div>`;

function listHTML() {
  const mine = myAdventures();
  return `
    <h3 class="section" style="margin-top:4px">Your adventures</h3>
    ${mine.map((a) => advCard(a, true)).join('') || '<p class="muted">Write your own, or copy a starter adventure to change it. You can also import an adventure file someone sent you.</p>'}
    <div class="row wrap ws-tools">
      <button class="btn primary" data-act="new">＋ New adventure</button>
      <label class="btn">⇧ Import file<input type="file" accept=".json,application/json" hidden data-import-adv></label>
      <button class="btn" data-act="bestiary">🐉 Monster book</button>
    </div>

    <h3 class="section">Starter adventures</h3>
    <p class="muted" style="margin-top:0">Short ready-to-run adventures for a first-time DM. Pick one, then go scene by scene: read the boxed text out loud, and send it to your players' phones if you like.</p>
    ${DATA.adventures.map((a) => advCard(a, false)).join('')}
    <p class="muted small">Starter adventures are original to Tablekeeper. Monster stats come from the free SRD 5.1 (CC-BY-4.0).</p>`;
}

/* ---------- Running an adventure ---------- */

function advHTML(adv, s) {
  const idx = Math.max(0, adv.scenes.findIndex((x) => x.id === s.at));
  const sc = adv.scenes[idx];
  const g = activeGame();
  const sentHere = g.narration && g.narration.key === `${adv.id}:${sc.id}`;
  return `
    <div class="card adv-head">
      <div class="row between"><h3>${esc(adv.title)}</h3><span class="row">${adv.mine ? `<button class="btn small" data-act="edit" data-id="${esc(adv.id)}">✎ Edit</button>` : ''}<button class="btn small" data-act="switch">Change</button></span></div>
      <div class="adv-now">Now playing · Scene ${idx + 1} of ${adv.scenes.length}: <b>${esc(sc.title)}</b></div>
      ${adv.story || adv.tips?.length ? `<details><summary>The whole story &amp; DM tips</summary>
        ${paras(adv.story)}
        <ul>${(adv.tips || []).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
      </details>` : ''}
    </div>

    <div class="adv-steps">${adv.scenes.map((x, i) => `
      <button class="chip ${i === idx ? 'on' : ''}" data-act="go" data-to="${x.id}">${i + 1}. ${esc(x.title)}</button>`).join('')}</div>

    <div class="card adv-scene">
      <div class="muted small">Scene ${idx + 1} of ${adv.scenes.length} · backdrop: ${esc(sceneById(sc.backdrop).name)}${sc.backdrop && sc.backdrop !== 'none' ? ` · ${timeLabel(sc.time)}` : ''}</div>
      <h3>${esc(sc.title)}</h3>

      <div class="read-aloud">
        <div class="ra-label">📖 Read aloud</div>
        ${sc.read ? paras(sc.read) : '<p><i>No read-aloud text for this scene.</i></p>'}
        <div class="row wrap">
          ${sc.read ? `<button class="btn small ${sentHere ? '' : 'primary'}" data-act="send">${sentHere ? '✓ On players’ screens · send again' : '📣 Send to players'}</button>` : ''}
          ${g.narration ? '<button class="btn small" data-act="unsend">Hide from players</button>' : ''}
          <button class="btn small" data-act="backdrop">🖼 Set backdrop only</button>
        </div>
      </div>

      ${sc.notes?.length ? section('🎯 DM notes', `<ul>${sc.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>`) : ''}
      ${sc.checks?.length ? section('🎲 Checks', `<ul class="adv-checks">${sc.checks.map((c) => `
        <li><span class="dc">DC ${c.dc}</span><div><b>${esc(c.skill)}</b><br>${esc(c.what)}</div></li>`).join('')}</ul>`) : ''}
      ${sc.ifs?.length ? section('💡 If the players…', `<ul>${sc.ifs.map((x) => `<li><b>${esc(x.if)}:</b> ${esc(x.then)}</li>`).join('')}</ul>`) : ''}
      ${sc.encounter?.foes?.length ? encounterHTML(sc, s) : ''}
      ${sc.loot && (sc.loot.items?.length || Object.values(sc.loot.coins || {}).some(Boolean)) ? lootHTML(sc, s) : ''}

      <div class="adv-next">
        ${sc.next.length
          ? sc.next.map((n) => `<button class="btn primary" data-act="go" data-to="${n.to}">➡ ${esc(n.label)}</button>`).join('')
          : '<p class="adv-end">🎉 The end! Well done, Dungeon Master.</p><button class="btn" data-act="finish">Finish adventure</button>'}
        ${idx > 0 ? `<button class="btn small" data-act="go" data-to="${adv.scenes[idx - 1].id}">‹ Back to the previous scene</button>` : ''}
      </div>
    </div>`;
}

const section = (title, html) => `<div class="adv-sec"><h4>${title}</h4>${html}</div>`;

function encounterHTML(sc, s) {
  const done = s.foes?.[sc.id];
  return section('⚔ Encounter', `
    <p class="muted small">${esc(sc.encounter.note || '')}</p>
    ${sc.encounter.foes.map((f) => {
      const m = monsterOf(f.m);
      if (!m) return `<p class="muted small">⚠ ${f.n} × a monster that isn’t on this device (${esc(f.m)}).</p>`;
      return `
      <details class="statblock">
        <summary><b>${f.n} × ${esc(m.name)}</b> <span class="tag">AC ${m.ac}</span> <span class="tag">HP ${m.hp}</span></summary>
        <div class="muted small">Speed ${esc(m.speed)} · Initiative ${m.init >= 0 ? '+' : ''}${m.init}</div>
        ${m.attacks.map((a) => `
          <div class="sb-atk">
            <b>${esc(a.name)}</b>
            <button class="btn small" data-roll="1d20${a.hit >= 0 ? '+' : ''}${a.hit}" data-label="${esc(m.name)}: ${esc(a.name)} to hit">${a.hit >= 0 ? '+' : ''}${a.hit} to hit</button>
            <button class="btn small" data-roll="${esc(a.dmg)}" data-nomode="1" data-label="${esc(m.name)}: ${esc(a.name)} damage">${esc(a.dmg)} ${esc(a.type)}</button>
            ${a.note ? `<div class="muted small">${esc(a.note)}</div>` : ''}
          </div>`).join('')}
        ${m.traits?.length ? `<ul class="small">${m.traits.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
        ${m.tactic ? `<p class="small"><b>How it fights:</b> ${esc(m.tactic)}</p>` : ''}
      </details>`;
    }).join('')}
    <div class="row wrap">
      <button class="btn ${done ? '' : 'primary'}" data-act="foes">${done ? '✓ Added · add again' : '⚔ Add to Combat tab'}</button>
      ${done ? '<a class="btn primary" href="#combat">Go to Combat →</a>' : ''}
    </div>`);
}

function lootHTML(sc, s) {
  const L = sc.loot;
  const coins = Session.coinText(L.coins || {});
  const names = (L.items || []).map((x) => {
    const d = itemById(x.id);
    return d ? `${esc(d.name)}${x.qty > 1 ? ` ×${x.qty}` : ''}` : '';
  }).filter(Boolean);
  const done = s.looted?.[sc.id];
  return section('🎁 Loot', `
    ${L.note ? `<p class="muted small">${esc(L.note)}</p>` : ''}
    <ul>${names.map((n) => `<li>${n}</li>`).join('')}${coins !== 'nothing' ? `<li>${esc(coins)}</li>` : ''}</ul>
    ${done
      ? '<p class="muted small">✓ In your stash. Hand it out from the Party tab with “Send to…”.</p><a class="btn primary" href="#party">Go to Party →</a>'
      : '<button class="btn primary" data-act="loot">Put in my stash</button><p class="muted small">Then hand it out from the Party tab with “Send to…”.</p>'}`);
}

/* ---------- Actions ---------- */

function onClick(e) {
  const t = e.target.closest('button');
  if (!t || t.dataset.roll) return; // rolls are handled globally
  if (editing && t.dataset.ws) return workshopClick(t);
  const g = activeGame();
  const s = st();
  const adv = advOf(s);
  const sc = adv?.scenes.find((x) => x.id === s.at) || adv?.scenes[0];
  switch (t.dataset.act) {
    case 'start': {
      const a = allAdventures().find((x) => x.id === t.dataset.id);
      g.adventure = { id: a.id, at: a.scenes[0].id, looted: {}, foes: {} };
      save();
      render();
      window.scrollTo(0, 0);
      return;
    }
    case 'new':
      return openEditor(newAdventure().id);
    case 'edit':
      return openEditor(t.dataset.id);
    case 'copy': {
      const a = copyAdventure(DATA.adventures.find((x) => x.id === t.dataset.id));
      toast('Copied to your adventures');
      return openEditor(a.id);
    }
    case 'export':
      return exportAdventure(myAdventures().find((x) => x.id === t.dataset.id));
    case 'delete': {
      const a = myAdventures().find((x) => x.id === t.dataset.id);
      return openSheet({
        title: 'Delete adventure',
        html: `<p>Delete “${esc(a.title)}” from this device? This can’t be undone. (Export it first if you want to keep a copy.)</p>`,
        actions: [{ label: 'Keep it' }, { label: 'Delete', kind: 'danger', onClick: () => { deleteAdventure(a.id); toast('Adventure deleted'); render(); } }],
      });
    }
    case 'bestiary':
      return openBestiary();
    case 'switch':
      return openSheet({
        title: 'Change adventure',
        html: '<p>Stop running this adventure and pick another one? Your place in it is forgotten.</p>',
        actions: [{ label: 'Keep going' }, { label: 'Pick another', kind: 'danger', onClick: () => { g.adventure = null; save(); render(); } }],
      });
    case 'finish':
      g.adventure = null;
      save();
      toast('Adventure finished!');
      render();
      return;
    case 'go':
      s.at = t.dataset.to;
      save();
      render();
      window.scrollTo(0, 0);
      return;
    case 'send':
      if (sc.backdrop && sc.backdrop !== 'none') { g.scene = sc.backdrop; g.time = sc.time === 'night' ? 'night' : 'day'; }
      Session.narrate({ key: `${adv.id}:${sc.id}`, title: sc.title, text: sc.read });
      emit('scene');
      emit('refresh', 'scene');
      toast(Session.isHost() ? 'Sent to your players' : 'Shown on your Scene tab. Open your table so players can see it.');
      return render();
    case 'unsend':
      Session.narrate(null);
      emit('refresh', 'scene');
      toast('Hidden from players');
      return render();
    case 'backdrop':
      if (sc.backdrop && sc.backdrop !== 'none') { g.scene = sc.backdrop; g.time = sc.time === 'night' ? 'night' : 'day'; }
      save();
      emit('scene');
      emit('refresh', 'scene');
      return toast(`Backdrop: ${sceneById(g.scene).name}`);
    case 'foes': {
      let n = 0;
      for (const f of sc.encounter.foes) {
        const m = monsterOf(f.m);
        if (!m) continue;
        addCombatants({ name: m.name, count: f.n, initMod: m.init, hp: m.hp, ac: m.ac });
        n += f.n;
      }
      s.foes = { ...(s.foes || {}), [sc.id]: true };
      save();
      emit('refresh', 'combat');
      toast(`Added ${n} to the Combat tab, with initiative rolled`);
      return render();
    }
    case 'loot': {
      const L = sc.loot;
      for (const x of L.items || []) {
        const d = itemById(x.id);
        if (d) Session.addToStash(d, x.qty || 1);
      }
      const coins = Session.stash().coins;
      for (const [k, v] of Object.entries(L.coins || {})) if (Number(v) > 0) coins[k] = (coins[k] || 0) + Number(v);
      s.looted = { ...(s.looted || {}), [sc.id]: true };
      save();
      emit('refresh', 'party');
      toast('Loot is in your stash (Party tab)');
      return render();
    }
    default:
  }
}

/* ---------- Workshop ---------- */

function openEditor(id) {
  editing = id;
  resetEditor();
  render();
  window.scrollTo(0, 0);
}

function workshopClick(t) {
  const a = myAdventures().find((x) => x.id === editing);
  if (!a) { editing = null; render(); return; }
  const r = editorClick(t, a, render);
  if (r === 'done' || r === 'run') {
    editing = null;
    if (r === 'run') {
      const g = activeGame();
      g.adventure = { id: a.id, at: a.scenes[0].id, looted: {}, foes: {} };
      save();
    }
    render();
    window.scrollTo(0, 0);
  } else if (r) {
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
  }
}

async function onImport(e) {
  const input = e.target.closest('[data-import-adv]');
  if (!input) return;
  const file = input.files[0];
  input.value = '';
  if (!file) return;
  try {
    const added = importAdventures(JSON.parse(await file.text()), DATA.adventures.map((a) => a.id));
    toast(added.length === 1 ? `Imported “${added[0].title}”` : `Imported ${added.length} adventures`);
    render();
  } catch {
    toast('That file isn’t a Tablekeeper adventure');
  }
}
