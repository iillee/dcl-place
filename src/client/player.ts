/**
 * player.ts — player-avatar side effects.
 *
 * Owns the initial spawn correction. Portal arrivals (center pad) are
 * moved onto the pad ~2s after boot if they didn't land there. People
 * who walked in from a neighboring parcel are left where they entered.
 * Requires ALLOW_TO_MOVE_PLAYER_INSIDE_SCENE (declared in scene.json).
 */

import { engine, Transform } from '@dcl/sdk/ecs'
import { movePlayerTo } from '~system/RestrictedActions'

// Scene is 20 parcels x 20 parcels (320m x 320m). Spawn at the geometric
// centre. If the scene footprint changes, update these coordinates too or
// movePlayerTo will silently fail with "Position is out of scene" and the
// player will stay stranded wherever the client dropped them.
const SPAWN_POSITION      = { x: 160, y: 2, z: 160 }
const SPAWN_CAMERA_TARGET = { x: 160, y: 2, z: 168 }

/**
 * True when the player is clearly not on the center spawn pad — they
 * walked onto the scene from a neighboring parcel. The pad itself is a
 * 4m box at (160, 160); 48m still counts as "spawned in the middle"
 * (a portal player who takes a few steps) and rejects a west-edge entry,
 * which is ~160m from center. An all-zero transform is treated as "not
 * yet reported", not as a walk-on, so the center teleport still runs.
 */
export function enteredOnFoot(): boolean {
  const t = Transform.getOrNull(engine.PlayerEntity)
  if (!t) return false
  const { x, y, z } = t.position
  if (x === 0 && y === 0 && z === 0) return false
  const dx = x - SPAWN_POSITION.x
  const dz = z - SPAWN_POSITION.z
  return dx * dx + dz * dz > 48 * 48
}

function teleportHome(): void {
  // Fire-and-forget: movePlayerTo can reject if the player has moved
  // to another scene, and there's nothing useful to do about it.
  movePlayerTo({
    newRelativePosition: SPAWN_POSITION,
    cameraTarget: SPAWN_CAMERA_TARGET,
  }).catch(() => {})
}

export function initPlayerNet(): void {
  // Initial spawn-in: give the canvas ~2s to load, then plant the player
  // on the centre.
  let elapsed = 0
  let done = false
  const INIT_DELAY = 2
  engine.addSystem((dt: number) => {
    if (done) return
    elapsed += dt
    if (elapsed < INIT_DELAY) return
    done = true
    // Someone who walked in from the plaza should stay on the edge they
    // entered. The center teleport is only the safety net for a portal
    // spawn that didn't land on the pad.
    if (enteredOnFoot()) return
    teleportHome()
  })
}
