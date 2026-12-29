import { FPS } from './scenes'
import type { EngineInterface, Timer } from 'claude-code'
import { cells, miniCells, miniClip, moves, MINI_WIDTH } from './crew'
import type { Mini, Pose, Role } from './crew'

type Tile = { key: string; role: Role; pose: Pose }
let timer: Timer | undefined
let tiles: Tile[] = []
let second = false

export const stopFlight = (): void => {
  playing = undefined
  timer?.cancel()
  timer = undefined
  tiles = []
  second = false
}

// One timer for the visible part of the crew. Never tick a closed or still pane.
export function fly($: EngineInterface, visible: Tile[]): void {
  if (playing) stopFlight()
  tiles = visible.filter(tile => moves(tile.pose))
  if (!tiles.length) return stopFlight()
  if (timer) return
  timer = $.clock.every(500, () => {
    second = !second
    const mounted = tiles
    for (const tile of mounted) {
      const frame = cells(tile.role, tile.pose, second)
      $.ui.blit({ requestId: 'hud', key: tile.key, cells: frame })
        .then(result => { if (mounted === tiles && result.deny) stopFlight() })
        .catch(() => { if (mounted === tiles) stopFlight() })
    }
  })
}

type Frame = { png: string } | { cells: string }
type Playback = { scene: Mini; frame: Frame }
let playing: Playback | undefined

// The compact pane and full strip share a single clock. Preserve the current
// frame across redraws. An old denied swap cannot turn off a newer scene.
export function playMini(
  $: EngineInterface, scene: Mini, motion: boolean, loopIdle: boolean,
  images: boolean, fallback: () => void,
): Frame {
  const clip = images && motion ? miniClip(scene) : undefined
  if (playing?.scene === scene && ('png' in playing.frame) === !!clip) return playing.frame
  stopFlight()
  const frameAt = (tick: number): Frame => {
    const png = clip?.frames[clip.order[tick] ?? 0]
    return png ? { png } : { cells: miniCells(scene, tick) }
  }
  const current: Playback = { scene, frame: frameAt(0) }
  playing = current
  if (!motion || (!clip && (scene === 'failed' || scene === 'stopped'))) return current.frame

  const length = clip?.order.length ?? (scene === 'review' ? 12 : 4)
  const once = (scene === 'ready' && !loopIdle) || scene === 'done' || scene === 'failed' || scene === 'stopped'
  const failed = () => {
    if (playing !== current) return
    stopFlight()
    if (clip) fallback()
  }
  const schedule = (tick: number, probe = false) => {
    if (playing !== current) return
    let next = tick + 1
    // Send a first swap promptly to detect an unsupported terminal. Then
    // sleep through repeated frames rather than repainting identical PNGs.
    if (clip && !probe) {
      while (next < length && clip.order[next] === clip.order[tick]) next++
    }
    const delay = clip ? Math.round((next - tick) * 1000 / FPS)
      : scene === 'ready' ? [550, 550, 140, 470][tick] ?? 470 : 200
    timer = $.clock.after(delay, () => {
      if (playing !== current) return
      const ended = next >= length
      const index = ended ? 0 : next
      const frame = frameAt(index)
      current.frame = frame
      const address = { requestId: 'hud', key: 'portrait', columns: MINI_WIDTH, rows: 2 }
      const swap = 'png' in frame ? { ...address, source: { png: frame.png } } : { ...address, cells: frame.cells }
      $.ui.blit(swap).then(result => {
        if (result.deny) failed()
        else if (!ended || !once) schedule(index)
      }).catch(failed)
    })
  }
  schedule(0, true)
  return current.frame
}
