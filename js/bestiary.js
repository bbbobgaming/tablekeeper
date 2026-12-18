// Monster book: monsters saved on this device for your own adventures.
// Make one by hand, or copy any SRD monster (needs a connection once; then it's saved offline).
import { state, save, uid, touch, markDeleted } from './store.js';
import { esc, openSheet, toast } from './ui.js';
import { srdMonsterList, srdMonster } from './rules.js';

let BUILTIN = {}; // the starter adventures' monsters, set by adventure.js
export const setBuiltinMonsters = (m) => { BUILTIN = m || {}; };
export const builtinMonsters = () => BUILTIN;

export const bestiary = () => (state.bestiary = state.bestiary || []);

/** Look up a monster used in an adventure: a starter monster key or a saved monster id. */
export const monsterOf = (key) => BUILTIN[key] || bestiary().find((m) => m.id === key) || null;

const clean = (m) => ({
  id: m.id,
  name: String(m.name || 'Monster').slice(0, 80),
  ac: Number(m.ac) || 10,
  hp: Number(m.hp) || 1,
  init: Number(m.init) || 0,
  speed: String(m.speed || '30 ft'),
  attacks: (Array.isArray(m.attacks) ? m.attacks : []).filter((a) => a && a.name).map((a) => ({
    name: String(a.name), hit: Number(a.hit) || 0, dmg: String(a.dmg || '1d6').replace(/\s+/g, ''), type: String(a.type || ''), note: String(a.note || ''),
  })),
  traits: (Array.isArray(m.traits) ? m.traits : []).map(String).filter(Boolean),
  tactic: String(m.tactic || ''),
  ...(m.srd ? { srd: m.srd } : {}),
});

export function saveMonster(m) {
  const list = bestiary();
  const c = clean({ ...m, id: m.id || `mon-${uid()}` });
  const i = list.findIndex((x) => x.id === c.id);
  if (i >= 0) list[i] = c; else list.push(c);
  touch(c.id);
  save();
  return c;
}

export function deleteMonster(id) {
  state.bestiary = bestiary().filter((m) => m.id !== id);
  markDeleted(id);
  save();
}

/** Turn an SRD API monster into our short stat block. */
export function fromSRD(m) {
  const ac = Array.isArray(m.armor_class) ? m.armor_class[0]?.value : m.armor_class;
  const speed = Object.entries(m.speed || {}).map(([k, v]) => (k === 'walk' ? v : `${k} ${v}`)).join(', ');
  const attacks = [];
  for (const a of m.actions || []) {
    const d = (a.damage || []).find((x) => x.damage_dice);
    if (typeof a.attack_bonus === 'number' && d) {
      const desc = a.desc || '';
      const reach = desc.match(/(reach \d+ ft\.|range [\d/]+ ft\.)/i)?.[1] || '';
      // Anything after the first "... damage." is an extra effect (poison, grapple, paralysis…).
      const extra = desc.split(/damage\.\s*/i).slice(1).join('damage. ').trim();
      const note = [reach, extra.length > 220 ? `${extra.slice(0, 217)}…` : extra].filter(Boolean).join(' ');
      attacks.push({ name: a.name, hit: a.attack_bonus, dmg: d.damage_dice, type: (d.damage_type?.name || '').toLowerCase(), note });
    }
  }
  const traits = [
    ...(m.special_abilities || []).map((t) => `${t.name}: ${t.desc}`),
    ...(m.actions || []).filter((a) => !(typeof a.attack_bonus === 'number' && (a.damage || []).some((x) => x.damage_dice))).map((a) => `${a.name}: ${a.desc}`),
  ].map((t) => (t.length > 300 ? `${t.slice(0, 297)}…` : t));
  return clean({
    id: `srd-${m.index}`,
    srd: m.index,
    name: m.name,
    ac, hp: m.hit_points, init: Math.floor(((m.dexterity || 10) - 10) / 2), speed,
    attacks, traits,
    tactic: '',
  });
}

/* ---------- Monster form ---------- */

