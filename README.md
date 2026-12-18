# Tablekeeper: 5e Table Companion

An unofficial mobile web app for 5th edition tabletop games, for both players and DMs. You can install it on your phone's home screen and it works offline.

## Features

- **Games:** the app opens on your saved games. Each game is played as the **DM** or as a **Player** and can be continued later.
  - Player tabs: Scene · Character · Rules
  - DM tabs: Scene · Story · Combat · Party · Rules
- **Scene:** a full-screen painted backdrop the DM picks from 24 places (tavern, harbor, forest path, crystal cave, misty graveyard…), each in a **☀ Day** and **🌙 Night** version. The DM's Day/Night button and scene picker update every player's screen. A dice button opens the dice panel and its rolling animation. Pictures are in `scenes/` (see `scenes/README.md`).
- **Dice:** every roll gets a 2-second animation in a dice tray. d4–d100, how-many and modifier steppers, typed rolls (`2d6+3`, `4d6kh3`, `d%`), advantage and disadvantage for the next d20, natural 20 and natural 1 highlights, and a separate roll history for each game.
- **Characters**, in two modes:
  - *Beginner:* pick one of 30 ready-made heroes (Mercenary, Thief, Healer…) at level 1, 3, 5, 10 or 20. Everything is locked except HP, slots, coins and notes. The sheet is simpler: Hero, Actions and Bag.
  - *Advanced:* the full editable sheet.
