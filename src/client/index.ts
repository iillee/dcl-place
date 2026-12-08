/**
 * client/index.ts — client runtime orchestrator (solid-floor edition).
 *
 * Boots the client-side modules in a controlled order. The floor and a
 * plain white mask are GLBs in the initial scene state. Paint cells are
 * not spawned until the player is inside the estate (see paint.ts).
 */

import { engine } from '@dcl/sdk/ecs'

import { initAudio } from 'src/client/audio'
import { initClientHandler } from 'src/client/clientHandler'
import { spawnCanvasPreview, startCanvasPreviewReveal } from 'src/client/canvasPreview'
import { initPaintNet, spawnPaintCanvas } from 'src/client/paint'
import { initFeetPaint, initPaintHotkey } from 'src/client/placeInput'
import { enteredOnFoot, initPlayerNet } from 'src/client/player'
import { setupUi } from 'src/client/ui'
import { setupTopDownCamera } from 'src/client/topDownCamera'
import { setupTouchControls } from 'src/client/touchControls'
import { dragPollSystem } from 'src/client/ui/layers/layer.topDownPan'
import { initHelpPanelHotkey, helpPanelLayer } from 'src/client/ui/layers/layer.helpPanel'
import { initLeaderboardHotkey } from 'src/client/ui/layers/layer.leaderboard'
import { isTopDownActive, toggleTopDownCamera } from 'src/client/topDownCamera'


// ─── setupClient — boot sequence ────────────────────────────────────
export async function setupClient(): Promise<void> {
	initAudio()

	// Cover the white floor first, then queue the live cells under it.
	// The reveal system is registered after the paint drain so it sees
	// the same frame's spawn progress.
	spawnCanvasPreview()
	spawnPaintCanvas()

	// Composite-lever scrubber. main.composite carries a decorative lever
	// entity from an earlier iteration; we strip it (and anything else
	// tagged with asset-packs::States) at runtime to avoid disturbing
	// interdependent asset-packs data in the composite file itself.
	engine.addSystem(() => {
		const statesComp = engine.getComponentOrNull('asset-packs::States')
		if (!statesComp) return
		for (const [entity] of engine.getEntitiesWith(statesComp)) {
			engine.removeEntity(entity)
		}
	})

	initFeetPaint()
	initPaintHotkey()

	engine.addSystem(dragPollSystem)

	initHelpPanelHotkey()
	initLeaderboardHotkey()

	setupTouchControls()

	initPaintNet()
	startCanvasPreviewReveal()
	initPlayerNet()

	initClientHandler()

	setupTopDownCamera()

	setupUi()

	// ─── Welcome flow ────────────────────────────────────────────────
	let welcomeTimer = 0
	let welcomeDone  = false
	const WELCOME_DELAY = 3.0
	engine.addSystem((dt: number) => {
		if (welcomeDone) return
		welcomeTimer += dt
		if (welcomeTimer < WELCOME_DELAY) return
		welcomeDone = true
		// Walk-on visitors are already looking at the board from the path
		// they came in on. Yanking them into the overhead camera is for
		// people who spawned on the center pad (World portal / jump-in).
		if (enteredOnFoot()) return
		if (!isTopDownActive()) toggleTopDownCamera()
		if (helpPanelLayer.visibility.isHidden) helpPanelLayer.show()
	})
}
