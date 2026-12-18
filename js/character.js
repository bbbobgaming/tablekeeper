// Character tab (player games): create a hero (Beginner preset or Advanced), then play it.
import { state, save, uid, activeGame, markDeleted, touch } from './store.js';
import { esc, signed, clamp, openSheet, promptNumber, confirmSheet, toast, downloadFile } from './ui.js';
import { rollAndShow, setModifierProvider } from './dice.js';
import { showSpellByName } from './rules.js';
import { PRESETS, LEVELS, buildPreset, presetById, presetSummary, className, speciesName } from './presets.js';
import { TRAITS, traitByKey, effectText, rollTraits, rerollOne, traitModifiers } from './traits.js';
import { TYPES, EQUIPPABLE, items, equipped, addItem, removeItem, setEquipped, computeAC, weaponAttack, itemModifiers, itemLine, iconHTML } from './items.js';
import { pickItem, itemDetailHTML } from './itempicker.js';

export const ABILITIES = [
  ['str', 'Strength'], ['dex', 'Dexterity'], ['con', 'Constitution'],
  ['int', 'Intelligence'], ['wis', 'Wisdom'], ['cha', 'Charisma'],
];
export const SKILLS = [
  ['acrobatics', 'Acrobatics', 'dex'], ['animal', 'Animal Handling', 'wis'], ['arcana', 'Arcana', 'int'],
  ['athletics', 'Athletics', 'str'], ['deception', 'Deception', 'cha'], ['history', 'History', 'int'],
  ['insight', 'Insight', 'wis'], ['intimidation', 'Intimidation', 'cha'], ['investigation', 'Investigation', 'int'],
  ['medicine', 'Medicine', 'wis'], ['nature', 'Nature', 'int'], ['perception', 'Perception', 'wis'],
  ['performance', 'Performance', 'cha'], ['persuasion', 'Persuasion', 'cha'], ['religion', 'Religion', 'int'],
  ['sleight', 'Sleight of Hand', 'dex'], ['stealth', 'Stealth', 'dex'], ['survival', 'Survival', 'wis'],
];
const SLOT_LABEL = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'];
const SPELL_GROUP = ['Cantrips', ...SLOT_LABEL.map((l) => `${l} level`)];

export const mod = (score) => Math.floor(((Number(score) || 0) - 10) / 2);
export const profBonus = (level) => 2 + Math.floor((clamp(Number(level) || 1, 1, 20) - 1) / 4);

export function newCharacter(name = 'New Adventurer') {
  return {
    id: uid(), locked: false, name, cls: '', level: 1, race: '', background: '', alignment: '', xp: 0,
    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    saves: {}, skills: {},
    ac: 10, speed: 30, initBonus: 0,
    hp: { max: 10, cur: 10, temp: 0 }, hitDie: 8, hitDiceUsed: 0, death: { s: 0, f: 0 },
    attacks: [],
    spellAbility: 'int', slots: Array.from({ length: 9 }, () => ({ max: 0, used: 0 })), spells: [],
    coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }, inventory: '', features: '', notes: '',
    traits: rollTraits(),
    items: [], autoAC: true,
  };
}

/** Fill in any missing fields (for imported or older saved characters). */
function normalize(c) {
  const base = newCharacter();
  const out = { ...base, ...c };
  for (const k of ['abilities', 'hp', 'death', 'coins']) out[k] = { ...base[k], ...(c[k] || {}) };
  out.saves = { ...(c.saves || {}) };
  out.skills = { ...(c.skills || {}) };
  out.attacks = Array.isArray(c.attacks) ? c.attacks : [];
  out.spells = Array.isArray(c.spells) ? c.spells : [];
  out.traits = Array.isArray(c.traits) ? c.traits : [];
  if (!Array.isArray(c.items)) delete out.items; // set up from preset or as empty on first open
  out.slots = base.slots.map((s, i) => ({ ...s, ...((c.slots || [])[i] || {}) }));
  return out;
}

export function activeChar() {
  const g = activeGame();
  if (!g || g.role !== 'player' || !g.charId) return null;
  const c = state.characters.find((x) => x.id === g.charId) || null;
  if (c) ensureItems(c);
  return c;
}

/** Older characters kept equipment as text: give them real items, and keep AC in step with gear. */
function ensureItems(c) {
  if (!Array.isArray(c.items)) {
    if (c.locked && c.preset) {
      const fresh = buildPreset(c.preset, c.level);
      Object.assign(c, { items: fresh.items, weaponRules: fresh.weaponRules, unarmored: fresh.unarmored, autoAC: true, attacks: fresh.attacks, inventory: '' });
    } else {
      c.items = [];
      c.autoAC = false; // keep the AC they typed in
    }
    save();
  }
  if (c.autoAC) {
    const r = computeAC(c);
    c.ac = r.ac;
    c.acLabel = r.label;
  }
}

/** Equipped weapons first, then hand-made attacks, spells and abilities. */
export const allAttacks = (c) => [...equipped(c).filter((i) => i.type === 'weapon').map((i) => weaponAttack(c, i)), ...c.attacks];
const findAttack = (c, id) => allAttacks(c).find((a) => a.id === id);

const abilMod = (c, a) => mod(c.abilities[a]);
const pb = (c) => profBonus(c.level);
const saveMod = (c, a) => abilMod(c, a) + (c.saves[a] ? pb(c) : 0);
const skillMod = (c, key) => {
  const sk = SKILLS.find((s) => s[0] === key);
  return abilMod(c, sk[2]) + (c.skills[key] || 0) * pb(c);
};
export const initMod = (c) => abilMod(c, 'dex') + (Number(c.initBonus) || 0);
const hitDiceLeft = (c) => Math.max(0, (Number(c.level) || 1) - c.hitDiceUsed);
const expr20 = (m) => `1d20${m ? signed(m) : ''}`;
const nameOf = (a) => ABILITIES.find((x) => x[0] === a)[1];
const skillName = (k) => SKILLS.find((s) => s[0] === k)[1];

// Active traits change matching rolls.
setModifierProvider((ctx) => [...traitModifiers(activeChar()?.traits, ctx), ...itemModifiers(activeChar(), ctx)]);

function derived(c) {
  const d = {
    prof: signed(pb(c)),
    pp: 10 + skillMod(c, 'perception'),
    init: signed(initMod(c)),
    spelldc: 8 + pb(c) + abilMod(c, c.spellAbility),
    spellatk: signed(pb(c) + abilMod(c, c.spellAbility)),
    hd: `${hitDiceLeft(c)} / ${c.level}`,
  };
  for (const [a] of ABILITIES) { d[`mod-${a}`] = signed(abilMod(c, a)); d[`save-${a}`] = signed(saveMod(c, a)); }
  for (const [k] of SKILLS) d[`skill-${k}`] = signed(skillMod(c, k));
  return d;
}

/* ---------- View state ---------- */

let root = null;
let tab = 'stats';
let btab = 'hero';
let editSlots = false;
let creating = null; // null | 'presets'
let presetFilter = 'all';

export function init(el) {
  root = el;
  root.addEventListener('input', onInput);
  root.addEventListener('change', onChange);
  root.addEventListener('click', onClick);
}

