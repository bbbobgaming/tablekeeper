// Items: the built-in catalog (data/items.json), the DM's homebrew items, and the rules
// that turn equipped items into AC, weapon attacks and roll bonuses.
//
// An owned item is a full copy of its definition plus { uid, qty, equipped, used },
// so items given by the DM (even homebrew ones) work on any device.
import { state, save, uid, touch, markDeleted } from './store.js';

export const CATALOG = await fetch('data/items.json').then((r) => r.json()).catch(() => []);

export const TYPES = {
  weapon: { label: 'Weapon', icon: '⚔' },
  armor: { label: 'Armor', icon: '🛡' },
  shield: { label: 'Shield', icon: '🛡' },
  potion: { label: 'Potion / consumable', icon: '🧪' },
  magic: { label: 'Magic item', icon: '✦' },
  gear: { label: 'Gear', icon: '🎒' },
};
/* ---------- Pixel icons (1-bit Pixel Icons by Nikoichu, CC0) ---------- */

// First match wins. Tested against "id base name" in lower case.
const ICON_RULES = [
  [/alchemist|fire-breath/, 'bomb'], [/poison|antitoxin/, 'poison'],
  [/\bring\b|ring-/, 'ring'], [/amulet|necklace|brooch|holy-symbol|periapt/, 'amulet'],
  [/immovable-rod|staff|druidic/, 'staff'], [/rope/, 'rope'],
  [/heal|elixir/, 'potion-heal'], [/potion-speed|potion-heroism/, 'potion-speed'],
  [/giant-strength|supreme/, 'potion-big'], [/invisib|resistance|water-breath|climbing/, 'potion-star'],
  [/potion|holy-water|oil|flask/, 'potion'],
  [/luckstone|pearl|gem/, 'gem'], [/eyes|goggles|arcane-focus|orb|crystal/, 'orb'],
  [/cloak|robe/, 'cloak'], [/boots/, 'boots'], [/gloves|gauntlet|bracers/, 'gloves'], [/headband|helm/, 'helmet'],
  [/bag-holding|pouch/, 'pouch'], [/wand/, 'wand'],
  [/shield/, 'shield'],
  [/crossbow/, 'crossbow'], [/bow\b|bow /, 'bow'], [/sling/, 'sling'], [/\bdart/, 'dart'],
  [/arrows|bolts|bullets/, 'arrows'],
  [/dagger/, 'dagger'], [/shortsword|scimitar|rapier|sickle|whip/, 'shortsword'],
  [/morningstar|flail/, 'morningstar'], [/war-pick|crowbar|climber|grappling/, 'pickaxe'],
  [/mace|club|hammer|maul/, 'mace'], [/spear|pike|lance|trident|javelin|glaive/, 'spear'],
  [/axe|halberd/, 'axe'], [/sword|blade|slayer|flame-tongue|frost-brand/, 'sword'],
  [/backpack|pack\b|bedroll/, 'backpack'], [/torch|tinderbox/, 'torch'], [/lantern/, 'lantern'],
  [/spellbook/, 'spellbook'], [/book/, 'book'], [/map/, 'map'], [/ink|quill/, 'quill'], [/chalk|scroll/, 'scroll'],
  [/thieves|key/, 'key'], [/trap|caltrops|bearings/, 'trap'], [/manacles|chain(?!-mail|-shirt)/, 'chain'],
  [/ration/, 'bread'], [/mess-kit/, 'soup'], [/waterskin/, 'water'], [/lute|instrument/, 'guitar'],
  [/disguise/, 'hood'], [/coin|gold|silver/, 'coins'], [/mirror/, 'mirror'], [/healer/, 'potion-heal'], [/component/, 'pouch'],
];
const TYPE_ICON = { weapon: 'sword', shield: 'shield', potion: 'potion', magic: 'sparkles', gear: 'pouch' };

/** File name (without .png) of an item's pixel icon. */
export function iconOf(it) {
  const key = `${it.id || ''} ${it.base || ''} ${it.name || ''}`.toLowerCase();
  if (it.type === 'armor') return it.armor === 'heavy' ? 'armor-heavy' : 'armor-light';
  for (const [re, f] of ICON_RULES) if (re.test(key)) return f;
  return TYPE_ICON[it.type] || 'pouch';
}

/** The icon tile for item lists, tinted by rarity. */
export function iconHTML(it) {
  // Older player summaries only carry name and type: fill the rest from the catalog.
  if (!it.id && it.name) {
    const d = allItems().find((x) => x.name === it.name);
    if (d) it = { ...d, ...it, rarity: it.rarity || d.rarity, armor: it.armor || d.armor };
  }
  const r = (it.rarity || 'common').replace(' ', '-');
  return `<span class="it-icon pix r-${r}" style="--pix:url('icons/items/${iconOf(it)}.png')" aria-hidden="true"></span>`;
}

