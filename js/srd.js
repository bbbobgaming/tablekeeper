// Offline rules content, summarised from the System Reference Document 5.1 (CC-BY-4.0).

export const CONDITIONS = [
  { name: 'Blinded', text: [
    "Can't see. Automatically fails any check that needs sight.",
    'Attack rolls against it have advantage; its own attack rolls have disadvantage.',
  ] },
  { name: 'Charmed', text: [
    "Can't attack the charmer or target them with harmful abilities or magic.",
    'The charmer has advantage on ability checks to interact socially with it.',
  ] },
  { name: 'Deafened', text: [
    "Can't hear. Automatically fails any check that needs hearing.",
  ] },
  { name: 'Exhaustion', text: [
    'Measured in six levels; effects stack.',
    '1: Disadvantage on ability checks. 2: Speed halved. 3: Disadvantage on attack rolls and saving throws.',
    '4: Hit point maximum halved. 5: Speed reduced to 0. 6: Death.',
    'A long rest with food and drink removes one level.',
  ] },
  { name: 'Frightened', text: [
    'Disadvantage on ability checks and attack rolls while the source of its fear is in sight.',
    "Can't willingly move closer to the source of its fear.",
  ] },
  { name: 'Grappled', text: [
    "Speed becomes 0 and it can't benefit from bonuses to speed.",
    'Ends if the grappler is incapacitated, or if an effect moves it out of the grappler’s reach.',
  ] },
  { name: 'Incapacitated', text: [
    "Can't take actions or reactions.",
  ] },
  { name: 'Invisible', text: [
    "Can't be seen without magic or a special sense; counts as heavily obscured for hiding. Noise or tracks can still give away its location.",
    'Attack rolls against it have disadvantage; its own attack rolls have advantage.',
  ] },
  { name: 'Paralyzed', text: [
    "Incapacitated and can't move or speak.",
    'Automatically fails Strength and Dexterity saving throws.',
    'Attack rolls against it have advantage. Any hit from within 5 feet is a critical hit.',
  ] },
  { name: 'Petrified', text: [
    'Turned into solid inanimate matter (usually stone). Weight ×10 and it stops aging.',
    "Incapacitated, can't move or speak, and is unaware of its surroundings.",
    'Attack rolls against it have advantage. Automatically fails Strength and Dexterity saves.',
    'Resistant to all damage; immune to poison and disease (existing ones are suspended).',
  ] },
  { name: 'Poisoned', text: [
    'Disadvantage on attack rolls and ability checks.',
  ] },
  { name: 'Prone', text: [
    'Can only crawl unless it stands up, which costs half its speed.',
    'Disadvantage on its attack rolls.',
    'Attacks against it have advantage from within 5 feet, and disadvantage from farther away.',
  ] },
  { name: 'Restrained', text: [
    'Speed becomes 0 and it can’t benefit from bonuses to speed.',
    'Attack rolls against it have advantage; its own attack rolls have disadvantage.',
    'Disadvantage on Dexterity saving throws.',
  ] },
  { name: 'Stunned', text: [
    "Incapacitated, can't move, and can speak only falteringly.",
    'Automatically fails Strength and Dexterity saving throws.',
    'Attack rolls against it have advantage.',
  ] },
  { name: 'Unconscious', text: [
    "Incapacitated, can't move or speak, and is unaware of its surroundings.",
    'Drops whatever it is holding and falls prone.',
    'Automatically fails Strength and Dexterity saving throws.',
    'Attack rolls against it have advantage. Any hit from within 5 feet is a critical hit.',
  ] },
];

/** Extra markers for the combat tracker that aren't official conditions. */
export const MARKERS = [
  { name: 'Concentrating', text: ['Maintaining a concentration spell. Taking damage requires a Constitution save (DC 10 or half the damage, whichever is higher).'] },
  { name: 'Dodging', text: ['Took the Dodge action: attacks against it have disadvantage and it has advantage on Dexterity saves until its next turn.'] },
  { name: 'Hidden', text: ['Successfully hidden. Attacks it makes have advantage; it is revealed if it attacks or makes noise.'] },
  { name: 'Raging', text: ['Barbarian rage is active.'] },
];

export const ALL_STATUS = [...CONDITIONS, ...MARKERS];

export const QUICK_REF = [
  { title: 'Actions in combat', items: [
    ['Attack', 'Make one melee or ranged attack (more with Extra Attack).'],
    ['Cast a Spell', 'Cast a spell with a casting time of 1 action.'],
    ['Dash', 'Gain extra movement equal to your speed this turn.'],
    ['Disengage', 'Your movement doesn’t provoke opportunity attacks this turn.'],
    ['Dodge', 'Until your next turn, attacks against you have disadvantage and you have advantage on Dex saves.'],
    ['Help', 'Give an ally advantage on their next ability check, or on their next attack against a creature within 5 ft of you.'],
    ['Hide', 'Make a Dexterity (Stealth) check to hide.'],
    ['Ready', 'Pick a trigger and the reaction you will take when it happens.'],
    ['Search', 'Make a Wisdom (Perception) or Intelligence (Investigation) check.'],
    ['Use an Object', 'Use an item that takes an action, or interact with a second object.'],
  ] },
  { title: 'Your turn', items: [
    ['Movement', 'Move up to your speed, split before and after your action as you like.'],
    ['Action', 'One action from the list above, or one granted by a feature.'],
    ['Bonus action', 'Only if a feature, spell or ability gives you one.'],
    ['Free interaction', 'One simple object interaction, like drawing a weapon or opening a door.'],
    ['Reaction', 'One per round, such as an opportunity attack when an enemy leaves your reach.'],
  ] },
  { title: 'Cover', items: [
    ['Half cover', '+2 to AC and Dexterity saving throws.'],
    ['Three-quarters cover', '+5 to AC and Dexterity saving throws.'],
    ['Total cover', 'Can’t be targeted directly by attacks or spells.'],
  ] },
  { title: 'Typical difficulty classes', table: [
    ['Very easy', '5'], ['Easy', '10'], ['Medium', '15'], ['Hard', '20'], ['Very hard', '25'], ['Nearly impossible', '30'],
  ] },
  { title: 'Death saving throws', items: [
    ['When', 'Start of each of your turns while at 0 HP.'],
    ['Roll', 'd20: 10 or higher is a success, 9 or lower a failure.'],
    ['Outcome', 'Three successes and you are stable; three failures and you die.'],
    ['Natural 20', 'Regain 1 HP.'],
    ['Natural 1', 'Counts as two failures.'],
    ['Taking damage', 'One failure (two if it was a critical hit).'],
  ] },
  { title: 'Resting', items: [
    ['Short rest', 'At least 1 hour. Spend hit dice: roll each and add your Con modifier to heal.'],
    ['Long rest', 'At least 8 hours. Regain all HP and up to half your total hit dice (minimum 1).'],
  ] },
  { title: 'Combat extras', items: [
    ['Critical hit', 'Natural 20 on an attack: roll all of the attack’s damage dice twice.'],
    ['Two-weapon fighting', 'After attacking with a light weapon, bonus action attack with another light weapon (no ability modifier to damage unless it’s negative).'],
    ['Opportunity attack', 'Reaction: one melee attack when a hostile creature you can see leaves your reach.'],
    ['Grapple', 'Replace an attack: Athletics check against the target’s Athletics or Acrobatics.'],
    ['Shove', 'Replace an attack: Athletics contest to knock prone or push 5 ft.'],
  ] },
];
