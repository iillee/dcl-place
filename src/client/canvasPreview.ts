/**
 * canvasPreview.ts — full-field mask over the floor while models and
 * paint cells load.
 *
 * The first in-world test showed a tiny framed rectangle on an otherwise
 * white floor. The crdt did carry a scale of 308 on a primitive plane;
 * the explorer still drew that plane at 1×1. The mask is now a GLB whose
 * vertices are already 320×320m (the whole tile field) and which uses the
 * same node transform as tile_floor.glb, so it sits on the floor the
 * model already occupies, a few centimeters above the paint slabs.
 *
 * Both GLBs live in main.composite, so they start loading before main()
 * runs. The mask comes off only when every GLB has reported finished
 * (or been given up on) AND the live cells have finished spawning.
 * A failed GLB is retried a few times, then given up, so the mask cannot
 * stay forever.
 */

import {
	engine,
	Entity,
	GltfContainer,
	GltfContainerLoadingState,
	GltfNodeModifiers,
	Material,
	MaterialTransparencyMode,
	TextureFilterMode,
	TextureWrapMode,
} from '@dcl/sdk/ecs'
import { Color4 } from '@dcl/sdk/math'

import { isApplyingHydration, isSpawningCanvas, paintTelemetry } from 'src/client/paint'

export const CANVAS_PREVIEW_SRC = 'assets/images/canvas-preview.png'
export const CANVAS_MASK_SRC = 'assets/models/canvas_mask.glb'

// Matches decentraland.sdk.components.LoadingState.
const GLB_LOADING = 1
const GLB_NOT_FOUND = 2
const GLB_ERROR = 3
const GLB_FINISHED = 4

const RETRY_LIMIT = 3
const RETRY_GAP_SEC = 1.5
const GLB_GIVE_UP_SEC = 15
const REVEAL_SEC = 0.9

type Track = {
	src: string
	retries: number
	wait: number
	gaveUp: boolean
	recreate: boolean
	visible: number
	invisible: number
}

let mask: Entity | null = null
let phase: 'cover' | 'fade' | 'done' = 'cover'
let fadeT = 0
const tracks = new Map<Entity, Track>()

/** True until the mask has finished fading. HUD layers stay hidden on this. */
export function isCanvasCovering(): boolean {
	return phase !== 'done'
}

function isMaskSrc(src: string): boolean {
	return src.endsWith('canvas_mask.glb')
}

function findMask(): Entity | null {
	for (const [entity, gltf] of engine.getEntitiesWith(GltfContainer)) {
		if (typeof gltf.src === 'string' && isMaskSrc(gltf.src)) return entity
	}
	return null
}

/**
 * The composite already places the mask. Spawn one only when that entity
 * is missing, so a stale scene file still covers the floor once the
 * script starts.
 */
export function spawnCanvasPreview(): void {
	if (mask !== null) return
	const authored = findMask()
	if (authored !== null) {
		mask = authored
		console.log('[Place] canvas mask adopted from scene state')
		return
	}
	const entity = engine.addEntity()
	GltfContainer.create(entity, {
		src: CANVAS_MASK_SRC,
		visibleMeshesCollisionMask: 0,
		invisibleMeshesCollisionMask: 0,
	})
	mask = entity
	console.log('[Place] canvas mask spawned (not in scene state)')
}

function syncTracks(): void {
	const live = new Set<Entity>()
	for (const [entity, gltf] of engine.getEntitiesWith(GltfContainer)) {
		if (typeof gltf.src !== 'string' || gltf.src.length === 0) continue
		live.add(entity)
		const existing = tracks.get(entity)
		if (existing) {
			existing.src = gltf.src
		} else {
			tracks.set(entity, {
				src: gltf.src,
				retries: 0,
				wait: 0,
				gaveUp: false,
				recreate: false,
				visible: gltf.visibleMeshesCollisionMask ?? 0,
				invisible: gltf.invisibleMeshesCollisionMask ?? 0,
			})
		}
	}
	for (const entity of [...tracks.keys()]) {
		if (live.has(entity)) continue
		// A retry deletes the component for one frame. Keep that record
		// so the recreate still happens and the retry count survives.
		if (tracks.get(entity)?.recreate) continue
		if (entity === mask) continue
		tracks.delete(entity)
	}
}

