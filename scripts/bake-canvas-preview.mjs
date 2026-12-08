#!/usr/bin/env node
/**
 * bake-canvas-preview.mjs — build the walk-up canvas texture.
 *
 * Decentraland will not display a texture larger than 1024, and both sides
 * must be powers of two. The live canvas is 160×160 cells (the outer 3 on
 * each edge are not paintable), so this writes a 1024×1024 PNG of the inner
 * 154×154 and the scene maps it onto the floor.
 *
 *   node scripts/bake-canvas-preview.mjs                 # designed stand-in
 *   node scripts/bake-canvas-preview.mjs snapshot.png    # from a canvas PNG
 *   node scripts/bake-canvas-preview.mjs --check         # mapping self-test
 *
 * Also rewrites assets/models/canvas_mask.glb with that PNG embedded.
 * The mask mesh is 320×320m in its vertices. A scaled primitive plane
 * draws at 1×1 in the explorer, which is why the mask is a GLB.
 *
 * Snapshot layout matches the server encoder in snapshotDiscord.ts:
 *   image left  = west  (low world X)
 *   image top   = north (high world Z)
 * The file may be any size; it is treated as the full 160×160 cell canvas,
 * including the unpaintable margin. Nearest-neighbor keeps pixels crisp.
 *
 * Why a file, not a remote image: SDK7 does accept https texture URLs
 * (http is rejected), but Discord's snapshot links expire in about a day
 * and there is no stable public URL for the latest PNG. The scene also
 * cannot turn CRDT bytes into a texture at runtime. This file is the
 * fallback, refreshed whenever you want the walk-up view to match the board.
 */
import { crc32, deflateSync, inflateSync } from 'node:zlib'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = resolve(ROOT, 'assets/images/canvas-preview.png')
const MASK_GLB = resolve(ROOT, 'assets/models/canvas_mask.glb')

const SIZE = 1024
const FULL = 160
const INSET = 3
const CELLS = FULL - INSET * 2 // 154 paintable cells on a side

const PALETTE = [
	[0x6a, 0x99, 0xfc], // blue   — north edge
	[0xff, 0x75, 0x77], // red    — south edge
	[0xff, 0xd6, 0x6a], // yellow — east edge
	[0x7e, 0xd5, 0x96], // green  — west edge
	[0xb7, 0x94, 0xf4], // purple
	[0xff, 0xb2, 0x6a], // orange
	[0xff, 0xff, 0xff], // white
	[0x1a, 0x1a, 0x1a], // black
]
const PAPER_A = [0xef, 0xef, 0xef]
const PAPER_B = [0xe4, 0xe4, 0xe4]
const GRID = [0xd4, 0xd4, 0xd4]
const MAJOR = [0xb8, 0xb8, 0xb8]

function paeth(a, b, c) {
	const p = a + b - c
	const pa = Math.abs(p - a)
	const pb = Math.abs(p - b)
	const pc = Math.abs(p - c)
	if (pa <= pb && pa <= pc) return a
	if (pb <= pc) return b
	return c
}

function encodePngRgb(w, h, rgb) {
	const raw = Buffer.alloc((w * 3 + 1) * h)
	let o = 0
	for (let y = 0; y < h; y++) {
		raw[o++] = 0
		const row = y * w * 3
		for (let i = 0; i < w * 3; i++) raw[o++] = rgb[row + i]
	}
	const ihdr = Buffer.alloc(13)
	ihdr.writeUInt32BE(w, 0)
	ihdr.writeUInt32BE(h, 4)
	ihdr[8] = 8
	ihdr[9] = 2
	const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
	return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}

function chunk(type, data) {
	const len = Buffer.alloc(4)
	len.writeUInt32BE(data.length)
	const typeB = Buffer.from(type)
	const crcB = Buffer.alloc(4)
	crcB.writeUInt32BE(crc32(Buffer.concat([typeB, data])) >>> 0)
	return Buffer.concat([len, typeB, data, crcB])
}