export function render() {
  const g = activeGame();
  if (!g || g.role !== 'player') {
    root.innerHTML = '<div class="empty"><p>Characters belong to player games.</p></div>';
    return;
  }
  const c = activeChar();
  if (!c) { root.innerHTML = creating === 'presets' ? viewPresetGallery() : viewCreateChooser(); return; }
  creating = null;
  root.innerHTML = c.locked ? viewBeginner(c) : viewAdvanced(c);
  refreshDerived();
}

function refreshDerived() {
  const c = activeChar();
  if (!c) return;
  const d = derived(c);
  root.querySelectorAll('[data-d]').forEach((el) => {
    const v = d[el.dataset.d];
    if (v !== undefined) el.textContent = v;
  });
}

/* ---------- Creation ---------- */

function viewCreateChooser() {
  return `
    <div class="create-hero">
      <h2>Create your hero</h2>
      <p class="muted">Choose how much you want to set up yourself.</p>
    </div>
    <button class="mode-card" data-act="mode-beginner">
      <span class="mode-tag">Recommended for new players</span>
      <b>Beginner</b>
      <span>Pick one of 30 ready-made heroes and a level. Stats, gear and spells are set up for you. Just play.</span>
    </button>
    <button class="mode-card" data-act="mode-advanced">
      <b>Advanced</b>
      <span>Build your own hero from scratch with the full character sheet.</span>
    </button>
    <button class="btn block mt" data-act="import">Import a character file</button>`;
}

function viewPresetGallery() {
  const classes = [...new Set(PRESETS.map((p) => p.cls))];
  const list = PRESETS.filter((p) => presetFilter === 'all' || (presetFilter === 'easy' ? p.diff === 'Easy' : p.cls === presetFilter));
  return `
    <div class="row between" style="margin-bottom:10px">
      <button class="btn small" data-act="create-back">‹ Back</button>
      <span class="muted">${list.length} heroes</span>
    </div>
    <div class="chips filter-chips">
      <button class="chip ${presetFilter === 'all' ? 'on' : ''}" data-filter="all">All</button>
      <button class="chip ${presetFilter === 'easy' ? 'on' : ''}" data-filter="easy">Easiest</button>
      ${classes.map((k) => `<button class="chip ${presetFilter === k ? 'on' : ''}" data-filter="${k}">${className(k)}</button>`).join('')}
    </div>
    <div class="preset-list">
      ${list.map((p) => `
        <button class="preset-card" data-preset="${p.id}">
          <span class="preset-top"><b>${esc(p.name)}</b><span class="tag diff-${p.diff.toLowerCase()}">${p.diff}</span></span>
          <span class="preset-sub">${esc(speciesName(p.sp))} ${esc(className(p.cls))} · ${esc(p.role)}</span>
          <span class="preset-blurb">${esc(p.blurb)}</span>
        </button>`).join('')}
    </div>`;
}

