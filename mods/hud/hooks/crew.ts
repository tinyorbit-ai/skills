import { drawLizard, palette } from './sprites'
import { scenes, type SceneName } from './scenes'

export type Role = 'Captain' | 'Builder' | 'Scout' | 'Tester' | 'Designer' | 'Reviewer' | 'Helper'
export type Pose = 'ready' | 'working' | 'reading' | 'waiting' | 'coffee' | 'needs you' | 'done' | 'failed' | 'stopped'
export const WIDTH = 20
export const HEIGHT = 14
const CLEAR = 0x01000000
export const moves = (pose: Pose): boolean => pose === 'working' || pose === 'reading' || pose === 'coffee'

const pixels = (role: Role, pose: Pose, second: boolean): number[] => {
  const grid = Array<number>(WIDTH * HEIGHT).fill(CLEAR)
  const draw = (x: number, y: number, ...lines: string[]): void => {
    for (const [dy, line] of lines.entries()) {
      for (const [dx, key] of [...line].entries()) {
        const color = palette[key]
        if (color !== undefined) grid[(y + dy) * WIDTH + x + dx] = color
      }
    }
  }
  const beat = second && moves(pose)
  const lift = beat && pose === 'working' ? 1 : 0
  if (role === 'Reviewer') {
    drawLizard(draw, beat ? 1 : 0)
  } else {
    // The 12 × 8 silhouette at one quarter scale. Keep both eyes clear and animate
    // hands and tools around the body instead of obscuring it with a costume.
    const desk = pose === 'working' && role !== 'Captain'
    const x = desk ? 0 : 4
    const y = 4 - lift
    draw(x, y, '..rrrrrrrr..', '..rkrrrkrr..', 'rrrrrrrrrrrr', 'rrrrrrrrrrrr',
      '..rrrrrrrr..', '..rrrrrrrr..', '..r.r..r.r..', '..r.r..r.r..')
    if (pose === 'done') draw(x + 2, y, '.k...k', 'krk.krk')
    if (pose === 'working') {
      if (role === 'Captain') {
        draw(4, 11, 'ssssssssssss', 'swwwwwwwwwws', 'nnnnnnnnnnnn')
        draw(beat ? 5 : 6, 10, 'dd', 'dd')
        draw(beat ? 12 : 13, 9, 'dd', 'dd')
      } else if (role === 'Designer') {
        draw(13, 9, 'aaaaaa', '.addd', '.aaa')
        draw(15, beat ? 4 : 5, '...g', 'gggg', '.gf', '..f', '..f')
      } else {
        draw(12, 4, 'ssssssss', 'snnnnnns', 'snnnnnns', 'snnnnnns', 'snnnnnns', 'ssssssss')
        draw(10, 10, 'wwwwwwwwww', 'ssssssssss')
        if (role === 'Scout') draw(14, 5, '.bb', 'biib', '.bb', '...i')
        else if (role === 'Tester') draw(13, 5, 'g', '.g', 'g')
        else draw(13, 5, 'byyy', '.iii', role === 'Helper' ? 'wwwww' : '.pp')
        draw(beat ? 16 : 14, 8, 'gg')
      }
    }
  }
  switch (pose) {
    case 'reading':
      draw(5, 9, 'www..www', 'wiiwwiiw', 'wwwiiwww', 'nnbbbnnn')
      draw(beat ? 9 : 6, 10, 'bb')
      break
    case 'coffee':
      draw(13, 9, 'wwwww', 'wdddww', 'wdddw', '.www')
      draw(14, beat ? 5 : 6, 'i.i', '.i.i')
      break
    case 'needs you':
      draw(0, 0, 'wyyyy', 'wyyy', 'wyyyy', 'w', 'w', 'w', 'w')
      break
    case 'waiting':
      draw(15, 0, 'yyyyy', '.iai', '..a', '.iai', 'yyyyy')
      break
    case 'done':
      draw(0, 0, '.p..b', '...y', 'g..', '..v')
      draw(14, 0, '....m', '...m', 'm.m', '.m')
      break
    case 'failed':
      draw(0, 0, 'p...p', '.p.p', '..p', '.p.p', 'p...p')
      draw(14, 0, '..s', 'ss', '.ss', '..s')
      break
    case 'stopped':
      draw(0, 0, 'ssss', 'ssss', 'ssss', 'ssss')
      break
  }
  return grid
}

