# dcl/place — current state

Harvest of what the repository actually runs, for v2 planning. This is not a proposal, a pitch, or a one-pager.

Template section numbers are kept so this file can sit next to a later GDD. Pitch word caps, the glossary, and the 4-week plan are not filled. A repo shows what was built. It does not show why it is fun, who it is for, or which return hook was chosen.

**How to read a line**

| Label | Meaning |
|---|---|
| **Code** | Read from `src/`, scene files, `assets/`, or `scripts/` on the commit named below. |
| **Doc** | Claim in README, `docs/`, or `design/`. Used only when the code does not say it. If they disagree, the code is the one in the body, and the claim is in the mismatch list. |
| **Task** | Stated in the request for this document. Not a deploy log in the repo. |
| `TBD: not confirmed from repo` | The template asks, and neither the code nor the docs settle it. |
| `[agent-decided]` | An inference. Not a measured fact. |

**Commits read**

| Tree | Commit | What it is |
|---|---|---|
| `main` | `3963714` | Default branch. Gameplay, server, HUD, both scene variants. |
| `cursor/walk-on-preview-9ecf` | `720e84f` | Open PR [#1](https://github.com/iillee/dcl-place/pull/1). Not merged. **Task:** this commit is what is deployed live on Genesis Plaza South. |

`scene.json` on `main` matches `scene.world.json` (it has `worldConfiguration.name`). Genesis geometry lives in `scene.genesis.json`. `scripts/swap-scene.mjs` copies one of those over `scene.json` at deploy time. Source under `src/` does not branch on which realm it is.

---

| | |
|---|---|
| Public experience title | `dclplace` (`scene.json` / `scene.world.json` `display.title`). Genesis variant title: `dclplace (genesis)` (`scene.genesis.json`). Description string on all three files: "a public and persistent place for painting pixels". IP and Content Policy: `TBD: not confirmed from repo`. Name screening: not searched. |
| Deployment target | **Code:** World name `dclplace.dcl.eth` (`scene.world.json` `worldConfiguration.name`). Genesis base parcel `-9,-91`, parcels `x = -9..10`, `y = -91..-72` (20×20 = 400 parcels) in `scene.genesis.json`. **Doc:** World play link `https://decentraland.org/play/?realm=dclplace.dcl.eth` (README). **Task:** Genesis Plaza South is live on the PR branch above. Which commit is published on the World is not in the repo. No Genesis play URL is in the repo. |
| Studio / team name | `TBD: not confirmed from repo`. `scene.json` `contact.name` is `dcl-place`. `owner`, `creator`, and `contact.email` are empty strings. |
| Date | 8 Dec 2026 (harvest date). |
| Contact (Discord + email) | `TBD: not confirmed from repo`. |

---

## 0. TL;DR

| | |
|---|---|
| **Player promise** | `TBD: not confirmed from repo` |
| **Primary player** | `TBD: not confirmed from repo` |
| **Current status** | Playable shared canvas with server-checked painting, Storage persistence, a leaderboard, and Discord snapshot posts. **Code** on `main`. **Task:** Genesis Plaza South is running PR #1's load sequence, which is not in `main`. World link from README: `https://decentraland.org/play/?realm=dclplace.dcl.eth`. |
| **Requested round** | Not an application. This file records the build. |
| **Live at end of the round** | A player can walk onto a flat board, stand on one cell, pick one of 8 colors or an eraser, and place that one cell. The server allows another accepted change 500 ms later. The cell is stored and other clients recolor it. |

---

## 1. Player Promise

**One-line promise**

> `TBD: not confirmed from repo`

The scene files ship this description string, which is metadata, not a promise decision: "a public and persistent place for painting pixels" (`scene.json` `display.description`).

**One familiar comparison.**

`TBD: not confirmed from repo`

**Doc (not used as the promise):** README and `docs/DESIGN.md` call it a Decentraland version of Reddit's r/place. `design/gdd.md` is a v2 pitch and is not a source for this file.

**Why this game**

`TBD: not confirmed from repo`

---

## 2. First Minutes & How to Play

Two load sequences exist. Genesis live is the PR. `main` still has the older splash and always teleports to the center. World deploy of the PR is not confirmed.

### Genesis Plaza South (live) — PR `720e84f`, not merged

The floor GLB and a white mask GLB are in the scene's initial state (`assets/scene/main.composite` on that branch: `assets/models/tile_floor.glb` and `assets/models/canvas_mask.glb`). They start loading before `main()` runs (`src/client/canvasPreview.ts`).

The mask is an unlit white sheet with no texture. `scripts/bake-canvas-preview.mjs` `buildMaskGlb()` builds it with half-extent 154, node translation `[-160, 0, 160]`, and the same rotation as the floor sheet. The script checks that, after that transform, the sheet matches the floor's white quad and stays inside the 320 m estate. `src/client/canvasPreview.ts` states the measured result: 308×308 m, inset 6 m from the estate edge, mask at Y 0.60, floor sheet at Y 0.50. At runtime the client also forces an unlit emissive white material onto the mask, so the world's light does not tint it.

Paint-cell entities are not created until the player position is inside the estate: `x` and `z` in `0..320`, and not the all-zero default transform (`playerIsInsideScene()` in `src/client/paint.ts` on the PR). Spawn rate stays 300 entities per frame. The HUD stays hidden while the mask phase is not `done` (`isSplashActive()` returns `isCanvasCovering()`). The loading-splash layer draws nothing.

The mask fades out over 0.9 s (smoothstep) only after every GLB has finished or been given up, and the cell queues are empty. A failed GLB is retried 3 times, 1.5 s apart, and given up after 15 s, so the sheet cannot stay forever (`src/client/canvasPreview.ts`).

Walking in from the side does not move you to the center. `enteredOnFoot()` is true when horizontal distance from `(160, 160)` is greater than 48 m (`src/client/player.ts` on the PR). In that case the 2 s center teleport does not run, and the 3 s welcome does not open the overhead camera or the help panel (`src/client/index.ts` on the PR). An all-zero transform is treated as "not reported yet", so it does not count as a walk-on.

A center-pad arrival still gets the `main` welcome: after 2 s, `movePlayerTo` `(160, 2, 160)` looking at `(160, 2, 168)`, if they are not already classed as on foot. After 3 s, the overhead camera turns on and the help panel opens.

The scene does not set how far away the explorer shows the floor. Distant viewing is the platform's LOD of the static GLBs. That limit is stated in the PR description and in `canvasPreview.ts` comments. It is not a scene setting in `scene.genesis.json`.

### `main` (`3963714`) — not the live Genesis load

`spawnPaintCanvas()` in `src/client/paint.ts` creates the floor GLB in code if it is not already in the scene, and queues every paintable cell immediately. `main`'s `assets/scene/main.composite` does not reference `tile_floor.glb`. The only named composite entity is `Pirate Lever` (`assets/scene/entity-names.ts`). A system deletes any entity that has `asset-packs::States` (`src/client/index.ts`).

A full-screen splash shows `assets/images/dclplace.png` (1536×1024) on a black backdrop, with the words "Loading canvas" and a percentage (`src/client/ui/layers/layer.loadingSplash.tsx`). The splash stays up while cells are still spawning, while CRDT applies are draining, until at least 2500 ms after module load, and until a rebuild has been seen once. The percentage eases toward 95% over 6000 ms and jumps to 100% when hydration is done and the minimum time has passed. It is not a count of loaded cells. HUD layers return empty while `isSplashActive()` is true.

Every player is moved to `(160, 2, 160)` after 2 s (`src/client/player.ts`). After 3 s the overhead camera turns on and the help panel opens (`src/client/index.ts`). There is no walk-on exception on `main`.

`scene.json` spawn range, shared by both variants, is a 4 m box: x `158..162`, y `1`, z `158..162`, camera target `(80, 1, 80)`. The code teleport replaces that position and look target for anyone who is not a Genesis walk-on.

### After the cover or splash lifts (both trees)

You are on a flat floor. A colored box with a black wireframe sits on the cell under your position when you are within 0.4 m above the code's walkable height (`src/client/placeInput.ts`). The box is local. It is not a networked entity, so other players do not see your preview. It grows from height 0 to 0.1 m over 180 ms. It hides if the position is off the paintable grid or higher than that tolerance.

The bottom of the screen is 8 color swatches plus an eraser, and a paint button (`src/client/ui/layers/layer.colorPicker.tsx`). Default color is palette index 1 (blue). Tapping a swatch selects it. Tapping the paint button, or pressing F on desktop, sends one cell: the cell the highlight is showing.

If the server accepts it, that cell's color changes for everyone via CRDT, your cooldown starts, and your leaderboard count goes up by 1. The paint button's fill is the selected color and grows across 500 ms (`PAINT_COOLDOWN_MS`). On mobile the word "click" shows on the button when the fill is full. On desktop the button shows "F".

The button's own tap handler only calls `placeAtFeet()` when `canPlaceNow()` is already true. A tap during cooldown on the button does not reach the denied-flash path. Pressing F during cooldown does: a click sound plays and the button border flashes red for 280 ms.

Help text, shipped in `src/client/ui/layers/layer.helpPanel.tsx`:

| Time | Player experience |
|---|---|
| **0–5 seconds after control** | **Genesis live:** the explorer's own loading screen, then the white sheet over the floor. HUD is hidden. A walk-on stays at the edge they entered. A center spawn is still in the first 2 seconds before the teleport. **`main`:** the poster splash covers the view. |
| **5–10 seconds** | **Genesis live, center spawn:** by ~3 s the overhead camera and the help panel are open, if the mask has finished. If the mask is still up, the HUD stays hidden until it fades. **Genesis walk-on:** you are still on the edge, in the normal camera, with no auto help. **`main`:** splash, then the same overhead welcome. |
| **10–60 seconds** | You can select a swatch and place the cell under you, once the HUD is visible and you are on a paintable cell. One accepted place starts a 500 ms wait. |
| **1–3 minutes** | The same place action repeats. Other connected clients recolor cells when the server publishes a dirty tile. Nothing in the code starts a second goal, a score target, or a round. |
| **3–10 minutes** | Same loop. The overhead camera can show more of the board. No new system unlocks. |
| **Natural stopping point** | Nothing in the code ends a visit. Cells that were accepted are in server memory and are written to Storage on the next 30 s dirty flush. The leaderboard count for that address is updated in memory and flushed on the same 30 s cadence. `TBD: not confirmed from repo` for a reason to return tomorrow. |

**Player-facing How to Play** — the three lines in the help panel, not a rewritten pitch:

- select a color from the pallete
- place pixels to make art
- click the eye icon to toggle view

The word "pallete" is spelled that way in the UI. The third line is the text "click the" plus `assets/images/eye.png` plus "to toggle view".

---

## 3. Core Loop

The loop the code implements is one cell at a time. `PAINT_BRUSH_SIZE_METERS` is 6 and `PAINT_BRUSH_SIZE_CELLS` is 3 (`src/shared/settings.ts`). Nothing in `src/` reads those brush constants. `PAINT_TICK_MAX_CELLS` is 1 and is only `void`ed in `src/server/server.ts`. The message `placePixel` carries one `cellId`.

| # | Step (verb) | What the player does (Player input → what they see or hear → what changes) | Why do it again? |
|---|---|---|---|
| 1 | **Move** | Walk with the platform movement (desktop keys, mobile joystick). The local highlight snaps to the cell under the player position. | `TBD: not confirmed from repo` |
| 2 | **Choose** | Tap a swatch, or press E on desktop. E steps the index backward, wrapping from 0 (eraser) to 8 (`src/client/placeInput.ts`). The selected swatch gets a ring. The paint button fill uses that color. | `TBD: not confirmed from repo` |
| 3 | **Place** | Tap the paint button, or press F. Client sends `placePixel`. On accept, the cell box changes color, `pop.mp3` can play (see audio), cooldown starts. | `TBD: not confirmed from repo` |
| 4 | **Wait** | 500 ms before the next accept, measured on the server clock. The button fill shows the wait. Same color on the same cell is rejected and does not start the wait. | `TBD: not confirmed from repo` |

| | |
|---|---|
| **One complete loop takes** | **Code:** 500 ms between accepted cell changes for one address (`PAINT_COOLDOWN_MS` in `src/shared/settings.ts`). Walking to another cell is extra and is not timed. Completion marker: server `cooldownAck` with `accepted: true`, then the `PaintTile` byte is visible to clients on the next flush. Same-color repeat does not complete a place. |
| **Decision, challenge, or expression** | **Code:** which paintable cell you stand on, which of 8 colors or the eraser, and whether to replace the color already there. No puzzle, score target, round, or fail state exists in `src/`. |
| **Shortest satisfying visit / typical session** | `TBD: not confirmed from repo` |
| **Why repetition 10 remains appealing** | `TBD: not confirmed from repo` |

**Pillars**

1. `TBD: not confirmed from repo`
2. `TBD: not confirmed from repo`
3. `TBD: not confirmed from repo`

---

## 4. Why Players Come Back

No daily goal, streak, appointment timer, season, collection, currency, or rival exists in `src/`.

What does persist, as code, is the board and a paint counter. That is not a chosen return hook.

### 4.1 The next-day (D1) sentence

> `TBD: not confirmed from repo`

### 4.2 The progression chain

There is no progression. A later visit has the same actions as the first. The board's colors and the leaderboard numbers may be different because people painted. No new capability, role, or rule turns on.

> **Repeatable action → persistent reward → new capability, status, or social role → new decision or challenge**

The chain stops at the stored cell and the stored count. The code has no next capability.

| Moment | What persists or has been built? | What becomes possible next? | How can another player tell? |
|---|---|---|---|
| **End of first session** | **Code:** each accepted cell change is in the server map. If the 30 s flush ran, it is in Storage key `dcl-place:canvas:v1`. The address's `cellsPainted` went up by 1 per accepted change, including erases and overwrites, in Storage key `leaderboard-v1`. Cooldown timestamps are memory only and are gone after a restart. | The same place action. Nothing new unlocks. | They see the cell colors. If they open the leaderboard they see a name and a count. They cannot see who painted a given cell. |
| **End of first week** | **Code:** the same two Storage keys, if the server has been flushing. No weekly reset. | The same place action. | Same as the first session. |
| **Week 3+ — what takes more than two weeks?** | Nothing in the code changes after two weeks. | Nothing. | Same. |

No currency and no tradable reward. Cells are not owned. Any later accepted `placePixel` overwrites the byte.

### 4.3 Two return hooks

Not selected. Picking two would be a design decision.

| Selected hook | Exact trigger or timing | What the player anticipates | Reminder channel + no-reminder fallback |
|---|---|---|---|
| **1.** | `TBD: not confirmed from repo` | `TBD: not confirmed from repo` | `TBD: not confirmed from repo` |
| **2.** | `TBD: not confirmed from repo` | `TBD: not confirmed from repo` | `TBD: not confirmed from repo` |

Mechanisms that exist and could be mistaken for hooks, stated as code only:

- Cell bytes survive server sleep if Storage saved them (`src/server/canvasStorage.ts`). The server loads that blob before it accepts clients (`src/server/server.ts`).
- A Discord webhook can receive a PNG when the canvas changed, at most every 5 minutes (`src/server/snapshotDiscord.ts`). That channel is outside the scene.
- The leaderboard count for an address keeps growing. It never resets in code.

---

## 5. Social by Design

| | |
|---|---|
| **The repeatable social loop** | **Code:** Player A sends `placePixel` → the server writes one byte into a `PaintTile` and flushes it on the next tick → Player B's client diffs that tile and recolors the cell (`src/client/paint.ts` `syncCellsFromCrdt`). B can send their own `placePixel` for that cell or another. The shared result is the cell's palette index. There is no team, no shared score, and no "regroup" action. Whether that is a reason to come back is `TBD: not confirmed from repo`. |
| **The disappearance test** | **Code:** with nobody else online, place, cooldown, Storage, and the old leaderboard rows still work. An empty board still accepts paint. What stops is seeing another person's cell change during this visit, and new join lines. Old colors and old leaderboard JSON remain. |
| **From strangers to a group** | **Code:** no party, role, or join button. The platform avatar stands on the board. Voice chat is toggled on in `scene.json` (`featureToggles.voiceChat` and `nearbyVoiceChat`) and is not implemented in `src/`. The leaderboard is the only in-scene list of other people. |
| **Recognition & continuity** | **Code:** on sync, the client sends `updateName` with `AvatarBase.name`, or `Guest` plus the last 4 characters of the address (`src/client/clientHandler.ts`). The server stores that name, cut at 32 characters, keyed by lowercased address (`src/server/leaderboard.ts`). The count stays on that key across sessions. If `PlayerIdentityData.address` is missing, the client sends `guest-` plus a random hex each boot, so that row does not match next time. No per-cell author is stored. |
| **Quiet hours & player counts** | **Code:** no minimum players, no maximum, no matchmaking. Solo painting works on an empty or a full board. Tested player count: `TBD: not confirmed from repo`. How a solo arrival meets someone: only if that someone is already in the same realm. The scene does not summon them. |
| **Drop-in / drop-out** | A late client receives `PaintTile` / `PaletteEntry` / `PaintCoverage` over CRDT and can place as soon as the HUD is up and they stand on a cell. Someone leaving does not pause the server. There is no kick, ban, or undo in the player UI. `clearAll()` exists and is only called from the storm tool (`src/server/debugStorm.ts`). |
| **Visible play (the bystander test)** | Someone nearby sees an avatar on the floor and, after the server flush, a cell change color. They do not see the other player's highlight cube. The overhead camera shows the board from above. |
| **Shareable play (the memorable moment)** | `TBD: not confirmed from repo` for what a player would clip. **Code:** the server can post a 640×640 PNG to Discord. There is no in-scene screenshot button. `requestSnapshotPost` has a server handler and no sender in `src/client/`. |
| **Bring-a-friend** | `TBD: not confirmed from repo` |

Leaderboard details (**Code**, `src/server/leaderboard.ts`, `src/client/ui/layers/layer.leaderboard.tsx`):

- Server publishes the top 20 as JSON on CRDT network id 3001, at most once a second, and only if dirty.
- The panel title is "TOP 10 PAINTERS" and it renders at most 10 rows.
- Opening the panel sends `requestLeaderboard`, which publishes immediately.
- Footer text is `{painted} / {total} pixels painted`. `painted` is `PaintCoverage.total` (count of non-zero cells). `total` is the paintable-cell count, 23,716.
- Help and leaderboard hide each other when one opens.
- Empty state copy: "No pixels painted yet."

`PaintCoverage.red` and `.blue` are always written as 0 (`src/server/paintState.ts`). No teams.

Discord join text, if `DISCORD_PLAYER_JOIN_WEBHOOK` is set (`src/server/discord.ts`): `**{name}** joined PixelWars (`{short address}`)`. The word in that string is PixelWars. The wait before send is 5 s for a name, or 15 s max.

---

## 6. Mobile-First

**Every core-loop verb on touch.**

| Core-loop verb | How it works with touch controls |
|---|---|
| Move | Native joystick stays visible (`hideJoystick: false` in `src/client/touchControls.ts`). The scene does not draw its own stick. |
| Choose | Tap a 56×56 swatch in the bottom row. 9 targets: eraser plus 8 colors. Gap 6 px. Bottom margin 48 px on mobile so the row clears the native buttons. |
| Place | Tap the paint button, 192×76 on mobile (96×76 on desktop). The word "click" shows when the cooldown is ready. There is no F key on mobile. |
| Wait | The same button's inner fill width is the 500 ms cooldown. No extra control. |
| Look (overhead) | Native button with `assets/images/eye3.png` on `IA_ACTION_3` toggles the overhead camera. While it is on, a d-pad (72 px buttons) pans, and +/− buttons (60 px) zoom (`src/client/ui/layers/layer.topDownPan.tsx`). |

**UI plan.**

The palette and paint button are on screen for both phone and desktop, and they hide while the splash or the Genesis mask is up. On mobile the top bar is not drawn. Mute, leaderboard, overhead camera, and help are the four native action buttons (`src/client/touchControls.ts`):

| Native slot | Action | Icon |
|---|---|---|
| Jump | Unchanged platform jump | — |
| `IA_POINTER` (hand) | Hidden | — |
| `IA_PRIMARY` (E) | Mute / unmute music | `muted_padded.png` / `unmute_padded.png` |
| `IA_SECONDARY` (F) | Toggle leaderboard | `star3.png` |
| `IA_ACTION_3` | Toggle overhead camera | `eye3.png` |
| `IA_ACTION_4` | Toggle help | `help-v3.png` |
| `IA_ACTION_5`, `IA_ACTION_6` | Hidden | — |

`IA_POINTER` is hidden because the file's comment says any UI tap also fires it. Help and leaderboard panels scale up on mobile (help scale 2, leaderboard scale 1.4) and sit near the vertical center of a 720 px virtual height.

**Performance.**

No fps target, test device, or player-count test result is in the repo. `TBD: not confirmed from repo` for measured frame rate.

**Code constraints that are about load, not a measured fps:** cell entities are created at most 300 per frame, in two passes — painted cells from the CRDT queue first, then grey cells for the rest (`APPLIES_PER_FRAME` and `SPAWN_PER_FRAME` in `src/client/paint.ts`). Comments in that file say a higher burst blanked the canvas on phones. That is a comment, not a new measurement made for this document.

**Desktop-only dependencies.**

These exist only on desktop, and mobile already has another control for the same action:

| Desktop | Mobile equivalent |
|---|---|
| Top bar buttons (`src/client/ui/layers/layer.topBar.tsx` returns empty when `isMobile()`) | The four native buttons above |
| F place, E cycle color, 1 overhead, 2 mute, 3 leaderboard, 4 help | Paint button, swatch taps, and the native buttons. E does not cycle color on mobile (`initPaintHotkey` returns immediately). |
| Overhead zoom up to 300 m, steps of 25 m | Overhead zoom capped at 60 m, steps of 10 m (`src/client/topDownCamera.ts`) |
| Drag pans opposite the finger (grab-and-pull) | Drag pans with the finger |

No core place action waits on a desktop-only feature. `scene.json` also sets `portableExperiences: enabled`. Nothing in `src/` calls a portable experience.

---

## 7. World, Look & Story

**Story / world**

No story, characters, or objectives are in `src/` or the scene files. The only premise string shipped to the client shell is the scene description quoted in the header.

**Visual direction.**

**Code:** one floor model, `assets/models/tile_floor.glb` (4,344 bytes), spawned at the origin. On `main` the spawn is in `src/client/paint.ts`. On the PR the same file is also in `main.composite`, and the code spawns a second copy only if that entity is missing.

Paintable cells are boxes, not planes: `MeshRenderer.setBox`, scale `(2, 0.02, 2)` meters (`src/client/paint.ts`). Unpainted grey is `#EAEAEA` (`UNPAINTED_COLOR` in `src/shared/palette.ts`). The highlight is a 1.9 m box (95% of the 2 m cell) with eight black edge boxes.

The overhead camera starts at altitude 50 m for both platforms, minimum 20 m, looking at a point on the floor with a −0.15 Z offset ratio (`src/client/topDownCamera.ts`). The comment in that file says the scene is 160 m × 160 m. The constants it actually imports are 320 m × 320 m. See mismatches.

Genesis live adds the white mask on top of the floor until cells and GLBs are ready. That mask is the loading picture. `main` uses the poster `assets/images/dclplace.png` instead.

A screenshot-level signature that is "unmistakably yours" is `TBD: not confirmed from repo`. What the code puts in front of the camera is the floor, the colored boxes, and the overhead view.

---

## 8. Audience & Comparables

**Primary player + arrival context**

> `TBD: not confirmed from repo`

**How the first group arrives**

`TBD: not confirmed from repo`

**Deliberately not for**

`TBD: not confirmed from repo`

### Comparables

Not filled as decisions. **Doc:** README and `docs/DESIGN.md` describe the project as r/place in Decentraland. That is a claim in those files, not a playtest note in this repo.

| | Comparable A | Comparable B |
|---|---|---|
| What we observed works | `TBD: not confirmed from repo` | `TBD: not confirmed from repo` |
| What does not fit our audience or context—and why | `TBD: not confirmed from repo` | `TBD: not confirmed from repo` |
| What we will do differently | `TBD: not confirmed from repo` | `TBD: not confirmed from repo` |

---

## 9. Shipped scope and known limits

The template's 4-week plan is a forward plan. It is not filled here.

### Where it runs

| | World | Genesis Plaza South |
|---|---|---|
| Scene file | `scene.world.json` | `scene.genesis.json` |
| Identity | `worldConfiguration.name` = `dclplace.dcl.eth` | No `worldConfiguration`. Title `dclplace (genesis)`. |
| Parcels | Base `0,0`. `x = 0..19`, `y = 0..19`. 400 parcels. | Base `-9,-91`. `x = -9..10`, `y = -91..-72`. 400 parcels. |
| Deploy script | `npm run deploy:world` | `npm run deploy:genesis` — target `linker-server.decentraland.org`, `--skip-validations true` (`package.json`) |
| Load sequence in `main` | Splash poster, always center-teleport, always overhead welcome | Same code. `src/` does not branch on realm. |
| Load sequence live | **Not confirmed** which commit is published | **Task:** PR `720e84f` (white mask, deferred cells, walk-on keeps their entry point) |

Both scene files set `ecs7: true`, `runtimeVersion: "7"`, `authoritativeMultiplayer: true`, `landscapeTerrain: true`, `opendcl: true`, `rating: "A"`. Permissions: `ALLOW_TO_TRIGGER_AVATAR_EMOTE`, `ALLOW_TO_MOVE_PLAYER_INSIDE_SCENE`. No emote call was found under `src/`. The move permission is what `movePlayerTo` in `src/client/player.ts` needs.

**SDK.** `package.json` depends on `@dcl/sdk` tag `auth-server` and `@dcl/js-runtime` `7.27.1-33086747846.commit-824d240`. `main` gitignores `package-lock.json`, so `main` does not pin the resolved SDK. The PR tracks a lockfile that resolves `@dcl/sdk` to `7.34.1-45870774320.commit-456d0c1`. The version inside a published realm is not recorded in the repo.

Entry point: `src/index.ts` awaits `isServer()` from `~system/EngineApi`, then imports `src/server/server.ts` or `src/client/index.ts`. The file comment says not to use the sync `isServer()` from `@dcl/sdk/network` at startup.

UI kit: `@stom66/dcl-ui-component-kit` `^0.2.0`.

### Grid and palette

From `src/shared/settings.ts` and `src/shared/palette.ts`:

| Knob | Value |
|---|---|
| Estate | 320 m × 320 m (`SCENE_WORLD_SIZE_*_METERS`) |
| Tile scale | `MAZE_TILE_GLTF_SCALE` = 2, unscaled tile 16 m → tile 32 m |
| Tile grid | 10 × 10 |
| Cells per tile | 16 × 16 (`PAINT_CELLS_PER_TILE_AXIS`) |
| Cell size | 2 m |
| Nominal cells | 160 × 160 = 25,600 |
| Outer trim | `cellOnFloor()` in `src/client/paint.ts` drops 3 cells (6 m) on each outer edge. Paintable span is 154 × 154 = **23,716** cells, 308 m × 308 m. |
| Levels | `MAZE_MAX_STACK_Y_METERS` = 0, so one flat level. Ramps are not used. |
| Cooldown | **500 ms** per sender address |
| Colors | 8, indexes 1–8. Index 0 is unpainted and is also the eraser. |

| Index | Hex | Name in `palette.ts` |
|---|---|---|
| 0 | `#EAEAEA` | Unpainted / eraser result |
| 1 | `#6A99FC` | blue |
| 2 | `#FF7577` | red |
| 3 | `#FFD66A` | yellow |
| 4 | `#7ED596` | green |
| 5 | `#B794F4` | purple |
| 6 | `#FFB26A` | orange |
| 7 | `#FFFFFF` | white |
| 8 | `#1A1A1A` | black |

`assets/images/pallete.png` is named in a comment in `src/shared/palette.ts` and in `docs/HANDOFF.md`. That file is not in the repo. The colors above are the ones in code.

Walkable height used for the airborne check is `0.5 * MAZE_TILE_GLTF_SCALE` = **1.0 m** (`WALKABLE_TOP`). Paint slabs sit at `0.275 * 2` = **0.55 m** plus half of a 0.02 m thickness. The PR's floor-sheet note says the white quad of the GLB is at **Y 0.50**.

### Server rules for one place

`src/server/server.ts` `placePixel` handler:

1. Ignore the message if there is no sender.
2. Reject palette index outside `0..8` without starting cooldown.
3. Reject if `Date.now()` is before that address's `nextAllowedAt`, and tell the client the old timestamp.
4. `applyPaintIndex`: reject if the cell id does not pack, or if the stored index already equals the new one. Those rejects do not start cooldown.
5. On a real change: set `nextAllowedAt` to now + 500 ms, add 1 to that address's leaderboard count, send `cooldownAck` accepted.

The handler does **not** read the player's position. Feet placement is only on the client. The handler does **not** call `cellOnFloor()`, so a message can still write a perimeter cell the official client will not draw. `parseCellId()` checks column and row against 0..15 and does not check tile x/z against the 10×10 grid (`src/shared/paintGrid.ts`). `writeCellByte()` will create a tile for whatever packed key it gets (`src/shared/paintSync.ts`).

Cooldown map is in memory. A server restart clears it. The file comment says a restart happens after the scene has been empty for about 2 minutes. That sleep time is a comment, not a constant in this repo.

### Persistence

| What | Key | When |
|---|---|---|
| Canvas | `dcl-place:canvas:v1` | Load once at boot. Save every 30 s if any cell changed. |
| Previous canvas | `dcl-place:canvas:v1:prev` | Copy of the old blob before overwrite. |
| Leaderboard | `leaderboard-v1` | Load at boot. Save every 30 s from the server tick (the save function itself does not check a dirty flag). |

Encoding (`src/server/canvasStorage.ts`): `cellKey` in base 36, `:`, palette index in base 36, pairs joined by commas. Failures are logged and do not throw. `markCanvasClean()` runs only after `Storage.set` returns true.

**Doc, not a code branch:** `docs/HANDOFF.md` says World and Genesis Storage are separate because the auth server namespaces Storage per deployment. The keys in code are the same strings for both. There is no realm prefix in `src/`.

Up to about 30 s of accepted paints are only in memory if the process stops between flushes. No shutdown save was found.

### Discord snapshots

`src/server/snapshotDiscord.ts`:

- Webhook from EnvVar `DISCORD_SNAPSHOT_WEBHOOK`. If that is empty, it uses `FALLBACK_DISCORD_SNAPSHOT_WEBHOOK` from `src/server/webhookSecrets.ts`.
- That secrets file is gitignored. The committed template `src/server/webhookSecrets.example.ts` exports an empty string. The example comment says Genesis deploys cannot set EnvVars through `sdk-commands storage env set`, which only works when `worldConfiguration.name` is present.
- Auto post at most every 5 minutes, and only if the snapshot-dirty flag is set, with at least 30 s since any post.
- PNG is 160×160 cells × 2 pixels = **640×640**, north-up, background `#EAEAEA`.
- The dirty flag is cleared before the HTTP call finishes. If the post fails, that change is not retried until another paint sets the flag again.
- Manual `requestSnapshotPost` is rate limited (60 s per sender, 30 s global) and has no client sender in the repo.

`scripts/download-timelapse.mjs` pulls a Discord channel into frames and can encode an mp4 or gif. It needs `.env` tokens that are not in the repo. `docs/timelapse.gif` is a file in the repo. This harvest did not re-encode it.

`scripts/backup-canvas.mjs` downloads the canvas Storage keys into `backups/`. The script comment says a restore script is not written.

### Admin / debug

`DCL_PLACE_ALLOW_STORM` must be the string `"1"` or `src/server/debugStorm.ts` ignores `debugStorm` messages. Modes: `fill`, `random`, `clear`. The worker paints 500 cells per tick. `clear` calls `clearAll()`, which zeros every tile and the cell map and does not by itself write Storage. No file under `src/client/` sends `debugStorm`. `scripts/debug-channel.mjs` exists; it was not treated as a player-facing control.

`ServerStats` CRDT (`src/server/serverStats.ts`) publishes about once a second. No HUD in `src/client/ui/` reads it.

### Audio

| File | Bytes | Use |
|---|---|---|
| `assets/sounds/HomeAgain_Loop.mp3` | 3,073,066 | Music, loop, volume 0.4, starts unmuted, parented to the camera (`src/client/audio.ts`) |
| `assets/sounds/click.mp3` | 3,493 | UI click, 200 ms de-dupe |
| `assets/sounds/pop.mp3` | 14,720 | Plays when a `PaintTile` diff arrives after hydration has been up for 3 s (`HYDRATION_SFX_GRACE_MS`). Not filtered to the local player's own cell. |

### Textures and other images

Sizes are pixel width × height from the files on `main`. Several UI icons are much larger than the boxes they are drawn in.

| File | Pixels | Bytes | Used by |
|---|---|---|---|
| `assets/images/dclplace.png` | 1536×1024 | 1,190,066 | Navmap thumbnail (`scene.json`) and the `main` splash |
| `assets/images/eye.png` | 1536×1024 | 1,100,655 | Top bar and help panel, drawn around 48×32 and 27×18 |
| `assets/images/eye3.png` | 2150×1433 | 1,207,997 | Mobile native overhead button |
| `assets/images/muted.png` / `unmute.png` | 455×408 | 120,176 / 111,567 | Desktop mute button, drawn at 34×34 |
| `assets/images/muted_padded.png` / `unmute_padded.png` | 700×700 | 143,639 / 124,569 | Mobile mute button |
| `assets/images/help-v3.png` | 700×700 | 4,349 | Mobile help button |
| `assets/images/star3.png` | 512×512 | 6,049 | Mobile leaderboard button |
| `assets/images/eraser.png` | 128×128 | 1,952 | Eraser swatch |
| `assets/images/eraser-bar-dt.png` | 320×240 | 5,011 | Desktop eraser fill when ready |
| `assets/images/eraser-bar-mb.png` | 704×240 | 6,404 | Mobile eraser fill when ready |
| `assets/images/autogenerated-thumbnail.png` | 1024×436 | 674,594 | No reference found under `src/` or `scene.json` |
| `assets/images/analytics_01.jpg` | 5886×8324 | 1,428,452 | No reference under `src/`. `design/gdd.md` cites it. Not used as a fact in this file. |

`favicon` in the scene files is the string `favicon_asset`. No matching file turned up in this harvest.

### Camera and spawn, short

| | Code |
|---|---|
| Scene spawn box | `(158..162, 1, 158..162)`, look at `(80, 1, 80)` |
| Code teleport | `(160, 2, 160)`, look at `(160, 2, 168)`, after 2 s. Skipped for Genesis walk-ons on the PR. |
| Welcome | After 3 s, turn on overhead camera and open help. Skipped for Genesis walk-ons on the PR. |
| Overhead default height | 50 m |
| Pan bounds | The 320 m scene, plus a margin that grows with altitude |

### Known limits and risks seen in code

- Feet checks and the perimeter trim are client-side. The server trusts `cellId` and the sender address.
- Cooldown is not stored. It resets whenever the server process starts.
- Canvas and leaderboard can lose the last dirty interval, up to the 30 s flush, if the process stops. There is no shutdown hook.
- Snapshot posts clear their dirty flag before the upload is known to have worked.
- One Storage blob holds the whole canvas. Comments mention a future chunked format. The code is still one string.
- `clearAll()` can wipe the live board when the storm env var is on. It is not in the player UI. `clearAll()` updates the CRDT and does not set the canvas dirty flag, so the 30 s Storage flush does not run for the wipe alone. A later accepted paint does save, and that save writes only the cells still in the map, so the wipe then becomes the stored board. A restart before any later paint loads the old blob back.
- Guest ids without an address do not stick.
- Cell entities: 23,716 boxes after grey-fill finishes, on top of the floor GLB. The 300-per-frame cap spreads that out. It does not reduce the final count.
- `src/server/server.ts` header comment says the canvas is not persisted and that the palette is 16 colors. The functions below that comment do persist, and the palette is 8. The boot log line still says "16-color canvas".
- Join Discord copy says PixelWars.
- `PREBOUND_PALETTE_SLOTS` is 8 (`src/shared/paintSync.ts`), which creates indexes 0–7 before seed. Black is index 8 and is created when `seedPlacePalette()` interns it.

---

## Doc vs code

Code wins. These are the disagreements found while reading.

| Topic | Docs say | Code does |
|---|---|---|
| Cooldown | 1 second. README, `docs/DESIGN.md`, `docs/ENGINEERING-SUMMARY.md`, `docs/HANDOFF.md` (a note that it was changed to 1 s). `design/gdd.md` and `design/pitch.md` also say one pixel per second. | `PAINT_COOLDOWN_MS = 500` in `src/shared/settings.ts`. The paint-button fill divides by that constant. |
| Grid | 320×320 pixels at 1 m. README says "20 × 20 tiles × 16²" and "~25,444 paintable pixels at 1 m". `docs/DESIGN.md` says the same 1 m grid and ~25,444. `docs/ENGINEERING-SUMMARY.md` says 320×320 at 1 m. | 10×10 tiles of 32 m, 16×16 cells, **2 m** cells, 160×160 nominal, **23,716** paintable after a 6 m trim. `src/shared/settings.ts` comments describe this 2 m choice on purpose. |
| Cell shape | README: "plane entities", and "spawned lazily, only when a pixel is actually painted". | `MeshRenderer.setBox`. After hydration, `drainSpawnQueue()` creates a grey box for every paintable cell that is still empty (`src/client/paint.ts`). `docs/DESIGN.md` §2 does describe the two-phase fill. The README architecture paragraph does not. |
| Leaderboard size | README architecture tree: "top-100". `src/server/server.ts` header comment: "top-100". | Server `TOP_N = 20`. Panel shows 10 and is titled "TOP 10 PAINTERS". |
| E key | README and `docs/DESIGN.md`: "Cycle to next palette color". | E moves to the previous index (`cur - 1`), wrapping 0 → 8 (`src/client/placeInput.ts`). |
| Mobile buttons | README: "eye = spectator, E = mute, F = leaderboard, + = help". `docs/DESIGN.md`: eye on `IA_ACTION_3`, mute on `IA_ACTION_4`, leaderboard on `IA_ACTION_5`, help on `IA_ACTION_6`. | Mute on `IA_PRIMARY`, leaderboard on `IA_SECONDARY`, eye on `IA_ACTION_3`, help on `IA_ACTION_4`. `IA_ACTION_5` and `IA_ACTION_6` are hidden, so there is no "+" overflow (`src/client/touchControls.ts`). |
| Spawn | `docs/DESIGN.md`: spawn `(160, 2, 160)` for every entry, ~2 s after load. | True on `main`. On PR `720e84f`, only if the player is not more than 48 m from center. |
| First minute | `docs/DESIGN.md`: splash, then overhead welcome for the player. | True on `main`. Genesis live (PR) has no poster splash. Walk-ons do not get the overhead welcome. |
| Canvas persistence | `src/server/server.ts` file header: "v1 does NOT persist the canvas". | `loadCanvas()` / `saveCanvas()` run in that same file. |
| Palette count in server log | Boot log string: "16-color canvas". Comments in `placeState.ts`, `layer.colorPicker.tsx` ("16-swatch"), and `canvasStorage.ts` ("1..16"). | `PLACE_PALETTE.length` is 8. |
| Discord product name | Scene title `dclplace`. | Join message says "PixelWars" (`src/server/discord.ts`). |
| Scene size in camera comment | `src/client/topDownCamera.ts` and `src/client/audio.ts` comments say 160 m. | `SCENE_WORLD_SIZE_*_METERS` is 320. |
| `placePixel` index range | `src/shared/messages.ts` comment: palette index `1..PLACE_PALETTE_SIZE`. README contract line says the same. | Server accepts 0 as eraser (`src/server/server.ts`). The picker sends 0. |
| Palette image | Comment and `docs/HANDOFF.md`: matches `assets/images/pallete.png`. | File is not in the tree. Hex values in `src/shared/palette.ts` are the source. |
| Bake-script header vs the mask it writes | Top of `scripts/bake-canvas-preview.mjs` on the PR still says the mask mesh is 320 m and that a PNG is embedded. | `buildMaskGlb()` in that file writes a ±154 unlit white quad and logs "unlit white, no texture". |

`docs/DESIGN.md` still says the scene base is `0,0` only. `scene.genesis.json` is the second base. `docs/HANDOFF.md` does document both.

---

## Not confirmed from the repo

- Player promise, pillars, audience, "deliberately not for", and why the game exists.
- Why a player would place another cell, why repetition stays interesting, session length, and any return hook or D1 sentence.
- Comparables as observed play, not as README wording.
- Which git commit is deployed on the World `dclplace.dcl.eth`.
- A Genesis play URL.
- That the live Genesis process is still the PR head `720e84f` at the moment someone reads this. The task said it is deployed. The repo has no deploy receipt.
- The SDK build actually running in either published realm.
- Measured fps, device, or concurrent-player tests.
- Whether World and Genesis Storage are isolated in production. The code uses the same key strings. Isolation is a claim in `docs/HANDOFF.md`.
- The ~2 minute server sleep. It is a comment in `src/server/server.ts` and `src/server/canvasStorage.ts`.
- IP / Content Policy status of the title, the music file, and the images.
- Studio name, Discord, and email. Scene contact email is empty.
- Play metrics. `design/gdd.md` cites `assets/images/analytics_01.jpg`. Those numbers were not read off the image for this file, and they are not in `src/`.
- Whether `pop.mp3` and `HomeAgain_Loop.mp3` have a documented license in the repo. No license file was reviewed as a rights grant.

---

## V2 (planned)
- Walk-up experience at South Plaza (ongoing): make the board look alive and easy to join the moment someone walks over from the plaza.
- Color picker redesign: rebuild the color picker UI so choosing a color is faster and clearer.
- RGB picker: let players mix any color and add it to their palette, instead of being limited to the preset colors.
- New music: swap in different music for the canvas.
- Private board overlays: private boards layered over the public canvas. The owner can invite others to view them or paint on them.
