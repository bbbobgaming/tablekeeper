// Beginner hero presets, built from SRD 5.1 classes, species, weapons and spells.
// buildPreset(id, level) returns a complete, locked character.
import { uid } from './store.js';
import { itemById, newOwned, computeAC, weaponAttack } from './items.js';

export const LEVELS = [1, 3, 5, 10, 20];

const prof = (l) => 2 + Math.floor((l - 1) / 4);
const mod = (s) => Math.floor((s - 10) / 2);
const sgn = (n) => (n >= 0 ? `+${n}` : `${n}`);
const plus = (n) => (n ? sgn(n) : '');
const cantripTier = (l) => (l >= 17 ? 4 : l >= 11 ? 3 : l >= 5 ? 2 : 1);
const ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'];

/* ---------- Species ---------- */
export const SPECIES = {
  human: { name: 'Human', bonus: { str: 1, dex: 1, con: 1, int: 1, wis: 1, cha: 1 }, speed: 30, traits: [['Versatile', '+1 to every ability score.']] },
  elf: { name: 'High Elf', bonus: { dex: 2, int: 1 }, speed: 30, skills: ['perception'], traits: [['Darkvision', 'See in dim light within 60 ft as if it were bright.'], ['Fey Ancestry', 'Advantage on saves against being charmed; magic can’t put you to sleep.'], ['Trance', 'Meditate 4 hours instead of sleeping.']] },
  dwarf: { name: 'Hill Dwarf', bonus: { con: 2, wis: 1 }, speed: 25, hpPerLevel: 1, traits: [['Darkvision', 'See in dim light within 60 ft.'], ['Dwarven Resilience', 'Advantage on saves against poison; resistance to poison damage.'], ['Dwarven Toughness', '+1 HP per level.']] },
  halfling: { name: 'Lightfoot Halfling', bonus: { dex: 2, cha: 1 }, speed: 25, traits: [['Lucky', 'Reroll a natural 1 on an attack, check or save.'], ['Brave', 'Advantage on saves against being frightened.'], ['Naturally Stealthy', 'Hide even when only a larger creature blocks you.']] },
  dragonborn: { name: 'Dragonborn', bonus: { str: 2, cha: 1 }, speed: 30, breath: true, traits: [['Breath Weapon', 'Exhale a 15 ft cone of elemental energy, once per short rest.'], ['Damage Resistance', 'Resistance to your dragon ancestor’s element.']] },
  gnome: { name: 'Rock Gnome', bonus: { int: 2, con: 1 }, speed: 25, traits: [['Darkvision', 'See in dim light within 60 ft.'], ['Gnome Cunning', 'Advantage on Int, Wis and Cha saves against magic.'], ['Tinker', 'Build tiny clockwork toys and gadgets.']] },
  halfelf: { name: 'Half-Elf', bonus: { cha: 2 }, flex: 2, speed: 30, traits: [['Darkvision', 'See in dim light within 60 ft.'], ['Fey Ancestry', 'Advantage on saves against being charmed; magic can’t put you to sleep.']] },
  halforc: { name: 'Half-Orc', bonus: { str: 2, con: 1 }, speed: 30, skills: ['intimidation'], traits: [['Darkvision', 'See in dim light within 60 ft.'], ['Relentless Endurance', 'Drop to 1 HP instead of 0, once per long rest.'], ['Savage Attacks', 'Roll one extra weapon damage die on a melee critical hit.']] },
  tiefling: { name: 'Tiefling', bonus: { cha: 2, int: 1 }, speed: 30, traits: [['Darkvision', 'See in dim light within 60 ft.'], ['Hellish Resistance', 'Resistance to fire damage.'], ['Infernal Legacy', 'You know Thaumaturgy; later you can cast Hellish Rebuke and Darkness once per day.']] },
};

/* ---------- Weapons ---------- */
const W = {
  greatsword: { name: 'Greatsword', die: '2d6', type: 'slashing', two: true },
  greataxe: { name: 'Greataxe', die: '1d12', type: 'slashing', two: true },
  maul: { name: 'Maul', die: '2d6', type: 'bludgeoning', two: true },
  glaive: { name: 'Glaive', die: '1d10', type: 'slashing', two: true, note: 'reach 10 ft' },
  longsword: { name: 'Longsword', die: '1d8', type: 'slashing', note: 'versatile 1d10' },
  warhammer: { name: 'Warhammer', die: '1d8', type: 'bludgeoning', note: 'versatile 1d10' },
  mace: { name: 'Mace', die: '1d6', type: 'bludgeoning' },
  quarterstaff: { name: 'Quarterstaff', die: '1d6', type: 'bludgeoning', note: 'versatile 1d8' },
  scimitar: { name: 'Scimitar', die: '1d6', type: 'slashing', finesse: true },
  shortsword: { name: 'Shortsword', die: '1d6', type: 'piercing', finesse: true },
  rapier: { name: 'Rapier', die: '1d8', type: 'piercing', finesse: true },
  dagger: { name: 'Dagger', die: '1d4', type: 'piercing', finesse: true, note: 'thrown 20/60 ft' },
  handaxe: { name: 'Handaxe', die: '1d6', type: 'slashing', note: 'thrown 20/60 ft' },
  javelin: { name: 'Javelin', die: '1d6', type: 'piercing', note: 'thrown 30/120 ft' },
  longbow: { name: 'Longbow', die: '1d8', type: 'piercing', ranged: true, note: 'range 150/600 ft' },
  shortbow: { name: 'Shortbow', die: '1d6', type: 'piercing', ranged: true, note: 'range 80/320 ft' },
  lcrossbow: { name: 'Light Crossbow', die: '1d8', type: 'piercing', ranged: true, note: 'range 80/320 ft' },
  dart: { name: 'Darts', die: '1d4', type: 'piercing', finesse: true, note: 'thrown 20/60 ft' },
  unarmed: { name: 'Unarmed Strike', die: '1d1', type: 'bludgeoning', monkOnly: true },
};

/* ---------- Spell rolls for action buttons ---------- */
const SPELL_ROLLS = {
  'Fire Bolt': { atk: true, dice: '1d10', type: 'fire', cantrip: true },
  'Ray of Frost': { atk: true, dice: '1d8', type: 'cold', cantrip: true },
  'Shocking Grasp': { atk: true, dice: '1d8', type: 'lightning', cantrip: true },
  'Produce Flame': { atk: true, dice: '1d8', type: 'fire', cantrip: true },
  'Sacred Flame': { save: 'DEX', dice: '1d8', type: 'radiant', cantrip: true },
  'Vicious Mockery': { save: 'WIS', dice: '1d4', type: 'psychic', cantrip: true },
  'Eldritch Blast': { atk: true, dice: '1d10', type: 'force', beams: true },
  'Magic Missile': { dice: '3d4+3', type: 'force', note: 'always hits; 3 darts' },
  'Burning Hands': { save: 'DEX', dice: '3d6', type: 'fire' },
  'Thunderwave': { save: 'CON', dice: '2d8', type: 'thunder' },
  'Guiding Bolt': { atk: true, dice: '4d6', type: 'radiant' },
  'Hellish Rebuke': { save: 'DEX', dice: '2d10', type: 'fire' },
  'Cure Wounds': { heal: true, dice: '1d8', addMod: true },
  'Healing Word': { heal: true, dice: '1d4', addMod: true },
  "Hunter's Mark": { dice: '1d6', note: 'extra damage on each weapon hit' },
  'Divine Favor': { dice: '1d4', note: 'extra radiant damage on each weapon hit' },
  'Scorching Ray': { atk: true, dice: '2d6', type: 'fire', note: '3 rays, roll each' },
  'Spiritual Weapon': { atk: true, dice: '1d8', addMod: true, type: 'force' },
  'Moonbeam': { save: 'CON', dice: '2d10', type: 'radiant' },
  'Flaming Sphere': { save: 'DEX', dice: '2d6', type: 'fire' },
  'Fireball': { save: 'DEX', dice: '8d6', type: 'fire' },
  'Lightning Bolt': { save: 'DEX', dice: '8d6', type: 'lightning' },
  'Call Lightning': { save: 'DEX', dice: '3d10', type: 'lightning' },
  'Spirit Guardians': { save: 'WIS', dice: '3d8', type: 'radiant' },
  'Mass Healing Word': { heal: true, dice: '1d4', addMod: true, note: 'up to 6 creatures' },
  'Vampiric Touch': { atk: true, dice: '3d6', type: 'necrotic' },
  'Ice Storm': { save: 'DEX', dice: '2d8+4d6', type: 'bludgeoning + cold' },
  'Wall of Fire': { save: 'DEX', dice: '5d8', type: 'fire' },
  'Cone of Cold': { save: 'CON', dice: '8d8', type: 'cold' },
  'Flame Strike': { save: 'DEX', dice: '8d6', type: 'fire + radiant' },
  'Insect Plague': { save: 'CON', dice: '4d10', type: 'piercing' },
  'Mass Cure Wounds': { heal: true, dice: '3d8', addMod: true, note: 'up to 6 creatures' },
  'Chain Lightning': { save: 'DEX', dice: '10d8', type: 'lightning' },
  'Disintegrate': { save: 'DEX', dice: '10d6+40', type: 'force' },
  'Circle of Death': { save: 'CON', dice: '8d6', type: 'necrotic' },
  'Sunbeam': { save: 'CON', dice: '6d8', type: 'radiant' },
  'Blade Barrier': { save: 'DEX', dice: '6d10', type: 'slashing' },
  'Heal': { heal: true, dice: '70', note: 'heals 70 HP' },
  'Finger of Death': { save: 'CON', dice: '7d8+30', type: 'necrotic' },
  'Fire Storm': { save: 'DEX', dice: '7d10', type: 'fire' },
  'Delayed Blast Fireball': { save: 'DEX', dice: '12d6', type: 'fire' },
  'Incendiary Cloud': { save: 'DEX', dice: '10d8', type: 'fire' },
  'Meteor Swarm': { save: 'DEX', dice: '40d6', type: 'fire + bludgeoning' },
};