// One path per ink. The clock and labels stay outside the SVG so it can keep playing.
const layer = (grid: number[]): string => {
  const paths = new Map<number, string>()
  grid.forEach((color, i) => {
    if (color === CLEAR) return
    const x = i % WIDTH
    const y = Math.floor(i / WIDTH)
    paths.set(color, (paths.get(color) ?? '') + `M${x} ${y}h1v1h-1z`)
  })
  return [...paths].map(([color, d]) => `<path fill="#${color.toString(16).padStart(6, '0')}" d="${d}"/>`).join('')
}

const work: Record<Role, SceneName> = {
  Captain: 'typing', Builder: 'code', Scout: 'search', Tester: 'terminal', Designer: 'grow', Helper: 'mail', Reviewer: 'review',
}
const activity: Record<Exclude<Pose, 'working'>, SceneName> = {
  ready: 'idle', reading: 'book', waiting: 'think', coffee: 'coffee',
  'needs you': 'alarm', done: 'done', failed: 'failed', stopped: 'sleep',
}

export const portrait = (role: Role, pose: Pose, motion: boolean): string => {
  // A reviewer between tasks keeps its own face underneath the status prop.
  if (role === 'Reviewer' && pose !== 'working' && pose !== 'ready') {
    const art = layer(pixels(role, pose, false))
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" shape-rendering="crispEdges">${art}</svg>`
  }
  const clip = scenes[pose === 'working' || role === 'Reviewer' ? work[role] : activity[pose]]
  return motion && pose !== 'ready' ? clip.animation : clip.still
}

const pack = (grid: number[], width: number): string => {
  const bytes = new Uint8Array(grid.length / 2 * 12)
  const view = new DataView(bytes.buffer)
  for (let i = 0; i < grid.length / 2; i++) {
    const top = i + Math.floor(i / width) * width
    const upper = grid[top] ?? CLEAR
    const lower = grid[top + width] ?? CLEAR
    // A terminal's default foreground is ink. Leave empty halves on the background side.
    view.setUint32(i * 12, upper !== CLEAR ? 0x2580 : lower !== CLEAR ? 0x2584 : 32, true)
    view.setUint32(i * 12 + 4, upper === CLEAR ? lower : upper, true)
    view.setUint32(i * 12 + 8, upper === CLEAR ? CLEAR : lower, true)
  }
  return btoa(String.fromCharCode(...bytes))
}

export const cells = (role: Role, pose: Pose, second: boolean): string =>
  pack(pixels(role, pose, second), WIDTH)

// A terminal without inline graphics still gets distinct actions in six cells.
export const MINI_WIDTH = 6
export type Mini = Pose | 'agents' | 'review'
export const miniScene = (pose: Pose, agents: boolean, reviewer: boolean): Mini =>
  pose === 'working' ? (reviewer ? 'review' : agents ? 'agents' : pose) : pose

const compactScenes: Record<Mini, SceneName> = { ...activity, working: 'typing', agents: 'code', review: 'review' }
export const miniClip = (scene: Mini) => scenes[compactScenes[scene]].terminal

export const miniPortrait = (scene: Mini, motion: boolean, loopIdle: boolean): string => {
  const clip = scenes[compactScenes[scene]]
  if (!motion) return clip.still
  return scene === 'ready' && !loopIdle ? clip.once ?? clip.still : clip.animation
}

