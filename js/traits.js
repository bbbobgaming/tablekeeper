// Character traits: 2 flaws + 1 virtue, each with a trigger and a small dice effect.
//
// Effect scopes (what kind of roll a modifier applies to):
//   'd20'           attacks, ability checks, saving throws and initiative
//   'attack'        attack rolls          'damage'   damage rolls
//   'save'          any saving throw      'save:wis' a specific saving throw
//   'check'         any ability check     'check:cha' checks using that ability (skills included)
//   'skill:stealth' one skill             'init'     initiative

export const TRAITS = [
  // ---------- Flaws ----------
  { key: 'fear-blood', type: 'flaw', name: 'Fear of Blood', trigger: 'An ally near you is below half their HP.', effects: [{ scope: ['d20'], mod: -1 }] },
  { key: 'fear-dark', type: 'flaw', name: 'Fear of the Dark', trigger: 'You are in darkness or dim light.', effects: [{ scope: ['d20'], mod: -1 }] },
  { key: 'fear-heights', type: 'flaw', name: 'Fear of Heights', trigger: 'You stand near a ledge, cliff or rooftop edge.', effects: [{ scope: ['check:str', 'check:dex', 'save:str', 'save:dex'], mod: -1 }] },
  { key: 'fear-water', type: 'flaw', name: 'Fear of Water', trigger: 'You are swimming, or on a boat in rough water.', effects: [{ scope: ['d20'], mod: -1 }] },
  { key: 'fear-undead', type: 'flaw', name: 'Fear of Undead', trigger: 'Undead are in sight.', effects: [{ scope: ['attack', 'save:wis'], mod: -1 }] },
  { key: 'fear-fire', type: 'flaw', name: 'Fear of Fire', trigger: 'Large flames are near you.', effects: [{ scope: ['attack', 'save:dex'], mod: -1 }] },
  { key: 'arachnophobia', type: 'flaw', name: 'Arachnophobia', trigger: 'Spiders are in sight.', effects: [{ scope: ['attack'], mod: -1 }] },
  { key: 'claustrophobic', type: 'flaw', name: 'Claustrophobic', trigger: 'You are in a tight tunnel or a small closed room.', effects: [{ scope: ['d20'], mod: -1 }] },
  { key: 'cowardly', type: 'flaw', name: 'Cowardly', trigger: 'You face an enemy bigger than you.', effects: [{ scope: ['attack'], mod: -1 }] },
  { key: 'gluttony', type: 'flaw', name: 'Gluttony', trigger: 'Tasty food or drink is in sight.', effects: [{ scope: ['check:wis', 'save:wis'], mod: -1 }] },
  { key: 'greed', type: 'flaw', name: 'Greed', trigger: 'Treasure or coin is in sight.', effects: [{ scope: ['skill:insight', 'skill:perception'], mod: -1 }] },
  { key: 'lustful', type: 'flaw', name: 'Lustful', trigger: 'An attractive stranger flirts with you or catches your eye.', effects: [{ scope: ['save:wis', 'skill:insight'], mod: -1 }] },
  { key: 'wrathful', type: 'flaw', name: 'Wrathful', trigger: 'You are insulted, or an enemy lands a critical hit on you.', effects: [{ scope: ['damage'], mod: 1 }, { scope: ['save:wis', 'skill:insight'], mod: -1 }] },
  { key: 'lazy', type: 'flaw', name: 'Lazy', trigger: 'A long climb, a run, or hard labor.', effects: [{ scope: ['skill:athletics', 'save:con'], mod: -1 }] },
  { key: 'vain', type: 'flaw', name: 'Vain', trigger: 'Your looks are mocked or ruined.', effects: [{ scope: ['check:cha'], mod: -1 }] },
  { key: 'drunkard', type: 'flaw', name: 'Drunkard', trigger: 'You had a drink in the last hour.', effects: [{ scope: ['attack', 'skill:perception'], mod: -1 }] },
  { key: 'gambler', type: 'flaw', name: 'Gambler', trigger: 'Someone offers a bet or a game of chance.', effects: [{ scope: ['skill:insight', 'save:wis'], mod: -1 }] },
  { key: 'liar', type: 'flaw', name: 'Compulsive Liar', trigger: 'Someone asks you a direct question.', effects: [{ scope: ['skill:deception'], mod: 1 }, { scope: ['skill:persuasion'], mod: -1 }] },
  { key: 'kleptomaniac', type: 'flaw', name: 'Kleptomaniac', trigger: 'Valuables are left unattended near you.', effects: [{ scope: ['skill:sleight'], mod: 1 }, { scope: ['save:wis'], mod: -1 }] },
  { key: 'superstitious', type: 'flaw', name: 'Superstitious', trigger: 'A bad omen: a black cat, a broken mirror, a natural 1.', effects: [{ scope: ['save'], mod: -1 }] },
  { key: 'arrogant', type: 'flaw', name: 'Arrogant', trigger: 'Someone questions your skill.', effects: [{ scope: ['skill:insight', 'skill:persuasion'], mod: -1 }] },
  { key: 'reckless', type: 'flaw', name: 'Reckless', trigger: 'Combat starts.', effects: [{ scope: ['attack'], mod: 1 }, { scope: ['save:dex'], mod: -1 }] },
  { key: 'paranoid', type: 'flaw', name: 'Paranoid', trigger: 'Strangers approach you.', effects: [{ scope: ['skill:perception'], mod: 1 }, { scope: ['skill:persuasion'], mod: -1 }] },
  { key: 'squeamish', type: 'flaw', name: 'Squeamish', trigger: 'Gore or a corpse up close.', effects: [{ scope: ['skill:medicine', 'save:con'], mod: -1 }] },
  { key: 'glory', type: 'flaw', name: 'Glory Hound', trigger: 'An audience is watching you.', effects: [{ scope: ['skill:performance'], mod: 1 }, { scope: ['skill:stealth'], mod: -1 }] },
  { key: 'clumsy', type: 'flaw', name: 'Clumsy', trigger: 'You are in a hurry or under pressure.', effects: [{ scope: ['check:dex'], mod: -1 }] },
  { key: 'haunted', type: 'flaw', name: 'Haunted', trigger: 'Night falls, or you sleep somewhere new.', effects: [{ scope: ['save:wis'], mod: -1 }] },
  { key: 'bloodlust', type: 'flaw', name: 'Bloodlust', trigger: 'You drop an enemy to 0 HP.', effects: [{ scope: ['damage'], mod: 1 }, { scope: ['save:wis'], mod: -1 }] },

  // ---------- Virtues ----------
  { key: 'brave', type: 'virtue', name: 'Brave', trigger: 'You face a frightening foe.', effects: [{ scope: ['save'], mod: 1 }] },
  { key: 'loyal', type: 'virtue', name: 'Loyal', trigger: 'An ally is in danger or below half HP.', effects: [{ scope: ['attack'], mod: 1 }] },
  { key: 'keen-eyed', type: 'virtue', name: 'Keen-eyed', trigger: 'You are searching or keeping watch.', effects: [{ scope: ['skill:perception', 'skill:investigation'], mod: 1 }] },
  { key: 'merciful', type: 'virtue', name: 'Merciful', trigger: 'You are helping or healing someone.', effects: [{ scope: ['skill:medicine', 'skill:persuasion'], mod: 1 }] },
  { key: 'lucky', type: 'virtue', name: 'Lucky', trigger: 'Right after you roll a natural 1.', effects: [{ scope: ['d20'], mod: 1 }] },
  { key: 'reflexes', type: 'virtue', name: 'Quick Reflexes', trigger: 'An ambush or surprise.', effects: [{ scope: ['init', 'save:dex'], mod: 1 }] },
  { key: 'iron-stomach', type: 'virtue', name: 'Iron Stomach', trigger: 'Poison, bad food or foul air.', effects: [{ scope: ['save:con'], mod: 1 }] },
  { key: 'silver-tongue', type: 'virtue', name: 'Silver Tongue', trigger: 'You are talking your way out of trouble.', effects: [{ scope: ['skill:persuasion', 'skill:deception'], mod: 1 }] },
  { key: 'stubborn', type: 'virtue', name: 'Stubborn', trigger: 'Something tries to control your mind.', effects: [{ scope: ['save:wis', 'save:cha'], mod: 1 }] },
  { key: 'tireless', type: 'virtue', name: 'Tireless', trigger: 'A long march or hard labor.', effects: [{ scope: ['skill:athletics', 'save:con'], mod: 1 }] },
  { key: 'protector', type: 'virtue', name: 'Protector', trigger: 'You are guarding someone weaker than you.', effects: [{ scope: ['attack'], mod: 1 }] },
  { key: 'devout', type: 'virtue', name: 'Devout', trigger: 'You are in a holy place or praying.', effects: [{ scope: ['skill:religion', 'save:wis'], mod: 1 }] },
  { key: 'beast-friend', type: 'virtue', name: 'Beast Friend', trigger: 'Animals are near you.', effects: [{ scope: ['skill:animal', 'skill:survival'], mod: 1 }] },
];