/* ---------- Classes ---------- */
const FULL = { 1: [2], 3: [4, 2], 5: [4, 3, 2], 10: [4, 3, 3, 3, 2], 20: [4, 3, 3, 3, 3, 2, 2, 1, 1] };
const HALF = { 1: [], 3: [3], 5: [4, 2], 10: [4, 3, 2], 20: [4, 3, 3, 3, 2] };
const PACT = { 1: [1, 1], 3: [2, 2], 5: [2, 3], 10: [2, 5], 20: [4, 5] }; // [slots, slot level]

const CLASSES = {
  fighter: {
    name: 'Fighter', hd: 10, saves: ['str', 'con'], asi: [4, 6, 8, 12, 14, 16, 19], attacks: (l) => (l >= 20 ? 4 : l >= 11 ? 3 : l >= 5 ? 2 : 1), sub: 'Champion',
    features: [
      [1, 'Fighting Style', 'A combat specialty (shown on your attacks).'],
      [1, 'Second Wind', 'Bonus action: heal 1d10 + your fighter level, once per short rest.'],
      [2, 'Action Surge', 'Take one extra action on your turn, once per short rest.'],
      [3, 'Improved Critical', 'Your weapon attacks are critical hits on a 19 or 20.'],
      [5, 'Extra Attack', 'Attack more than once with the Attack action (see your attacks).'],
      [7, 'Remarkable Athlete', 'Add half your proficiency to Str, Dex and Con checks you aren’t proficient in.'],
      [9, 'Indomitable', 'Reroll a failed saving throw, once per long rest.'],
      [15, 'Superior Critical', 'Your weapon attacks are critical hits on an 18–20.'],
      [18, 'Survivor', 'Below half HP, regain 5 + Con modifier HP at the start of each turn.'],
    ],
  },
  barbarian: {
    name: 'Barbarian', hd: 12, saves: ['str', 'con'], asi: [4, 8, 12, 16, 19], attacks: (l) => (l >= 5 ? 2 : 1), sub: 'Path of the Berserker', armor: 'barb',
    features: [
      [1, 'Rage', 'Bonus action: advantage on Str checks and saves, bonus melee damage, resistance to bludgeoning, piercing and slashing damage. Lasts 1 minute.'],
      [1, 'Unarmored Defense', 'Without armor, your AC is 10 + Dex + Con.'],
      [2, 'Reckless Attack', 'Gain advantage on Str attacks this turn; attacks against you have advantage until your next turn.'],
      [2, 'Danger Sense', 'Advantage on Dex saves against effects you can see.'],
      [3, 'Frenzy', 'While raging, make one extra melee attack as a bonus action (you gain a level of exhaustion when it ends).'],
      [5, 'Extra Attack', 'Attack twice with the Attack action.'],
      [5, 'Fast Movement', '+10 ft speed without heavy armor.'],
      [7, 'Feral Instinct', 'Advantage on initiative rolls.'],
      [9, 'Brutal Critical', 'Roll extra weapon dice on a critical hit.'],
      [11, 'Relentless Rage', 'While raging, a Con save (DC 10) lets you drop to 1 HP instead of 0.'],
      [15, 'Persistent Rage', 'Your rage only ends early if you fall unconscious or choose to end it.'],
      [18, 'Indomitable Might', 'Strength checks can’t roll lower than your Strength score.'],
      [20, 'Primal Champion', '+4 Strength and Constitution (max 24).'],
    ],
  },
  rogue: {
    name: 'Rogue', hd: 8, saves: ['dex', 'int'], asi: [4, 8, 10, 12, 16, 19], attacks: () => 1, sub: 'Thief',
    expertise: (l) => (l >= 6 ? 4 : 2),
    features: [
      [1, 'Expertise', 'Double proficiency on your best skills (marked as expert).'],
      [1, 'Sneak Attack', 'Once per turn, extra damage when you have advantage or an ally is next to the target.'],
      [1, 'Thieves’ Cant', 'A secret language of signs and slang.'],
      [2, 'Cunning Action', 'Bonus action: Dash, Disengage or Hide.'],
      [3, 'Fast Hands', 'Cunning Action can also pick a lock, disarm a trap or use an object.'],
      [3, 'Second-Story Work', 'Climb at full speed and jump farther.'],
      [5, 'Uncanny Dodge', 'Reaction: halve the damage from an attack you can see.'],
      [7, 'Evasion', 'Take no damage on a successful Dex save (half on a fail) against area effects.'],
      [9, 'Supreme Sneak', 'Advantage on Stealth if you move at half speed.'],
      [11, 'Reliable Talent', 'Treat any d20 roll of 9 or lower as a 10 on skills you are proficient in.'],
      [13, 'Use Magic Device', 'Ignore class, race and level requirements on magic items.'],
      [14, 'Blindsense', 'Sense hidden or invisible creatures within 10 ft.'],
      [15, 'Slippery Mind', 'Proficiency in Wisdom saves.'],
      [17, 'Thief’s Reflexes', 'Take two turns in the first round of combat.'],
      [18, 'Elusive', 'No attack roll has advantage against you while you aren’t incapacitated.'],
      [20, 'Stroke of Luck', 'Turn a miss into a hit, or a failed check into a 20, once per short rest.'],
    ],
  },
  wizard: {
    name: 'Wizard', hd: 6, saves: ['int', 'wis'], asi: [4, 8, 12, 16, 19], attacks: () => 1, sub: 'School of Evocation', caster: 'full', spellAb: 'int', cantrips: 3,
    features: [
      [1, 'Spellbook', 'You prepare spells from your spellbook each day.'],
      [1, 'Arcane Recovery', 'Once per day after a short rest, recover some spent spell slots.'],
      [2, 'Sculpt Spells', 'Protect allies from your area evocation spells.'],
      [6, 'Potent Cantrip', 'Creatures that save against your cantrips still take half damage.'],
      [10, 'Empowered Evocation', 'Add your Intelligence modifier to evocation spell damage.'],
      [14, 'Overchannel', 'Deal maximum damage with a spell of 5th level or lower.'],
      [18, 'Spell Mastery', 'Cast one 1st-level and one 2nd-level spell at will.'],
      [20, 'Signature Spells', 'Two 3rd-level spells are always prepared and free once per rest.'],
    ],
    spells: {
      0: ['Fire Bolt', 'Ray of Frost', 'Mage Hand', 'Light', 'Prestidigitation'],
      1: ['Magic Missile', 'Shield', 'Mage Armor'], 2: ['Misty Step', 'Scorching Ray', 'Invisibility'], 3: ['Fireball', 'Counterspell', 'Fly'],
      4: ['Greater Invisibility', 'Ice Storm'], 5: ['Cone of Cold', 'Wall of Force'], 6: ['Chain Lightning', 'Disintegrate'],
      7: ['Teleport', 'Finger of Death'], 8: ['Sunburst', 'Mind Blank'], 9: ['Meteor Swarm', 'Wish'],
    },
  },
  cleric: {
    name: 'Cleric', hd: 8, saves: ['wis', 'cha'], asi: [4, 8, 12, 16, 19], attacks: () => 1, sub: 'Life Domain', caster: 'full', spellAb: 'wis', cantrips: 3,
    features: [
      [1, 'Disciple of Life', 'Healing spells restore extra HP: 2 + the spell’s level.'],
      [2, 'Channel Divinity', 'Turn Undead, or Preserve Life: share out 5 × cleric level HP among allies.'],
      [5, 'Destroy Undead', 'Turn Undead destroys weak undead outright.'],
      [6, 'Blessed Healer', 'Healing others also heals you for 2 + the spell’s level.'],
      [8, 'Divine Strike', 'Once per turn, weapon hits deal +1d8 radiant damage (2d8 at 14th).'],
      [10, 'Divine Intervention', 'Call on your god for help (roll d100 under your level).'],
      [17, 'Supreme Healing', 'Healing dice always roll their maximum.'],
    ],
    spells: {
      0: ['Sacred Flame', 'Guidance', 'Spare the Dying', 'Light', 'Thaumaturgy'],
      1: ['Cure Wounds', 'Healing Word', 'Bless'], 2: ['Spiritual Weapon', 'Lesser Restoration', 'Aid'], 3: ['Spirit Guardians', 'Revivify', 'Mass Healing Word'],
      4: ['Death Ward', 'Guardian of Faith'], 5: ['Mass Cure Wounds', 'Raise Dead'], 6: ['Heal', 'Blade Barrier'],
      7: ['Regenerate', 'Resurrection'], 8: ['Holy Aura', 'Earthquake'], 9: ['Mass Heal', 'True Resurrection'],
    },
  },
  paladin: {
    name: 'Paladin', hd: 10, saves: ['wis', 'cha'], asi: [4, 8, 12, 16, 19], attacks: (l) => (l >= 5 ? 2 : 1), sub: 'Oath of Devotion', caster: 'half', spellAb: 'cha',
    features: [
      [1, 'Divine Sense', 'Detect celestials, fiends and undead within 60 ft.'],
      [1, 'Lay on Hands', 'A pool of healing equal to 5 × paladin level HP, refilled on a long rest.'],
      [2, 'Fighting Style', 'A combat specialty (shown on your attacks).'],
      [2, 'Divine Smite', 'Spend a spell slot when you hit to deal extra radiant damage.'],
      [3, 'Divine Health', 'Immune to disease.'],
      [3, 'Sacred Weapon', 'Channel Divinity: add your Charisma modifier to weapon attack rolls for 1 minute.'],
      [5, 'Extra Attack', 'Attack twice with the Attack action.'],
      [6, 'Aura of Protection', 'You and allies within 10 ft add your Charisma modifier to saving throws.'],
      [7, 'Aura of Devotion', 'You and allies within 10 ft can’t be charmed.'],
      [10, 'Aura of Courage', 'You and allies within 10 ft can’t be frightened.'],
      [11, 'Improved Divine Smite', 'Every melee weapon hit deals +1d8 radiant damage.'],
      [14, 'Cleansing Touch', 'End a spell on yourself or a willing creature.'],
      [15, 'Purity of Spirit', 'Always protected from evil and good.'],
      [20, 'Holy Nimbus', 'Radiate sunlight that burns enemies for 10 radiant damage each turn.'],
    ],
    spells: { 1: ['Bless', 'Cure Wounds', 'Divine Favor'], 2: ['Aid', 'Magic Weapon', 'Lesser Restoration'], 3: ['Revivify', 'Dispel Magic'], 4: ['Death Ward', 'Banishment'], 5: ['Raise Dead', 'Dispel Evil and Good'] },
  },
  ranger: {
    name: 'Ranger', hd: 10, saves: ['str', 'dex'], asi: [4, 8, 12, 16, 19], attacks: (l) => (l >= 5 ? 2 : 1), sub: 'Hunter', caster: 'half', spellAb: 'wis',
    features: [
      [1, 'Favored Enemy', 'Advantage on tracking and recalling lore about your chosen foes.'],
      [1, 'Natural Explorer', 'Expert at traveling and surviving in your favored terrain.'],
      [2, 'Fighting Style', 'A combat specialty (shown on your attacks).'],
      [3, 'Colossus Slayer', 'Once per turn, +1d8 damage to a creature that is already hurt.'],
      [3, 'Primeval Awareness', 'Sense certain creature types nearby.'],
      [5, 'Extra Attack', 'Attack twice with the Attack action.'],
      [7, 'Escape the Horde', 'Opportunity attacks against you have disadvantage.'],
      [8, 'Land’s Stride', 'Move through difficult natural terrain at full speed.'],
      [10, 'Hide in Plain Sight', 'Camouflage yourself for +10 to Stealth while still.'],
      [14, 'Vanish', 'Hide as a bonus action; you can’t be tracked by normal means.'],
      [15, 'Evasion', 'Take no damage on a successful Dex save against area effects.'],
      [18, 'Feral Senses', 'Fight invisible creatures you can’t see without disadvantage.'],
      [20, 'Foe Slayer', 'Once per turn, add your Wisdom modifier to an attack or damage roll.'],
    ],
    spells: { 1: ["Hunter's Mark", 'Cure Wounds', 'Goodberry'], 2: ['Pass without Trace', 'Spike Growth'], 3: ['Conjure Animals', 'Plant Growth'], 4: ['Freedom of Movement', 'Stoneskin'], 5: ['Commune with Nature', 'Tree Stride'] },
  },
  druid: {
    name: 'Druid', hd: 8, saves: ['int', 'wis'], asi: [4, 8, 12, 16, 19], attacks: () => 1, sub: 'Circle of the Land', caster: 'full', spellAb: 'wis', cantrips: 2,
    features: [
      [1, 'Druidic', 'The secret language of druids.'],
      [2, 'Wild Shape', 'Turn into a beast you have seen, twice per short rest.'],
      [2, 'Natural Recovery', 'Recover some spell slots during a short rest, once per day.'],
      [6, 'Land’s Stride', 'Move through difficult natural terrain at full speed.'],
      [10, 'Nature’s Ward', 'Immune to poison and disease; elementals and fey can’t charm or frighten you.'],
      [14, 'Nature’s Sanctuary', 'Beasts and plants must save before attacking you.'],
      [18, 'Timeless Body', 'You age very slowly.'],
      [20, 'Archdruid', 'Unlimited Wild Shape.'],
    ],
    spells: {
      0: ['Produce Flame', 'Guidance', 'Shillelagh', 'Druidcraft'],
      1: ['Entangle', 'Healing Word', 'Thunderwave'], 2: ['Moonbeam', 'Pass without Trace', 'Flaming Sphere'], 3: ['Call Lightning', 'Plant Growth', 'Dispel Magic'],
      4: ['Ice Storm', 'Polymorph'], 5: ['Insect Plague', 'Mass Cure Wounds'], 6: ['Sunbeam', 'Heal'], 7: ['Fire Storm', 'Regenerate'], 8: ['Earthquake', 'Sunburst'], 9: ['Storm of Vengeance', 'Shapechange'],
    },
  },
  bard: {
    name: 'Bard', hd: 8, saves: ['dex', 'cha'], asi: [4, 8, 12, 16, 19], attacks: () => 1, sub: 'College of Lore', caster: 'full', spellAb: 'cha', cantrips: 2,
    expertise: (l) => (l >= 10 ? 4 : l >= 3 ? 2 : 0),
    features: [
      [1, 'Bardic Inspiration', 'Bonus action: give an ally an inspiration die to add to one roll.'],
      [2, 'Jack of All Trades', 'Add half your proficiency to checks you aren’t proficient in.'],
      [2, 'Song of Rest', 'Allies who spend hit dice during your short rest heal extra.'],
      [3, 'Cutting Words', 'Reaction: spend inspiration to subtract the die from an enemy’s roll.'],
      [3, 'Expertise', 'Double proficiency on your best skills (marked as expert).'],
      [5, 'Font of Inspiration', 'Bardic Inspiration recharges on a short rest.'],
      [6, 'Countercharm', 'Allies near you have advantage against being charmed or frightened.'],
      [6, 'Additional Magic Secrets', 'Learn two spells from any class.'],
      [10, 'Magical Secrets', 'Learn two more spells from any class.'],
      [14, 'Peerless Skill', 'Add your inspiration die to your own ability checks.'],
      [20, 'Superior Inspiration', 'Regain one inspiration whenever you roll initiative with none left.'],
    ],
    spells: {
      0: ['Vicious Mockery', 'Minor Illusion', 'Mage Hand', 'Prestidigitation'],
      1: ['Healing Word', 'Charm Person', 'Faerie Fire'], 2: ['Suggestion', 'Invisibility', 'Hold Person'], 3: ['Hypnotic Pattern', 'Dispel Magic', 'Fear'],
      4: ['Dimension Door', 'Greater Invisibility'], 5: ['Hold Monster', 'Mass Cure Wounds'], 6: ['Mass Suggestion', 'Irresistible Dance'],
      7: ['Teleport', 'Etherealness'], 8: ['Feeblemind', 'Power Word Stun'], 9: ['Foresight', 'Power Word Kill'],
    },
  },
  sorcerer: {
    name: 'Sorcerer', hd: 6, saves: ['con', 'cha'], asi: [4, 8, 12, 16, 19], attacks: () => 1, sub: 'Draconic Bloodline', caster: 'full', spellAb: 'cha', cantrips: 4, armor: 'draconic', hpPerLevel: 1,
    features: [
      [1, 'Draconic Resilience', '+1 HP per level; without armor your AC is 13 + Dex.'],
      [1, 'Dragon Ancestor', 'You speak Draconic and impress dragons.'],
      [2, 'Font of Magic', 'Sorcery points equal to your level; trade them for spell slots and back.'],
      [3, 'Metamagic', 'Twist spells: cast them farther, faster, quietly or at two targets.'],
      [6, 'Elemental Affinity', 'Add your Charisma modifier to damage of your dragon’s element.'],
      [14, 'Dragon Wings', 'Sprout wings and fly at your walking speed.'],
      [18, 'Draconic Presence', 'Spend 5 sorcery points to charm or frighten everyone near you.'],
      [20, 'Sorcerous Restoration', 'Regain 4 sorcery points on a short rest.'],
    ],
    spells: {
      0: ['Fire Bolt', 'Shocking Grasp', 'Light', 'Prestidigitation', 'Ray of Frost', 'Mage Hand'],
      1: ['Magic Missile', 'Shield', 'Burning Hands'], 2: ['Scorching Ray', 'Misty Step'], 3: ['Fireball', 'Haste'],
      4: ['Polymorph', 'Wall of Fire'], 5: ['Cone of Cold'], 6: ['Chain Lightning'], 7: ['Delayed Blast Fireball'], 8: ['Incendiary Cloud'], 9: ['Meteor Swarm'],
    },
  },
  warlock: {
    name: 'Warlock', hd: 8, saves: ['wis', 'cha'], asi: [4, 8, 12, 16, 19], attacks: () => 1, sub: 'The Fiend', caster: 'pact', spellAb: 'cha', cantrips: 2,
    features: [
      [1, 'Pact Magic', 'Few spell slots, but they always cast at your highest level and come back on a short rest.'],
      [1, 'Dark One’s Blessing', 'When you drop an enemy to 0 HP, gain temp HP equal to Cha modifier + warlock level.'],
      [2, 'Eldritch Invocations', 'Agonizing Blast (add Cha to Eldritch Blast damage) and Devil’s Sight (see in magical darkness).'],
      [3, 'Pact Boon', 'A gift from your patron (see notes).'],
      [6, 'Dark One’s Own Luck', 'Add 1d10 to a check or save, once per short rest.'],
      [10, 'Fiendish Resilience', 'Choose a damage type to resist after each rest.'],
      [11, 'Mystic Arcanum', 'Cast one high-level spell per long rest without a slot (6th, then 7th, 8th and 9th).'],
      [14, 'Hurl Through Hell', 'Send a creature you hit through the lower planes for 10d10 psychic damage.'],
      [20, 'Eldritch Master', 'Regain all pact slots once per long rest by pleading with your patron.'],
    ],
    spells: {
      0: ['Eldritch Blast', 'Mage Hand', 'Minor Illusion', 'Prestidigitation'],
      1: ['Hellish Rebuke', 'Charm Person'], 2: ['Darkness', 'Invisibility'], 3: ['Fly', 'Counterspell', 'Vampiric Touch'],
      4: ['Banishment', 'Dimension Door'], 5: ['Hold Monster', 'Scrying'],
    },
    arcanum: ['Circle of Death', 'Finger of Death', 'Demiplane', 'Power Word Kill'],
  },
  monk: {
    name: 'Monk', hd: 8, saves: ['str', 'dex'], asi: [4, 8, 12, 16, 19], attacks: (l) => (l >= 5 ? 2 : 1), sub: 'Way of the Open Hand', armor: 'monk',
    features: [
      [1, 'Unarmored Defense', 'Without armor, your AC is 10 + Dex + Wis.'],
      [1, 'Martial Arts', 'Use Dex for unarmed and monk weapons; make one unarmed strike as a bonus action.'],
      [2, 'Ki', 'Ki points equal to your level: Flurry of Blows, Patient Defense, Step of the Wind.'],
      [2, 'Unarmored Movement', 'Extra speed without armor.'],
      [3, 'Open Hand Technique', 'Flurry hits can knock a target prone, push it 15 ft or stop its reactions.'],
      [3, 'Deflect Missiles', 'Reaction: reduce ranged weapon damage and maybe throw it back.'],
      [4, 'Slow Fall', 'Reduce falling damage by 5 × monk level.'],
      [5, 'Extra Attack', 'Attack twice with the Attack action.'],
      [5, 'Stunning Strike', 'Spend 1 ki on a hit: the target makes a Con save or is stunned.'],
      [6, 'Ki-Empowered Strikes', 'Unarmed strikes count as magical.'],
      [7, 'Evasion', 'Take no damage on a successful Dex save against area effects.'],
      [7, 'Stillness of Mind', 'End a charm or fear effect on yourself.'],
      [10, 'Purity of Body', 'Immune to disease and poison.'],
      [14, 'Diamond Soul', 'Proficient in all saving throws; spend ki to reroll a failed save.'],
      [18, 'Empty Body', 'Spend ki to turn invisible.'],
      [20, 'Perfect Self', 'Regain 4 ki when you roll initiative with none.'],
    ],
  },
};

