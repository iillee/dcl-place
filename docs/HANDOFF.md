# dcl/place — Session Handoff

> Read this first when starting a new session. Full design lives in [DESIGN.md](./DESIGN.md).

**This session:** white mask fitted to the floor, cells wait until entry.

Measured against `tile_floor.glb`: the previous mask was a 320m quad
(local ±160) while the floor's white sheet is local ±154, which lands
at X −314..−6 and Z 6..314 (308×308m) after the shared node transform.
The scene entity scale is 1 and the GLB node scale is 1, so it is not
scaled twice. The mask now uses those same vertices and transform, at
Y 0.60 (the sheet is Y 0.50). Material is unlit emissive white, no
texture — the pink was the old grid texture under the world's light.

Cell entities are not created until the player position is inside the
20×20 estate. The floor and mask stay in the initial scene state. The
explorer still decides when a neighboring scene (or its generated LOD)
becomes visible; that radius is not a scene setting. `npm run preview:bake`
rewrites the white mask and checks the bounds.

---

**Previous session:** walk-up mask, second pass after the Genesis playtest.

The first mask was a primitive plane scaled to 308m. The crdt had that
scale, but the explorer still drew the plane at 1×1, so the live test
showed a tiny framed rectangle on a white floor. The mask is now
`assets/models/canvas_mask.glb`: a 320×320m quad in the mesh itself, using
the floor GLB's node transform so it covers the whole tile field and sits
a few centimeters above the paint slabs. It is in `main.composite` with
the floor, so both start loading before `main()`.

The mask stays up until every `GltfContainer` reports `FINISHED` (or is
given up after 3 retries / 15s) AND cell hydration + grey-fill are done,
then it fades out. The floor file no longer depends on
`KHR_materials_specular`, and it no longer asks for an invisible-mesh
collider. `swap-scene.mjs` is unchanged.

Previous note (first pass) preserved below.

---

**Previous session:** walk-up first impression for Genesis Plaza.

The floor GLB's center quad is white, and the ~25k paint cells only exist
after server sync (300 spawns/frame). People approaching saw that white
quad; crossing the boundary then hit the Explorer loading screen and, after
it, a full-screen poster.

What shipped (same code for World and Genesis; `swap-scene.mjs` untouched):

- `assets/images/canvas-preview.png` (1024²) on one plane, also authored in
  `main.composite` so it renders before `main()`. The 300/frame ceiling is
  unchanged. The old full-screen splash no longer draws; it only keeps the
  HUD hidden until the mask fades.
- `scripts/bake-canvas-preview.mjs` (`npm run preview:bake`) rebuilds that
  PNG, and now also rebuilds `canvas_mask.glb` with the PNG embedded.
- Walk-on arrivals (more than 48m from the center pad) are not teleported
  to center and do not get the overhead welcome. Portal spawns still do.

The Explorer loading screen itself cannot be turned off.

Previous session log preserved below.

---

**Repo:** https://github.com/iillee/scenes/dcl-place (origin: `iillee/dcl-place`)
**Branch:** `main` (all work merged)
**This session:** 🌐 **Dual-deploy setup — same code, second realm at Genesis estate `-9,-91`..`10,-72`.**

Added a scene.json variant system so we can deploy the same codebase to two
realms with fully isolated pixel-canvas Storage. World deploy
(`dclplace.dcl.eth`) stays the default; new Genesis deploy targets a friend's
20×20 estate. Both share every line of `src/` — only `scene.json` differs.

### Files added
- `scene.world.json` — canonical World variant (identical to old scene.json,
  keeps `worldConfiguration.name = dclplace.dcl.eth`).
- `scene.genesis.json` — Genesis variant. Base `-9,-91`, 400 parcels
  (x:-9..10, y:-91..-72). `worldConfiguration` removed. Title
  `dclplace (genesis)` so you can tell the two apart in the map/loading UI.
- `scripts/swap-scene.mjs` — copies the chosen variant into `scene.json`
  before deploy. Writes `scene.json.bak` on every swap. Sanity-checks that
  the World variant has `worldConfiguration.name` and the Genesis variant
  does not — refuses to activate a mis-configured file.

### npm scripts
```
npm run scene:status       # which variant is active in scene.json
npm run scene:world        # swap in the World variant (no deploy)
npm run scene:genesis      # swap in the Genesis variant (no deploy)
npm run deploy:world       # swap + build:prod + deploy
npm run deploy:genesis     # swap + build:prod + deploy
```

### Why this works with zero code changes
- `Storage` (canvas blob, leaderboard) and `EnvVar` (Discord webhook) are
  namespaced per deployment by the auth server. Two deploys = two Storage
  namespaces automatically. `dcl-place:canvas:v1` on the World is a
  different blob from the same key on Genesis.
- Scene-local coord math (paint grid, worldToCellId, floor GLB placement)
  is base-parcel-relative. Works identically at any Genesis coord.
- The 320×320 m floor GLB fits the 20×20 estate exactly.

### After first Genesis deploy — MUST do
1. Set the Genesis-specific webhook (Storage/EnvVars are provisioned on
   first deploy, so do this AFTER the initial publish):
   ```
   npx sdk-commands storage env set DISCORD_SNAPSHOT_WEBHOOK \
     --value "https://discord.com/api/webhooks/GENESIS_URL" \
     --target <genesis-realm-identifier>
   ```
2. Verify Storage isolation with a smoke test:
   ```
   npx sdk-commands storage scene get "dcl-place:canvas:v1" --target <world>
   npx sdk-commands storage scene get "dcl-place:canvas:v1" --target <genesis>
   ```
   Genesis blob should be empty on first read.
3. If using `scripts/download-timelapse.mjs`, add a second
   `DISCORD_SNAPSHOT_CHANNEL_ID` env for the Genesis archive channel — or
   accept mixed frames.

### Gitignore
- `scene.json.bak` added — swap script's safety copy.

### `.gitignore` gotcha caught during setup
Root `.gitignore` has `*.js` (SDK convention). Doesn't affect `.mjs`, so
`scripts/swap-scene.mjs` is tracked correctly.

### Branch
This work is on `genesis-deploy` branch off `main`. Merge to `main` once
the first Genesis deploy has been validated in-world.

### Deploy workflow (documented, not yet run)
```bash
# Publish to World (current default):
npm run deploy:world

# Publish to Genesis (needs your friend's wallet to be estate owner or operator):
npm run deploy:genesis
```
The sdk-commands deploy CLI signs against LAND ownership for Genesis. If
you're not the estate owner, add your wallet as an operator on
`https://builder.decentraland.org/land` first.

### Design invariants preserved
- One repo, one source of truth for `src/`. Every future fix ships to both
  realms with a single `git merge`.
- No feature flags, no runtime realm sniffing. Deployment differences live
  entirely in `scene.*.json`.

Previous session log preserved below.

---

**Previous session:** 🧽 **Cleanup sweep + sequential-spawn architecture (grey-fill after hydration).**

Two focused pushes:

### 1. Cleanup sweep (Tiers 1-3 + docs)

Ripped ~1,200 LOC of dead code that had been dragging behind the fork:
- **Tier 1** — default SDK7 scaffolding never wired into main() (`src/components.ts`,
  `factory.ts`, `systems.ts`, `ui.tsx`, `utils.ts`). ~180 LOC.
- **Tier 2** — unused UI kit under `src/client/ui/components/` (7 files) +
  `utils/serverStats.ts` + `utils/sizing.ts`. Zero external imports.