export const traitByKey = (k) => TRAITS.find((t) => t.key === k);

const SCOPE_LABEL = {
  d20: 'all d20 rolls', attack: 'attack rolls', damage: 'damage', save: 'saving throws', check: 'ability checks', init: 'initiative',
};
const AB = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
const SKILL_NAME = {
  acrobatics: 'Acrobatics', animal: 'Animal Handling', arcana: 'Arcana', athletics: 'Athletics', deception: 'Deception', history: 'History',
  insight: 'Insight', intimidation: 'Intimidation', investigation: 'Investigation', medicine: 'Medicine', nature: 'Nature', perception: 'Perception',
  performance: 'Performance', persuasion: 'Persuasion', religion: 'Religion', sleight: 'Sleight of Hand', stealth: 'Stealth', survival: 'Survival',
};

function scopeText(s) {
  if (SCOPE_LABEL[s]) return SCOPE_LABEL[s];
  const [kind, what] = s.split(':');
  if (kind === 'save') return `${AB[what]} saves`;
  if (kind === 'check') return `${AB[what]} checks`;
  if (kind === 'skill') return SKILL_NAME[what];
  return s;
}

/** "−1 to all d20 rolls; +1 to damage" */
export function effectText(t) {
  return t.effects.map((e) => `${e.mod > 0 ? '+' : '−'}${Math.abs(e.mod)} to ${e.scope.map(scopeText).join(', ')}`).join('; ');
}

