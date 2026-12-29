// Build the public sprite sheet and the self-contained Claude Code module.
// Both consume the same frames. Hooks never read files or decode the atlas.
import { readFileSync, writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'
import { render, lengths, width as w, height as h, fps } from './hud-art.mjs'

const check = process.argv[2] === '--check'
if (process.argv.length > (check ? 3 : 2)) throw Error('Usage: node mods/prepare-hud.mjs [--check]')

function emit(name, bytes) {
  const file = new URL(name, import.meta.url)
  if (!check) return writeFileSync(file, bytes)
  if (!readFileSync(file).equals(Buffer.from(bytes))) {
    throw Error(name + ' is stale. Run node mods/prepare-hud.mjs')
  }
}

function uint(n) {
  const b = Buffer.alloc(4)
  b.writeUInt32BE(n)
  return b
}

function chunk(tag, data) {
  const payload = Buffer.concat([Buffer.from(tag), data])
  return Buffer.concat([uint(data.length), payload, uint(crc32(payload))])
}

function png(width, height, pixels) {
  const raw = Buffer.alloc(height * (width * 4 + 1))
  for (let i = 0; i < pixels.length; i++) raw.writeUInt32BE(pixels[i], 1 + i * 4 + Math.floor(i / width))
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([uint(width), uint(height), Buffer.from([8, 6, 0, 0, 0])])),
    chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ])
}

// Joining solid rectangles consumes the grid. Encode the shared layer only once.
function collect(colors, pixels, offset = 0) {
  for (let y = 0; y < h; y++) for (let x = 0; x < w;) {
    const pos = w * y + x, ink = pixels[pos]
    if (!ink) { x++; continue }
    let a = 1, b = 1
    while (x + a < w && pixels[pos + a] === ink) a++
    while (y + b < h && pixels.subarray(pos + b * w, pos + b * w + a).every(c => c === ink)) {
      pixels.fill(0, pos + b * w, pos + b * w + a)
      b++
    }
    const path = colors.get(ink) ?? { d: '', x: 0, y: 0 }
    const dy = y + offset - path.y
    const absolute = `M${x} ${y + offset}`
    const relative = `m${x - path.x}${dy < 0 ? '' : ' '}${dy}`
    path.d += (relative.length < absolute.length ? relative : absolute) + `h${a}v${b}h-${a}`
    path.x = x
    path.y = y + offset + b
    colors.set(ink, path)
    x += a
  }
  return colors
}

function paths(colors) {
  return [...colors].map(([ink, { d }]) => {
    const alpha = ink & 255
    return `<path fill="#${(ink >>> 8).toString(16).padStart(6, '0')}"${alpha === 255 ? '' : ' fill-opacity="' + (alpha / 255).toFixed(4) + '"'} d="${d}"/>`
  }).join('')
}

// The terminal blits whole PNGs. Desktop animates just the changing pixels
// with CSS. One index sequence preserves the frame holds on both surfaces.
function scene(name, all) {
  const common = all[0].slice()
  for (const frame of all) for (let j = 0; j < common.length; j++) {
    if (frame[j] !== common[j]) common[j] = 0
  }
  const wrap = body => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${body}</svg>`
  const still = wrap(paths(collect(new Map(), all[0].slice())))
  const frames = [], order = [], indexes = new Map(), strip = new Map()
  let keyframes = ''
  for (const [i, frame] of all.entries()) {
    const key = Buffer.from(frame.buffer).toString('base64')
    if (!indexes.has(key)) {
      indexes.set(key, frames.length)
      frames.push(png(w, h, frame).toString('base64'))
      for (let j = 0; j < common.length; j++) if (common[j]) frame[j] = 0
      collect(strip, frame, (frames.length - 1) * h)
    }
    const index = indexes.get(key)
    if (index !== order.at(-1)) keyframes += `${+(100 * i / all.length).toFixed(4)}%{transform:translateY(${-index*h}px)}`
    order.push(index)
  }
  const base = paths(collect(new Map(), common))
  const changes = paths(strip)
  const animated = loops => {
    const css = `@media (prefers-reduced-motion:no-preference){@keyframes play{${keyframes}}.frames{animation:play ${all.length/fps}s steps(1,end) ${loops}}}`
    return wrap(`<style>${css}</style>${base}<g class="frames">${changes}</g>`)
  }
  const animation = animated(['done', 'failed', 'sleep'].includes(name) ? '1' : 'infinite')
  const once = name === 'idle' ? animated('1') : undefined
  if (frames.length < 2 || animation.length > 131072) throw Error('Invalid HUD animation: ' + name)
  return { still, animation, once, terminal: { frames, order } }
}

const columns = 27
const count = Object.values(lengths).reduce((a, b) => a + b, 0)
const width = w * columns, height = h * Math.ceil(count / columns)
const atlas = new Uint32Array(width * height)
const clips = {}, scenes = {}
let cursor = 0
for (const [name, length] of Object.entries(lengths)) {
  clips[name] = { start: cursor, length }
  const frames = Array.from({ length }, (_, tick) => render(name, tick))
  for (const frame of frames) {
    const offset = (cursor % columns) * w + Math.floor(cursor / columns) * width * h
    for (let j = 0; j < h; j++) atlas.set(frame.subarray(j * w, (j+1) * w), offset + j * width)
    cursor++
  }
  scenes[name] = scene(name, frames)
}

// Use the right half of each four-pixel block so both eyes fall inside
// their own cell. A single terminal pixel cannot resolve the white glint.
const face = render('idle', 0)
const silhouette = Array.from({ length: 8 }, (_, y) =>
  Array.from({ length: 12 }, (_, x) => {
    const ink = face[(4 * y + 2) * w + 4 * x + 3]
    return !ink ? '.' : ink === face[8] ? 'r' : 'k'
  }).join(''))
const moduleText = `// Generated by node mods/prepare-hud.mjs. Edit mods/hud-art.mjs.
export type SceneName = ${Object.keys(scenes).map(name => "'" + name + "'").join(' | ')}
type TerminalClip = { frames: string[]; order: number[] }
type Scene = { still: string; animation: string; once?: string; terminal: TerminalClip }
export const FPS = ${fps}
export const silhouette = ${JSON.stringify(silhouette)}
export const scenes: Record<SceneName, Scene> = ${JSON.stringify(scenes, null, 2)}
`
const icon = new Uint32Array(512 * 512)
for (let y = 0; y < h * 9; y++) for (let x = 0; x < w * 9; x++) {
  icon[(y + 112) * 512 + x + 40] = face[Math.floor(y / 9) * w + Math.floor(x / 9)]
}
emit('hud/.claude-plugin/icon.png', png(512, 512, icon))
emit('hud/hooks/scenes.ts', moduleText)
emit('hud-sprites.png', png(width, height, atlas))
emit('hud-sprites.json', JSON.stringify({ width: w, height: h, columns, fps, clips }, null, 2) + '\n')
console.log(`${check ? 'Verified' : 'Built'} ${Object.keys(scenes).length} HUD animations, ${count} frames at ${fps} fps`)