function decodePng(buf) {
	const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
	if (!buf.subarray(0, 8).equals(sig)) throw new Error('not a png')
	let off = 8
	let w = 0
	let h = 0
	let colorType = -1
	let bitDepth = 0
	let interlace = 0
	const idats = []
	while (off + 8 <= buf.length) {
		const len = buf.readUInt32BE(off)
		off += 4
		const type = buf.subarray(off, off + 4).toString()
		off += 4
		const data = buf.subarray(off, off + len)
		off += len
		off += 4
		if (type === 'IHDR') {
			w = data.readUInt32BE(0)
			h = data.readUInt32BE(4)
			bitDepth = data[8]
			colorType = data[9]
			interlace = data[12]
		} else if (type === 'IDAT') {
			idats.push(data)
		} else if (type === 'IEND') break
	}
	if (bitDepth !== 8) throw new Error(`only 8-bit pngs are supported (got ${bitDepth})`)
	if (interlace !== 0) throw new Error('interlaced pngs are not supported')
	const channels = colorType === 2 ? 3 : colorType === 6 ? 4 : colorType === 0 ? 1 : 0
	if (!channels) throw new Error(`unsupported png color type ${colorType}`)
	const inflated = inflateSync(Buffer.concat(idats))
	const stride = w * channels
	const out = new Uint8Array(w * h * 3)
	let src = 0
	const prev = new Uint8Array(stride)
	for (let y = 0; y < h; y++) {
		const filter = inflated[src++]
		const recon = new Uint8Array(stride)
		for (let i = 0; i < stride; i++) {
			const v = inflated[src++]
			const left = i >= channels ? recon[i - channels] : 0
			const up = prev[i]
			const ul = i >= channels ? prev[i - channels] : 0
			let val
			if (filter === 0) val = v
			else if (filter === 1) val = (v + left) & 255
			else if (filter === 2) val = (v + up) & 255
			else if (filter === 3) val = (v + ((left + up) >> 1)) & 255
			else if (filter === 4) val = (v + paeth(left, up, ul)) & 255
			else throw new Error(`bad png filter ${filter}`)
			recon[i] = val
		}
		prev.set(recon)
		for (let x = 0; x < w; x++) {
			const o = (y * w + x) * 3
			if (channels === 1) {
				out[o] = out[o + 1] = out[o + 2] = recon[x]
			} else {
				const s = x * channels
				out[o] = recon[s]
				out[o + 1] = recon[s + 1]
				out[o + 2] = recon[s + 2]
			}
		}
	}
	return { w, h, rgb: out }
}

/** Pixel center → fractional world-cell coordinate on the full 160 grid. */
function pixelToWorldCell(px, py) {
	const u = (px + 0.5) / SIZE
	const v = (py + 0.5) / SIZE
	return {
		worldX: INSET + u * CELLS,
		worldZ: INSET + (1 - v) * CELLS,
	}
}

function paint(rgb, i, c) {
	rgb[i] = c[0]
	rgb[i + 1] = c[1]
	rgb[i + 2] = c[2]
}

function renderDesigned() {
	const rgb = new Uint8Array(SIZE * SIZE * 3)
	for (let py = 0; py < SIZE; py++) {
		for (let px = 0; px < SIZE; px++) {
			const { worldX, worldZ } = pixelToWorldCell(px, py)
			const ix = Math.min(CELLS - 1, Math.max(0, Math.floor(worldX) - INSET))
			const iz = Math.min(CELLS - 1, Math.max(0, Math.floor(worldZ) - INSET))
			let color = (ix + iz) % 2 === 0 ? PAPER_A : PAPER_B
			const xStart = Math.floor(ix * SIZE / CELLS)
			const zFromNorth = CELLS - 1 - iz
			const yStart = Math.floor(zFromNorth * SIZE / CELLS)
			const onGrid = px === xStart || py === yStart
			if (onGrid) {
				const major = (INSET + ix) % 16 === 0 || (INSET + iz) % 16 === 0
				color = major ? MAJOR : GRID
			}
			// Small registration cross so the middle reads as a board, not a void.
			const dx = Math.abs(ix - 76)
			const dz = Math.abs(iz - 76)
			if ((dx <= 1 && dz <= 4) || (dz <= 1 && dx <= 4)) color = PALETTE[7]
			// Compass frame. North is the top of the file (+Z once the plane is laid flat).
			if (iz === CELLS - 1) color = PALETTE[0]
			else if (iz === 0) color = PALETTE[1]
			else if (ix === CELLS - 1) color = PALETTE[2]
			else if (ix === 0) color = PALETTE[3]
			paint(rgb, (py * SIZE + px) * 3, color)
		}
	}
	return rgb
}

function renderSnapshot(src) {
	const rgb = new Uint8Array(SIZE * SIZE * 3)
	for (let py = 0; py < SIZE; py++) {
		for (let px = 0; px < SIZE; px++) {
			const { worldX, worldZ } = pixelToWorldCell(px, py)
			const sx = Math.min(src.w - 1, Math.max(0, Math.floor((worldX / FULL) * src.w)))
			const sy = Math.min(src.h - 1, Math.max(0, Math.floor(((FULL - worldZ) / FULL) * src.h)))
			const s = (sy * src.w + sx) * 3
			const d = (py * SIZE + px) * 3
			rgb[d] = src.rgb[s]
			rgb[d + 1] = src.rgb[s + 1]
			rgb[d + 2] = src.rgb[s + 2]
		}
	}
	return rgb
}