- **Tier 3** — legacy team/round-reset/eventBus plumbing threaded through every
  layer. Deleted `src/shared/team.ts`, `src/shared/utils/eventBus.ts`,
  `src/client/clientEvents.ts`, `src/server/serverEvents.ts`. Simplified
  `palette.ts` (single `UNPAINTED_COLOR` const replacing `TEAM_COLORS[None]`),
  `paintState.ts` (dropped `seedTeamPalette()` + `applyPaint()`), `messages.ts`
  (dropped `teamAssigned`, `roundReset`, `switchTeam`, `paintTick`), server.ts,
  client paint/handler/player.
- Rewrote `docs/DESIGN.md` for current architecture (was hackathon-plan
  document, now durable design). Deleted `docs/PLAN-solid-floor-refactor.md`
  (work done). Fixed `README.md` architecture tree (referenced deleted files).
- Updated CI workflow: `actions/checkout@v2 → v4`, `setup-node@v1 → v4`,
  Node 24 (broken label) → Node 22 LTS, `npm install → npm ci` with cache.

### 2. Sequential-spawn architecture (grey unpainted cells)

Player feedback: lazy-spawn (only painted cells got entities) looked
"empty" — unpainted areas showed the floor GLB with visible seams/voids.
Switched to a two-phase spawn model that fills every interior cell with
a light-grey `PALETTE_NONE` plane after hydration finishes.

First attempt (concurrent 300/frame apply + 600/frame spawn = up to
900 addEntity/frame combined) broke mobile immediately — same failure
mode HANDOFF section "lessons learned" already documented. Reverted
without deploying.

Final architecture:
- **Phase 1 (initial hydration):** CRDT paints drain via `applyQueue` at
  300/frame; `spawnQueue` is GATED off. Unpainted areas show floor GLB.
- **Phase 2 (grey-fill):** `drainSpawnQueue()` starts ONLY when
  `paintHydrated && applyQueue.length === 0`. Fills grey planes at
  300/frame for cells that don't yet have an entity.
- **Peak allocation is bounded to 300/frame at all times.** No
  concurrent spawn sources.
- Live paints post-hydration take the existing `applyPaintIndex` lazy
  path (cell already exists → recolour; or spawn on demand).
- Splash gate:
  `isSpawningCanvas() || isApplyingHydration() || !paintHydrated`.
  Now correctly holds through both phases.

Mobile tested working. ~1s longer total load than pure lazy-spawn, canvas
ends fully populated with uniform grey unpainted cells.

### Files touched this session
`src/client/paint.ts` (spawn architecture), 20 files deleted (cleanup),
`docs/DESIGN.md` (rewrite + spawn phase update), `docs/HANDOFF.md`
(this entry), `README.md`, `.github/workflows/ci.yml`.

Previous session log preserved below.

---

**Previous session:** 🧹 **Post-deploy polish sweep — known gaps closed, mobile splash + UX fixes, CI green.**

Cleared every item from the previous session's ⚠️ Known Gaps list plus a
handful of playtest reports. Highlights:

### Mobile splash reliability
- **Splash flash mid-load fix.** Added a 2s sticky-settle window in
  `isApplyingHydration()` so late-arriving CRDT bursts on mobile can't
  briefly drop the splash between drains and flash the world/HUD.
  Bumped `HYDRATION_QUIESCENCE_MS` 1500 → 3000 for mobile network jitter.
- **CRITICAL followup:** the sticky-settle initially fired on live paints
  too (paints flow through the same `applyQueue`), re-opening the splash
  for 2s after every pixel placed. Added a `hydrationFullySettled` latch
  so once the settle window fully drains once, live paints only gate on
  raw queue length (drains in 1 frame → invisible). Both hydration and
  live-paint UX now correct.
- **Progress bar timing fix.** Bar was hitting 100% ~2s before the
  splash lifted on desktop (fast hydration + `COLD_OPEN_MIN_MS` = 2500
  hold). Snap-to-100 now also requires `minTimeSatisfied`; eased curve
  keeps climbing until the splash actually lifts.

### Mobile UX
- **Zoom cluster horizontal on mobile.** `[+][-]` used to stack vertically
  (128px tall) and overlapped the native action buttons (`?` help, mute,
  spectator) on phones with tight safe areas. Now row-flex (60px tall,
  144px wide with 24px gap), centered under the d-pad at right:140,
  bottom:340. Desktop unchanged.
