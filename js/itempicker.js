// Item picker (catalog + homebrew), the custom item form, and the DM's Item Workshop.
import { esc, openSheet, toast, closeSheet, downloadFile } from './ui.js';
import { CATALOG, TYPES, RARITIES, EFFECT_SCOPES, allItems, homebrew, saveHomebrew, deleteHomebrew, itemLine, iconHTML } from './items.js';

const STACKS = new Set(['gear', 'potion']);
const tagFor = (it) => `${TYPES[it.type]?.icon || '•'}`;

/* ---------- Picker ---------- */

/**
 * Pick an item, then a quantity.
 * opts: { title, actionLabel, withHomebrew, onPick(def, qty) }
 */
export function pickItem({ title = 'Add item', actionLabel = 'Add', withHomebrew = true, onPick }) {
  let filter = 'all';
  let q = '';
  const list = () => (withHomebrew ? allItems() : CATALOG)
    .filter((it) => filter === 'all' || (filter === 'homebrew' ? it.homebrew : it.type === filter))
    .filter((it) => !q || it.name.toLowerCase().includes(q));
  const chips = [['all', 'All'], ['weapon', 'Weapons'], ['armor', 'Armor'], ['shield', 'Shields'], ['potion', 'Potions'], ['magic', 'Magic'], ['gear', 'Gear'],
    ...(withHomebrew && homebrew().length ? [['homebrew', '★ Homebrew']] : [])];

  const draw = (d) => {
    const all = list();
    d.querySelector('#ip-chips').innerHTML = chips.map(([k, l]) => `<button type="button" class="chip ${filter === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('');
    d.querySelector('#ip-list').innerHTML = all.slice(0, 80).map((it) => `
      <button type="button" class="item-row" data-pick="${esc(it.id)}">
        ${iconHTML(it)}
        <span class="grow"><b>${esc(it.name)}</b>${it.homebrew ? ' <span class="tag">homebrew</span>' : ''}${it.rarity ? ` <span class="tag rar">${esc(it.rarity)}</span>` : ''}<small>${esc(itemLine(it) || TYPES[it.type]?.label || '')}</small></span>
      </button>`).join('') + (all.length > 80 ? `<p class="muted center">${all.length - 80} more. Type to search.</p>` : '') + (all.length ? '' : '<p class="muted center">Nothing found.</p>');
  };

  openSheet({
    title,
    html: `
      <input id="ip-q" type="search" placeholder="Search items…" autocomplete="off">
      <div class="chips filter-chips mt" id="ip-chips"></div>
      <div class="card list item-list mt" id="ip-list"></div>
      <button type="button" class="btn block mt" data-custom>✎ Make a custom item</button>`,
    onMount: (d) => {
      draw(d);
      d.querySelector('#ip-q').addEventListener('input', (e) => { q = e.target.value.trim().toLowerCase(); draw(d); });
      d.querySelector('form').addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.f) { filter = b.dataset.f; draw(d); }
        else if (b.dataset.pick) confirmPick(allItems().find((x) => x.id === b.dataset.pick), { actionLabel, onPick });
        else if ('custom' in b.dataset) itemForm({ title: 'Custom item', saveLabel: 'Next', onSave: (def) => confirmPick(def, { actionLabel, onPick }) });
      });
    },
  });
}

/** Show an item with a quantity stepper and confirm. */
function confirmPick(def, { actionLabel, onPick }) {
  let qty = 1;
  openSheet({
    title: def.name,
    html: `
      ${itemDetailHTML(def)}
      ${STACKS.has(def.type) ? `<div class="row mt" style="justify-content:center"><div class="stepper"><button type="button" data-q="-1">−</button><output id="cp-q">1</output><button type="button" data-q="1">+</button></div></div>` : ''}`,
    actions: [{ label: 'Back', onClick: () => { setTimeout(() => pickItem({ title: actionLabel, actionLabel, onPick }), 0); } }, { label: actionLabel, kind: 'primary', onClick: () => onPick(structuredClone(def), qty) }],
    onMount: (d) => d.querySelector('form').addEventListener('click', (e) => {
      const b = e.target.closest('[data-q]');
      if (!b) return;
      qty = Math.max(1, Math.min(99, qty + +b.dataset.q));
      d.querySelector('#cp-q').textContent = qty;
    }),
  });
}

/** Full description of an item (used in several sheets). */
export function itemDetailHTML(it) {
  return `
    <p class="sb-meta" style="margin:0 0 6px">${tagFor(it)} ${esc(TYPES[it.type]?.label || it.type)}${it.rarity ? ` · ${esc(it.rarity)}` : ''}${it.homebrew ? ' · homebrew' : ''}</p>
    ${itemLine(it) ? `<p style="margin:0 0 6px"><b>${esc(itemLine(it))}</b></p>` : ''}
    ${it.text ? `<p style="margin:0">${esc(it.text)}</p>` : ''}`;
}

/* ---------- Custom item form ---------- */

const baseWeapons = () => CATALOG.filter((x) => x.type === 'weapon' && !x.base);
const baseArmor = () => CATALOG.filter((x) => x.type === 'armor' && !x.base);

/**
 * Create or edit an item definition.
 * opts: { def?, title, saveLabel, onSave(def) }
 */
export function itemForm({ def = null, title = 'New item', saveLabel = 'Save', onSave }) {
  const d0 = def || { type: 'magic', name: '' };
  const eff = [...(d0.effects || []), {}, {}].slice(0, 2);
  const sel = (name, opts, cur) => `<select name="${name}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(cur ?? '') === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  openSheet({
    title,
    html: `
      <div class="item-form" data-type="${esc(d0.type)}">
        <label class="field"><span>Name</span><input name="name" value="${esc(d0.name)}" placeholder="e.g. Emberfang" autocomplete="off"></label>
        <div class="grid2 mt">
          <label class="field"><span>Type</span>${sel('type', Object.entries(TYPES).map(([k, v]) => [k, v.label]), d0.type)}</label>
          <label class="field"><span>Rarity</span>${sel('rarity', [['', '—'], ...RARITIES.map((r) => [r, r])], d0.rarity)}</label>
        </div>

        <div class="if-weapon grid2 mt">
          <label class="field"><span>Weapon kind</span>${sel('base', baseWeapons().map((w) => [w.id, `${w.name} (${w.die})`]), d0.base || d0.id || 'longsword')}</label>
          <label class="field"><span>Magic bonus (+hit, +damage)</span><input name="bonus" type="number" inputmode="numeric" value="${d0.bonus || 0}" min="0" max="5"></label>
          <label class="field"><span>Extra damage dice</span><input name="extraDice" value="${esc(d0.extraDice || '')}" placeholder="e.g. 1d6"></label>
          <label class="field"><span>Extra damage type</span><input name="extraType" value="${esc(d0.extraType || '')}" placeholder="e.g. fire"></label>
        </div>
        <div class="if-armor grid2 mt">
          <label class="field"><span>Armor kind</span>${sel('armorBase', baseArmor().map((a) => [a.id, `${a.name} (AC ${a.baseAC}, ${a.armor})`]), d0.base || d0.id || 'chain-mail')}</label>
          <label class="field"><span>Magic bonus (+AC)</span><input name="armorBonus" type="number" inputmode="numeric" value="${d0.bonus || 0}" min="0" max="5"></label>
        </div>
        <div class="if-shield mt">
          <label class="field"><span>Magic bonus (+AC on top of the shield’s 2)</span><input name="shieldBonus" type="number" inputmode="numeric" value="${d0.bonus || 0}" min="0" max="5"></label>
        </div>
        <div class="if-acbonus grid2 mt">
          <label class="field"><span>AC bonus while worn</span><input name="ac" type="number" inputmode="numeric" value="${d0.ac || 0}" min="0" max="5"></label>
          <label class="field check-field"><span>Only without armor</span><input name="noArmor" type="checkbox" ${d0.noArmor ? 'checked' : ''}></label>
        </div>

        <div class="field mt"><span>Roll bonuses while equipped</span></div>
        ${eff.map((e, i) => `
          <div class="row eff-row">
            ${sel(`effScope${i}`, [['', '— none —'], ...EFFECT_SCOPES], (e.scope || [])[0] || '')}
            <input name="effMod${i}" type="number" inputmode="numeric" value="${e.mod || ''}" placeholder="+1" style="width:80px">
          </div>`).join('')}

        <div class="field mt"><span>When used</span></div>
        <div class="grid2">
          <label class="field"><span>Heals (dice)</span><input name="heal" value="${esc(d0.use?.heal || '')}" placeholder="e.g. 2d4+2"></label>
          <label class="field"><span>Or rolls (dice)</span><input name="roll" value="${esc(d0.use?.roll || '')}" placeholder="e.g. 3d6"></label>
          <label class="field"><span>Roll label</span><input name="rollLabel" value="${esc(d0.use?.label || '')}" placeholder="e.g. fire damage"></label>
          <label class="field"><span>Charges (0 = none)</span><input name="charges" type="number" inputmode="numeric" value="${d0.charges || 0}" min="0" max="50"></label>
        </div>
        <label class="field check-field mt"><span>Used up after one use (potion, scroll…)</span><input name="consumable" type="checkbox" ${d0.consumable ? 'checked' : ''}></label>

        <label class="field mt"><span>Description (anything the app can’t do automatically)</span>
          <textarea name="text" rows="3" placeholder="What it does, how it looks…">${esc(d0.text || '')}</textarea></label>
      </div>`,
    actions: [
      { label: 'Cancel' },
      { label: saveLabel, kind: 'primary', onClick: (d) => {
        const out = readForm(d.querySelector('.item-form'), d0);
        if (!out.name) { toast('Give the item a name'); return false; }
        setTimeout(() => onSave(out), 0);
      } },
    ],
    onMount: (d) => {
      const f = d.querySelector('.item-form');
      const t = f.querySelector('[name=type]');
      t.addEventListener('change', () => { f.dataset.type = t.value; });
    },
  });
}

