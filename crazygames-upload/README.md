# CrazyGames upload: Bannerfall

Everything needed for the CrazyGames developer portal submission.

| File | What it is |
| --- | --- |
| `bannerfall.zip` | The game. The zip holds a single `index.html` with the code, styles and fonts all inside it. The only thing it loads from outside is the CrazyGames SDK script, which CrazyGames requires. |
| `preview-landscape-1920x1080.mp4` | Landscape preview video: 1920×1080 (16:9), 19 seconds, no sound. |
| `preview-portrait-1080x1620.mp4` | Portrait preview video: 1080×1620 (2:3), 19 seconds, no sound. |
| `description.txt` | Text for the game description field. |
| `controls.txt` | Text for the controls field. |

## Submission settings

- **Game files:** upload `bannerfall.zip` as an HTML5 game.
- **Progress Save:** choose **"Yes, using the Data Module from the CrazyGames
  SDK"**. CrazyGames turns the data module off if this isn't selected. The
  game still runs then, but it only saves in the browser and progress doesn't
  sync to the player's account.
- **Orientation:** landscape.
- **Devices:** desktop and mobile. Touch controls appear automatically on
  phones and tablets, using CrazyGames' own device detection.
- **Covers:** the portal also asks for three cover images (1920×1080,
  800×1200 and 800×800). They are not in this folder yet.

## What the game does with the SDK

- `loadingStart` / `loadingStop` around world generation. Play starts the moment
  loading ends (a short skippable training drill for first-time players,
  then the first battle). There is no title menu.
- `gameplayStart` / `gameplayStop` around play. Gameplay stops while the
  pause menu, the death screen, the results screen, the boon choice or the
  War Camp is open.
- `happytime` on rank-ups, banner captures, horn calls, victories and the
  end of a Last Stand.
- **Ads.**
  - Midgame ads play only between battles, at least 3 minutes apart.
  - Rewarded ads are optional: revive where you fell, or double the spoils
    of a victory.
  - The game pauses and mutes while an ad plays.
- **Saving.** All progress and settings go through `SDK.data`, so logged-in
  players are cloud-synced across devices. Saves happen every 20 seconds of
  play, after every battle, on purchases and boons, and when the tab is
  hidden.
- **Mute.** The platform mute setting is followed live.

## Rebuilding

From the repository root:

```bash
npm install
npm run build:cg   # rebuilds crazygames-upload/bannerfall.zip
```