/* ---------- The 30 presets ---------- */
// p = ability priority (highest first), s = skills, e = expertise picks, w = weapons, a = armor, sh = shield, st = fighting style
export const PRESETS = [
  { id: 'mercenary', name: 'Mercenary', cls: 'fighter', sp: 'human', bg: 'Soldier', align: 'True Neutral', diff: 'Easy', role: 'Tank / damage', blurb: 'A sword for hire. Tough, simple, and hits hard.', p: ['str', 'con', 'dex', 'wis', 'cha', 'int'], s: ['athletics', 'intimidation', 'perception', 'survival'], w: ['greatsword', 'javelin'], a: 'chain', st: 'gwf', gear: 'Backpack, bedroll, rations (10 days), rope (50 ft), a lucky coin from your first contract' },
  { id: 'archer', name: 'Archer', cls: 'fighter', sp: 'elf', bg: 'Outlander', align: 'Chaotic Good', diff: 'Easy', role: 'Ranged damage', blurb: 'Stays at the back and never misses a shot.', p: ['dex', 'con', 'wis', 'str', 'int', 'cha'], s: ['acrobatics', 'survival', 'stealth', 'athletics'], w: ['longbow', 'shortsword'], a: 'leather', st: 'archery', gear: 'Quiver with 40 arrows, backpack, bedroll, hunting trap, rations (5 days)' },
  { id: 'shieldguard', name: 'Shield Guard', cls: 'fighter', sp: 'dwarf', bg: 'Soldier', align: 'Lawful Good', diff: 'Easy', role: 'Tank', blurb: 'A wall of steel that protects the party.', p: ['str', 'con', 'wis', 'dex', 'cha', 'int'], s: ['athletics', 'insight', 'history', 'perception'], w: ['warhammer', 'handaxe'], a: 'chain', sh: true, st: 'defense', gear: 'Backpack, bedroll, rations (10 days), whetstone, regimental banner' },
  { id: 'dragonslayer', name: 'Dragon Slayer', cls: 'fighter', sp: 'dragonborn', bg: 'Soldier', align: 'Lawful Neutral', diff: 'Easy', role: 'Damage', blurb: 'Hunts the biggest monsters with a long blade and dragon fire.', p: ['str', 'con', 'dex', 'wis', 'cha', 'int'], s: ['athletics', 'intimidation', 'history', 'survival'], w: ['glaive', 'javelin'], a: 'chain', st: 'gwf', gear: 'Backpack, dragon-scale trophy, bedroll, rations (10 days), climbing gear' },
  { id: 'berserker', name: 'Berserker', cls: 'barbarian', sp: 'halforc', bg: 'Outlander', align: 'Chaotic Neutral', diff: 'Easy', role: 'Damage / tank', blurb: 'Rage, charge, smash. The simplest hero to play.', p: ['str', 'con', 'dex', 'wis', 'cha', 'int'], s: ['athletics', 'survival', 'perception'], w: ['greataxe', 'handaxe'], a: 'barb', gear: 'Explorer’s pack, hunting trophy, bedroll, waterskin' },
  { id: 'raider', name: 'Mountain Raider', cls: 'barbarian', sp: 'dwarf', bg: 'Outlander', align: 'Chaotic Good', diff: 'Easy', role: 'Tank', blurb: 'Stubborn as stone and almost impossible to knock down.', p: ['str', 'con', 'dex', 'wis', 'int', 'cha'], s: ['athletics', 'survival', 'nature', 'perception'], w: ['maul', 'javelin'], a: 'barb', gear: 'Explorer’s pack, climbing pick, fur cloak, flask of mountain spirits' },
  { id: 'thief', name: 'Thief', cls: 'rogue', sp: 'halfling', bg: 'Criminal', align: 'Chaotic Neutral', diff: 'Medium', role: 'Sneaky damage', blurb: 'Small, quick and lucky. Picks locks, pockets and fights.', p: ['dex', 'con', 'int', 'wis', 'cha', 'str'], s: ['stealth', 'sleight', 'acrobatics', 'perception', 'investigation', 'deception'], e: ['stealth', 'sleight', 'perception', 'acrobatics'], w: ['shortsword', 'shortbow'], a: 'leather', gear: 'Thieves’ tools, crowbar, dark hooded cloak, burglar’s pack' },
  { id: 'shadowblade', name: 'Shadow Blade', cls: 'rogue', sp: 'elf', bg: 'Criminal', align: 'Neutral', diff: 'Medium', role: 'Sneaky damage', blurb: 'Strikes from the dark with a fine rapier.', p: ['dex', 'con', 'wis', 'int', 'cha', 'str'], s: ['stealth', 'acrobatics', 'insight', 'deception', 'investigation', 'athletics'], e: ['stealth', 'perception', 'acrobatics', 'deception'], w: ['rapier', 'dagger'], a: 'leather', gear: 'Thieves’ tools, black cloak, grappling hook, vial of poison (1 use)' },
  { id: 'streetrat', name: 'Street Rat', cls: 'rogue', sp: 'human', bg: 'Urchin', align: 'Chaotic Good', diff: 'Medium', role: 'Sneaky / talker', blurb: 'Grew up on the streets. Talks fast and runs faster.', p: ['dex', 'cha', 'con', 'wis', 'int', 'str'], s: ['sleight', 'stealth', 'deception', 'persuasion', 'insight', 'perception'], e: ['deception', 'sleight', 'stealth', 'persuasion'], w: ['shortsword', 'dagger'], a: 'leather', gear: 'Thieves’ tools, city map, pet mouse, disguise kit' },
  { id: 'battlemage', name: 'Battle Mage', cls: 'wizard', sp: 'human', bg: 'Sage', align: 'Neutral Good', diff: 'Medium', role: 'Magic damage', blurb: 'Blasts enemies with fire and lightning from a distance.', p: ['int', 'con', 'dex', 'wis', 'cha', 'str'], s: ['arcana', 'history', 'investigation', 'perception'], w: ['quarterstaff'], a: 'none', gear: 'Spellbook, arcane focus (crystal), scholar’s pack, ink and quill' },
  { id: 'scholar', name: 'Scholar', cls: 'wizard', sp: 'gnome', bg: 'Sage', align: 'Lawful Good', diff: 'Tricky', role: 'Magic utility', blurb: 'Knows a spell for every problem, and a fact for every question.', p: ['int', 'con', 'dex', 'wis', 'cha', 'str'], s: ['arcana', 'history', 'investigation', 'religion'], w: ['dagger'], a: 'none', gear: 'Spellbook, component pouch, tinker’s tools, 3 thick books', spells: { 0: ['Ray of Frost', 'Mage Hand', 'Light', 'Prestidigitation', 'Fire Bolt'], 1: ['Detect Magic', 'Shield', 'Magic Missile'], 2: ['Misty Step', 'Invisibility', 'Scorching Ray'], 3: ['Counterspell', 'Fly', 'Fireball'] } },
  { id: 'trickster', name: 'Trickster Mage', cls: 'wizard', sp: 'halfelf', bg: 'Charlatan', align: 'Chaotic Neutral', diff: 'Tricky', role: 'Illusions', blurb: 'Fools enemies with illusions, invisibility and charm.', p: ['int', 'dex', 'con', 'cha', 'wis', 'str'], s: ['arcana', 'deception', 'sleight', 'investigation', 'insight'], w: ['dagger'], a: 'none', gear: 'Spellbook, disguise kit, deck of marked cards, colorful cloak', spells: { 0: ['Minor Illusion', 'Mage Hand', 'Fire Bolt', 'Prestidigitation', 'Light'], 1: ['Sleep', 'Shield', 'Disguise Self'], 2: ['Invisibility', 'Mirror Image', 'Misty Step'], 3: ['Major Image', 'Fear', 'Fly'], 4: ['Greater Invisibility', 'Phantasmal Killer'], 5: ['Seeming', 'Dominate Person'], 6: ['Programmed Illusion', 'Mass Suggestion'], 7: ['Mirage Arcane', 'Teleport'], 8: ['Feeblemind', 'Maze'], 9: ['Weird', 'Time Stop'] } },
  { id: 'healer', name: 'Healer', cls: 'cleric', sp: 'dwarf', bg: 'Acolyte', align: 'Lawful Good', diff: 'Medium', role: 'Support / tank', blurb: 'Keeps everyone alive, and can take a hit too.', p: ['wis', 'con', 'str', 'dex', 'cha', 'int'], s: ['medicine', 'insight', 'religion'], w: ['mace'], a: 'chain', sh: true, gear: 'Holy symbol, healer’s kit, priest’s pack, bandages' },
  { id: 'warpriest', name: 'War Priest', cls: 'cleric', sp: 'human', bg: 'Soldier', align: 'Lawful Neutral', diff: 'Medium', role: 'Support / damage', blurb: 'Fights on the front line with hammer and prayer.', p: ['wis', 'str', 'con', 'dex', 'cha', 'int'], s: ['religion', 'athletics', 'intimidation', 'insight'], w: ['warhammer', 'lcrossbow'], a: 'chain', sh: true, gear: 'Holy symbol (on shield), priest’s pack, war banner' },
  { id: 'lightbearer', name: 'Light Bearer', cls: 'cleric', sp: 'halfelf', bg: 'Acolyte', align: 'Neutral Good', diff: 'Medium', role: 'Support / magic', blurb: 'Brings radiant light: burns the wicked, heals the brave.', p: ['wis', 'con', 'dex', 'cha', 'str', 'int'], s: ['religion', 'persuasion', 'medicine', 'insight', 'history'], w: ['mace'], a: 'scale', sh: true, gear: 'Holy symbol (sun), lantern, priest’s pack, prayer book', spells: { 0: ['Sacred Flame', 'Light', 'Guidance', 'Spare the Dying', 'Thaumaturgy'], 1: ['Guiding Bolt', 'Cure Wounds', 'Healing Word'] } },
  { id: 'gravewatcher', name: 'Grave Watcher', cls: 'cleric', sp: 'human', bg: 'Hermit', align: 'Lawful Neutral', diff: 'Medium', role: 'Support vs undead', blurb: 'Guards the dead and puts restless spirits back to sleep.', p: ['wis', 'con', 'str', 'dex', 'int', 'cha'], s: ['religion', 'medicine', 'history', 'perception'], w: ['mace', 'lcrossbow'], a: 'chain', sh: true, gear: 'Holy symbol, shovel, lantern, holy water (2 flasks)' },
  { id: 'holyknight', name: 'Holy Knight', cls: 'paladin', sp: 'dragonborn', bg: 'Noble', align: 'Lawful Good', diff: 'Easy', role: 'Tank / damage', blurb: 'Shining armor, a sacred oath and smites that hit like thunder.', p: ['str', 'cha', 'con', 'wis', 'dex', 'int'], s: ['athletics', 'religion', 'persuasion', 'history'], w: ['longsword', 'javelin'], a: 'chain', sh: true, st: 'dueling', gear: 'Holy symbol, signet ring, fine clothes, explorer’s pack' },
  { id: 'guardian', name: 'Oathsworn Guardian', cls: 'paladin', sp: 'human', bg: 'Soldier', align: 'Lawful Good', diff: 'Easy', role: 'Tank / support', blurb: 'Swore to protect the weak, with a great blade and healing hands.', p: ['str', 'cha', 'con', 'wis', 'dex', 'int'], s: ['athletics', 'insight', 'medicine', 'persuasion'], w: ['greatsword', 'javelin'], a: 'chain', st: 'gwf', gear: 'Holy symbol, explorer’s pack, oath written on a scroll' },
  { id: 'scout', name: 'Forest Scout', cls: 'ranger', sp: 'elf', bg: 'Outlander', align: 'Neutral Good', diff: 'Medium', role: 'Ranged / explorer', blurb: 'Tracks anything and shoots from the treetops.', p: ['dex', 'wis', 'con', 'str', 'int', 'cha'], s: ['stealth', 'survival', 'nature', 'animal'], w: ['longbow', 'shortsword'], a: 'leather', st: 'archery', gear: 'Quiver with 40 arrows, explorer’s pack, hunting trap, green cloak' },
  { id: 'hunter', name: 'Monster Hunter', cls: 'ranger', sp: 'human', bg: 'Outlander', align: 'Chaotic Good', diff: 'Medium', role: 'Damage', blurb: 'Studies monsters, then takes them apart.', p: ['dex', 'con', 'wis', 'str', 'int', 'cha'], s: ['survival', 'perception', 'athletics', 'investigation'], w: ['rapier', 'longbow'], a: 'scale', st: 'dueling', gear: 'Monster journal, silvered dagger, explorer’s pack, 40 arrows' },
  { id: 'shaman', name: 'Wild Shaman', cls: 'druid', sp: 'halfelf', bg: 'Hermit', align: 'Neutral', diff: 'Tricky', role: 'Support / magic', blurb: 'Speaks for the wild, heals friends and turns into beasts.', p: ['wis', 'con', 'dex', 'cha', 'int', 'str'], s: ['nature', 'animal', 'survival', 'perception', 'insight'], w: ['quarterstaff'], a: 'leather', sh: true, gear: 'Druidic focus (yew wand), herbalism kit, explorer’s pack' },
  { id: 'stormcaller', name: 'Storm Caller', cls: 'druid', sp: 'human', bg: 'Outlander', align: 'Neutral', diff: 'Tricky', role: 'Magic damage', blurb: 'Calls down wind, thunder and lightning.', p: ['wis', 'con', 'dex', 'int', 'cha', 'str'], s: ['nature', 'perception', 'survival', 'arcana'], w: ['scimitar'], a: 'leather', sh: true, gear: 'Druidic focus (storm-struck staff), explorer’s pack, weather charm', spells: { 0: ['Produce Flame', 'Shillelagh', 'Guidance', 'Druidcraft'], 1: ['Thunderwave', 'Fog Cloud', 'Healing Word'], 2: ['Moonbeam', 'Gust of Wind', 'Flaming Sphere'], 3: ['Call Lightning', 'Sleet Storm', 'Wind Wall'], 4: ['Ice Storm', 'Freedom of Movement'], 5: ['Conjure Elemental', 'Insect Plague'], 6: ['Sunbeam', 'Wind Walk'], 7: ['Fire Storm', 'Plane Shift'], 8: ['Earthquake', 'Control Weather'], 9: ['Storm of Vengeance', 'Foresight'] } },
  { id: 'minstrel', name: 'Wandering Minstrel', cls: 'bard', sp: 'halfelf', bg: 'Entertainer', align: 'Chaotic Good', diff: 'Medium', role: 'Support', blurb: 'Songs that inspire friends and confuse enemies.', p: ['cha', 'dex', 'con', 'wis', 'int', 'str'], s: ['performance', 'persuasion', 'acrobatics', 'insight', 'history', 'perception'], e: ['performance', 'persuasion', 'insight', 'acrobatics'], w: ['rapier', 'dagger'], a: 'leather', gear: 'Lute, entertainer’s pack, costume, love letter from an admirer' },
  { id: 'silvertongue', name: 'Silver Tongue', cls: 'bard', sp: 'tiefling', bg: 'Charlatan', align: 'Chaotic Neutral', diff: 'Medium', role: 'Talker / control', blurb: 'Can talk anyone into anything, and curse the rest.', p: ['cha', 'dex', 'con', 'int', 'wis', 'str'], s: ['persuasion', 'deception', 'insight', 'intimidation', 'sleight'], e: ['persuasion', 'deception', 'insight', 'intimidation'], w: ['rapier', 'dagger'], a: 'leather', gear: 'Fine clothes, disguise kit, forged noble papers, flute' },
  { id: 'dragonblood', name: 'Dragonblood', cls: 'sorcerer', sp: 'dragonborn', bg: 'Noble', align: 'Lawful Neutral', diff: 'Medium', role: 'Magic damage', blurb: 'Dragon magic runs in your veins: scales, fire and fury.', p: ['cha', 'con', 'dex', 'str', 'wis', 'int'], s: ['intimidation', 'arcana'], w: ['dagger'], a: 'draconic', gear: 'Arcane focus (dragon tooth), noble’s signet, explorer’s pack' },
  { id: 'hellfire', name: 'Hellfire Prodigy', cls: 'sorcerer', sp: 'tiefling', bg: 'Charlatan', align: 'Chaotic Neutral', diff: 'Medium', role: 'Magic damage', blurb: 'Born with fire you can barely control.', p: ['cha', 'con', 'dex', 'int', 'wis', 'str'], s: ['deception', 'arcana'], w: ['dagger', 'lcrossbow'], a: 'draconic', gear: 'Arcane focus (ember in a glass orb), scorched cloak, explorer’s pack', spells: { 0: ['Fire Bolt', 'Prestidigitation', 'Light', 'Shocking Grasp', 'Mage Hand', 'Ray of Frost'], 1: ['Burning Hands', 'Shield', 'Magic Missile'], 2: ['Scorching Ray', 'Misty Step'], 3: ['Fireball', 'Haste'] } },
  { id: 'fiendpact', name: 'Fiend Pact', cls: 'warlock', sp: 'tiefling', bg: 'Sage', align: 'Chaotic Neutral', diff: 'Medium', role: 'Magic damage', blurb: 'Made a deal with a devil. Eldritch blasts for days.', p: ['cha', 'con', 'dex', 'wis', 'int', 'str'], s: ['deception', 'intimidation', 'arcana', 'history'], w: ['dagger', 'lcrossbow'], a: 'leather', boon: 'Pact of the Tome: a grimoire with three extra cantrips.', gear: 'Arcane focus (devil’s horn), grimoire, scholar’s pack, signed contract' },
  { id: 'duelist', name: 'Cursed Duelist', cls: 'warlock', sp: 'human', bg: 'Noble', align: 'Neutral', diff: 'Tricky', role: 'Blade + magic', blurb: 'A cursed blade bound to your soul, and dark magic to back it up.', p: ['cha', 'dex', 'con', 'str', 'wis', 'int'], s: ['intimidation', 'deception', 'history', 'investigation'], w: ['rapier', 'dagger'], a: 'leather', boon: 'Pact of the Blade: summon your rapier into your hand at will.', gear: 'Black gloves, noble’s signet, explorer’s pack, cursed family portrait' },
  { id: 'templemonk', name: 'Temple Monk', cls: 'monk', sp: 'human', bg: 'Acolyte', align: 'Lawful Neutral', diff: 'Medium', role: 'Fast damage', blurb: 'Lightning-fast fists and perfect calm.', p: ['dex', 'wis', 'con', 'str', 'int', 'cha'], s: ['acrobatics', 'insight', 'religion', 'athletics'], w: ['unarmed', 'quarterstaff'], a: 'monk', gear: 'Prayer beads, explorer’s pack, simple robes, incense' },
  { id: 'brawler', name: 'Street Brawler', cls: 'monk', sp: 'halfling', bg: 'Urchin', align: 'Chaotic Good', diff: 'Medium', role: 'Fast damage', blurb: 'Small but fierce. Learned to fight in back alleys.', p: ['dex', 'wis', 'con', 'str', 'cha', 'int'], s: ['athletics', 'acrobatics', 'stealth', 'sleight'], w: ['unarmed', 'dart'], a: 'monk', gear: 'Hand wraps, 10 darts, explorer’s pack, a pet street cat' },
];