/**
 * Full-field mask mesh. The explorer draws a primitive plane at 1×1 even
 * when its transform scale says 308, which is why the first deploy showed
 * a tiny rectangle. This GLB stores the 320×320 quad in its vertices and
 * uses the same node transform as tile_floor.glb, so it lands on the floor
 * the floor model already uses. The texture is embedded (1024² PNG).
 */
function buildMaskGlb(png) {
	const HALF = 160
	const Z = -0.64
	const corners = [
		[-HALF, HALF, Z],
		[-HALF, -HALF, Z],
		[HALF, HALF, Z],
		[HALF, -HALF, Z],
	]
	const posBytes = Buffer.alloc(48)
	const nrmBytes = Buffer.alloc(48)
	const uvBytes = Buffer.alloc(32)
	for (let i = 0; i < 4; i++) {
		const [x, y, z] = corners[i]
		posBytes.writeFloatLE(x, i * 12)
		posBytes.writeFloatLE(y, i * 12 + 4)
		posBytes.writeFloatLE(z, i * 12 + 8)
		nrmBytes.writeFloatLE(0, i * 12)
		nrmBytes.writeFloatLE(0, i * 12 + 4)
		nrmBytes.writeFloatLE(-1, i * 12 + 8)
		// Same mapping the floor GLB's node uses once the loader flips X:
		// worldX = 160 - localX, worldZ = 160 + localY. Image top is north.
		const u = (160 - x) / 320
		const v = 1 - (160 + y) / 320
		uvBytes.writeFloatLE(u, i * 8)
		uvBytes.writeFloatLE(v, i * 8 + 4)
	}
	// Same winding as the floor's white quad, which faces up in-world.
	const indices = [3, 1, 0, 3, 0, 2]
	const idxBytes = Buffer.alloc(12)
	indices.forEach((n, i) => idxBytes.writeUInt16LE(n, i * 2))

	const parts = []
	let offset = 0
	const views = []
	for (const part of [posBytes, nrmBytes, uvBytes, idxBytes, png]) {
		const pad = (4 - (offset % 4)) % 4
		if (pad) {
			parts.push(Buffer.alloc(pad))
			offset += pad
		}
		views.push({ byteOffset: offset, byteLength: part.length })
		parts.push(part)
		offset += part.length
	}
	let bin = Buffer.concat(parts)
	if (bin.length % 4) bin = Buffer.concat([bin, Buffer.alloc(4 - (bin.length % 4))])

	const json = {
		asset: { version: '2.0', generator: 'dcl-place bake-canvas-preview' },
		scene: 0,
		scenes: [{ nodes: [0] }],
		nodes: [{
			name: 'mask',
			mesh: 0,
			rotation: [0.7071068286895752, 0, 0, 0.7071068286895752],
			translation: [-160, 0, 160],
		}],
		meshes: [{
			name: 'mask',
			primitives: [{
				attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 },
				indices: 3,
				material: 0,
			}],
		}],
		materials: [{
			name: 'mask',
			doubleSided: true,
			pbrMetallicRoughness: {
				baseColorFactor: [1, 1, 1, 1],
				metallicFactor: 0,
				roughnessFactor: 1,
				baseColorTexture: { index: 0 },
			},
		}],
		textures: [{ sampler: 0, source: 0 }],
		samplers: [{ wrapS: 33071, wrapT: 33071, magFilter: 9729, minFilter: 9729 }],
		images: [{ mimeType: 'image/png', bufferView: 4 }],
		bufferViews: views.map((v, i) => ({
			buffer: 0,
			byteOffset: v.byteOffset,
			byteLength: v.byteLength,
			...(i < 4 ? { target: i === 3 ? 34963 : 34962 } : {}),
		})),
		accessors: [
			{
				bufferView: 0, componentType: 5126, count: 4, type: 'VEC3',
				min: [-HALF, -HALF, Z], max: [HALF, HALF, Z],
			},
			{ bufferView: 1, componentType: 5126, count: 4, type: 'VEC3' },
			{ bufferView: 2, componentType: 5126, count: 4, type: 'VEC2' },
			{ bufferView: 3, componentType: 5123, count: 6, type: 'SCALAR' },
		],
		buffers: [{ byteLength: bin.length }],
	}
	let jsonBuf = Buffer.from(JSON.stringify(json))
	if (jsonBuf.length % 4) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(4 - (jsonBuf.length % 4), 0x20)])
	const header = Buffer.alloc(12)
	const total = 12 + 8 + jsonBuf.length + 8 + bin.length
	header.writeUInt32LE(0x46546c67, 0)
	header.writeUInt32LE(2, 4)
	header.writeUInt32LE(total, 8)
	const jh = Buffer.alloc(8)
	jh.writeUInt32LE(jsonBuf.length, 0)
	jh.writeUInt32LE(0x4e4f534a, 4)
	const bh = Buffer.alloc(8)
	bh.writeUInt32LE(bin.length, 0)
	bh.writeUInt32LE(0x004e4942, 4)
	return Buffer.concat([header, jh, jsonBuf, bh, bin])
}