function readForm(f, old) {
  const el = (n) => f.querySelector(`[name="${n}"]`);
  const v = (n) => el(n)?.value?.trim() ?? '';
  const num = (n) => Math.max(0, parseInt(v(n), 10) || 0);
  const type = v('type');
  let def = { id: old.homebrew ? old.id : undefined, homebrew: !!old.homebrew };
  if (type === 'weapon') {
    const b = CATALOG.find((x) => x.id === v('base'));
    def = { ...def, category: b.category, die: b.die, dmgType: b.dmgType, props: [...b.props], note: b.note, base: b.id };
    if (num('bonus')) def.bonus = num('bonus');
    if (/^\d*d\d+$/.test(v('extraDice'))) { def.extraDice = v('extraDice'); def.extraType = v('extraType'); }
  } else if (type === 'armor') {
    const b = CATALOG.find((x) => x.id === v('armorBase'));
    def = { ...def, armor: b.armor, baseAC: b.baseAC, base: b.id };
    if (num('armorBonus')) def.bonus = num('armorBonus');
  } else if (type === 'shield') {
    def.ac = 2;
    if (num('shieldBonus')) def.bonus = num('shieldBonus');
  }
  if (type !== 'shield' && type !== 'armor' && num('ac')) { def.ac = num('ac'); if (el('noArmor').checked) def.noArmor = true; }
  const effects = [0, 1].map((i) => ({ scope: [v(`effScope${i}`)], mod: parseInt(v(`effMod${i}`), 10) || 0 })).filter((e) => e.scope[0] && e.mod);
  if (effects.length) def.effects = effects;
  if (v('heal')) def.use = { heal: v('heal') };
  else if (v('roll')) def.use = { roll: v('roll'), label: v('rollLabel') };
  if (num('charges')) def.charges = num('charges');
  if (el('consumable').checked) def.consumable = true;
  Object.assign(def, { name: v('name'), type, rarity: v('rarity') || undefined, text: v('text') || undefined });
  for (const k of Object.keys(def)) if (def[k] === undefined || def[k] === '') delete def[k];
  if (!def.homebrew) delete def.homebrew;
  if (!def.id) def.id = `custom-${def.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return def;
}

/* ---------- Item Workshop (DM) ---------- */

export function openWorkshop() {
  const draw = (d) => {
    const list = homebrew();
    d.querySelector('#ws-list').innerHTML = list.length ? list.map((it) => `
      <div class="item-row">
        ${iconHTML(it)}
        <span class="grow"><b>${esc(it.name)}</b>${it.rarity ? ` <span class="tag rar">${esc(it.rarity)}</span>` : ''}<small>${esc(itemLine(it) || it.text || TYPES[it.type]?.label || '')}</small></span>
        <button type="button" class="btn small" data-edit="${esc(it.id)}">Edit</button>
        <button type="button" class="btn small danger" data-del="${esc(it.id)}" aria-label="Delete ${esc(it.name)}">✕</button>
      </div>`).join('') : '<p class="muted center">No homebrew items yet. Make one and it shows up whenever you give items.</p>';
  };
  openSheet({
    title: '✎ Item Workshop',
    html: `
      <p class="muted" style="margin-top:0">Your own items, saved on this device for all your games. Players don’t need them installed: the full item goes with it when you give it.</p>
      <button type="button" class="btn primary block" data-new>＋ New item</button>
      <div class="card list item-list mt" id="ws-list"></div>
      <div class="row mt">
        <button type="button" class="btn grow" data-export>⇩ Export pack</button>
        <label class="btn grow" style="text-align:center">⇧ Import pack<input type="file" accept=".json,application/json" hidden data-import></label>
      </div>`,
    onMount: (d) => {
      draw(d);
      d.querySelector('form').addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if ('new' in b.dataset) itemForm({ title: 'New homebrew item', onSave: (def) => { saveHomebrew({ ...def, homebrew: true, id: undefined }); toast(`${def.name} saved`); setTimeout(openWorkshop, 0); } });
        else if (b.dataset.edit) {
          const it = homebrew().find((x) => x.id === b.dataset.edit);
          itemForm({ def: it, title: `Edit ${it.name}`, onSave: (def) => { saveHomebrew({ ...def, id: it.id }); setTimeout(openWorkshop, 0); } });
        } else if (b.dataset.del) {
          const it = homebrew().find((x) => x.id === b.dataset.del);
          deleteHomebrew(it.id);
          toast(`${it.name} deleted`);
          draw(d);
        } else if ('export' in b.dataset) {
          if (!homebrew().length) { toast('Nothing to export yet'); return; }
          downloadFile('tablekeeper-items.json', JSON.stringify({ tablekeeperItems: 1, items: homebrew() }, null, 2));
        }
      });
      d.querySelector('[data-import]').addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
          const data = JSON.parse(await file.text());
          const list = Array.isArray(data) ? data : data.items;
          if (!Array.isArray(list)) throw new Error('bad file');
          let n = 0;
          for (const it of list) {
            if (!it?.name || !TYPES[it.type]) continue;
            saveHomebrew({ ...it }); // same id replaces the older copy
            n += 1;
          }
          toast(`Imported ${n} item${n === 1 ? '' : 's'}`);
          draw(d);
        } catch {
          toast('That file isn’t a Tablekeeper item pack');
        }
      });
    },
  });
}

export { closeSheet };
