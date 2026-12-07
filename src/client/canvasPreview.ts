/**
 * canvasPreview.ts — the board people see before the live cells exist.
 *
 * Walk-up visitors currently stare at the floor GLB's white quad until
 * PaintTile bytes arrive and ~25k cell entities finish spawning (300 per
 * frame, so mobile doesn't drop them). This module puts one textured
 * plane over that quad immediately, then fades it out once the live grid
 * underneath is complete.
 *
 * The same plane is also authored in assets/scene/main.composite, so the
 * explorer can draw it from the scene's initial state — before main()
 * runs and before the platform loading screen would otherwise reveal a
 * blank floor. Code adopts that entity when the runtime starts. If it
 * isn't there (stale crdt), we spawn the same plane ourselves.
 *
 * The texture is assets/images/canvas-preview.png (1024², the renderer
 * cap). Refresh it with scripts/bake-canvas-preview.mjs. An https URL
 * would also work as a Material texture — http is rejected, and Discord
 * snapshot links expire — but nothing hosts a stable "latest canvas" URL,
 * and the SDK cannot build a texture out of CRDT bytes. The bundled PNG
 * is the picture until the live cells take over.
 *
 * Geometry (keep in sync with the composite entity "Canvas Preview"):
 *   The floor GLB's white quad is the paintable area, world X/Z 6..314,
 *   Y = 0.5. Paint slabs sit at Y ≈ 0.56 (top 0.57). This plane is 308m
 *   on a side, centered at (160, 0.61, 160), so it hides the white quad
 *   and the slabs. The feet highlight still pokes through (it tops out
 *   near 0.65) so the cursor stays readable during the cover.
 *   Rotation is -90° on X: the primitive plane faces +Z, and that face
 *   becomes the top. UVs put image-up on +Z (north), image-right on +X.
 */

import {
	engine,
	Entity,
	Material,
	MaterialTransparencyMode,
	MeshRenderer,
	Name,
	TextureFilterMode,
	TextureWrapMode,
	Transform,
} from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'

import { isApplyingHydration, isSpawningCanvas, paintTelemetry } from 'src/client/paint'

export const CANVAS_PREVIEW_SRC = 'assets/images/canvas-preview.png'
export const CANVAS_PREVIEW_NAME = 'Canvas Preview'

/** Paintable span of the floor quad, meters. 160 cells minus 3 trimmed on each edge, × 2m. */
const PREVIEW_SIZE = 308
const PREVIEW_Y = 0.61
const PREVIEW_CENTER = 160

/**
 * North face, then south face. After the -90° X rotation the north face
 * points up. V=1 is the top of the image and lands on +Z (north).
 */
const PREVIEW_UVS = [
	0, 1, 1, 1, 1, 0, 0, 0,
	1, 1, 0, 1, 0, 0, 1, 0,
]

const REVEAL_SEC = 0.9

let preview: Entity | null = null
let phase: 'cover' | 'fade' | 'done' = 'cover'
let fadeT = 0

/** True until the live grid has faded in. HUD layers stay hidden on this. */
export function isCanvasCovering(): boolean {
	return phase !== 'done'
}

function applyCoverMaterial(alpha: number): void {
	if (preview === null) return
	const fading = alpha < 0.999
	// Fresh object every call. Sharing one MaterialInfo across setPbrMaterial
	// blanks the canvas on mobile; this is a single plane, but the same rule.
	Material.setPbrMaterial(preview, {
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
		transparencyMode: fading
			? MaterialTransparencyMode.MTM_ALPHA_BLEND
			: MaterialTransparencyMode.MTM_OPAQUE,
	})
}

function placePreview(entity: Entity): void {
	Transform.createOrReplace(entity, {
		position: Vector3.create(PREVIEW_CENTER, PREVIEW_Y, PREVIEW_CENTER),
		rotation: Quaternion.fromEulerDegrees(-90, 0, 0),
		scale: Vector3.create(PREVIEW_SIZE, PREVIEW_SIZE, 1),
	})
	MeshRenderer.setPlane(entity, PREVIEW_UVS)
	applyCoverMaterial(1)
}

function findAuthoredPreview(): Entity | null {
	// The composite can't carry core-schema::Name through this SDK's
	// composite compiler, so the authored plane is the only plane in the
	// initial state. Feet highlights are boxes and are created later.
	for (const [entity, name] of engine.getEntitiesWith(Name)) {
		if (name.value === CANVAS_PREVIEW_NAME) return entity
	}
	for (const [entity, mesh] of engine.getEntitiesWith(MeshRenderer)) {
		if (mesh.mesh?.$case === 'plane') return entity
	}
	return null
}

/**
 * Show the board immediately. Adopts the composite entity when the
 * initial scene state already has one, so we don't stack two planes.
 */
export function spawnCanvasPreview(): void {
	if (preview !== null) return
	const authored = findAuthoredPreview()
	if (authored !== null) {
		preview = authored
		placePreview(authored)
		console.log('[Place] canvas preview adopted from scene state')
		return
	}
	const entity = engine.addEntity()
	Name.create(entity, { value: CANVAS_PREVIEW_NAME })
	preview = entity
	placePreview(entity)
	console.log('[Place] canvas preview spawned (no authored plane)')
}

function liveGridReady(): boolean {
	const t = paintTelemetry()
	return t.paintHydrated && !isApplyingHydration() && !isSpawningCanvas()
}

function previewSystem(dt: number): void {
	if (phase === 'done' || preview === null) return
	if (phase === 'cover') {
		if (!liveGridReady()) return
		phase = 'fade'
		console.log('[Place] canvas preview fading into the live grid')
	}
	fadeT += dt
	const u = Math.min(1, fadeT / REVEAL_SEC)
	// Smoothstep, so the sheet doesn't pop off on the last frame.
	const eased = u * u * (3 - 2 * u)
	const alpha = 1 - eased
	if (u >= 1) {
		phase = 'done'
		MeshRenderer.deleteFrom(preview)
		Material.deleteFrom(preview)
		console.log('[Place] canvas preview removed — live grid is showing')
		return
	}
	applyCoverMaterial(alpha)
}

/** Register after the paint drain system so the ready-check sees this frame's spawn. */
export function startCanvasPreviewReveal(): void {
	engine.addSystem(previewSystem)
}