export const EQUIPPABLE = new Set(['weapon', 'armor', 'shield', 'magic']);
export const RARITIES = ['common', 'uncommon', 'rare', 'very rare', 'legendary'];
export const EFFECT_SCOPES = [
  ['d20', 'all d20 rolls'], ['attack', 'attack rolls'], ['damage', 'damage rolls'], ['save', 'saving throws'],
  ['check', 'ability checks'], ['init', 'initiative'],
];

const OWN_KEYS = ['uid', 'qty', 'equipped', 'used'];

/** Homebrew items made in the Item Workshop (kept on this device, shared by all games). */
export const homebrew = () => (state.homebrew = state.homebrew || []);

export function saveHomebrew(def) {
  const list = homebrew();
  if (!def.id) def.id = `hb-${uid()}`;
  def.homebrew = true;
  const i = list.findIndex((x) => x.id === def.id);
  if (i >= 0) list[i] = def; else list.push(def);
  touch(def.id);
  save();
  return def;
}

export function deleteHomebrew(id) {
  state.homebrew = homebrew().filter((x) => x.id !== id);
  markDeleted(id);
  save();
}

/** Everything that can be picked: built-in items, then homebrew. */
export const allItems = () => [...CATALOG, ...homebrew()];
export const itemById = (id) => allItems().find((x) => x.id === id) || null;

/** Just the definition part of an owned item. */
export function defOf(item) {
  const d = { ...item };
  for (const k of OWN_KEYS) delete d[k];
  return structuredClone(d);
}

export function newOwned(def, qty = 1) {
  return { ...structuredClone(def), uid: uid(), qty: Math.max(1, qty | 0), equipped: false, used: 0 };
}

/* ---------- Text ---------- */

const sgn = (n) => (n >= 0 ? `+${n}` : `${n}`);

/** One short line describing what an item does. */
export function itemLine(it) {
  const bits = [];
  if (it.type === 'weapon') {
    bits.push(`${it.die}${it.bonus ? ` ${sgn(it.bonus)}` : ''} ${it.dmgType || ''}`.trim());
    if (it.extraDice) bits.push(`+${it.extraDice} ${it.extraType || ''}`.trim());
    if (it.note) bits.push(it.note);
  } else if (it.type === 'armor') {
    bits.push(`AC ${it.baseAC + (it.bonus || 0)}${it.armor === 'light' ? ' + Dex' : it.armor === 'medium' ? ' + Dex (max 2)' : ''}`);
    bits.push(`${it.armor} armor`);
  } else if (it.type === 'shield') {
    bits.push(`+${(it.ac || 2) + (it.bonus || 0)} AC`);
  }
  if (it.type !== 'shield' && it.ac) bits.push(`+${it.ac} AC${it.noArmor ? ' (no armor)' : ''}`);
  for (const e of it.effects || []) if (e.mod) bits.push(`${sgn(e.mod)} ${e.scope.map((s) => EFFECT_SCOPES.find((x) => x[0] === s)?.[1] || s).join(' & ')}`);
  if (it.use?.heal) bits.push(`heals ${it.use.heal}`);
  else if (it.use?.roll) bits.push(`${it.use.roll} ${it.use.label || ''}`.trim());
  if (it.charges) bits.push(`${it.charges - (it.used || 0)}/${it.charges} charges`);
  return bits.filter(Boolean).join(' · ');
}

/* ---------- Owning items ---------- */

export const items = (c) => (c.items = c.items || []);
export const equipped = (c) => items(c).filter((i) => i.equipped);

/** Add to a character, stacking with an identical unequipped item. */
export function addItem(c, def, qty = 1) {
  const same = items(c).find((i) => i.id && i.id === def.id && i.name === def.name && !i.equipped && !i.charges);
  if (same) { same.qty += qty; return same; }
  const it = newOwned(def, qty);
  items(c).push(it);
  return it;
}

/** Remove up to qty of an item. Returns { def, qty } of what was removed, or null. */
export function removeItem(c, itemUid, qty = 1) {
  const it = items(c).find((i) => i.uid === itemUid);
  if (!it) return null;
  const n = Math.min(it.qty, Math.max(1, qty | 0));
  it.qty -= n;
  if (it.qty <= 0) c.items = items(c).filter((i) => i !== it);
  return { def: defOf(it), qty: n, used: it.used || 0 };
}