export const presetById = (id) => PRESETS.find((p) => p.id === id);
export const className = (key) => CLASSES[key]?.name || key;
export const speciesName = (key) => SPECIES[key]?.name || key;

/* ---------- Builder ---------- */

function abilities(preset, level) {
  const cls = CLASSES[preset.cls];
  const sp = SPECIES[preset.sp];
  const base = [15, 14, 13, 12, 10, 8];
  const a = {};
  preset.p.forEach((k, i) => { a[k] = base[i]; });
  for (const [k, v] of Object.entries(sp.bonus)) a[k] += v;
  if (sp.flex) preset.p.filter((k) => !(k in sp.bonus)).slice(0, sp.flex).forEach((k) => { a[k] += 1; });
  let points = cls.asi.filter((x) => x <= level).length * 2;
  for (const k of [...preset.p, 'con']) {
    while (points > 0 && a[k] < 20) { a[k] += 1; points -= 1; }
  }
  if (preset.cls === 'barbarian' && level >= 20) { a.str = Math.min(24, a.str + 4); a.con = Math.min(24, a.con + 4); }
  return a;
}

const monkDie = (l) => (l >= 17 ? 10 : l >= 11 ? 8 : l >= 5 ? 6 : 4);
const rageDmg = (l) => (l >= 16 ? 4 : l >= 9 ? 3 : 2);
const rageUses = (l) => (l >= 20 ? 'unlimited' : l >= 17 ? 6 : l >= 12 ? 5 : l >= 6 ? 4 : l >= 3 ? 3 : 2);
const STYLE_TEXT = {
  gwf: 'Great Weapon Fighting: reroll 1s and 2s on two-handed weapon damage.',
  archery: 'Archery: +2 to hit with ranged weapons (included).',
  defense: 'Defense: +1 AC while wearing armor (included).',
  dueling: 'Dueling: +2 damage with a one-handed melee weapon (included).',
};