export function monsterForm({ m = null, title = 'New monster', onSave }) {
  const w = structuredClone(m || { name: '', ac: 12, hp: 10, init: 0, speed: '30 ft', attacks: [{ name: 'Claw', hit: 3, dmg: '1d6+1', type: 'slashing', note: '' }], traits: [], tactic: '' });
  const atkRow = (a, i) => `
    <div class="atk-row" data-i="${i}">
      <input name="a-name" placeholder="Attack name" value="${esc(a.name)}">
      <input name="a-hit" type="number" inputmode="numeric" placeholder="+hit" value="${esc(a.hit)}" aria-label="To hit bonus">
      <input name="a-dmg" placeholder="1d6+2" value="${esc(a.dmg)}" aria-label="Damage dice">
      <input name="a-type" placeholder="slashing" value="${esc(a.type)}" aria-label="Damage type">
      <input name="a-note" class="wide" placeholder="Note (range, extra effect…) optional" value="${esc(a.note || '')}">
      <button type="button" class="icon-btn" data-del-atk="${i}" aria-label="Remove attack">✕</button>
    </div>`;
  const readAtks = (d) => [...d.querySelectorAll('.atk-row')].map((r) => ({
    name: r.querySelector('[name=a-name]').value.trim(), hit: Number(r.querySelector('[name=a-hit]').value) || 0,
    dmg: r.querySelector('[name=a-dmg]').value.trim() || '1d6', type: r.querySelector('[name=a-type]').value.trim(), note: r.querySelector('[name=a-note]').value.trim(),
  }));
  openSheet({
    title,
    html: `
      <label class="field"><span>Name</span><input name="name" value="${esc(w.name)}" placeholder="Swamp Troll" autocomplete="off"></label>
      <div class="grid3">
        <label class="field"><span>AC</span><input name="ac" type="number" inputmode="numeric" value="${esc(w.ac)}"></label>
        <label class="field"><span>HP</span><input name="hp" type="number" inputmode="numeric" value="${esc(w.hp)}"></label>
        <label class="field"><span>Initiative</span><input name="init" type="number" inputmode="numeric" value="${esc(w.init)}"></label>
      </div>
      <label class="field"><span>Speed</span><input name="speed" value="${esc(w.speed)}"></label>
      <h3 class="section">Attacks</h3>
      <div id="atk-list">${w.attacks.map(atkRow).join('')}</div>
      <button type="button" class="btn small" data-add-atk>＋ Attack</button>
      <label class="field mt"><span>Traits (one per line)</span><textarea name="traits" rows="3" placeholder="Pack Tactics: advantage if an ally is next to the target.">${esc(w.traits.join('\n'))}</textarea></label>
      <label class="field"><span>How it fights (tip for the DM)</span><textarea name="tactic" rows="2" placeholder="Hides in the reeds, flees when hurt.">${esc(w.tactic)}</textarea></label>`,
    actions: [
      { label: 'Cancel' },
      { label: 'Save monster', kind: 'primary', onClick: (d) => {
        const v = (n) => d.querySelector(`[name=${n}]`).value.trim();
        if (!v('name')) { toast('Give the monster a name'); return false; }
        const saved = saveMonster({
          ...w, name: v('name'), ac: v('ac'), hp: v('hp'), init: v('init'), speed: v('speed'),
          attacks: readAtks(d), traits: v('traits').split('\n').map((t) => t.trim()).filter(Boolean), tactic: v('tactic'),
        });
        toast(`${saved.name} saved to your monster book`);
        setTimeout(() => onSave?.(saved), 0);
      } },
    ],
    onMount: (d) => d.querySelector('form').addEventListener('click', (e) => {
      const add = e.target.closest('[data-add-atk]');
      const del = e.target.closest('[data-del-atk]');
      if (!add && !del) return;
      const list = readAtks(d);
      if (add) list.push({ name: '', hit: 3, dmg: '1d6', type: '', note: '' });
      if (del) list.splice(Number(del.dataset.delAtk), 1);
      d.querySelector('#atk-list').innerHTML = list.map(atkRow).join('');
    }),
  });
}

/* ---------- Picking a monster ---------- */

const line = (m) => `AC ${m.ac} · HP ${m.hp}${m.attacks?.[0] ? ` · ${m.attacks[0].name} ${m.attacks[0].hit >= 0 ? '+' : ''}${m.attacks[0].hit}` : ''}`;

/**
 * Choose a monster for an encounter. onPick(key) gets a starter key or a saved monster id.
 * SRD monsters are copied into your monster book when picked.
 */