function reloadGlb(entity: Entity, track: Track): void {
	const current = GltfContainer.getOrNull(entity)
	if (current) {
		track.visible = current.visibleMeshesCollisionMask ?? track.visible
		track.invisible = current.invisibleMeshesCollisionMask ?? track.invisible
		track.src = current.src
	}
	GltfContainer.deleteFrom(entity)
	track.recreate = true
}

function finishRecreate(entity: Entity, track: Track): void {
	GltfContainer.create(entity, {
		src: track.src,
		visibleMeshesCollisionMask: track.visible,
		invisibleMeshesCollisionMask: track.invisible,
	})
	track.recreate = false
	console.log(`[Place] reloaded ${track.src}`)
}

/**
 * One GLB is settled when the renderer says it finished, or when we have
 * given up after retries / a timeout. Giving up is what stops a missing
 * model from pinning the mask in place.
 */
function stepGlb(entity: Entity, track: Track, dt: number): boolean {
	if (track.gaveUp) return true
	if (track.recreate) {
		finishRecreate(entity, track)
		return false
	}
	const state = GltfContainerLoadingState.getOrNull(entity)
	const current = state ? state.currentState : 0
	if (current === GLB_FINISHED) return true

	track.wait += dt
	const failed = current === GLB_NOT_FOUND || current === GLB_ERROR
	if (failed) {
		if (track.retries < RETRY_LIMIT) {
			if (track.wait < RETRY_GAP_SEC) return false
			track.retries++
			track.wait = 0
			console.log(`[Place] glb ${track.src} state ${current}, retry ${track.retries}`)
			reloadGlb(entity, track)
			return false
		}
		track.gaveUp = true
		console.log(`[Place] glb ${track.src} failed after ${track.retries} retries — mask will not wait on it`)
		return true
	}
	if (track.wait >= GLB_GIVE_UP_SEC && current !== GLB_LOADING) {
		track.gaveUp = true
		console.log(`[Place] glb ${track.src} still state ${current} after ${GLB_GIVE_UP_SEC}s — continuing`)
		return true
	}
	if (track.wait >= GLB_GIVE_UP_SEC && current === GLB_LOADING) {
		track.gaveUp = true
		console.log(`[Place] glb ${track.src} stuck loading — continuing`)
		return true
	}
	return false
}

function glbsSettled(dt: number): boolean {
	syncTracks()
	let ready = true
	for (const [entity, track] of tracks) {
		if (!stepGlb(entity, track, dt)) ready = false
	}
	return ready && tracks.size > 0
}

function tilesSettled(): boolean {
	const t = paintTelemetry()
	return t.paintHydrated && !isApplyingHydration() && !isSpawningCanvas()
}

function applyFade(alpha: number): void {
	if (mask === null) return
	// Fresh material object every call. Sharing one across setPbr calls
	// blanks meshes on mobile; this is a single override, same rule.
	GltfNodeModifiers.createOrReplace(mask, {
		modifiers: [{
			path: '',
			castShadows: false,
			material: {
				material: {
					$case: 'pbr',
					pbr: {
						texture: Material.Texture.Common({
							src: CANVAS_PREVIEW_SRC,
							filterMode: TextureFilterMode.TFM_BILINEAR,
							wrapMode: TextureWrapMode.TWM_CLAMP,
						}),
						albedoColor: Color4.create(1, 1, 1, alpha),
						roughness: 1,
						metallic: 0,
						specularIntensity: 0,
						castShadows: false,
						transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
					},
				},
			},
		}],
	})
}

function removeMask(): void {
	if (mask === null) return
	GltfNodeModifiers.deleteFrom(mask)
	GltfContainer.deleteFrom(mask)
	tracks.delete(mask)
	console.log('[Place] canvas mask removed — live grid is showing')
}

function previewSystem(dt: number): void {
	if (phase === 'done') return
	if (phase === 'cover') {
		const modelsReady = glbsSettled(dt)
		const cellsReady = tilesSettled()
		if (!modelsReady || !cellsReady || mask === null) return
		phase = 'fade'
		console.log('[Place] canvas mask fading — models and tiles are ready')
	}
	fadeT += dt
	const u = Math.min(1, fadeT / REVEAL_SEC)
	const eased = u * u * (3 - 2 * u)
	if (u >= 1) {
		phase = 'done'
		removeMask()
		return
	}
	applyFade(1 - eased)
}

/** Register after the paint drain so the tile check sees this frame's spawn. */
export function startCanvasPreviewReveal(): void {
	engine.addSystem(previewSystem)
}