function maskCoversField(glb) {
	// Reproduce the floor GLB's node transform plus the loader's X flip
	// and check the quad spans the 320m scene.
	const jsonLen = glb.readUInt32LE(12)
	const json = JSON.parse(glb.subarray(20, 20 + jsonLen).toString())
	const binStart = 20 + jsonLen + 8
	const bin = glb.subarray(binStart)
	const view = json.bufferViews[0]
	const xs = []
	const zs = []
	const ys = []
	for (let i = 0; i < 4; i++) {
		const o = view.byteOffset + i * 12
		const x = bin.readFloatLE(o)
		const y = bin.readFloatLE(o + 4)
		const z = bin.readFloatLE(o + 8)
		const rx = x
		const ry = -z
		const rz = y
		const wx = -(rx - 160)
		const wy = ry
		const wz = rz + 160
		xs.push(wx); ys.push(wy); zs.push(wz)
	}
	const min = (a) => Math.min(...a)
	const max = (a) => Math.max(...a)
	if (Math.abs(min(xs)) > 0.01 || Math.abs(max(xs) - 320) > 0.01) {
		throw new Error(`mask X ${min(xs)}..${max(xs)}`)
	}
	if (Math.abs(min(zs)) > 0.01 || Math.abs(max(zs) - 320) > 0.01) {
		throw new Error(`mask Z ${min(zs)}..${max(zs)}`)
	}
	if (min(ys) < 0.6 || max(ys) > 0.7) throw new Error(`mask Y ${min(ys)}`)
}

function selfTest() {
	const srcRgb = new Uint8Array(FULL * FULL * 3)
	for (let imgY = 0; imgY < FULL; imgY++) {
		for (let imgX = 0; imgX < FULL; imgX++) {
			const worldX = imgX
			const worldZ = FULL - 1 - imgY
			const o = (imgY * FULL + imgX) * 3
			srcRgb[o] = worldX
			srcRgb[o + 1] = worldZ
			srcRgb[o + 2] = 40
		}
	}
	const encoded = encodePngRgb(FULL, FULL, srcRgb)
	const decoded = decodePng(encoded)
	if (decoded.w !== FULL || decoded.rgb[0] !== 0 || decoded.rgb[1] !== FULL - 1) {
		throw new Error('png round-trip failed')
	}
	const preview = renderSnapshot(decoded)
	// Top-left texel sits on paintable cell (3, 156): north-west.
	const nw = pixelToWorldCell(0, 0)
	if (Math.floor(nw.worldX) !== 3 || Math.floor(nw.worldZ) !== 156) {
		throw new Error(`nw cell ${nw.worldX},${nw.worldZ}`)
	}
	if (preview[0] !== 3 || preview[1] !== 156 || preview[2] !== 40) {
		throw new Error(`nw pixel ${preview[0]},${preview[1]},${preview[2]}`)
	}
	// Bottom-right texel sits on paintable cell (156, 3): south-east.
	const se = pixelToWorldCell(SIZE - 1, SIZE - 1)
	if (Math.floor(se.worldX) !== 156 || Math.floor(se.worldZ) !== 3) {
		throw new Error(`se cell ${se.worldX},${se.worldZ}`)
	}
	const last = (SIZE * SIZE - 1) * 3
	if (preview[last] !== 156 || preview[last + 1] !== 3 || preview[last + 2] !== 40) {
		throw new Error(`se pixel ${preview[last]},${preview[last + 1]},${preview[last + 2]}`)
	}
	const designed = renderDesigned()
	// North edge (top of the file) is palette blue.
	if (designed[0] !== 0x6a || designed[1] !== 0x99 || designed[2] !== 0xfc) {
		throw new Error('north edge is not blue')
	}
	maskCoversField(buildMaskGlb(encodePngRgb(SIZE, SIZE, designed)))
	console.log('bake-canvas-preview: mapping ok')
}

function writeMask(png) {
	const glb = buildMaskGlb(png)
	writeFileSync(MASK_GLB, glb)
	console.log(`wrote ${MASK_GLB} (${glb.length} bytes)`)
}

const arg = process.argv[2]
if (arg === '--check') {
	selfTest()
} else if (arg) {
	const src = decodePng(readFileSync(resolve(arg)))
	const png = encodePngRgb(SIZE, SIZE, renderSnapshot(src))
	writeFileSync(OUT, png)
	writeMask(png)
	console.log(`wrote ${OUT} (${png.length} bytes) from ${arg} (${src.w}×${src.h})`)
} else {
	const png = encodePngRgb(SIZE, SIZE, renderDesigned())
	writeFileSync(OUT, png)
	writeMask(png)
	console.log(`wrote ${OUT} (${png.length} bytes) designed stand-in`)
}
