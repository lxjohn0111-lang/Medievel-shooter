# Bannerfall: The War for the Marches

A first-person medieval war game. You are a knight in the front rank of the
Sunbanner host, and the Red Host of Vargoth is marching on the Marches of
Aurel. Fight with sword and shield or crossbow, take and hold the banners,
storm castle walls, and earn rank and arms from one battle to the next.

Bannerfall uses the same pixel-art rendering engine, terrain, buildings,
vegetation, sky, character models, viewmodel and sword animations as
*Knight of Merrowdale*. The war layer is new: armies, battles, objectives,
cavalry, sieges, horn calls, the crossbow, ranks and the War Camp.

There is no title screen. The game starts as soon as the world has loaded,
and menus appear only when you pause or when a battle ends.

**Training drill.** A first-time player starts with a short drill.
- **Where:** on a straw dummy just behind the Sun lines, while the army waits
  in formation for the Battle of Ashford Field.
- **What it teaches:** nine bite-sized steps: look, walk, a 3-hit combo, a
  heavy blow, block and parry, dodge roll, switching to the crossbow,
  aimed shots, and sounding a horn call.
- **How:** each step shows the key (or the glowing on-screen button on touch
  devices) and pays a few coins.
- **Ending:** the horn ends the drill and the battle's horns and countdown
  take over.
- **Skipping:** press Enter or tap "skip" at any time.
- **Replaying:** the drill appears only once, but it can be replayed from the
  pause menu.

## Running it

```bash
npm install
npm run dev        # local dev server
npm run build      # production build into dist/
npm run build:cg   # single-file build zipped to crazygames-upload/bannerfall.zip
```

## Controls

The default pixel size is Fine. Classic and Chunky can be chosen under Pause → Settings.

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Move / look | WASD or arrow keys / mouse | Left stick / drag on the right |
| Sprint, jump, dodge | Shift, Space, C or Q | », ⤒, ↯ |
| Sword: strike / heavy blow | Left click (chain 3) / hold left click | ⚔ (hold for heavy) |
| Block, parry, shield bash | Right click (on time to parry), left click while blocking | 🛡 |
| Switch weapon | 1 / 2, V or mouse wheel | ⇄ |
| Crossbow: aim / loose / span | Right click / left click / R | 🛡 / ⚔ / ⟳ |
| Healing draught | F | ♥ |
| Horn call (kill streak) | G | ♫ |
| Battle scoreboard | Hold Tab | ☰ (tap to open, tap again to close) |
| Pause | P or Esc | II |

## The war

The campaign has five battles, then the cycle repeats as a harder war.

1. **The Battle of Ashford Field.** Conquest: seize three banners in open
   farmland, while Red and Sun lancers sweep the flanks.
2. **The Siege of Greywall.** Rush: push up the road, cover the trebuchets
   while they break the gate, then storm the keep under the wall archers.
3. **The Burning of Millbrook.** Defend: hold the burning village square
   through the night against waves of raiders and a final assault.
4. **The Crossing at Ravenford.** Rush: take the bridge and duel Vargoth the
   Red, a boss with phases and summoned guards.
5. **The Hollow Keep.** Rush against the undead: sappers blow the Black Gate,
   and the Hollow King waits in the courtyard.

**The Last Stand** unlocks after three victories. Hold Windmill Hill against
endless waves, each one larger, with lancers every third wave.

Each battle has a pre-battle intro: the lines form, the captain speaks, the
war horns sound, the drums count down, and both hosts charge. Over 40
soldiers fight on the field at once. They include swordsmen, spearmen,
archers, crossbowmen, standard bearers, knights, mounted lancers, captains,
heroes and bosses.

## The loop

- **Kill streaks.** Kills charge three horn calls. 3 kills give a Rally Horn
  (heal, empower allies, stagger foes). 6 give an Arrow Volley. 10 give a
  Trebuchet Strike. Press G to sound the one that is ready.
- **Medals.** There are 17 medals: Double Kill, Massacre, Headshot,
  Longshot, Riposte, Unhorsed, Knight Slayer, Standard Taken, Kingslayer,
  Killing Spree, Rampage, Banner Captured and more. Each one gives XP and
  appears with the kill confirm and the killfeed.
- **Ranks and boons.** There are 15 ranks, from Recruit to Warlord. Every
  new rank gives a choice of 15 boons, such as Might, Riposte, Bloodthirst,
  Marksman, Deep Quiver, Warcry and Plunder.
- **The War Camp.**
  - Buy better swords, shields, armour and crossbows, and draught slots.
  - Replay any battle for three stars: win, 20 kills, fall no more than once.
  - Track your honours.
- **Death is short.** Redeploy with the next wave, or watch a rewarded ad to
  get up where you fell.

## CrazyGames SDK

`src/platform/crazygames.js` wraps the CrazyGames HTML5 SDK v3.

- `loadingStart` / `loadingStop` around world generation.
- `gameplayStart` / `gameplayStop` around play. Gameplay stops in menus,
  the pause screen, the death screen and the results screen.
- `happytime` on rank-ups, banner captures, horn calls, victories and the
  end of a Last Stand.
- Midgame ads only between battles, rate-limited. Rewarded ads are optional:
  revive where you fell, or double the spoils of a victory. The game pauses
  and mutes while an ad plays.
- Progress and settings are saved through `SDK.data`, so logged-in players
  get cloud saves. Outside CrazyGames, they are saved in `localStorage`.
- The platform mute setting is followed live, and the platform's device
  type decides whether touch controls are shown.

## Code map

| Folder | Contents |
| --- | --- |
| `src/render`, `src/world`, `src/entities`, `src/fx` | The shared engine: pixel pipeline, sky, terrain, buildings, vegetation, models, viewmodel, particles |
| `src/game/army.js` | Soldier AI: formations, orders, melee, archery, cavalry, morale |
| `src/game/battle.js` | Battle definitions, objectives, waves, events, bosses, scoring |
| `src/game/projectiles.js` | Arrows, bolts, volleys and trebuchet stones |
| `src/game/player.js` | The knight: movement, sword combat, crossbow, horn |
| `src/game/game.js` | Orchestration: the battle flow, rewards, saving and the SDK |
| `src/game/progression.js` | Ranks, boons, crossbows, streaks and medals |
| `src/game/tutorial.js` | The first-time training drill and its straw dummy |
| `src/ui` | HUD, menus (pause, results, War Camp, boons) and styles |
| `src/audio/audio.js` | Procedural music, battle din and sound effects |