function weaponAttacks(preset, level, ab, pb) {
  const cls = CLASSES[preset.cls];
  const isMonk = preset.cls === 'monk';
  const perAction = cls.attacks(level);
  const magic = level >= 20 ? 2 : level >= 10 ? 1 : 0;
  return preset.w.map((key, i) => [key, i]).filter(([key]) => W[key].monkOnly).map(([key, i]) => {
    const w = W[key];
    const useDex = w.ranged || ((w.finesse || isMonk) && ab.dex >= ab.str);
    const am = mod(useDex ? ab.dex : ab.str);
    const m = i === 0 ? magic : 0;
    let die = w.die;
    if (isMonk) {
      const md = monkDie(level);
      const wd = w.monkOnly ? 1 : +w.die.split('d')[1];
      die = `1d${Math.max(md, wd)}`;
    }
    let hit = pb + am + m + (w.ranged && preset.st === 'archery' ? 2 : 0);
    let dmgMod = am + m + (!w.ranged && !w.two && preset.st === 'dueling' ? 2 : 0);
    const notes = [w.type];
    if (perAction > 1) notes.push(`×${perAction} per Attack action`);
    if (preset.cls === 'barbarian' && !w.ranged && !useDex) notes.push(`+${rageDmg(level)} while raging`);
    if (preset.cls === 'paladin' && level >= 11 && !w.ranged) notes.push('+1d8 radiant (Improved Smite)');
    if (preset.cls === 'cleric' && level >= 8 && i === 0) notes.push(`+${level >= 14 ? 2 : 1}d8 radiant once per turn`);
    if (isMonk && i === 0) notes.push('bonus-action strike too');
    if (w.note) notes.push(w.note);
    if (preset.cls === 'warlock' && preset.id === 'duelist' && i === 0) notes.push('pact weapon');
    return { id: uid(), name: `${m ? `+${m} ` : ''}${w.name}`, bonus: hit, damage: `${die}${plus(dmgMod)}`, note: notes.join(', ') };
  });
}