- **Traits:** every hero rolls 2 flaws and 1 virtue (from 41). Tap **Trigger** when the situation happens and its modifier is added to matching rolls (e.g. Fear of Blood: −1 to all d20 rolls).
- **Table connection:** the DM opens a table on the Party tab and players join with its code. Players' phones follow the DM's scene and show a "Your turn" popup, and the DM sees every player's HP, traits, slots and rolls. Tabs in the same browser connect directly; other phones connect through PeerJS.
- **✦ Unknown power (DM):** a switch on the Party tab. While it's on, each player roll pops up for the DM during the animation. Tap **Intervene** and type a number on the number pad (or tap Min, Max, Nat 1 or Nat 20). The player sees "An unknown power is intervening…", then the dice roll themselves again and land on that number.
- **Equipment:** real items with Equip and Use. Equipped armor, shields and rings set AC automatically; equipped weapons appear as attack buttons with to-hit and damage worked out; potions roll their healing. Beginner heroes can't add or remove items themselves; only the DM can.
- **Giving loot (DM):** on the Party tab, tap a player to **Give** or **Take** items and coins. Taken items go to the **DM stash**, and from there **Send to…** another player. **Item Workshop** makes your own items (export and import as a pack file). The built-in catalog is `data/items.json` (see `data/README.md` to add items). Items in the Bag and Equipped lists show a pixel icon picked from the item's name and kind (rules in `iconOf` in `js/items.js`, pictures in `icons/items/`), coloured by rarity: white common, green uncommon, blue rare, purple very rare, gold legendary.
- **Story tab (DM):** three short original adventures for a first-time DM: *The Lantern-Keeper's Lost Light* (level 1), *The Great Cheese Heist* (level 1–2, comedy) and *Bell of the Drowned Chapel* (level 3, light spooky). Each scene has read-aloud text, DM notes, checks with their DC, "if the players…" tips, an encounter (stat blocks with tappable dice, **Add to Combat tab**) and loot (**Put in my stash**). Players only see the read-aloud text when the DM taps **Send to players**; it shows as a parchment card on their Scene tab. The Story tab remembers the current scene and how far you scrolled, so you can hop to Combat or Party and come back to the same spot. **Go to Combat →** and **Go to Party →** appear after adding the encounter or the loot, and while an adventure runs the Combat tab shows the current scene with **How they fight** and **Back to story**. The adventures live in `data/adventures.json`.
- **Adventure Workshop (DM):** in the Story tab, **＋ New adventure** (or **✎ Copy to edit** on a starter one) opens an editor that saves as you type. Fill in the title and pitch, then each scene: backdrop, read-aloud text (paste it in; a blank line starts a new paragraph), DM notes, checks, "if the players…" tips, encounter monsters, loot and coins, and which scene comes next. **▶ Run it** plays it like a starter adventure. **⇩ Export** saves a `.tkadventure.json` file that includes your monsters and homebrew loot, so a friend can **⇧ Import file** it on their phone.
- **Monster book (DM):** saved monsters for your adventures. Make one by hand (AC, HP, initiative, attacks with to-hit and damage, traits, how it fights) or search the SRD and copy a monster in; it is then saved on the device and works offline. Open it from **🐉 Monster book** on the Story tab, or while adding a monster to a scene.
- **Combat (DM):** initiative tracker with automatic rolls, groups ("Goblin ×3"), turn and round counter, HP bars, and conditions with their rules text.
- **Rules:** conditions and a quick reference built into the app (they work offline), plus searchable SRD spells and monsters from [dnd5eapi.co](https://www.dnd5eapi.co). In DM games, monsters can be added straight to combat.

All data is kept on the device in `localStorage`. There's no account and no server.

## Run it on this PC

```powershell
python -m http.server 8080
```

Then open http://localhost:8080. Offline mode and installing need `localhost` or HTTPS.

## Put it on your phone

Your phone needs to open the app over **HTTPS** before it can install it and work offline. The easiest free options:

1. **Netlify Drop:** drag this folder onto https://app.netlify.com/drop and you get an HTTPS link.
2. **GitHub Pages:** push the folder to a repository and turn on Pages.

Then open the link on your phone:
- **iPhone (Safari):** Share → *Add to Home Screen*.
- **Android (Chrome):** menu ⋮ → *Install app* (or *Add to Home screen*).

To try it without installing, run the server above and open `http://<your-PC's-IP>:8080` on a phone connected to the same Wi-Fi. Everything works that way except offline mode.

## Project layout

| Path | What it is |
|---|---|
| `index.html` | Page shell and bottom tab bar |
| `styles.css` | All styling (dark theme) |
| `js/main.js` | Games home, tabs for each role, service worker registration |
| `js/games.js` | Games home screen (create, open, rename, delete) |
| `js/scene.js` | Scene tab and dice overlay |
| `js/presets.js` | The 30 beginner heroes and the builder that creates them at any level |
| `js/traits.js` | Flaws and virtues and their dice effects |
| `js/net.js` | Connection between devices (BroadcastChannel and PeerJS) |
| `js/session.js` | Live table: scene, turns, traits, unknown power |
| `js/party.js` | DM's Party tab |
| `js/intervene.js` | DM's intervene popup and number pad |
| `js/items.js` | Item rules: AC, weapon attacks, roll bonuses, homebrew |
| `js/itempicker.js` | Item picker, custom item form, Item Workshop |
| `data/items.json` | Built-in item catalog (168 SRD items) |
| `js/adventure.js` | Story tab: list and running adventures (DM) |
| `js/advworkshop.js` | Adventure Workshop editor, export and import |
| `js/bestiary.js` | Monster book: saved monsters, monster form, SRD copy |
| `data/adventures.json` | The three starter adventures and their monster stats |
| `js/store.js` | Saved state (localStorage) |
| `js/ui.js` | Bottom sheet dialogs, toasts and helpers |
| `js/dice.js` | Dice engine, roll animation, dice panel |
| `js/character.js` | Character creation (Beginner/Advanced) and sheets |
| `js/combat.js` | Initiative tracker tab |
| `js/rules.js` | Rules tab and SRD API lookups |
| `js/srd.js` | Offline conditions and quick-reference text |
| `sw.js` | Offline caching |
| `tools/make_icons.py` | Regenerates the icons in `icons/` |

While you're online the app always loads the latest files, so edits show up on a normal reload. The offline copy is only used when there's no connection.

## License notes


The rules text is summarised from the System Reference Document 5.1 by Wizards of the Coast, licensed under CC-BY-4.0. Scene backdrops are "Fantasy Visual Novel Backgrounds" by willYEE (https://willyee.itch.io/fantasy-visual-novel-backgrounds), CC0, resized for phones. Item icons are from "1-bit Pixel Icons" by Nikoichu (https://nikoichu.itch.io/pixel-icons), CC0. The starter adventures are original to Tablekeeper; their monster stats come from the SRD 5.1. Tablekeeper isn't affiliated with or endorsed by Wizards of the Coast.
