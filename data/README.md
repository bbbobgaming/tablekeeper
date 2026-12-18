# Item catalog

`items.json` holds every built-in item in the app. To add your own, put a new entry in the list (watch the commas between entries) and reload the app. Each entry needs a unique `id`, a `name` and a `type`.

You can also make items inside the app: in a DM game, go to **Party → ✎ Item Workshop**. Those items are saved on that device and can be exported or imported as a pack file.

## Types and their fields

| type | fields it uses |
|---|---|
| `weapon` | `category` (simple/martial), `die` (e.g. `1d8`), `dmgType`, `props`, `note`, `bonus`, `extraDice`, `extraType` |
| `armor` | `armor` (light/medium/heavy), `baseAC`, `bonus` |
| `shield` | `ac` (normally 2), `bonus` |
| `potion` | `use`, `consumable` |
| `magic` | `ac`, `noArmor`, `effects`, `use`, `charges` |
| `gear` | just `name` and `text` |

Fields any item can have:

- `rarity`: common, uncommon, rare, very rare, legendary
- `text`: what it does in words. Anything the app can't apply automatically goes here.
- `bonus`: a magic +1/+2/+3. For weapons it adds to hit and damage; for armor and shields it adds to AC.
- `ac`: extra AC while the item is equipped (rings, cloaks). Add `"noArmor": true` if it only works without armor or a shield.
- `effects`: roll bonuses while the item is equipped, e.g. `[{ "scope": ["save"], "mod": 1 }]`. Scopes: `d20`, `attack`, `damage`, `save`, `check`, `init`, `save:dex`, `check:str`, `skill:stealth`.
- `use`: what the **Use** button does. Either `{ "heal": "2d4+2" }` or `{ "roll": "3d6", "label": "fire damage" }`.
- `consumable`: `true` if one is used up each time (potions, scrolls).
- `charges`: number of uses, restored on a long rest.
- `props` for weapons: `finesse`, `ranged`, `two` (two-handed), `light`, `heavy`, `reach`, `thrown`, `versatile`, `loading`.

## Examples

```json
{ "id": "emberfang", "name": "Emberfang", "type": "weapon", "category": "martial",
  "die": "1d8", "dmgType": "slashing", "props": ["versatile"], "bonus": 1,
  "extraDice": "1d6", "extraType": "fire", "rarity": "rare",
  "text": "Glows like hot coals. Sheds dim light for 10 ft." }
```

```json
{ "id": "lucky-coin", "name": "Lucky Coin", "type": "magic", "rarity": "uncommon",
  "effects": [{ "scope": ["save"], "mod": 1 }], "text": "+1 to saving throws while carried." }
```