function spellPlan(preset, level) {
  const cls = CLASSES[preset.cls];
  if (!cls.caster) return { slots: Array.from({ length: 9 }, () => ({ max: 0, used: 0 })), spells: [], maxLevel: 0 };
  const slots = Array.from({ length: 9 }, () => ({ max: 0, used: 0 }));
  let maxLevel = 0;
  if (cls.caster === 'pact') {
    const [n, l] = PACT[level];
    slots[l - 1].max = n;
    maxLevel = l;
  } else {
    (cls.caster === 'full' ? FULL : HALF)[level].forEach((n, i) => { slots[i].max = n; });
    maxLevel = slots.filter((s) => s.max > 0).length;
  }
  const list = { ...cls.spells, ...(preset.spells || {}) };
  const spells = [];
  if (cls.cantrips && list[0]) {
    const n = cls.cantrips + (level >= 4 ? 1 : 0) + (level >= 10 ? 1 : 0);
    list[0].slice(0, n).forEach((name) => spells.push({ id: uid(), name, level: 0, prepared: true }));
  }
  for (let l = 1; l <= maxLevel; l++) {
    const names = list[l] || cls.spells[l] || [];
    // warlocks know fewer spells; take two per level
    names.slice(0, cls.caster === 'pact' ? 2 : 3).forEach((name) => spells.push({ id: uid(), name, level: l, prepared: true }));
  }
  if (cls.arcanum && level >= 11) {
    cls.arcanum.slice(0, level >= 17 ? 4 : level >= 15 ? 3 : level >= 13 ? 2 : 1)
      .forEach((name, i) => spells.push({ id: uid(), name, level: 6 + i, prepared: true, note: 'Mystic Arcanum: once per long rest' }));
  }
  return { slots, spells, maxLevel };
}