- **Denied-tap feedback.** `placeAtFeet()` was silently no-op'ing when
  the highlight was hidden (airborne / off-grid) or during cooldown —
  indistinguishable from a missed tap on mobile. Now plays `playUiClick()`
  and flashes the paint button border **red (#ff3333) for 280ms** on any
  denial. New `notePaintDenied()` + `paintDeniedTickValue()` in placeState;
  `layer.colorPicker` subscribes to the tick and drives the border flash.
- **Highlight as single source of truth.** Renamed `currentFeetCellId`
  → `highlightedCellId`. Paint code now paints whatever cell the
  highlight is showing at tap time — no more independent re-resolution
  path that could disagree with the visible preview.
- **Cooldown bar jitter fix.** `applyCooldownAck()` was overwriting
  `serverSkewMs` on every ack; single high-latency samples on mobile
  yanked the visible cooldown backward. Now EMA-smoothed with alpha 0.15
  (first ack seeds directly via `skewSeeded` gate; subsequent blend).
  A 300ms latency spike now shifts the clock by ~45ms instead of 300ms.

### UI polish
- **Yellow-swatch F + E hint contrast.** Only white was special-cased to
  flip glyphs to black. Added a shared `LIGHT_FILL_INDEXES = {white, yellow}`
  set used by BOTH the paint-button F/click glyph and the swatch E hint.
  Trivial to extend if another color reads washed out.
- **Version chip removed from help panel** — wanted a cleaner panel.
  Deleted `layer.version.tsx`, `src/shared/data/version.ts`, and unused
  `versionBg`/`versionFg` theme entries.
- **Help panel vertically centered on desktop** — felt top-heavy after
  the version chip left. Desktop uses `justifyContent: 'center'`; mobile
  keeps `flex-start` (has bespoke title spacing).
- **Music defaults to unmuted** so it plays over the splash. Mute button
  still works the same.
- **BAR_TOP_MB/DT extracted** to `UI_THEME.topBar.{marginTopMobile,
  marginTopDesktop}`. Was duplicated across three layers; now one source
  of truth for top-bar + slide-down panel alignment.

### Infra
- **CI workflow updated.** `actions/checkout@v2` → `v4`, `setup-node@v1`
  → `v4`, Node 24 (broken label) → Node 22 LTS, `npm install` → `npm ci`
  with npm cache. Green builds instead of failure emails on every push.

### Files touched
`src/client/paint.ts`, `src/client/placeInput.ts`, `src/client/placeState.ts`,
`src/client/audio.ts`, `src/client/ui/layers/{loadingSplash,topDownPan,colorPicker,helpPanel,topBar,leaderboard}.tsx`,
`src/client/ui/theme/settings.ts`, `.github/workflows/ci.yml`.
Deleted: `src/client/ui/layers/layer.version.tsx`, `src/shared/data/version.ts`.

### Still open
- Real mobile playtest on the deployed World (this session was
  desktop-preview + local mobile simulation).
- Legacy compat shims (`team.ts`, `roundTiming.ts`, `Team.Red/Blue`
  aliases) still inert but present. Safe cleanup for a rainy day.
- `initPaintingSystem` no-op still exported. Same — low priority.
- No graceful-shutdown save hook (up to 30s of pixels lost on server
  crash between flushes). Deferred.

Previous session log preserved below.

---

**Previous session:** ⚡ **Solid-floor refactor — maze system removed for mobile load performance.**
Replaced the 400-tile maze GLB grid with a single `assets/models/tile_floor.glb`
at world origin. Boot fetches went 400 → 1. Deleted `src/client/maze/` and
`src/shared/maze/` entirely (~1,450 LOC gone), rewrote `paint.ts` around a
**chunked** `spawnPaintCanvas()` that lays down every paint-cell entity across
multiple frames (600 cells/frame). Interior tile-junction voids from the old
CROSS_MASK are now filled (all interior cells paintable, fixes the two-shade-
white bug); outer-perimeter arm cells that would overhang the floor GLB are
trimmed. Interior cellIds are byte-identical to the deployed canvas — all
persisted user art keeps its exact world position. Also swept dead code:
deleted `PaintCell` component + `SEED_NETWORK_ID`/`CELL_NETWORK_BASE` +
`cellNetworkId`/`cellKeyFromNetworkId` helpers + 9 unused tile-*.glb assets.

### Mobile-specific lessons learned (Sept 6 iteration)

We iterated through **four** cell-spawn architectures before mobile was stable.
The lessons compound and are all still relevant — don't undo any of them:

1. **Single-frame spawn of 25,444 cells destroys mobile.** First cut used one
   synchronous loop — mobile showed ~50% correctly-colored cells + ~30% white
   uncolored cells + ~20% voids where entities failed to allocate. Chunked
   spawn helped, but not enough.
2. **Shared MaterialInfo objects break mobile rendering.** Tried caching 9
   `{ albedoColor, roughness, ... }` objects and passing the same reference
   to every `Material.setPbrMaterial(entity, sharedObj)` — desktop rendered
   fine, mobile went **completely blank**. The SDK / renderer appears to
   reference or mutate the object internally. **Always allocate a fresh
   MaterialInfo per setPbrMaterial call.** Code comment left in paint.ts.
3. **Even chunked full-grid spawn is unreliable on hard reconnects.** With
   250 cells/frame across ~100 frames, mobile still intermittently blanked
   the canvas on hard restart. Root cause appears to be sustained entity-
   allocation pressure racing with CRDT replay under real-world network
   jitter. Deterministic bugs eliminated; race conditions remained.
4. **Final architecture: lazy spawn + chunked hydration applies.** Cell
   entities are created ONLY for painted pixels (not all 25,444). The floor
   GLB shows through as the baseline for unpainted cells. `syncCellsFromCrdt`
   pushes changed bytes to an `applyQueue` instead of applying inline; a
   drain system processes `APPLIES_PER_FRAME = 300` per frame. This means
   the max per-frame entity-allocation burst is 300, regardless of how many
   tiles arrive in a CRDT payload. Mobile handles this reliably.
5. **UI layers must gate on `isSplashActive()`.** Otherwise UI (color picker,
   help panel auto-open, leaderboard, drag catcher) bleeds through the
   splash on mobile before hydration completes. Splash exports `isSplashActive`;
   every mobile-relevant layer's `body()` early-returns `<UiEntity />` while
   the splash is up.

### Post-refactor perf shape (final)

- **Boot:** 1 GLB fetch (was 400)
- **Cell entities at rest:** ~painted-pixel-count (~5,600 today, up to ~25,444
  at 100% canvas saturation). Unpainted cells cost zero entities.
- **Boot spawn cost:** just the floor GLB. No cell entities created at boot.
- **Hydration:** CRDT tiles arrive, `syncCellsFromCrdt` queues per-cell applies,
  drain runs at 300/frame. Full deployed canvas (~5,600 painted cells)
  finishes hydrating in ~18-20 frames = ~0.6-1s past first tile.
- **Splash gate:** `isSpawningCanvas() || isApplyingHydration() ||
  !paintTelemetry().paintHydrated`, with a 2.5s minimum.
- **Live paint:** one entry in `applyQueue`, drained the next frame. Instant.
- **Steady-state render:** ~painted-pixel-count draw calls / frame. Way below
  the old 25,444 baseline. Room to grow before we need a texture-baked LOD.

### Function reference (paint.ts)

- `spawnPaintCanvas()` — spawns the floor GLB, then enqueues every
  interior cell id into `spawnQueue` for grey-fill (Phase 2). Runs once at boot.
- `applyPaintIndex(id, index, force)` — recolors an existing cell, or
  lazy-spawns one with the correct color if `index !== PALETTE_NONE`
  and no entity exists yet.
- `spawnCellEntity(id, index)` — internal factory used by both drain
  paths. Uses `parseCellIdFast` (unchecked) since ids come from trusted sources.
- `syncCellsFromCrdt()` — diffs PaintTile.cells shadows, pushes changes
  to `applyQueue`.
- `drainApplyQueue()` — processes SPAWN_PER_FRAME (300) items each frame.
  Phase 1 spawn source.
- `drainSpawnQueue()` — grey-fill drain. Gated: only runs when
  `paintHydrated && applyQueue.length === 0`. Spawns at 300/frame.
  Phase 2 spawn source.
- `isApplyingHydration()` — splash-gate helper. True while applyQueue
  is draining OR within the sticky-settle window post-hydration (see
  `hydrationFullySettled` latch).
- `isSpawningCanvas()` — splash-gate helper. True while grey-fill
  spawnQueue is still draining.

Previous session log preserved below.

**Previous session:** 🎨 **First-run UX + mobile polish + Discord timelapse pipeline.**
Onboarding now hands new players an overhead view of the canvas the moment
the splash clears, with the help panel already open — one tap dismisses it
and drops them into play. Mobile UI got a real pass: help panel copy rewritten
with an inline eye icon, leaderboard scaled 1.4× for legibility, both panels
close on any tap (fixed the react-ecs rich-text hitbox bug via a full-panel
tap-catcher overlay), audio feedback added to swatch selection + zoom, and
CRDT-hydration pops muted via a 3s grace window. Shipped a Discord-bot
timelapse download + ffmpeg encoder in `scripts/download-timelapse.mjs`
(the snapshot channel is the source of truth for frames). Previous session
(chunked-CRDT load-scaling fix) history preserved below.
**Deadline:** September 7, 2026
**Live World:** `dclplace.dcl.eth` — https://decentraland.org/play/?realm=dclplace.dcl.eth

---

## ✅ Working end-to-end

Player walks to a tile → feet-based system resolves the cellId under the
avatar → colored highlight cube previews the pending placement in the
selected color → tap the **paint button** (or press **F**) → client sends
`placePixel` → server enforces **1s** cooldown → applies paint → CRDT
the tile's `PaintTile.cells` byte array is republished on the next server tick
→ every connected client diffs vs. its shadow and recolors only the changed cells.
Server persists the canvas to Storage every 30s; on next boot every pixel
is restored before the first client connects.

Concretely working:
- 20×20 parcel scene (320m × 320m) with authoritative multiplayer server
- **8-color palette** matching `assets/images/pallete.png` (blue, red, yellow, green, purple, orange, white, black)
- Server-side **1s** cooldown per wallet address (was 3s, tuned down this session)
- **Feet-based placement** with airborne gate (jump/glide hides the preview and blocks placement)
- **Highlight cube** sitting flush with the tile plane, full-color face + black wireframe edges
- **Chunked `PaintTile` CRDT** (100 tile entities, one byte per cell, dirty-flush per tick). Migration completed 2026-09-02; see "Chunked PaintTile CRDT" session below.
- **Canvas persistence to `Storage`** — 30s dirty-flush, single compact blob, hydrated at boot before any client connects
- **Live leaderboard** — server publishes top-20 on a throttled 1s dirty tick (~150 KB/s at 100 concurrent players, cap-safe)
- **Blank tiles render as `#EAEAEA` light grey** so palette-white is visually distinct

### HUD (bottom)
Single row at bottom-center: 8 swatches + inline **paint button**.
- Paint button is 96×76, white-bordered, snowdrift torch-fuel pattern (framed outer + inset inner bar that grows L→R).
- Fill color = selected palette color; "fully filled" = ready to paint; partial fill IS the cooldown.
- Desktop shows a small centered `F` glyph on the button (flips to black when white is selected). Hidden on mobile.
- White-swatch selection ring is opaque black (all others white) so it's visible against its own fill.

### HUD (top)
Four white-bordered buttons in a row: **Spectator** · **Mute** · **★ Leaderboard** · **? Help**.
Active state = warm gold accent. Leaderboard and Help slide down from the top-center; opening one auto-hides the other (they share the slot).

### Desktop hotkeys
- **F** → paint (`IA_SECONDARY`)
- **E** → cycle to next palette color, wrap 8→1 (`IA_PRIMARY`) — plays pop SFX
- **3** → toggle help panel (`IA_ACTION_5`)
- **4** → toggle leaderboard (`IA_ACTION_6`)

---

## 🆕 Latest session — Welcome flow, mobile UX, timelapse downloader

### Welcome flow (`src/client/index.ts`)
- On scene entry, after a 3s grace (splash clears at ~2.5s), auto-activate
  spectator/overhead camera and auto-open the help panel. First tap on
  the panel dismisses it → player is in overhead view exploring the canvas.
- Runs exactly once per scene entry (`welcomeDone` latch).
- Mobile default spectator altitude bumped 30 → 50 (two `CAM_ALTITUDE_STEP`
  = 10m out) so the initial overhead view frames more of the canvas.

### Help panel (`src/client/ui/layers/layer.helpPanel.tsx`)
- Line 3 rewritten with an **inline eye icon** (`assets/images/eye.png`,
  same PNG as the top-bar spectator button, white-tinted, sized 27×18 desktop
  / 54×36 mobile). Row uses explicit widths + `flexShrink:0` + `flexWrap:nowrap`
  so it doesn't wrap or leave gaps at narrow viewports.
- Copy: 1. select a color from the pallete · 2. place pixels to make art ·
  3. click the [eye] to toggle view.
- Mobile spacing: title bottom-margin 8 → 40 (extra line break under title);
  rule gap 8 → 14; panel height 320 → 370; version chip pinned to bottom via
  `flexGrow:1` spacer entity (avoids the `margin: { top: 'auto' }` TS gotcha).

### Leaderboard (`src/client/ui/layers/layer.leaderboard.tsx`)
- Mobile scale factor `s = 1.4` applied to width, height, fonts, padding,
  row heights, column widths (all proportional; 10 rows still fit in 720px).
- Mobile top-positioned via `(720 - panelH) / 2 - 50` so the bottom edge
  lines up with the help panel's bottom edge for consistent open/close feel.

### Close-on-tap for both panels
- Bold grey `✖` in the top-**right** corner as visual affordance (desktop
  uses plain `✖` U+2716; mobile uses `<b>✖</b>` for extra weight against
  touch-screen glare).
- **Any tap anywhere on the panel closes it** on both platforms.
- Implementation: full-panel absolute-positioned invisible overlay rendered
  as the **last** child of the panel body — sits on top in z-order and
  absorbs every tap. Root `onMouseDown` removed to avoid double-firing.
- **Why the overlay is needed:** rich-text child UiEntities silently absorb
  taps that would otherwise reach the parent handler (see
  `dcl-snowdrift/docs/bug-reports/react-ecs-richtext-hitbox-mismatch.md`).
  Without the overlay, closing took 2-3 taps because the `<b>...</b>` and
  `<color=...>` markup shifted hit regions. Overlay bypasses the whole mess.

### Audio (`src/client/audio.ts`, `paint.ts`, `topDownCamera.ts`, `layer.colorPicker.tsx`)
- `playUiClick()` now sets `currentTime: 0` on `createOrReplace` so rapid
  re-triggers restart cleanly (was silently no-op'ing on back-to-back calls).
- **Swatch tap** plays UI click on every selection change (removed the
  stale-`isSelected` guard that was silently blocking on mobile).
- **Zoom in/out** now play UI click when altitude actually changes (silent
  at min/max clamp). Moved from the button handler into `zoomIn`/`zoomOut`
  themselves so any future call site gets the feedback automatically.
- **Tile-load pop suppression:** the `paintHydrated` flag now unlocks live
  `playClaimSfx()` only after a 3s grace window past the first tile arrival.
  Previously flipped on the very first tile — subsequent tiles in the
  hydration burst each fired pops. Formula:
  `paintHydrated && (Date.now() - firstTileAtMs > HYDRATION_SFX_GRACE_MS)`.

### Chrome cleanup
- **Removed on-screen version chip** from `src/client/ui/index.tsx` (the
  chip inside the help panel still shows it). `layer.version.tsx` file
  kept in-tree for now in case we want it back.
- Leaderboard header reverted to `TOP 10 PAINTERS` (was briefly
  `MOST VALUABLE PAINTERS`).

### Timelapse pipeline (`scripts/`)
- **`scripts/download-timelapse.mjs`** — Discord bot reads the snapshot
  channel, downloads every PNG attachment oldest-first into
  `timelapse/frames/`, then invokes ffmpeg to stitch `timelapse.mp4`.
  Flags: `--skip-download`, `--skip-encode`, `--fps N`, `--limit N`,
  `--after <ISO>`, `--renumber` (closes gaps after manual frame deletion
  so ffmpeg's `%06d.png` pattern doesn't stop early). Safe to re-run
  (resumes from cache).
- **`scripts/debug-channel.mjs`** — dumps the last 5 messages so you can
  smoke-test bot permissions before running the big download.
- **Bot setup gotcha:** the bot needs **Message Content Intent** enabled
  in the Discord Developer Portal to see `attachments`/`content`/`embeds`
  even via REST. Without it messages read as blank.
- **`.env`** additions: `DISCORD_BOT_TOKEN`, `DISCORD_SNAPSHOT_CHANNEL_ID`
  (channel `1544096531345317979` = `#images`).
- `timelapse/` output directory added to `.gitignore` (frames + rendered
  video regenerate from the Discord archive on demand).

### Known caveat / open item
- Client-side hot-reload during preview didn't consistently pick up audio
  changes; had to fully quit + restart Explorer to see the swatch click
  and hydration-pop fixes. Preview caching quirk, not a scene bug.

---

## Previous session — Chunked PaintTile CRDT (load-scaling fix)

### The problem
Original design used one `PaintCell` CRDT entity per painted pixel. At ~5,500
pixels this became the mobile load bottleneck; at 100% saturation (25,600
pixels) the model would have collapsed. The DESIGN doc's own Phase 8 plan
assumed chunked persistence was optional; it turns out chunked *runtime state*
is the actual bottleneck.

### The fix
One `PaintTile` CRDT entity per (tx, tz, level) tile. `cells: Schemas.Array(Schemas.Byte)`,
256 bytes per tile (16×16 grid), one palette-index byte per cell. Dirty tiles
flush once per server tick via `flushDirtyPaintTiles()`. Client keeps a per-tile
shadow byte buffer and diffs incoming CRDT payloads against it, dispatching
`applyPaintIndex` only on changed bytes. The whole hot path (per-pixel render
entities, feet preview, paint UX, Discord snapshot, cooldown) is unchanged —
only the network representation of paint state moved.

Canvas Storage blob format (`dcl-place:canvas:v1`) is unchanged; existing pixels
hydrate transparently into the new format via `hydratePaintCell` → `writeCellByte`.

### Files
- `src/shared/components.ts` — added `PaintTile`, kept `PaintCell` as deprecated shim for one deploy cycle
- `src/shared/paintGrid.ts` — added `PAINT_CELLS_PER_TILE`, `TILE_NETWORK_BASE`, `packTileKey`, `splitCellKey`, `joinCellKey`, `tileNetworkId`, `tileKeyFromNetworkId`
- `src/shared/paintSync.ts` — rewrote for chunked writes: `ensurePaintTileEntity`, `writeCellByte`, `flushDirtyPaintTiles`, `zeroAllPaintTiles`
- `src/server/paintState.ts` — `writeCellIndex` routes through `writeCellByte`; `cellIndex` Map preserved so Discord snapshot / canvasStorage still work unchanged
- `src/server/server.ts` — `flushDirtyPaintTiles()` runs once per engine tick; `[Perf]` log line replaces per-cell heartbeat
- `src/client/paint.ts` — `syncCellsFromCrdt` iterates `getEntitiesWith(PaintTile)`, diffs vs. per-tile shadow, dispatches only on byte flips
- `src/server/serverStats.ts` — reports `paintTileEntityCount` instead of `paintCellEntityCount`

### Paint-storm harness (dormant in prod, on-demand for stress tests)
- `src/server/debugStorm.ts` — gated by EnvVar `DCL_PLACE_ALLOW_STORM=="1"`. Fill/random/clear modes, amortized 500 cells/tick, progress + throughput logs.
- New `debugStorm { target, mode }` room message.
- To re-enable for a future scaling test: `npx sdk-commands storage env set DCL_PLACE_ALLOW_STORM --value "1"` on the target World. Delete when done.
- Client-side trigger is currently no-op (perf HUD deleted after validation). Re-add a temporary HUD from git history (commit `79c155d`) if you want interactive buttons again.

### Backup / restore workflow
- `backups/` dir gitignored; holds dated snapshots of `dcl-place:canvas:v1`.
- Pre-migration backup: `backups/canvas-20260902-162101.txt` (5,634 pixels, 33KB).
- Restore procedure: `backups/RESTORE.md`.
- Backup command: `npx sdk-commands storage scene get "dcl-place:canvas:v1" > backups/raw-XXXXX.log 2>&1`.

### Perf measurements (local, 100% saturation, 25,600 pixels)
- CRDT hydration: **274 ms** for a fully-saturated canvas
- CRDT total bytes over the wire: ~25 KB (100 tiles × 256 bytes)
- Server storm throughput: ~15,000 paints/sec (4 orders of magnitude over organic)
- Desktop FPS after hydration: 39.6 (25,600 mesh entities — unrelated to CRDT, this is the render ceiling)
- Storage blob size at 100%: 152 KB

### Production numbers (dclplace.dcl.eth, ~22% saturation)
- `hydrated 5634 cells (skipped 0), blob 33339B`
- 74 tile CRDT entities in memory (vs. 5,634 before)
- Subjective: "much much faster" (desktop), smooth on mobile
- Phase 3 (texture-bake LOD) is NOT needed for the current canvas

### Known caveat
Render-side cost is still linear in painted pixels (one plane entity per pixel).
At saturation that's 25,600 planes; desktop handles it, mobile handles it, but
if we ever move to a 32×32-per-tile canvas (102,400 pixels) we'd want to revisit
with Phase 3. For now this is documented and shelved.

---

## Previous session — Mobile HUD overhaul

### Native mobile on-screen buttons (`src/client/touchControls.ts` — new)
Reshapes DCL's fixed native button cluster via `TouchScreenControls`. Requires SDK 7.26.0+. No-op on desktop.
- **Priority stack** (fixed): `JUMP > POINTER > PRIMARY (E) > SECONDARY (F) > ACTION_3 > ACTION_4 > ACTION_5 > ACTION_6`. With ≤5 visible = no "+" overflow. We hide `IA_POINTER`, `IA_ACTION_5`, `IA_ACTION_6` → 5 visible: JUMP in center + 4 around it.
- **Mapping:** E → mute (icon tracks state, re-applied after each toggle); F → leaderboard (★ icon); slot 3 → spectator (eye icon, dispatch owned by `topDownCamera.ts` — don't double-handle); slot 4 → help ("?" icon).
- **The IA_POINTER trap:** binding a global action to `IA_POINTER` back-fires because ANY mobile UI tap (d-pad, zoom, swatches, paint) fires `IA_POINTER`. Learned by wiring spectator to it and having every UI interaction toggle the camera. Solution: hide the hand entirely, use `IA_ACTION_3` for spectator.
- **Star icon** (`assets/images/star3.png`) generated via PowerShell + `System.Drawing` (Segoe UI Symbol, 380pt, y=245). No stock trophy PNG existed in adjacent scenes. Renamed twice during dev (`leaderboard.png` → `star.png` → `star2.png` → `star3.png`) to bust the mobile texture cache — same-path replacement silently serves stale.
- **Top bar hidden on mobile** (`layer.topBar.tsx`): `if (isMobile()) return <UiEntity />`. Desktop bar unchanged.

### Spectator camera + input re-alignment (again)
Previous session rotated camera offset from `+X` to `-Z`; this changes what world axis is "up on screen" to **+Z up, +X right** (not +X up as originally computed). Realigned both input surfaces:
- **Drag** (`applyPanDelta`): `targetPos.x += dxPx * m; targetPos.z += -dyPx * m` (camera follows finger).
- **D-pad** (`layer.topDownPan.tsx`): up = `(0, +1)`, right = `(+1, 0)`, down = `(0, -1)`, left = `(-1, 0)`.

### Help panel mobile scaling
- Scale factor `s = 2` on mobile applied to width, padding, all child heights, all font sizes, and all margins (desktop `s = 1`).
- Mobile height explicitly tightened to 320 (raw `PANEL_H×2 = 400` left empty space).
- Vertically centered via `top = (720 - height) / 2` on mobile (top bar hidden so no offset needed).

### Leaderboard trim
- `MAX_ROWS: 12 → 10`; header "TOP PAINTERS" → "TOP 10 PAINTERS". Panel height auto-shrinks via the `HEADER_H + MAX_ROWS * ROW_H` formula. Server still tracks top 20.

### Mobile paint-button "click" ready hint
- When `ready === true` (cooldown fully drained) AND `isMobile()`, an absolutely-positioned centered `<b>click</b>` label overlays the paint button. Flips to black when the white swatch is selected (same contrast rule as the desktop `F` glyph). Nudged 6px up for optical center.

---

## Previous session — UX polish

### Spectator camera rotation (90° CCW)
Screen axes were inconsistent with world axes. Rotated the overhead view so **+X is up on screen, +Z is right**. Three touch-points:
- `src/client/topDownCamera.ts` — `applyPanDelta` sign flipped: `targetPos.x += -dyPx * m; targetPos.z += +dxPx * m` (camera-follows-finger).
- `src/client/topDownCamera.ts` — camera offset from directly-overhead moved from `+X` (`CAM_EAST_OFFSET = 3`) to `-Z` (`CAM_OFFSET_Z = -3`). Offset direction determines what world axis is "up" on screen; flipping to –Z produced the correct CCW rotation (initial +Z guess was CW, flipped).
- `src/client/ui/layers/layer.topDownPan.tsx` — d-pad up/down vectors flipped: up = `vx:+1`, down = `vx:-1`. Left/right unchanged (already matched +Z-right).
- **Discord snapshots unaffected** — server-side PNG encoder reads `paintState.cellIndex` directly, no camera dependency.

### Player spawn fixed
- `scene.json` spawn range updated to `x/z: [158, 162]` (center of the 320×320m scene).
- **The real bug:** `src/client/player.ts` was teleporting every player to `(32, 2, 56)` — hardcoded from the old 4×7 scene footprint. That teleport ran ~2s after load and overrode scene.json. Updated to `(160, 2, 160)` with camera target `(160, 2, 168)`.

### Snapshot ⬇ button removed
- Deleted `DownloadGlyph`, `onSnapshotClick`, the on-demand PanelButton, and the unused `room` import from `src/client/ui/layers/layer.topBar.tsx`.
- Top bar back to 4 buttons: spectator · mute · ★ leaderboard · ? help.
- Server-side auto-post to Discord every 5 min still runs; only the manual client trigger is gone.

### Cold-open loading splash
- New `src/client/ui/layers/layer.loadingSplash.tsx` — full-screen `assets/images/dclplace.png` overlay, ported from snowdrift's `layer.loadingSplash` (simplified: no cycle-rollover override since dcl/place has no rounds).
- Visible while `isRebuilding()` is true OR `<2500ms` since module load OR the tile cascade hasn't started yet (fast-client latch via `hasSeenRebuildStart`).
- Registered last in `src/client/ui/index.tsx` so it draws above everything.

### Hotkey + copy tweaks
- **E cycles palette backward** now (was forward). Wrap `1 → 8` instead of `8 → 1`. See `src/client/placeInput.ts`.
- **Help panel copy** rewritten in `src/client/ui/layers/layer.helpPanel.tsx`:
  - Title: "welcome to dclplace"
  - Subtitle: "a public drawing board"
  - 1. select a color form the pallete
  - 2. place 1 pixel every 1 second
  - 3. make art

---

## Previous session — Day 6 snapshot pipeline + first World deploy

### Discord snapshot pipeline (Day 6 ✅)
The canvas now backs itself up to a Discord channel automatically — the channel *is* the timelapse archive.

- **`src/server/snapshotDiscord.ts`** (new) — server-side PNG encoder + Discord webhook uploader.
  - Reads `paintState.cellIndex` directly (no CRDT round-trip), stamps into an RGB grid, 2× upscale → 640×640 PNG via the shared `pngEncoder`.
  - Multipart body assembled as `Uint8Array` — `TextEncoder` doesn't exist in the sandboxed server runtime, so `asciiBytes()` helper does ASCII-only encoding (captions kept ASCII on purpose).
  - Discord attachment CDN URLs are signed + expire in ~24h since late 2023 — that's fine for archive scraping (Discord API re-signs on `GET /messages`) but rules out using one URL as a long-lived in-world texture. Deferred for the in-world display board.
- **Auto-post every 5 min** if `snapshotDirty` — new flag in `paintState.ts` alongside `canvasDirty` (independent lifecycle: snapshot poster clears its own flag; canvas Storage flush clears the other). Idle canvas → zero posts.
- **Global 30s floor** + **per-user 60s floor** on manual posts prevent spam / rate-limit hits.
- **On-demand ⬇ button** in the top-bar → new `requestSnapshotPost` room message → server posts with `on-demand snapshot (by 0x…)` caption. Fire-and-forget, no ack; click sfx is the only feedback.
- Client's `src/client/paintSnapshot.ts` is now unused / dead code — was originally going to `openExternalUrl(dataUrl)` but DCL's sandbox strips `data:` URIs and redirects to the whitepaper. Kept the file in case we want per-client encode later.
- Webhook URL loaded from **`DISCORD_SNAPSHOT_WEBHOOK`** EnvVar. Unset = silently disabled (safe for local preview). Set via `npx sdk-commands storage env set DISCORD_SNAPSHOT_WEBHOOK --value "..."` — must be run **after** first deploy (Storage provisions per-World).

### First World deploy — `dclplace.dcl.eth`
- Added `worldConfiguration.name` to `scene.json`.
- Two case-sensitivity bugs hit deploy validation (Windows is case-insensitive, deploy server isn't): `assets/Images/dclplace.png` → `assets/images/dclplace.png` in both `scene.json` (`navmapThumbnail`) and `assets/scene/main.composite` (`thumbnail`).
- **First-deploy CDN warmup gotcha:** tile GLBs failed to load on first deploy (visible paint cells but no floor/collider). Reloading the World resolved it — CDN cache filled on second fetch. Design smell worth flagging: we're still using the canvas project's maze generator to place 400 tiles on a solid 20×20 grid; that's fragile. Future refactor: drop the maze machinery, spawn a plain grid of `tile-cross-full.glb` directly.

### Camera / mobile polish
- **Default spectator altitude** dropped 4 zoom-steps (40 m) closer so players open the top-down cam at pixel-scale, not whole-canvas: desktop `90 → 50`, mobile `70 → 30`. Both still above `CAM_ALTITUDE_MIN` (20).

### `.env` for local preview
- Added `.env` (gitignored already) with `DISCORD_SNAPSHOT_WEBHOOK` for local server. Same read path as the deployed server — `EnvVar.get(...)` transparently sources from either.

---

## 🆕 Previous session

### Commit 1 — `fix(palette): light-grey unpainted tiles + palette-seed collision`
The important fix. Traced the bug where painting white rendered as black on clients:
- Server's `internColor()` dedupes by exact color. `TEAM_COLORS[None]` was `Color4(1,1,1,1)` and interned at index 0, so when `seedPlacePalette` tried to intern `PLACE_PALETTE[6]` (also pure white) at index 7, it got aliased back to index 0. `PaletteEntry[7]` never received a valid color → clients had a stale/black replica overriding their local white seed.
- Fix: made `TEAM_COLORS[None]` a light grey (`#EAEAEA`). Now white is a unique color, gets its own PaletteEntry, syncs cleanly.
- Bonus UX win: unpainted tiles now visually differ from painted white, so players can see their placements.
- Client `NONE_MAT` fallback kept in sync with `TEAM_COLORS[None]`.
- No data migration needed — pixels already stored with `paletteIndex: 7` will now render correctly white.

### Commit 2 — `feat(ui): leaderboard panel, inline paint button, hotkeys, 1s cooldown, mobile polish`
The UX iteration:
- **Leaderboard layer** (`src/client/ui/layers/layer.leaderboard.tsx`) — slides down from top-center (same slot as help panel), reads `LeaderboardState` CRDT, renders top-12 with gold/silver/bronze rank tints. Sends one `requestLeaderboard` on open for immediate freshness.
- **Throttled server publish** — added `leaderboardDirty` flag in `src/server/leaderboard.ts` set by `incrementPaint` / `updateName`; new 1s tick in `src/server/server.ts` republishes if dirty. Constant ~1 write/s regardless of paint rate. Numbers: ~150 KB/s at 100 clients (12× cheaper than client polling).
- **Panel mutual exclusion** — opening leaderboard hides help panel and vice versa (both share TopCenter slot).
- **Paint button folded into color picker** — deleted standalone bottom-center cooldown pill; the picker layer now renders swatches + inline button in one row. Snowdrift `TorchButton` fuel-fill pattern ported (framed outer + inset percentage-sized inner bar), fill grows L→R with `flexDirection: row + justifyContent: flex-start`. Fill uses selected palette color.
- **F desktop hotkey** for paint, **E** to cycle color (wraps 8→1, plays UI click).
- **1s cooldown** (was 3s) — `PAINT_COOLDOWN_MS` in `src/shared/settings.ts`. Help panel copy updated.
- **Top-bar redesign** — added trophy button, added 2px white borders, gave `★`/`?` glyphs a small upward optical nudge, bumped mobile top margin 4→28 (buttons + both slide-down panels move together).
- **Mobile color picker + paint button** bottom margin raised 16→48 to clear on-screen controls.
- **Dead code removed** — `src/client/ui/layers/layer.cooldown.tsx` deleted.

---

## 🆕 Latest UI polish session

### Bottom bar
- **`E` glyph** centered on the currently-selected swatch (desktop only),
  white with black flip on the white swatch — mirrors the `F`-on-paint pattern.
- **Selection border** now includes `sel`/`unsel` in the swatch `key` so
  react-ecs remounts the entity on selection change; fixes a mobile bug
  where `borderWidth`/`borderColor` updates silently no-op'd on an
  already-mounted UiEntity.
- **Selection safety-net poll** — the cooldown system now also mirrors
  `getSelectedPaletteIndex()` into props every frame, so selection stays
  in sync even if the `subscribePlaceState` → `props.set` path fails.
- **Paint button fill overflow fix** — the absolute fill frame now uses
  explicit pixel `width/height = PAINT_BTN_W/H - PAINT_BORDER_W*2` at
  `position:{left:0,top:0}` instead of `100%`, which was measuring from
  the outer border-box and leaking past the bottom/right on mobile.
- **Mobile paint tap fix** — the absolute fill overlay was eating taps
  before they bubbled to the parent's `onMouseDown`. Duplicated the
  paint handler onto the fill frame so any tap inside the button fires.
- **Mobile paint button width** — 2× (96 → 192px) since there's no F key.

### Top bar
- **Hotkeys aligned left→right:** 1 spectator, 2 mute, 3 leaderboard, 4 help.
  Swapped leaderboard `IA_ACTION_6` → `IA_ACTION_5` and help `IA_ACTION_5`
  → `IA_ACTION_6`; mute (`IA_ACTION_4`) hotkey system registered inside
  `initAudio()`.
- **★ / ?** bumped larger (32/36 → 46/50) with 4px white border (matches
  the paint button frame). Desktop centers naturally; mobile applies
  `padBottom: 28` on the button parent to nudge the centered glyph up
  (compensates for the mobile UI DPI scale).

### Preview cursor
- **Pop-up-from-ground animation** — the preview cube grows from height 0
  to full over 180ms with an ease-out-back curve, bottom anchored at the
  tile plane so it rises out of the ground. `hideHighlight()` resets pop
  state so re-entering plays fresh. Wireframe edges scale with it.
- **Color match** — removed `emissiveColor` / `emissiveIntensity: 0.4`
  from the preview material. It was pushing the highlight brighter than
  the paint it was previewing (so the placed pixel looked "duller"). Now
  matches `paint.ts cellMaterialFromColor` exactly. Black wireframe
  still marks it as a preview.
- **Wireframe thickness** bumped 0.02m → 0.05m.

### Audio
- **Pop-on-any-paint** — `syncCellsFromCrdt()` now fires `playClaimSfx()`
  when any live paint arrives (yours or anyone else's). Gated by a
  `paintHydrated` flag so the initial persisted-canvas load stays silent,
  and coalesced to one pop per frame to avoid concurrent-painter spam.
- **Attack trim** — `playClaimSfx()` sets `currentTime: 0.05` to skip
  pop.mp3's leading silence so the transient hits at the moment of paint.

---

## ⚠️ Known gaps


- **Mobile paint tap sometimes no-ops (post-playtest).** Reported: player
  taps the paint button, nothing happens, no feedback. Two suspected
  causes stacked:
  1. `placeAtFeet()` (`src/client/placeInput.ts:259`) silently returns
     when `currentFeetCellId` is null (airborne gate, tile seam, feet
     raycast miss, or a tile with no paint cells due to the MASKS bug).
     No SFX, no visual — indistinguishable from a missed tap. Fix:
     play a "denied" click and briefly flash the paint button border
     red so the user knows the input registered.
  2. **Design fix — highlight is source of truth.** When the player
     stands on a tile seam, the preview highlight cube shows a specific
     cell (whichever the feet system snapped to). The paint action
     should ALWAYS place on that highlighted cell. Currently the paint
     path re-resolves `currentFeetCellId` independently and can come
     back null even while the highlight is displayed. Route
     `placeAtFeet()` through whatever cellId the highlight is currently
     rendering — one source of truth. This likely accounts for most of
     the "tapped and nothing happened" reports; the misclick-during-
     cooldown case is secondary.

- **Cooldown bar jumps backward mid-fill on mobile (post-playtest).**
  Reported: bar starts filling, nearly completes, snaps back near 0,
  refills again. Cause: `applyCooldownAck` in `src/client/placeState.ts`
  recomputes `serverSkewMs = serverNow - Date.now()` on EVERY ack. On
  mobile, network jitter of a few hundred ms between acks means each
  new sample gives a different skew, and `serverNowMs()` jumps by that
  delta — the cooldown-remaining calc jerks accordingly. Fix: smooth
  skew with an EMA (alpha ~0.1) seeded on the first ack, so single
  high-latency samples don't yank the clock. Optional upgrade: track
  min-observed-latency NTP-style.

- **Yellow palette color + white F glyph** = low contrast. Only white is special-cased to flip the F to black; yellow will look faint. Fix (if bothersome): compute perceived luminance from fill color and pick black/white automatically.
- **Legacy compat shims** (`team.ts`, `roundTiming.ts`, `Team.Red/Blue`) still present but inert. `TEAM_COLORS[Red]/[Blue]` alias `PLACE_PALETTE[0]/[1]` (blue/red — yes, backwards) — harmless since teams are unused.
- **`initPaintingSystem` is a no-op** — legacy walk-to-paint disabled.
- **Persistence is single-blob**, not chunked. Fine up to ~100k cells; watch for `[CanvasStorage] Storage.set returned false` if we scale past that.
- **Up to 30s of pixels lost on server crash** between flushes. No graceful-shutdown save hook.
- **`BAR_TOP_MB` is duplicated** across topBar, helpPanel, and leaderboard layers. Should extract to `src/client/ui/theme/settings.ts` next time we're in there.
- **Legacy `layer.version.tsx`** still renders — content review pending.

---

## 🧭 Architecture cheatsheet

```
src/index.ts             async isServer() branch (do NOT use sync isServer)
src/shared/
  messages.ts            placePixel, cooldownAck, joinRoster, updateName, requestLeaderboard
  palette.ts             8-color PLACE_PALETTE. TEAM_COLORS[None] = #EAEAEA
  settings.ts            PAINT_COOLDOWN_MS = 1000
  paintGrid.ts           cellId <-> cellKey (uint32) math + TILE_NETWORK_BASE
  paintSync.ts           syncEntity wiring (server-only writes)
  components.ts          PaintTile (packed byte array/tile), PaletteEntry, PaintCoverage, LeaderboardState
src/server/
  server.ts              handlers + cooldown map + 30s canvas flush + 1s leaderboard tick + snapshot auto-tick
  paintState.ts          applyPaintIndex, hydratePaintCell, allPaintedCells, snapshotDirty
  canvasStorage.ts       Storage.get/set for the eternal canvas
  leaderboard.ts         top-100 all-time + dirty flag + markLeaderboardDirty()
  snapshotDiscord.ts     server-side PNG encode + Discord webhook multipart upload
src/client/
  index.ts               boot orchestration + hotkey wiring (no more seed watcher)
  clientHandler.ts       joinRoster, updateName, cooldownAck receiver
  placeState.ts          selectedPaletteIndex + cooldown observable
  placeInput.ts          feet-tracker + highlight cube + placeAtFeet + F/E hotkeys
  paint.ts               spawnPaintCanvas (single floor GLB + 25,444 cells),
                         CRDT observer, worldToCellId (pure math on flat grid)
  topDownCamera.ts       spectator + pan camera
  ui/
    index.tsx            DUCK SetupUiComponentKit registration
    layers/
      layer.colorPicker  swatches + inline paint button (fuel-fill pattern)
      layer.leaderboard  slide-down top-12 panel
      layer.topBar       4 white-bordered buttons: spec, mute, ★, ?
      layer.helpPanel    slide-down 3-line rules
      layer.topDownPan   spectator drag catcher
      layer.loadingSplash gate = !paintTelemetry().paintHydrated (was: !isRebuilding())
    utils/
      leaderboard.ts     readLeaderboard() — CRDT reader used by the layer
assets/models/
  tile_floor.glb         The one and only floor mesh (320×320m at world origin).
```

### Solid-floor refactor cheat notes

- **Cell count:** 25,444 (was 25,600 full / 22,000 CROSS_MASK). Interior filled;
  outer-perimeter arms trimmed to fit floor GLB.
- **Trim rule** (paint.ts `cellOnFloor`): skip cells where
  (`tx=0 && col<LO`) | (`tx=W-1 && col>=HI`) | (`tz=0 && row<LO`) | (`tz=H-1 && row>=HI`),
  with `LO=3, HI=13` from the old corridor bounds.
- **Y positions:** floor GLB at (0,0,0), paint slabs at y = `0.275 * 2 = 0.55m`,
  walkable surface at y = `0.5 * 2 = 1.0m`. Preserved from the old tile GLBs so
  no vertical drift in the persisted canvas.
- **CellId compat:** interior cellIds are byte-identical to the pre-refactor
  format (`tx,tz,0:col,row`), so PaintTile CRDT hydration and canvasStorage
  restore work unchanged on the loadoptimization build.

### Key contracts
- **Client → Server:** `placePixel { cellId, paletteIndex: 1..8 }`, `requestLeaderboard {}` (fired once on panel open), `updateName { name }`, `joinRoster { userId }`
- **Server → Client (addressed):** `cooldownAck { accepted, nextAllowedAt, serverNow }`
- **Sync (CRDT, server-owned):** `PaintTile.cells` (byte-array, one per tile, dirty-flushed per tick), `PaletteEntry.color`, `PaintCoverage`, `LeaderboardState.json`
- **Server clock trust:** client stores `serverSkewMs = serverNow - Date.now()` from every ack.

---

## 🎯 Full roadmap (updated)

| Day | Milestone | Status |
|---|---|---|
| 1 | Scaffold + port canvas systems + palette + placePixel + cooldown | ✅ done |
| 2 | Client tap-to-place → placePixel end-to-end | ✅ done |
| 3 | Color picker + cooldown ring + DUCK UI + feet-based paint + palette v2 | ✅ done |
| 4 | Spectator / top-down camera + touch-control polish | ✅ camera done, mobile polish this session |
| 5 | Leaderboard UI + persistence tuning | ✅ done (this session) |
| 6 | Snapshot pipeline (PNG → Discord archive channel) | ✅ done this session (in-world board deferred — needs stable URL, Discord CDN signs+expires) |
| 7 | First mobile playtest, tune cooldown/palette | 🟡 partial — cooldown tuned to 1s, mobile margins verified, real playtest still open |
| 8 | Chunked canvas persistence | 🟡 single-blob live; chunked only needed past ~100k cells |
| 9 | Deploy to World, playtest, polish | 🟡 first deploy live at `dclplace.dcl.eth`, playtest + iterate remaining |
| 10 | README, DoraHacks submission, demo video | ⏳ (timelapse video from Discord archive is part of this) |

---

## 📋 Next up (suggested)

Pick one:

1. **Real mobile playtest on the deployed World.** UI is mobile-adjusted but nobody's touched it on an actual phone in-world. Look for tap-target issues, safe-area problems, picker overflow on narrow portrait viewports.
2. **Timelapse download script.** ~30-line Node/Python that pages Discord API (`GET /channels/{id}/messages`), downloads every attachment in order, runs `ffmpeg -framerate 24 -pattern_type glob -i 'snapshots/*.png' timelapse.mp4`. Needed for Day 10 demo video.
3. **Refactor maze → solid grid.** Rip the maze generator out entirely, spawn a plain 20×20 grid of `tile-cross-full.glb` directly. Faster, more reliable, no first-deploy GLB race. Small win.
4. **Chunked persistence.** Only necessary if we're worried about the demo overflowing single-blob storage. At current growth rate, we're not close.
5. **In-world snapshot display board.** Blocked on stable-URL hosting (Discord signs+expires). Needs Cloudflare R2 / Vercel Blob decision when we care.
6. **Yellow-swatch F contrast fix.** Small polish — compute luminance in `renderPaintButton` and auto-pick black/white for the F glyph.

---

## 🛠️ How to run

```bash
cd C:/Users/luke/appdata/roaming/creator-hub/scenes/dcl-place
npx sdk-commands build    # verify clean before making changes
npx sdk-commands start    # local preview (starts local Multiplayer Server automatically)
```

Server logs prefix with `[Server]`, client with `[Client]` / `[Place]`, persistence with `[CanvasStorage]`.

**Multiplayer testing locally:** open a second explorer window with
`decentraland://realm=http://127.0.0.1:8000&local-scene=true&debug=true&multi-instance=true`
and sign in with a different address.

---

## 🧠 Design decisions to remember

- **Permanence is the pitch.** No round resets, no daily wipes.
- **Server owns the clock.** Client never trusts `Date.now()` for cooldown.
- **Sparse CRDT.** Only painted cells cost anything.
- **Palette interned once.** All 8 colors seeded at boot into fixed indexes 1..8 so `PaintCell.index` is a single byte. **Never make the "unpainted" color equal any palette color** — internColor dedup will collide (this was the bug we just fixed).
- **Feet, not cursor.** Placement follows the avatar. Airborne is a no-op so nobody sky-paints.
- **Paint button IS the cooldown indicator.** "Button fully filled with your color = ready to paint." One visual, three signals (color, cooldown, action target).
- **Leaderboard publishes on a throttle, not per-paint.** Constant broadcast cost regardless of activity. Never publish on every `incrementPaint` — that scales badly with painter count.

---

## 📖 Read next in a new session

1. This file (you're here)
2. `docs/DESIGN.md` — concept, architecture, decisions
3. `src/client/ui/layers/layer.colorPicker.tsx` — the fused swatches + paint button layer
4. `src/client/ui/layers/layer.leaderboard.tsx` + `src/server/leaderboard.ts` — the leaderboard end-to-end pattern (dirty flag + throttled tick)
5. `src/shared/palette.ts` — the "unpainted color must be distinct" invariant

Good luck. 🎨