// Quadrant glyphs cut the two eyes out of the head and keep four separate feet.
// Each pose has a readable first frame, even when motion is disabled.
export const miniCells = (scene: Mini, frame: number): string => {
  const words = new DataView(new ArrayBuffer(MINI_WIDTH * 2 * 12))
  const put = (at: number, glyph: string, fg = 'r', bg = '.') => {
    words.setUint32(at * 12, glyph.charCodeAt(0), true)
    words.setUint32(at * 12 + 4, palette[fg] ?? CLEAR, true)
    words.setUint32(at * 12 + 8, palette[bg] ?? CLEAR, true)
  }
  const beat = frame % 2 === 1
  const side = frame % 4
  const body = ' ▛█▛█ ▀▛▛▜▜▀'
  for (let i = 0; i < body.length; i++) {
    put(i, body.charAt(i), body[i] === ' ' ? '.' : 'r', i === 1 || i === 3 ? 'k' : '.')
  }
  switch (scene) {
    case 'ready':
      if (frame === 2) { put(1, '█'); put(3, '█') }
      else if (frame === 1 || frame === 3) { put(1, '▜', 'r', 'k'); put(3, '▜', 'r', 'k') }
      break
    case 'working':
      // Leave the keys visible between the two hands as they take turns.
      put(6, beat ? '▀' : '▄', beat ? 'r' : 's')
      put(7, beat ? '▀' : '▙', 'r', 's')
      put(8, '▦', side === 0 ? 'b' : 'i', 's')
      put(9, '▦', side === 2 ? 'b' : 'i', 's')
      put(10, beat ? '▟' : '▀', 'r', 's')
      put(11, beat ? '▄' : '▀', beat ? 's' : 'r')
      break
    case 'agents':
      // Keep a coral column between the eyes even at half width.
      put(0, '▗'); put(1, '▛', 'r', 'k'); put(2, '▛', 'r', 'k')
      put(3, '▗', 's'); put(4, '>', 'g', 'n')
      put(5, ['_', '▖', '▄', '▗'][side] ?? '_', 'b', 'n')
      put(6, '▀'); put(7, '▛'); put(8, '▜')
      put(9, '▗', 'i'); put(10, '▀', 'n', 'i'); put(11, '▀', 'n', 'i')
      break
    case 'needs you':
      put(5, ['◴', '◷', '◶', '◵'][side] ?? '◷', beat ? 'w' : 'y')
      put(11, beat ? '▘' : '▀')
      break
    case 'reading':
      put(7, '▝', 'w', 'r'); put(8, beat ? '▛' : '█', 'w', 'b')
      put(9, beat ? '█' : '▜', 'i', 'b'); put(10, '▘', 'i', 'r')
      break
    case 'coffee':
      put(5, beat ? '∿' : '≈', 'i'); put(11, '▀', 'a', 'w')
      break
    case 'waiting':
      put(5, ['·', '∶', '⋮', '∶'][side] ?? '·', 'b')
      break
    case 'done':
      put(0, beat ? '✦' : '·', 'y'); put(5, '✓', 'g')
      break
    case 'failed': put(5, '×', 'p'); break
    case 'stopped': put(1, '█'); put(3, '█'); put(5, 'z', 'i'); break
    case 'review': {
      const right = frame >= 3 && frame < 8
      put(0, ' ', '.'); put(1, '▗', 'f'); put(2, '▟', 'g')
      put(3, frame === 10 ? '█' : '▛', 'g', 'k')
      put(4, '▙', 'g'); put(5, '▄', 'g')
      put(6, '◔', 'g'); put(7, '▟', 'g'); put(8, '▛', 'g')
      put(9, '▀', 'm'); put(10, '▘', 'm'); put(11, ' ', '.')
      put(right ? 10 : 9, frame === 5 ? '◉' : '◎', 'y', 'n')
      put(right ? 11 : 10, '▖', 'a')
      break
    }
  }
  return btoa(String.fromCharCode(...new Uint8Array(words.buffer)))
}