function spellActions(preset, level, spells, ab, pb) {
  const cls = CLASSES[preset.cls];
  if (!cls.caster) return [];
  const sm = mod(ab[cls.spellAb]);
  const dc = 8 + pb + sm;
  const out = [];
  for (const s of spells) {
    const r = SPELL_ROLLS[s.name];
    if (!r) continue;
    let dice = r.dice;
    if (r.cantrip) dice = `${cantripTier(level)}${r.dice.slice(1)}`;
    const notes = [];
    if (r.beams) {
      const beams = cantripTier(level);
      dice = `1d10${preset.cls === 'warlock' && level >= 2 ? plus(sm) : ''}`;
      notes.push(beams > 1 ? `${beams} beams, roll each` : '1 beam');
    }
    if (r.addMod) dice = `${dice}${plus(sm)}`;
    if (r.heal && preset.cls === 'cleric' && s.level > 0) {
      dice = `${dice}+${2 + s.level}`; notes.push('includes Disciple of Life');
    }
    if (r.type) notes.push(r.type);
    if (r.note) notes.push(r.note);
    out.push({
      id: uid(),
      name: s.name,
      bonus: r.atk ? pb + sm : null,
      damage: dice,
      heal: !!r.heal,
      save: r.save ? `${r.save} save DC ${dc}` : '',
      note: [s.level === 0 ? 'cantrip' : `${ORD[s.level]}-level spell`, ...notes].join(', '),
      spell: true,
    });
  }
  return out;
}