function pick(list, n, exclude = []) {
  const pool = list.filter((t) => !exclude.includes(t.key));
  const out = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  return out;
}

/** Roll 2 flaws and 1 virtue. Returns [{key, active:false}]. */
export function rollTraits() {
  const flaws = pick(TRAITS.filter((t) => t.type === 'flaw'), 2);
  const virtue = pick(TRAITS.filter((t) => t.type === 'virtue'), 1);
  return [...flaws, ...virtue].map((t) => ({ key: t.key, active: false }));
}

/** Re-roll a single trait slot, keeping its type and avoiding the others. */
export function rerollOne(traits, index) {
  const cur = traitByKey(traits[index].key);
  const [t] = pick(TRAITS.filter((x) => x.type === cur.type), 1, traits.map((x) => x.key));
  return t ? { key: t.key, active: false } : traits[index];
}

/**
 * Does a scope match a roll?
 * ctx: { kind: 'attack'|'save'|'check'|'init'|'damage'|'death', ability, skill }
 */
function scopeMatches(scope, ctx) {
  const { kind, ability, skill } = ctx;
  if (scope === 'd20') return ['attack', 'save', 'check', 'init'].includes(kind);
  if (scope === kind) return true;
  const [k, what] = scope.split(':');
  if (k === 'save') return kind === 'save' && ability === what;
  if (k === 'check') return kind === 'check' && ability === what;
  if (k === 'skill') return kind === 'check' && skill === what;
  return false;
}

/** Modifiers from active traits for this roll: [{label, mod}] */
export function traitModifiers(traits = [], ctx) {
  const out = [];
  for (const t of traits) {
    if (!t.active) continue;
    const def = traitByKey(t.key);
    if (!def) continue;
    const mod = def.effects.filter((e) => e.scope.some((s) => scopeMatches(s, ctx))).reduce((a, e) => a + e.mod, 0);
    if (mod) out.push({ label: def.name, mod });
  }
  return out;
}
