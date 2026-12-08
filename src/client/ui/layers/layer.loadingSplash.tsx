/**
 * layer.loadingSplash.tsx — HUD gate while the walk-up board is still a cover.
 *
 * This used to be a full-screen poster (assets/images/dclplace.png) held
 * for at least 2.5s plus the whole cell spawn. That curtain is what
 * walk-on visitors saw the moment the platform loading screen lifted:
 * the 3D board they had been approaching disappeared behind a 2D image.
 *
 * The cover is now the canvas preview plane (see canvasPreview.ts). It
 * hides the cell pop-in in the world, then fades out. This layer no
 * longer draws anything. `isSplashActive` stays the switch the other
 * HUD layers already check, so the paint bar and panels wait until the
 * live grid is actually on screen — and a live paint cannot bring the
 * gate back, because the preview phase latches to "done".
 */

import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'

import { Layer, ZoneType } from '@stom66/dcl-ui-component-kit'

import { isCanvasCovering } from 'src/client/canvasPreview'


/**
 * True while the preview sheet is still up. Other UI layers return an
 * empty entity for this whole window so mobile chrome doesn't bleed
 * through before the board is editable.
 */
export function isSplashActive(): boolean {
	return isCanvasCovering()
}


class LoadingSplashLayer extends Layer {
	constructor() {
		super({
			id  : 'loadingSplash',
			zone: ZoneType.FullScreen,
		})
	}

	body() {
		// The world stays visible. The preview plane is the loading state.
		return <UiEntity />
	}
}


export const loadingSplashLayer = new LoadingSplashLayer()
