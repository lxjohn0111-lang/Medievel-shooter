# CrazyGames upload: Bannerfall

Everything needed for the CrazyGames developer portal submission.

| File | What it is |
| --- | --- |
| `bannerfall.zip` | The game. The zip holds a single `index.html` with the code, styles and fonts all inside it. The only thing it loads from outside is the CrazyGames SDK script, which CrazyGames requires. |
| `preview-landscape-1920x1080.mp4` | Landscape preview video: 1920×1080 (1080p, 16:9), 19 seconds, 30 fps, H.264, no sound, under 50 MB. |
| `preview-portrait-1080x1620.mp4` | Portrait preview video: 1080×1620 (1080p, 2:3), 19 seconds, 30 fps, H.264, no sound, under 50 MB. |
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
  players are cloud-synced across devices. Guests are saved by the SDK too.
  - **When:** every 20 seconds of play, after every battle, on purchases and
    boons, and when the tab is hidden.
  - **Init order:** the SDK is initialised during the loading screen, before
    the save is read.
  - **Older saves:** a save kept in plain `localStorage` is copied into the
    data module once, as CrazyGames recommends.
  - **New campaign:** it resets in place instead of reloading the page, so
    the SDK's delayed write is never cut off.
  - **Module switched off:** if the data module is off (Progress Save not
    selected), the game catches the `dataModuleDisabled` error and saves in
    `localStorage` instead.
- **Mute.** The platform mute setting is followed live.

## How the upload was tested

The zip was unpacked into an empty folder, served from a local web server
and played in Chromium with the real CrazyGames SDK (environment `local`).

- **Requests:** the page loads only `index.html` and the SDK script.
- **Saving:** gold, rank and settings survived a reload. They were stored
  by the SDK data module, and the game wrote no `localStorage` keys of its
  own. A new campaign also stayed reset after a reload.
- **Embedding:** it runs inside a cross-origin iframe, the way the portal
  embeds games.
- **Phones:** on a phone the SDK reports `mobile`, and the touch controls
  appear.

After uploading, check it once more in the portal's Preview tool.

## Rebuilding

From the repository root:

```bash
npm install
npm run build:cg   # rebuilds crazygames-upload/bannerfall.zip
```