export function pickMonster({ title = 'Add a monster', onPick, manage = false }) {
  let q = '';
  let srd = null;
  const draw = (d) => {
    const ql = q.toLowerCase();
    const has = (m) => !ql || m.name.toLowerCase().includes(ql);
    const mine = bestiary().filter(has);
    const starters = Object.entries(BUILTIN).filter(([, m]) => has(m));
    const srdHits = srd && ql.length >= 2 ? srd.filter((x) => x.name.toLowerCase().includes(ql) && !bestiary().some((m) => m.name === x.name)).slice(0, 25) : [];
    d.querySelector('#mp-list').innerHTML = `
      <h3 class="section">Your monster book</h3>
      <div class="card list item-list">${mine.length ? mine.map((m) => `
        <div class="item-row">
          <button type="button" class="item-open" data-pick="${esc(m.id)}"><span class="grow"><b>${esc(m.name)}</b><small>${esc(line(m))}</small></span></button>
          <button type="button" class="btn small" data-edit="${esc(m.id)}">Edit</button>
          ${manage ? `<button type="button" class="btn small danger" data-del="${esc(m.id)}" aria-label="Delete ${esc(m.name)}">✕</button>` : ''}
        </div>`).join('') : `<p class="muted center">${ql ? 'No match in your book.' : 'Empty. Make a monster or copy one from the SRD below.'}</p>`}</div>
      ${!manage && starters.length ? `<h3 class="section">From the starter adventures</h3>
      <div class="card list item-list">${starters.map(([k, m]) => `
        <button type="button" class="item-row" data-pick="${esc(k)}"><span class="grow"><b>${esc(m.name)}</b><small>${esc(line(m))}</small></span></button>`).join('')}</div>` : ''}
      <h3 class="section">SRD monsters <span class="hint">${srd ? 'type to search · saved to your book when picked' : 'loading the list… (needs a connection the first time)'}</span></h3>
      ${srd && ql.length >= 2 ? `<div class="card list item-list">${srdHits.map((x) => `
        <button type="button" class="item-row" data-srd="${esc(x.url)}"><span class="grow"><b>${esc(x.name)}</b><small>Copy into your book</small></span></button>`).join('') || '<p class="muted center">No SRD monster by that name.</p>'}</div>` : ''}`;
  };
  openSheet({
    title,
    html: `
      <div class="row"><input id="mp-q" class="grow" placeholder="Search monsters…" autocomplete="off"><button type="button" class="btn" data-new>＋ New</button></div>
      <div id="mp-list"></div>`,
    onMount: (d) => {
      draw(d);
      srdMonsterList().then((l) => { srd = l; if (d.open) draw(d); }).catch(() => { if (d.open) d.querySelector('#mp-list .hint:last-of-type')?.replaceChildren('offline: only your book and starter monsters'); });
      d.querySelector('#mp-q').addEventListener('input', (e) => { q = e.target.value.trim(); draw(d); });
      d.querySelector('form').addEventListener('click', async (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        const again = () => setTimeout(() => pickMonster({ title, onPick, manage }), 0);
        if ('new' in b.dataset) {
          monsterForm({ onSave: (m) => (manage ? again() : onPick?.(m.id)) });
        } else if (b.dataset.edit) {
          const m = bestiary().find((x) => x.id === b.dataset.edit);
          monsterForm({ m, title: `Edit ${m.name}`, onSave: again });
        } else if (b.dataset.del) {
          const m = bestiary().find((x) => x.id === b.dataset.del);
          deleteMonster(m.id);
          toast(`${m.name} removed from your book`);
          draw(d);
        } else if (b.dataset.pick) {
          if (manage) return;
          d.close();
          onPick?.(b.dataset.pick);
        } else if (b.dataset.srd) {
          b.disabled = true;
          try {
            const m = saveMonster(fromSRD(await srdMonster(b.dataset.srd)));
            toast(`${m.name} copied into your monster book`);
            if (manage) { draw(d); return; }
            d.close();
            onPick?.(m.id);
          } catch {
            b.disabled = false;
            toast('Couldn’t reach the SRD database');
          }
        }
      });
      d.querySelector('#mp-q').focus();
    },
  });
}

/** Manage the monster book (from the Story tab). */
export const openBestiary = () => pickMonster({ title: '🐉 Monster book', manage: true });