/** Equip or unequip. Only one suit of armor and one shield at a time. */
export function setEquipped(c, it, on) {
  if (on && (it.type === 'armor' || it.type === 'shield')) {
    for (const x of items(c)) if (x !== it && x.type === it.type) x.equipped = false;
  }
  if (on && it.qty > 1 && it.type !== 'weapon') {
    // Wear one; keep the rest in the bag.
    it.qty -= 1;
    const worn = { ...structuredClone(it), uid: uid(), qty: 1 };
    items(c).push(worn);
    worn.equipped = true;
    return worn;
  }
  it.equipped = !!on;
  return it;
}

/* ---------- Rules ---------- */

const mod = (s) => Math.floor(((Number(s) || 0) - 10) / 2);
const profB = (l) => 2 + Math.floor((Math.min(20, Math.max(1, Number(l) || 1)) - 1) / 4);

/** Armor class from equipped gear. Returns { ac, label }. */
export function computeAC(c) {
  const dex = mod(c.abilities.dex);
  const eq = equipped(c);
  const armor = eq.find((i) => i.type === 'armor');
  const shield = eq.find((i) => i.type === 'shield');
  let ac;
  const parts = [];
  if (armor) {
    const k = armor.armor;
    ac = armor.baseAC + (armor.bonus || 0) + (k === 'light' ? dex : k === 'medium' ? Math.min(dex, 2) : 0);
    parts.push(armor.name);
  } else {
    const u = c.unarmored;
    ac = u === 'barb' ? 10 + dex + mod(c.abilities.con)
      : u === 'monk' && !shield ? 10 + dex + mod(c.abilities.wis)
        : u === 'draconic' ? 13 + dex
          : 10 + dex;
    parts.push(u === 'barb' || (u === 'monk' && !shield) ? 'Unarmored Defense' : u === 'draconic' ? 'Draconic Resilience' : 'No armor');
  }
  if (shield) { ac += (shield.ac || 2) + (shield.bonus || 0); parts.push(shield.name); }
  for (const i of eq) {
    if (i.type === 'shield' || !i.ac) continue;
    if (i.noArmor && (armor || shield)) continue;
    ac += i.ac;
    parts.push(i.name);
  }
  if (armor && c.weaponRules?.style === 'defense') { ac += 1; parts.push('Defense style'); }
  return { ac, label: parts.join(' + ') };
}

/** Attack-button data for an equipped weapon. */
export function weaponAttack(c, it) {
  const r = c.weaponRules || {};
  const props = it.props || [];
  const ranged = props.includes('ranged');
  const two = props.includes('two');
  const str = mod(c.abilities.str);
  const dex = mod(c.abilities.dex);
  const monkWeapon = r.monkDie && !two && !props.includes('heavy') && (it.category === 'simple' || it.base === 'shortsword' || it.id === 'shortsword');
  const useDex = ranged || ((props.includes('finesse') || monkWeapon) && dex >= str);
  const am = useDex ? dex : str;
  const b = it.bonus || 0;
  const hit = profB(c.level) + am + b + (ranged && r.style === 'archery' ? 2 : 0);
  const dmg = am + b + (!ranged && !two && r.style === 'dueling' ? 2 : 0);
  let die = it.die;
  if (monkWeapon) die = `1d${Math.max(r.monkDie, +String(it.die).split('d')[1] || 0)}`;
  const notes = [it.dmgType];
  if (it.extraDice) notes.push(`includes +${it.extraDice} ${it.extraType || ''}`.trim());
  if (r.perAction > 1) notes.push(`×${r.perAction} per Attack action`);
  if (!ranged) notes.push(...(r.meleeNotes || []));
  notes.push(...(r.weaponNotes || []));
  if (it.note) notes.push(it.note);
  return {
    id: it.uid,
    fromItem: true,
    name: it.name,
    bonus: hit,
    damage: `${die}${dmg ? sgn(dmg) : ''}${it.extraDice ? `+${it.extraDice}` : ''}`,
    note: notes.filter(Boolean).join(', '),
  };
}

/** Roll bonuses from equipped items: [{label, mod}] for a roll context. */
export function itemModifiers(c, ctx) {
  if (!c || !ctx) return [];
  const out = [];
  for (const it of equipped(c)) {
    let m = 0;
    for (const e of it.effects || []) {
      const hit = e.scope.some((s) => s === 'd20' ? ['attack', 'save', 'check', 'init', 'death'].includes(ctx.kind)
        : s === ctx.kind || s === `${ctx.kind}:${ctx.ability}` || (ctx.skill && s === `skill:${ctx.skill}`));
      if (hit) m += e.mod;
    }
    if (m) out.push({ label: it.name, mod: m });
  }
  return out;
}