function presetSheet(id) {
  const p = presetById(id);
  let level = 1;
  const summary = () => {
    const s = presetSummary(id, level);
    return `
      <div class="grid3 preset-stats">
        <div><span>HP</span><b>${s.hp}</b></div>
        <div><span>AC</span><b>${s.ac}</b></div>
        <div><span>Spells</span><b>${s.spells || '–'}</b></div>
      </div>
      <p class="muted" style="margin:10px 0 0">Main attack: <b style="color:var(--text)">${esc(s.main)}</b></p>`;
  };
  openSheet({
    title: p.name,
    html: `
      <p class="sb-meta" style="margin-bottom:6px">${esc(speciesName(p.sp))} ${esc(className(p.cls))} · ${esc(p.bg)} · ${esc(p.align)}</p>
      <p style="margin-top:0">${esc(p.blurb)}</p>
      <div class="field"><span>Choose a level</span></div>
      <div class="seg level-seg">${LEVELS.map((l) => `<button type="button" data-level="${l}" class="${l === level ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div id="preset-summary">${summary()}</div>
      <p class="muted small-note">Everything is set for you and can’t be changed, except HP, spell slots, coins and notes as you play. You also roll 3 traits: 2 flaws and 1 virtue.</p>`,
    actions: [
      { label: 'Back' },
      { label: 'Choose this hero', kind: 'primary', onClick: () => {
        const c = buildPreset(id, level);
        c.traits = rollTraits();
        addToGame(c);
        setTimeout(() => revealTraits(c), 0);
      } },
    ],
    onMount: (d) => d.querySelectorAll('[data-level]').forEach((b) => {
      b.onclick = () => {
        level = +b.dataset.level;
        d.querySelectorAll('[data-level]').forEach((x) => x.classList.toggle('on', x === b));
        d.querySelector('#preset-summary').innerHTML = summary();
      };
    }),
  });
}

function addToGame(c) {
  const g = activeGame();
  state.characters.push(c);
  touch(c.id);
  g.charId = c.id;
  creating = null;
  tab = 'stats';
  btab = 'hero';
  save();
  render();
}

function traitRowHTML(t, i, { toggle = true, reroll = false } = {}) {
  const def = traitByKey(t.key);
  if (!def) return '';
  return `
    <div class="trait ${def.type} ${t.active ? 'active' : ''}">
      <div class="trait-main">
        <div class="trait-name"><span class="tag ${def.type === 'virtue' ? 'virtue' : 'flaw'}">${def.type === 'virtue' ? 'Virtue' : 'Flaw'}</span> <b>${esc(def.name)}</b></div>
        <div class="trait-text"><span class="muted">When:</span> ${esc(def.trigger)}</div>
        <div class="trait-text"><span class="muted">Effect:</span> ${esc(effectText(def))}</div>
      </div>
      <div class="trait-side">
        ${toggle ? `<button class="btn small trait-toggle ${t.active ? 'on' : ''}" data-act="trait-toggle" data-i="${i}" aria-pressed="${t.active}">${t.active ? 'Triggered' : 'Trigger'}</button>` : ''}
        ${reroll ? `<button class="icon-btn" data-act="trait-reroll" data-i="${i}" aria-label="Re-roll ${esc(def.name)}" title="Re-roll this trait">↻</button>` : ''}
      </div>
    </div>`;
}

function revealTraits(c) {
  openSheet({
    title: 'Your traits',
    html: `
      <p class="muted" style="margin-top:0">Fate has spoken. Every hero has flaws, and one shining virtue.</p>
      <div class="trait-reveal">${c.traits.map((t, i) => `<div class="reveal-item" style="animation-delay:${i * 0.35}s">${traitRowHTML(t, i, { toggle: false })}</div>`).join('')}</div>
      <p class="muted small-note">When a trait’s situation happens in play, tap <b>Trigger</b> on your sheet. Its effect is then added to matching rolls until you turn it off.</p>`,
    actions: [{ label: 'Let’s play', kind: 'primary' }],
  });
}

/* ---------- Shared blocks ---------- */

const hpClass = (pct) => (pct <= 25 ? 'low' : pct <= 50 ? 'mid' : '');

function hpCard(c, { editMax }) {
  const pct = c.hp.max > 0 ? clamp((c.hp.cur / c.hp.max) * 100, 0, 100) : 0;
  return `
    <div class="card hp-card">
      <div class="hp-top">
        <div>
          <div class="field"><span>Hit points</span></div>
          <div class="hp-num"><b>${c.hp.cur}</b><span>/ ${c.hp.max}</span></div>
          ${c.hp.temp ? `<div class="temp">+${c.hp.temp} temporary</div>` : ''}
        </div>
        ${editMax ? `<label class="field hp-max"><span>Max HP</span><input type="number" inputmode="numeric" data-bind="hp.max" value="${c.hp.max}" min="1"></label>` : ''}
      </div>
      <div class="hpbar big"><i style="width:${pct}%" class="${hpClass(pct)}"></i></div>
      ${c.hp.cur === 0 ? '<div class="down-note">At 0 HP: roll death saves.</div>' : ''}
      <div class="grid3 mt">
        <button class="btn danger" data-act="hp-damage">Damage</button>
        <button class="btn" data-act="hp-heal">Heal</button>
        <button class="btn" data-act="hp-temp">Temp HP</button>
      </div>
    </div>`;
}

function deathSaves(c) {
  return `
    <div class="card">
      <div class="ds-row"><span>Successes</span><div class="pips">${[0, 1, 2].map((i) => `<button class="pip ok ${i < c.death.s ? 'on' : ''}" data-act="death" data-k="s" data-i="${i}" aria-label="Success ${i + 1}"></button>`).join('')}</div></div>
      <div class="ds-row"><span>Failures</span><div class="pips">${[0, 1, 2].map((i) => `<button class="pip fail ${i < c.death.f ? 'on' : ''}" data-act="death" data-k="f" data-i="${i}" aria-label="Failure ${i + 1}"></button>`).join('')}</div></div>
      <button class="btn small block mt" data-act="roll-death">Roll death save</button>
    </div>`;
}

function traitsCard(c, { reroll }) {
  if (!c.traits?.length) {
    return `<div class="card center"><p class="muted" style="margin-top:0">This hero has no traits yet.</p><button class="btn" data-act="traits-roll">Roll traits</button></div>`;
  }
  return `<div class="card list traits-card">${c.traits.map((t, i) => traitRowHTML(t, i, { reroll })).join('')}</div>`;
}

function slotsBlock(c, { editable }) {
  const shown = c.slots.map((s, i) => ({ ...s, i })).filter((s) => editSlots || s.max > 0);
  if (!editable && !shown.length) return '';
  return `
    <h3 class="section">Spell slots ${editable ? `<button class="btn small" data-act="edit-slots">${editSlots ? 'Done' : 'Edit'}</button>` : '<span class="hint">Tap a dot to use a slot</span>'}</h3>
    <div class="card list">
      ${shown.length ? shown.map((s) => `
        <div class="slot-row">
          <span class="lvl">${SLOT_LABEL[s.i]}</span>
          <div class="pips grow">${Array.from({ length: s.max }, (_, j) => `<button class="pip ${j < s.max - s.used ? 'on' : ''}" data-act="slot" data-i="${s.i}" data-j="${j}" aria-label="${SLOT_LABEL[s.i]} level slot ${j + 1}"></button>`).join('') || '<span class="muted">none</span>'}</div>
          ${editable && editSlots ? `<div class="stepper"><button data-act="slot-max" data-i="${s.i}" data-d="-1" aria-label="Fewer slots">−</button><output>${s.max}</output><button data-act="slot-max" data-i="${s.i}" data-d="1" aria-label="More slots">+</button></div>` : ''}
        </div>`).join('') : '<p class="muted center" style="padding:6px 14px">Tap Edit to set how many slots you have. Filled dots are slots you can still use.</p>'}
    </div>`;
}

function spellList(c, { editable }) {
  const groups = SPELL_GROUP.map((label, lvl) => ({ label, lvl, items: c.spells.filter((s) => (+s.level || 0) === lvl) })).filter((g) => g.items.length);
  if (!groups.length) {
    return editable ? '<div class="card"><p class="muted center" style="margin:0">Add spells by name. Tap one to read its full description from the SRD. The dot marks it as prepared.</p></div>' : '';
  }
  return groups.map((g) => `
    <div class="field" style="margin:10px 4px 6px"><span>${g.label}</span></div>
    <div class="card list">
      ${g.items.map((s) => `
        <div class="li spell-li">
          ${editable ? `<button class="prof-dot ${s.prepared ? 'p1' : ''}" data-act="spell-prep" data-id="${s.id}" aria-label="Prepared" aria-pressed="${!!s.prepared}"></button>` : ''}
          <button class="li-main" data-act="spell-open" data-id="${s.id}"><span>${esc(s.name)}${s.note ? `<small>${esc(s.note)}</small>` : ''}</span><span class="chev">›</span></button>
          ${editable ? `<button class="icon-btn" data-act="spell-del" data-id="${s.id}" aria-label="Remove ${esc(s.name)}">✕</button>` : ''}
        </div>`).join('')}
    </div>`).join('');
}

function actionCards(c, list) {
  return list.map((a) => `
    <div class="action-card">
      <div class="a-name">${esc(a.name)}${a.save ? ` <span class="tag">${esc(a.save)}</span>` : ''}${a.note ? `<small>${esc(a.note)}</small>` : ''}</div>
      <div class="a-btns">
        ${a.bonus !== null && a.bonus !== undefined && a.bonus !== '' ? `<button class="btn small" data-act="attack-hit" data-id="${a.id}" aria-label="Roll to hit">Hit ${signed(Number(a.bonus) || 0)}</button>` : ''}
        ${a.damage ? `<button class="btn small ${a.heal ? 'heal' : ''}" data-act="attack-dmg" data-id="${a.id}" aria-label="${a.heal ? 'Roll healing' : 'Roll damage'}">${a.heal ? '♥ ' : ''}${esc(a.damage)}</button>` : ''}
      </div>
    </div>`).join('');
}

function charHead(c) {
  return `
    <div class="char-head">
      <div class="grow">
        <div class="char-name">${esc(c.name || 'Unnamed')}</div>
        <div class="muted char-sub">${esc(c.race)} ${esc(c.cls)} · Level ${c.level}${c.locked ? ' · <span class="tag">Beginner</span>' : ''}</div>
      </div>
      <button class="btn" data-act="menu" aria-label="Character options">⋯</button>
    </div>`;
}

/* ---------- Beginner sheet ---------- */

function viewBeginner(c) {
  const body = { hero: beginnerHero, actions: beginnerActions, bag: beginnerBag }[btab](c);
  return `
    ${charHead(c)}
    <div class="seg" role="tablist">
      ${[['hero', 'Hero'], ['actions', 'Actions'], ['bag', 'Bag']].map(([k, l]) =>
        `<button data-btab="${k}" class="${btab === k ? 'on' : ''}" role="tab" aria-selected="${btab === k}">${l}</button>`).join('')}
    </div>
    ${body}`;
}

function beginnerHero(c) {
  const mine = SKILLS.filter(([k]) => c.skills[k]);
  const others = SKILLS.filter(([k]) => !c.skills[k]);
  const skillRow = ([k, n, a]) => `
    <div class="li"><button class="li-main" data-act="roll-skill" data-k="${k}"><span>${n}<small>${a.toUpperCase()}${c.skills[k] === 2 ? ' · expert' : ''}</small></span><b data-d="skill-${k}"></b></button></div>`;
  return `
    ${c.blurb ? `<p class="muted concept-line">${esc(c.blurb)}</p>` : ''}
    ${hpCard(c, { editMax: false })}
    <div class="grid3">
      <div class="card stat-btn static" title="${esc(c.acLabel || '')}"><span>Armor class</span><b>${c.ac}</b></div>
      <button class="card stat-btn" data-act="roll-init"><span>Initiative</span><b data-d="init"></b></button>
      <div class="card stat-btn static"><span>Speed</span><b>${c.speed}<small> ft</small></b></div>
    </div>
    ${c.hp.cur === 0 ? `<h3 class="section">Death saves</h3>${deathSaves(c)}` : ''}

    <h3 class="section">Traits <span class="hint">Tap Trigger when it happens</span></h3>
    ${traitsCard(c, { reroll: false })}

    <h3 class="section">Abilities <span class="hint">Tap to roll a check</span></h3>
    <div class="abilities">
      ${ABILITIES.map(([a, n]) => `
        <div class="ability">
          <button class="ab-roll" data-act="roll-ability" data-a="${a}" aria-label="Roll ${n} check">
            <span class="ab-name">${a.toUpperCase()}</span><span class="ab-mod" data-d="mod-${a}"></span>
          </button>
          <span class="ab-score-static">${c.abilities[a]}</span>
        </div>`).join('')}
    </div>

    <h3 class="section">Your skills</h3>
    <div class="card list">${mine.map(skillRow).join('')}</div>
    <details class="card list more-skills"><summary>Other skills</summary>${others.map(skillRow).join('')}</details>

    <h3 class="section">Saving throws</h3>
    <div class="card list">
      ${ABILITIES.map(([a, n]) => `<div class="li"><button class="li-main" data-act="roll-save" data-a="${a}"><span>${n}${c.saves[a] ? '<small>proficient</small>' : ''}</span><b data-d="save-${a}"></b></button></div>`).join('')}
    </div>`;
}

function beginnerActions(c) {
  const weapons = allAttacks(c).filter((a) => !a.spell && a.bonus !== null);
  const spells = c.attacks.filter((a) => a.spell);
  const features = c.attacks.filter((a) => !a.spell && a.bonus === null);
  return `
    <h3 class="section" style="margin-top:4px">Weapons</h3>
    <div class="card list">${actionCards(c, weapons) || '<p class="muted center">No weapons.</p>'}</div>
    ${spells.length ? `<h3 class="section">Spell attacks &amp; healing</h3><div class="card list">${actionCards(c, spells)}</div>` : ''}
    ${features.length ? `<h3 class="section">Special abilities</h3><div class="card list">${actionCards(c, features)}</div>` : ''}
    ${slotsBlock(c, { editable: false })}
    ${c.spells.length ? `<h3 class="section">All spells <span class="hint">Tap to read</span></h3>${spellList(c, { editable: false })}` : ''}
    <h3 class="section">Rest</h3>
    <div class="card">
      <div class="row">
        <div class="grow"><div class="field"><span>Hit dice (d${c.hitDie})</span></div><b data-d="hd" style="font-size:1.2rem"></b></div>
        <button class="btn" data-act="spend-hd">Spend 1</button>
      </div>
      <button class="btn block mt" data-act="long-rest">Long rest</button>
    </div>
    ${c.hp.cur !== 0 ? `<h3 class="section">Death saves</h3>${deathSaves(c)}` : ''}`;
}

function beginnerBag(c) {
  return `
    ${itemsSection(c, { canEdit: false })}
    <h3 class="section">Coins</h3>
    <div class="card grid5">
      ${['cp', 'sp', 'ep', 'gp', 'pp'].map((k) => field(`coins.${k}`, c.coins[k], k.toUpperCase(), { type: 'number', attrs: 'min="0"' })).join('')}
    </div>
    <h3 class="section">Features</h3>
    <div class="card list">
      ${(c.featureList || []).map((f) => `<div class="feature"><b>${esc(f.name)}</b> <span class="muted">· ${esc(f.src)}</span><p>${esc(f.text)}</p></div>`).join('')}
    </div>
    <h3 class="section">Notes</h3>
    <textarea data-bind="notes" placeholder="Allies, quests, secrets…">${esc(c.notes)}</textarea>`;
}

/* ---------- Equipment ---------- */

const usable = (it) => !!(it.use || it.consumable || it.charges);

function itemRow(it) {
  const canEquip = EQUIPPABLE.has(it.type);
  return `
    <div class="item-row ${it.equipped ? 'equipped' : ''}">
      <button type="button" class="item-open" data-act="item-open" data-uid="${it.uid}">
        ${iconHTML(it)}
        <span class="grow"><b>${esc(it.name)}</b>${it.qty > 1 ? ` <span class="qty">×${it.qty}</span>` : ''}<small>${esc(itemLine(it))}</small></span>
      </button>
      ${usable(it) ? `<button type="button" class="btn small" data-act="item-use" data-uid="${it.uid}">Use</button>` : ''}
      ${canEquip ? `<button type="button" class="btn small equip-btn ${it.equipped ? 'on' : ''}" data-act="item-equip" data-uid="${it.uid}" aria-pressed="${!!it.equipped}">${it.equipped ? 'Equipped' : 'Equip'}</button>` : ''}
    </div>`;
}

function itemsSection(c, { canEdit }) {
  const list = items(c);
  const worn = list.filter((i) => i.equipped);
  const bag = list.filter((i) => !i.equipped);
  return `
    <h3 class="section" style="margin-top:4px">Equipped <span class="hint">AC ${c.ac}${c.autoAC ? '' : ' (typed in)'}</span></h3>
    <div class="card list item-list">${worn.map(itemRow).join('') || '<p class="muted center">Nothing equipped.</p>'}</div>
    <h3 class="section">Bag ${canEdit ? '<button class="btn small" data-act="item-add">＋ Add item</button>' : ''}</h3>
    <div class="card list item-list">${bag.map(itemRow).join('') || `<p class="muted center">${canEdit ? 'Empty. Add items from the catalog or make your own.' : 'Empty. Your DM gives you items during the game.'}</p>`}</div>
    ${!canEdit ? '<p class="muted small-note">Only your DM can give or take items. You can equip and use what you have.</p>' : ''}`;
}

function openItem(c, it) {
  const canEdit = !c.locked;
  openSheet({
    title: it.name,
    html: `
      ${itemDetailHTML(it)}
      ${it.qty > 1 ? `<p class="muted">You have ${it.qty}.</p>` : ''}
      ${canEdit ? `
        <div class="row mt">
          <span class="grow muted">Quantity</span>
          <div class="stepper"><button type="button" data-q="-1" aria-label="One less">−</button><output id="it-q">${it.qty}</output><button type="button" data-q="1" aria-label="One more">+</button></div>
        </div>` : ''}`,
    actions: [
      ...(canEdit ? [{ label: 'Remove', kind: 'danger', onClick: () => { removeItem(c, it.uid, it.qty); save(); render(); toast(`${it.name} removed`); } }] : []),
      ...(usable(it) ? [{ label: 'Use', onClick: () => { setTimeout(() => useItem(c, it), 0); } }] : []),
      ...(EQUIPPABLE.has(it.type) ? [{ label: it.equipped ? 'Unequip' : 'Equip', kind: 'primary', onClick: () => equipItem(c, it, !it.equipped) }] : [{ label: 'Close', kind: 'primary' }]),
    ],
    onMount: (d) => d.querySelector('form').addEventListener('click', (e) => {
      const b = e.target.closest('[data-q]');
      if (!b) return;
      it.qty = Math.max(1, Math.min(999, it.qty + +b.dataset.q));
      d.querySelector('#it-q').textContent = it.qty;
      save();
      render();
    }),
  });
}

function equipItem(c, it, on) {
  const before = c.ac;
  setEquipped(c, it, on);
  ensureItems(c);
  save();
  render();
  const acNote = c.autoAC && c.ac !== before ? ` AC ${before} → ${c.ac}.` : '';
  toast(`${on ? 'Equipped' : 'Unequipped'} ${it.name}.${acNote}`);
}

function useItem(c, it) {
  if (it.charges && (it.used || 0) >= it.charges) return toast(`${it.name} has no charges left. They come back after a long rest.`);
  const spend = () => {
    if (it.charges) it.used = (it.used || 0) + 1;
    else if (it.consumable) removeItem(c, it.uid, 1);
    save();
    render();
  };
  if (it.use?.heal) {
    spend();
    rollAndShow(it.use.heal, `${it.name}: healing`, { useMode: false, onDone: (r) => {
      c.hp.cur = Math.min(c.hp.max, c.hp.cur + Math.max(0, r.total));
      if (c.hp.cur > 0) c.death = { s: 0, f: 0 };
      save();
      render();
    } });
  } else if (it.use?.roll) {
    spend();
    rollAndShow(it.use.roll, `${it.name}${it.use.label ? `: ${it.use.label}` : ''}`, { useMode: false });
  } else {
    spend();
    toast(`Used ${it.name}${it.text ? `: ${it.text}` : ''}`, 4000);
  }
}

/* ---------- Advanced sheet ---------- */

const field = (path, value, label, { type = 'text', attrs = '' } = {}) => `
  <label class="field"><span>${label}</span>
    <input type="${type}" ${type === 'number' ? 'inputmode="numeric"' : ''} data-bind="${path}" value="${esc(value)}" ${attrs}>
  </label>`;

function viewAdvanced(c) {
  return `
    ${charHead(c)}
    <div class="seg" role="tablist">
      ${[['stats', 'Stats'], ['combat', 'Combat'], ['spells', 'Spells'], ['gear', 'Gear']].map(([k, l]) =>
        `<button data-tab="${k}" class="${tab === k ? 'on' : ''}" role="tab" aria-selected="${tab === k}">${l}</button>`).join('')}
    </div>
    <div id="char-body">${({ stats: viewStats, combat: viewCombat, spells: viewSpells, gear: viewGear })[tab](c)}</div>`;
}

function viewStats(c) {
  return `
    <div class="card">
      ${field('name', c.name, 'Name')}
      <div class="grid2 mt">
        ${field('cls', c.cls, 'Class')}
        ${field('level', c.level, 'Level', { type: 'number', attrs: 'min="1" max="20"' })}
        ${field('race', c.race, 'Species')}
        ${field('background', c.background, 'Background')}
        ${field('alignment', c.alignment, 'Alignment')}
        ${field('xp', c.xp, 'XP', { type: 'number', attrs: 'min="0"' })}
      </div>
      <div class="stat-strip">
        <div><span>Proficiency</span><b data-d="prof"></b></div>
        <div><span>Passive Perception</span><b data-d="pp"></b></div>
      </div>
    </div>

    <h3 class="section">Traits ${c.traits?.length ? '<button class="btn small" data-act="traits-pick">Change</button>' : ''}</h3>
    ${traitsCard(c, { reroll: true })}

    <h3 class="section">Abilities <span class="hint">Tap a modifier to roll a check</span></h3>
    <div class="abilities">
      ${ABILITIES.map(([a, n]) => `
        <div class="ability">
          <button class="ab-roll" data-act="roll-ability" data-a="${a}" aria-label="Roll ${n} check">
            <span class="ab-name">${a.toUpperCase()}</span><span class="ab-mod" data-d="mod-${a}"></span>
          </button>
          <input type="number" inputmode="numeric" class="ab-score" data-bind="abilities.${a}" value="${c.abilities[a]}" aria-label="${n} score" min="1" max="30">
        </div>`).join('')}
    </div>

    <h3 class="section">Saving throws <span class="hint">Dot = proficient</span></h3>
    <div class="card list">
      ${ABILITIES.map(([a, n]) => `
        <div class="li">
          <button class="prof-dot ${c.saves[a] ? 'p1' : ''}" data-act="toggle-save" data-a="${a}" aria-label="Proficient in ${n} saves" aria-pressed="${!!c.saves[a]}"></button>
          <button class="li-main" data-act="roll-save" data-a="${a}"><span>${n}</span><b data-d="save-${a}"></b></button>
        </div>`).join('')}
    </div>

    <h3 class="section">Skills <span class="hint">Dot: off → proficient → expertise</span></h3>
    <div class="card list">
      ${SKILLS.map(([k, n, a]) => `
        <div class="li">
          <button class="prof-dot p${c.skills[k] || 0}" data-act="cycle-skill" data-k="${k}" aria-label="${n} proficiency"></button>
          <button class="li-main" data-act="roll-skill" data-k="${k}"><span>${n}<small>${a.toUpperCase()}</small></span><b data-d="skill-${k}"></b></button>
        </div>`).join('')}
    </div>`;
}

function viewCombat(c) {
  return `
    ${hpCard(c, { editMax: true })}
    <div class="grid3">
      ${c.autoAC
    ? `<button class="card stat-btn" data-act="ac-mode" title="${esc(c.acLabel || '')}"><span>Armor class</span><b>${c.ac}</b><small class="muted" style="font-size:.65rem">from gear · tap to type</small></button>`
    : `<div class="card" style="margin:0">${field('ac', c.ac, 'Armor class', { type: 'number' })}<button type="button" class="btn small block" style="margin-top:4px" data-act="ac-mode">Use gear</button></div>`}
      <button class="card stat-btn" data-act="roll-init"><span>Initiative</span><b data-d="init"></b></button>
      <div class="card" style="margin:0">${field('speed', c.speed, 'Speed (ft)', { type: 'number' })}</div>
    </div>
    <div class="row mt">
      <label class="field grow"><span>Extra initiative bonus</span><input type="number" inputmode="numeric" data-bind="initBonus" value="${c.initBonus}"></label>
    </div>

    <h3 class="section">Death saves</h3>
    ${deathSaves(c)}

    <h3 class="section">Hit dice &amp; rest</h3>
    <div class="card">
      <div class="row">
        <label class="field" style="width:96px"><span>Hit die</span>
          <select data-bind="hitDie">${[6, 8, 10, 12].map((d) => `<option value="${d}" ${+c.hitDie === d ? 'selected' : ''}>d${d}</option>`).join('')}</select>
        </label>
        <div class="grow"><div class="field"><span>Remaining</span></div><b data-d="hd" style="font-size:1.2rem"></b></div>
        <button class="btn" data-act="spend-hd">Spend 1</button>
      </div>
      <button class="btn block mt" data-act="long-rest">Long rest</button>
    </div>

    <h3 class="section">Attacks <button class="btn small" data-act="attack-add">＋ Add</button></h3>
    <div class="card list">
      ${allAttacks(c).length ? allAttacks(c).map((a) => `
        <div class="attack">
          <button class="a-name" style="background:none;border:0;text-align:left;padding:0" data-act="${a.fromItem ? 'item-open' : 'attack-edit'}" data-id="${a.id}" data-uid="${a.id}">${esc(a.name)}${a.note ? `<small>${esc(a.note)}</small>` : ''}</button>
          ${a.bonus !== null && a.bonus !== undefined && a.bonus !== '' ? `<button class="btn small" data-act="attack-hit" data-id="${a.id}" aria-label="Roll to hit">${signed(Number(a.bonus) || 0)}</button>` : ''}
          ${a.damage ? `<button class="btn small" data-act="attack-dmg" data-id="${a.id}" aria-label="Roll damage">${esc(a.damage)}</button>` : ''}
        </div>`).join('') : '<p class="muted center" style="padding:6px 14px">Equip a weapon on the Gear tab, or add an attack, to roll to-hit and damage in one tap.</p>'}
    </div>`;
}

function viewSpells(c) {
  return `
    <div class="card">
      <label class="field"><span>Spellcasting ability</span>
        <select data-bind="spellAbility">${ABILITIES.map(([a, n]) => `<option value="${a}" ${c.spellAbility === a ? 'selected' : ''}>${n}</option>`).join('')}</select>
      </label>
      <div class="stat-strip">
        <div><span>Spell save DC</span><b data-d="spelldc"></b></div>
        <button class="ab-roll" style="width:auto" data-act="roll-spellatk"><span class="ab-name">SPELL ATTACK</span><b data-d="spellatk" style="font:700 1.35rem var(--serif);color:var(--gold-2)"></b></button>
      </div>
    </div>
    ${slotsBlock(c, { editable: true })}
    <h3 class="section">Spells <button class="btn small" data-act="spell-add">＋ Add</button></h3>
    ${spellList(c, { editable: true })}`;
}

function viewGear(c) {
  return `
    ${itemsSection(c, { canEdit: true })}
    <h3 class="section">Coins</h3>
    <div class="card grid5">
      ${['cp', 'sp', 'ep', 'gp', 'pp'].map((k) => field(`coins.${k}`, c.coins[k], k.toUpperCase(), { type: 'number', attrs: 'min="0"' })).join('')}
    </div>
    ${c.inventory ? `<h3 class="section">Old inventory notes</h3>
    <textarea data-bind="inventory" placeholder="">${esc(c.inventory)}</textarea>
    <p class="muted small-note">This was your equipment list from before items existed. Add the real items above when you like, then clear this.</p>` : ''}
    <h3 class="section">Features &amp; traits</h3>
    <textarea data-bind="features" placeholder="Darkvision, Second Wind, Sneak Attack…">${esc(c.features)}</textarea>
    <h3 class="section">Notes</h3>
    <textarea data-bind="notes" placeholder="Allies, quests, secrets…">${esc(c.notes)}</textarea>`;
}

/* ---------- Events ---------- */

function setPath(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  keys.reduce((o, k) => o[k], obj)[last] = value;
}

// Fields a beginner (locked) character may still edit.
const BEGINNER_EDITABLE = /^(coins\.|notes$)/;

function onInput(e) {
  const path = e.target.dataset.bind;
  if (!path || e.target.tagName === 'SELECT') return;
  const c = activeChar();
  if (!c || (c.locked && !BEGINNER_EDITABLE.test(path))) return;
  let v = e.target.value;
  if (e.target.type === 'number') v = v === '' ? 0 : Number(v);
  setPath(c, path, v);
  if (path === 'hp.max' && c.hp.cur > c.hp.max && c.hp.max > 0) c.hp.cur = c.hp.max;
  if (path === 'name') { const el = root.querySelector('.char-name'); if (el) el.textContent = v || 'Unnamed'; }
  save();
  refreshDerived();
}

function onChange(e) {
  const path = e.target.dataset.bind;
  const c = activeChar();
  if (!c) return;
  if (e.target.tagName === 'SELECT' && path && !c.locked) {
    setPath(c, path, path === 'hitDie' ? Number(e.target.value) : e.target.value);
    save();
    refreshDerived();
  } else if (path === 'hp.max' || path === 'level' || path === 'cls' || path === 'race') {
    render();
  }
}

function onClick(e) {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.dataset.tab) { tab = t.dataset.tab; render(); window.scrollTo(0, 0); return; }
  if (t.dataset.btab) { btab = t.dataset.btab; render(); window.scrollTo(0, 0); return; }
  if (t.dataset.filter) { presetFilter = t.dataset.filter; render(); return; }
  if (t.dataset.preset) { presetSheet(t.dataset.preset); return; }
  const act = t.dataset.act;
  if (!act) return;
  const c = activeChar();

  switch (act) {
    case 'mode-beginner': creating = 'presets'; render(); window.scrollTo(0, 0); return;
    case 'mode-advanced': addToGame(newCharacter()); setTimeout(() => revealTraits(activeChar()), 0); return;
    case 'create-back': creating = null; render(); return;
    case 'import': return importCharacter();
    case 'menu': return openMenu(c);

    case 'roll-ability': return rollAndShow(expr20(abilMod(c, t.dataset.a)), `${nameOf(t.dataset.a)} check`, { ctx: { kind: 'check', ability: t.dataset.a } });
    case 'roll-save': return rollAndShow(expr20(saveMod(c, t.dataset.a)), `${nameOf(t.dataset.a)} save`, { ctx: { kind: 'save', ability: t.dataset.a } });
    case 'roll-skill': {
      const k = t.dataset.k;
      return rollAndShow(expr20(skillMod(c, k)), skillName(k), { ctx: { kind: 'check', ability: SKILLS.find((s) => s[0] === k)[2], skill: k } });
    }
    case 'roll-init': return rollAndShow(expr20(initMod(c)), 'Initiative', { ctx: { kind: 'init', ability: 'dex' } });
    case 'roll-spellatk': return rollAndShow(expr20(pb(c) + abilMod(c, c.spellAbility)), 'Spell attack', { ctx: { kind: 'attack' } });
    case 'roll-death': return rollDeathSave(c);

    case 'toggle-save': if (c.locked) return; c.saves[t.dataset.a] = !c.saves[t.dataset.a]; break;
    case 'cycle-skill': if (c.locked) return; c.skills[t.dataset.k] = ((c.skills[t.dataset.k] || 0) + 1) % 3; break;

    case 'trait-toggle': {
      const tr = c.traits[+t.dataset.i];
      tr.active = !tr.active;
      const def = traitByKey(tr.key);
      if (tr.active) toast(`${def.name} triggered: ${effectText(def)}`, 3000);
      break;
    }
    case 'trait-reroll': if (c.locked) return; c.traits[+t.dataset.i] = rerollOne(c.traits, +t.dataset.i); break;
    case 'traits-roll': c.traits = rollTraits(); save(); render(); return revealTraits(c);
    case 'traits-pick': return pickTraits(c);

    case 'hp-damage': return hpPrompt(c, 'damage');
    case 'hp-heal': return hpPrompt(c, 'heal');
    case 'hp-temp': return hpPrompt(c, 'temp');

    case 'death': {
      const k = t.dataset.k; const i = +t.dataset.i;
      c.death[k] = c.death[k] === i + 1 ? i : i + 1;
      break;
    }
    case 'spend-hd': return spendHitDie(c);
    case 'long-rest': return longRest(c);

    case 'attack-add': return editAttack(c, null);
    case 'item-open': { const it = items(c).find((i) => i.uid === t.dataset.uid); return it && openItem(c, it); }
    case 'item-equip': { const it = items(c).find((i) => i.uid === t.dataset.uid); return it && equipItem(c, it, !it.equipped); }
    case 'item-use': { const it = items(c).find((i) => i.uid === t.dataset.uid); return it && useItem(c, it); }
    case 'item-add':
      if (c.locked) return;
      return pickItem({ title: 'Add item', actionLabel: 'Add to bag', withHomebrew: false, onPick: (def, qty) => { addItem(c, def, qty); save(); render(); toast(`Added ${def.name}${qty > 1 ? ` ×${qty}` : ''}`); } });
    case 'ac-mode':
      if (c.locked) return;
      c.autoAC = !c.autoAC;
      ensureItems(c);
      toast(c.autoAC ? `AC now comes from your gear: ${c.ac}` : 'Type your AC in yourself');
      break;
    case 'attack-edit': return editAttack(c, c.attacks.find((a) => a.id === t.dataset.id));
    case 'attack-hit': {
      const a = findAttack(c, t.dataset.id);
      return rollAndShow(expr20(Number(a.bonus) || 0), `${a.name}: to hit`, { ctx: { kind: 'attack' } });
    }
    case 'attack-dmg': {
      const a = findAttack(c, t.dataset.id);
      return rollAndShow(a.damage, `${a.name}: ${a.heal ? 'healing' : 'damage'}`, { useMode: false, ctx: a.heal ? null : { kind: 'damage' } });
    }

    case 'edit-slots': editSlots = !editSlots; break;
    case 'slot-max': {
      if (c.locked) return;
      const s = c.slots[+t.dataset.i];
      s.max = clamp(s.max + +t.dataset.d, 0, 9);
      s.used = Math.min(s.used, s.max);
      break;
    }
    case 'slot': {
      // Tap a filled dot to use a slot; tap an empty one to get it back.
      const s = c.slots[+t.dataset.i];
      const j = +t.dataset.j;
      s.used = clamp(j < s.max - s.used ? s.max - j : s.max - j - 1, 0, s.max);
      break;
    }

    case 'spell-add': return addSpell(c);
    case 'spell-prep': { if (c.locked) return; const s = c.spells.find((x) => x.id === t.dataset.id); s.prepared = !s.prepared; break; }
    case 'spell-open': return showSpellByName(c.spells.find((x) => x.id === t.dataset.id).name);
    case 'spell-del': if (c.locked) return; c.spells = c.spells.filter((x) => x.id !== t.dataset.id); break;
    default: return;
  }
  save();
  render();
}

/* ---------- Actions ---------- */

async function hpPrompt(c, kind) {
  const titles = { damage: 'Take damage', heal: 'Heal', temp: 'Temporary HP' };
  const n = await promptNumber(titles[kind], { label: kind === 'temp' ? 'Temp HP (replaces current)' : 'Amount', okLabel: kind === 'damage' ? 'Apply damage' : 'Apply' });
  if (n == null || n < 0) return;
  if (kind === 'damage') {
    const fromTemp = Math.min(c.hp.temp, n);
    c.hp.temp -= fromTemp;
    const wasUp = c.hp.cur > 0;
    c.hp.cur = Math.max(0, c.hp.cur - (n - fromTemp));
    if (wasUp && c.hp.cur === 0) toast('Down to 0 HP. Start rolling death saves.');
    else if (!wasUp && n > 0) toast('Damage at 0 HP counts as a failed death save.');
  } else if (kind === 'heal') {
    if (c.hp.cur === 0 && n > 0) c.death = { s: 0, f: 0 };
    c.hp.cur = Math.min(c.hp.max, c.hp.cur + n);
  } else {
    c.hp.temp = n;
  }
  save();
  render();
}

function rollDeathSave(c) {
  rollAndShow('1d20', 'Death save', { useMode: false, onDone: (r) => applyDeathSave(c, r) });
}

function applyDeathSave(c, r) {
  if (r.total === 20) { c.hp.cur = Math.max(1, c.hp.cur); c.death = { s: 0, f: 0 }; toast('Natural 20! You regain 1 HP.'); }
  else if (r.total === 1) c.death.f = Math.min(3, c.death.f + 2);
  else if (r.total >= 10) c.death.s = Math.min(3, c.death.s + 1);
  else c.death.f = Math.min(3, c.death.f + 1);
  if (c.death.s >= 3) toast('Three successes: you are stable.');
  if (c.death.f >= 3) toast('Three failures. Your hero has died.');
  save();
  render();
}

function spendHitDie(c) {
  if (hitDiceLeft(c) <= 0) return toast('No hit dice left. A long rest restores some.');
  const con = abilMod(c, 'con');
  rollAndShow(`1d${c.hitDie}${con ? signed(con) : ''}`, 'Hit die', { useMode: false, onDone: (r) => {
    c.hitDiceUsed += 1;
    c.hp.cur = Math.min(c.hp.max, c.hp.cur + Math.max(0, r.total));
    save();
    render();
  } });
}

async function longRest(c) {
  const ok = await confirmSheet('Long rest', 'Restore all HP and spell slots, regain half your hit dice and reset death saves?', { okLabel: 'Take long rest' });
  if (!ok) return;
  c.hp.cur = c.hp.max;
  c.hp.temp = 0;
  c.death = { s: 0, f: 0 };
  c.slots.forEach((s) => { s.used = 0; });
  items(c).forEach((i) => { if (i.charges) i.used = 0; });
  c.hitDiceUsed = Math.max(0, c.hitDiceUsed - Math.max(1, Math.floor(c.level / 2)));
  save();
  render();
  toast('Rested. HP, spell slots and item charges restored.');
}

function pickTraits(c) {
  const draw = (d) => {
    d.querySelector('#trait-pick').innerHTML = ['flaw', 'virtue'].map((type) => `
      <div class="field" style="margin:12px 2px 6px"><span>${type === 'flaw' ? 'Flaws (pick 2)' : 'Virtue (pick 1)'}</span></div>
      <div class="cond-grid">${TRAITS.filter((t) => t.type === type).map((t) =>
        `<button type="button" class="chip ${c.traits.some((x) => x.key === t.key) ? 'on' : ''}" data-key="${t.key}" title="${esc(effectText(t))}">${esc(t.name)}</button>`).join('')}</div>`).join('');
  };
  openSheet({
    title: 'Choose traits',
    html: '<p class="muted" style="margin-top:0">Tap to swap. You keep 2 flaws and 1 virtue.</p><div id="trait-pick"></div>',
    actions: [
      { label: 'Roll randomly', onClick: () => { c.traits = rollTraits(); save(); render(); } },
      { label: 'Done', kind: 'primary', onClick: () => { save(); render(); } },
    ],
    onMount: (d) => {
      draw(d);
      d.querySelector('#trait-pick').addEventListener('click', (e) => {
        const b = e.target.closest('[data-key]');
        if (!b) return;
        const t = traitByKey(b.dataset.key);
        if (c.traits.some((x) => x.key === t.key)) return;
        // Replace the oldest trait of the same type.
        const idx = c.traits.findIndex((x) => traitByKey(x.key)?.type === t.type);
        const sameType = c.traits.filter((x) => traitByKey(x.key)?.type === t.type);
        const limit = t.type === 'flaw' ? 2 : 1;
        if (sameType.length < limit) c.traits.push({ key: t.key, active: false });
        else { c.traits.splice(idx, 1); c.traits.push({ key: t.key, active: false }); }
        c.traits.sort((a, b2) => (traitByKey(a.key).type === 'virtue') - (traitByKey(b2.key).type === 'virtue'));
        draw(d);
      });
    },
  });
}

function editAttack(c, a) {
  const isNew = !a;
  a = a || { id: uid(), name: '', bonus: 0, damage: '', note: '' };
  openSheet({
    title: isNew ? 'Add attack' : 'Edit attack',
    html: `
      <label class="field"><span>Name</span><input name="name" value="${esc(a.name)}" placeholder="Longsword"></label>
      <div class="grid2">
        <label class="field"><span>To-hit bonus</span><input name="bonus" type="number" inputmode="numeric" value="${esc(a.bonus ?? '')}" placeholder="none"></label>
        <label class="field"><span>Damage roll</span><input name="damage" value="${esc(a.damage)}" placeholder="1d8+3" autocapitalize="off"></label>
      </div>
      <label class="field"><span>Notes</span><input name="note" value="${esc(a.note)}" placeholder="slashing, versatile (1d10)"></label>`,
    actions: [
      ...(isNew ? [] : [{ label: 'Delete', kind: 'danger', onClick: () => { c.attacks = c.attacks.filter((x) => x.id !== a.id); save(); render(); } }]),
      { label: 'Save', kind: 'primary', onClick: (d) => {
        const v = (n) => d.querySelector(`[name=${n}]`).value.trim();
        if (!v('name')) { toast('Give the attack a name'); return false; }
        Object.assign(a, { name: v('name'), bonus: v('bonus') === '' ? null : Number(v('bonus')) || 0, damage: v('damage'), note: v('note') });
        if (isNew) c.attacks.push(a);
        save(); render();
      } },
    ],
    onMount: (d) => isNew && d.querySelector('[name=name]').focus(),
  });
}

function addSpell(c) {
  openSheet({
    title: 'Add spell',
    html: `
      <label class="field"><span>Spell name</span><input name="name" placeholder="Magic Missile" autocomplete="off"></label>
      <label class="field"><span>Level</span>
        <select name="level">${SPELL_GROUP.map((l, i) => `<option value="${i}">${i === 0 ? 'Cantrip' : l}</option>`).join('')}</select>
      </label>`,
    actions: [
      { label: 'Cancel' },
      { label: 'Add', kind: 'primary', onClick: (d) => {
        const name = d.querySelector('[name=name]').value.trim();
        if (!name) return false;
        c.spells.push({ id: uid(), name, level: +d.querySelector('[name=level]').value, prepared: false });
        c.spells.sort((x, y) => x.level - y.level || x.name.localeCompare(y.name));
        save(); render();
      } },
    ],
    onMount: (d) => d.querySelector('[name=name]').focus(),
  });
}

function openMenu(c) {
  openSheet({
    title: c.name || 'Character',
    html: `
      <div style="display:grid;gap:8px">
        ${c.locked ? '<button type="button" class="btn block" data-m="rename">Rename hero</button>' : ''}
        <button type="button" class="btn block" data-m="export">Export to file</button>
        <button type="button" class="btn block" data-m="import">Replace with a file…</button>
        ${c.locked ? '<button type="button" class="btn block" data-m="unlock">Switch to Advanced (unlock everything)</button>' : ''}
        <button type="button" class="btn block danger" data-m="delete">Delete hero and start over</button>
      </div>`,
    onMount: (d) => d.querySelectorAll('[data-m]').forEach((b) => { b.onclick = async () => {
      d.close();
      const m = b.dataset.m;
      if (m === 'rename') {
        openSheet({
          title: 'Rename hero',
          html: `<label class="field"><span>Name</span><input name="name" value="${esc(c.name)}"></label>`,
          actions: [{ label: 'Cancel' }, { label: 'Save', kind: 'primary', onClick: (d2) => { c.name = d2.querySelector('[name=name]').value.trim() || c.name; save(); render(); } }],
          onMount: (d2) => d2.querySelector('input').select(),
        });
      }
      if (m === 'export') downloadFile(`${(c.name || 'character').replace(/[^\w-]+/g, '_')}.json`, JSON.stringify({ tablekeeper: 1, character: c }, null, 2));
      if (m === 'import') importCharacter(true);
      if (m === 'unlock') {
        if (await confirmSheet('Switch to Advanced?', 'You’ll be able to change every number on the sheet. This can’t be switched back.', { okLabel: 'Switch' })) {
          c.locked = false; tab = 'stats'; save(); render();
        }
      }
      if (m === 'delete') {
        if (await confirmSheet('Delete hero?', `${c.name} will be removed. Export it first if you want a backup.`, { okLabel: 'Delete', danger: true })) {
          state.characters = state.characters.filter((x) => x.id !== c.id);
          markDeleted(c.id);
          activeGame().charId = null;
          save(); render();
        }
      }
    }; }),
  });
}

function importCharacter(replace = false) {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
  input.onchange = async () => {
    try {
      const data = JSON.parse(await input.files[0].text());
      const raw = data.character || data;
      if (!raw || typeof raw !== 'object' || !raw.abilities) throw new Error('bad');
      const c = normalize({ ...raw, id: uid() });
      const g = activeGame();
      if (replace && g.charId) { state.characters = state.characters.filter((x) => x.id !== g.charId); markDeleted(g.charId); }
      addToGame(c);
      toast(`Imported ${c.name}`);
    } catch {
      toast("That file isn't a Tablekeeper character.");
    }
  };
  input.click();
}