function featureActions(preset, level, ab, pb) {
  const out = [];
  const add = (name, damage, note, extra = {}) => out.push({ id: uid(), name, bonus: null, damage, note, ...extra });
  switch (preset.cls) {
    case 'rogue': add('Sneak Attack', `${Math.ceil(level / 2)}d6`, 'once per turn, with advantage or an ally next to the target'); break;
    case 'fighter': add('Second Wind', `1d10+${level}`, 'bonus action, once per short rest', { heal: true }); break;
    case 'paladin':
      if (level >= 2) add('Divine Smite', '2d8', 'spend a slot on a hit: +1d8 per slot level above 1st, +1d8 vs undead and fiends');
      break;
    case 'ranger': if (level >= 3) add('Colossus Slayer', '1d8', 'once per turn, target already below max HP'); break;
    case 'bard': {
      const d = level >= 15 ? 12 : level >= 10 ? 10 : level >= 5 ? 8 : 6;
      add('Bardic Inspiration', `1d${d}`, `give to an ally; ${Math.max(1, mod(ab.cha))} uses per ${level >= 5 ? 'short' : 'long'} rest`);
      break;
    }
    case 'barbarian': add('Rage', '',`bonus damage on Str melee hits while raging; ${rageUses(level)} rages per long rest`); break;
    default:
  }
  if (SPECIES[preset.sp].breath) {
    const n = level >= 16 ? 5 : level >= 11 ? 4 : level >= 6 ? 3 : 2;
    add('Breath Weapon', `${n}d6`, '15 ft cone, once per short rest', { save: `DEX save DC ${8 + mod(ab.con) + pb}` });
  }
  return out;
}

/** Build a complete beginner character from a preset at a level. */
const ITEM_ID = { lcrossbow: 'light-crossbow' };
const ARMOR_ITEM = {
  chain: (l) => (l >= 10 ? 'plate' : 'chain-mail'),
  scale: (l) => (l >= 10 ? 'half-plate' : 'scale-mail'),
  leather: (l) => (l >= 5 ? 'studded-leather' : 'leather'),
};

/** The hero's starting equipment as real items (weapons, armor and shield equipped). */
function presetItems(preset, level) {
  const out = [];
  const magic = level >= 20 ? 2 : level >= 10 ? 1 : 0;
  preset.w.filter((k) => !W[k].monkOnly).forEach((k, i) => {
    const def = itemById(ITEM_ID[k] || k);
    if (!def) return;
    const it = newOwned(def, 1);
    if (i === 0 && magic) { it.bonus = magic; it.name = `+${magic} ${def.name}`; it.rarity = magic === 2 ? 'rare' : 'uncommon'; }
    it.equipped = true;
    out.push(it);
  });
  const armorId = ARMOR_ITEM[preset.a]?.(level);
  if (armorId) { const a = newOwned(itemById(armorId), 1); a.equipped = true; out.push(a); }
  if (preset.sh) { const sh = newOwned(itemById('shield'), 1); sh.equipped = true; out.push(sh); }
  for (const g of preset.gear.split(/,\s*/).filter(Boolean)) {
    const m = g.match(/^(\d+)\s+(.*)$/);
    out.push(newOwned({ id: `gear-${g.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, name: m ? m[2][0].toUpperCase() + m[2].slice(1) : g[0].toUpperCase() + g.slice(1), type: 'gear' }, m ? +m[1] : 1));
  }
  return out;
}

/** Class rules that change weapon attacks (fighting style, extra attacks, martial arts…). */
function weaponRules(preset, level) {
  const cls = CLASSES[preset.cls];
  const meleeNotes = [];
  const weaponNotes = [];
  if (preset.cls === 'barbarian') meleeNotes.push(`+${rageDmg(level)} while raging (Str weapons)`);
  if (preset.cls === 'paladin' && level >= 11) meleeNotes.push('+1d8 radiant (Improved Smite)');
  if (preset.cls === 'cleric' && level >= 8) weaponNotes.push(`+${level >= 14 ? 2 : 1}d8 radiant once per turn`);
  if (preset.cls === 'monk') weaponNotes.push('bonus-action strike too');
  return { style: preset.st || null, perAction: cls.attacks(level), monkDie: preset.cls === 'monk' ? monkDie(level) : 0, meleeNotes, weaponNotes };
}

const UNARMORED = { barb: 'barb', monk: 'monk', draconic: 'draconic' };

export function buildPreset(id, level) {
  const preset = presetById(id);
  const cls = CLASSES[preset.cls];
  const sp = SPECIES[preset.sp];
  const pb = prof(level);
  const ab = abilities(preset, level);
  const con = mod(ab.con);
  const hpPer = (sp.hpPerLevel || 0) + (cls.hpPerLevel || 0);
  const maxHp = cls.hd + con + (level - 1) * (cls.hd / 2 + 1 + con) + hpPer * level;
  const items = presetItems(preset, level);
  const rules = weaponRules(preset, level);
  const unarmored = UNARMORED[preset.a] || null;
  const { ac, label: acLabel } = computeAC({ abilities: ab, items, unarmored, weaponRules: rules });

  const skills = {};
  for (const s of [...preset.s, ...(sp.skills || [])]) skills[s] = 1;
  const expN = cls.expertise ? cls.expertise(level) : 0;
  (preset.e || []).slice(0, expN).forEach((s) => { skills[s] = 2; });

  const saves = {};
  cls.saves.forEach((s) => { saves[s] = true; });
  if (preset.cls === 'rogue' && level >= 15) saves.wis = true;
  if (preset.cls === 'monk' && level >= 14) ['str', 'dex', 'con', 'int', 'wis', 'cha'].forEach((s) => { saves[s] = true; });

  let speed = sp.speed;
  if (preset.cls === 'barbarian' && level >= 5) speed += 10;
  if (preset.cls === 'monk' && level >= 2) speed += level >= 18 ? 30 : level >= 14 ? 25 : level >= 10 ? 20 : level >= 6 ? 15 : 10;

  const plan = spellPlan(preset, level);
  const attacks = [
    ...weaponAttacks(preset, level, ab, pb),
    ...spellActions(preset, level, plan.spells, ab, pb),
    ...featureActions(preset, level, ab, pb),
  ];

  const featureList = [
    ...sp.traits.map(([n, t]) => ({ name: n, text: t, src: sp.name })),
    ...cls.features.filter(([l]) => l <= level).map(([, n, t]) => ({ name: n, text: t, src: cls.name })),
  ];
  if (preset.st && ['fighter', 'paladin', 'ranger'].includes(preset.cls) && (preset.cls === 'fighter' || level >= 2)) {
    featureList.push({ name: 'Fighting Style', text: STYLE_TEXT[preset.st], src: cls.name });
  }
  if (preset.boon && level >= 3) featureList.push({ name: 'Pact Boon', text: preset.boon, src: cls.name });
  if (preset.cls === 'monk' && level >= 2) featureList.push({ name: 'Ki points', text: `${level} ki points, refilled on a short rest.`, src: cls.name });
  if (preset.cls === 'sorcerer' && level >= 2) featureList.push({ name: 'Sorcery points', text: `${level} sorcery points, refilled on a long rest.`, src: cls.name });
  if (preset.cls === 'paladin') featureList.push({ name: 'Lay on Hands pool', text: `${5 * level} HP of healing per long rest.`, src: cls.name });

  const gold = { 1: 10, 3: 60, 5: 200, 10: 1000, 20: 8000 }[level];

  return {
    id: uid(),
    locked: true,
    preset: id,
    concept: preset.name,
    blurb: preset.blurb,
    name: preset.name,
    cls: `${cls.name} (${cls.sub})`,
    level,
    race: sp.name,
    background: preset.bg,
    alignment: preset.align,
    xp: 0,
    abilities: ab,
    saves,
    skills,
    ac,
    acLabel,
    speed,
    initBonus: 0,
    hp: { max: maxHp, cur: maxHp, temp: 0 },
    hitDie: cls.hd,
    hitDiceUsed: 0,
    death: { s: 0, f: 0 },
    attacks,
    spellAbility: cls.spellAb || 'int',
    slots: plan.slots,
    spells: plan.spells,
    coins: { cp: 0, sp: 0, ep: 0, gp: gold, pp: 0 },
    inventory: '',
    items,
    weaponRules: rules,
    unarmored,
    autoAC: true,
    featureList,
    features: featureList.map((f) => `${f.name}: ${f.text}`).join('\n'),
    notes: '',
    traits: [],
  };
}

/** Quick summary for the preset picker. */
export function presetSummary(id, level) {
  const c = buildPreset(id, level);
  const w = c.items.find((i) => i.type === 'weapon');
  const main = w ? weaponAttack(c, w) : c.attacks[0];
  return { hp: c.hp.max, ac: c.ac, main: main ? `${main.name} ${main.bonus !== null ? sgn(main.bonus) : ''} · ${main.damage}` : '', spells: c.spells.length };
}
