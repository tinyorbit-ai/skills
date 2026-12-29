import { atom, read, update } from 'claude-code'
import type { CommandRunInput, EngineInterface, Register, RenderElement, Timer } from 'claude-code'

import type { HudAsk, HudBoard, HudJob, HudLink, HudReading } from '../types'
import { ago, kTokens, oneLine, since } from './format'
import { addAgent, clearAgents, finishAgent, refreshAge, renderAgents, startAgents, trackAgents } from './agents'
import { REVIEW_SKILLS } from './roles'
import { stopFlight } from './flight'
import { compactHeader } from './compact'
import {
  KIND_ICON, SYSTEM, canLink, clipped, hasAnything, merged, parsed, remembered, restLabel,
  slug, tailOf, targetOf, urlsIn, withAsks, withLinks,
} from './board'

const PANE = 'hud'
const pane = { canAutoOpen: false, isDocking: false }
const view = atom({ plugin: 'hud', key: 'view' } as const, { isPaneOpen: false, isShowingAll: false })
const BANNER = 'banner'
// Ages on screen move at this pace while something waits or runs.
const AGE_MS = 20_000
// The banner's frame while a turn works or is being read.
const SWEEP_MS = 90
const READ_TIMEOUT_MS = 30_000
const PROMPTS_KEPT = 6
// What the pane shows of each list before `more`.
const ANSWERS_SHOWN = 3
const LINKS_SHOWN = 8

const EMPTY: HudBoard = { asks: [], answers: [], links: [], notes: [], tips: [], next: null }

const board = atom({ plugin: 'hud', key: 'board' } as const, EMPTY)
const jobs = atom({ plugin: 'hud', key: 'jobs' } as const, [])
const reading = atom({ plugin: 'hud', key: 'reading' } as const, { state: 'idle', at: 0 })
const turn = atom({ plugin: 'hud', key: 'turn' } as const, { isWorking: false, prompts: [] })

// The banner: a strip of cells whose colours drift along it under a slow light.
// While Claude works or the turn is read they turn to the full ring, run faster
// and brighter, and the mark beside the title spins; they ease back after.
// Module state, since a frame is repainted by blit and owes nothing to a redraw.
// Both sets of colours are rings: the last one meets the first.
const CALM = [0xd97757, 0xc2578f, 0x6b5bd6, 0x2aa7b8, 0x6b5bd6, 0xc2578f]
const RING = [0xd97757, 0xdb9a3a, 0x4fae74, 0x2aa7b8, 0x4c7fe0, 0x6b5bd6, 0xc2578f]
const SPIN = '▖▘▝▗'
const BLINK = '▚▞'
// How far the colours move in a frame at rest, against 1 while working.
const CALM_PACE = 0.3
/** `always`: the banner moves whenever the pane is up; `working`: only while something is under way; `off`: never. */
type Motion = 'always' | 'working' | 'off'
// The share of the way to full colour, or back to rest, that one frame covers.
const EASE = 0.14
const DEFAULT_COLOR = 0x01000000
const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

const banner = { columns: 0, frame: 0, phase: 0, heat: 0, isLive: false, label: '', motion: 'always' as Motion }
let sweeping: Timer | undefined


const mix = (from: number, to: number, share: number): number => {
  const channel = (shift: number): number => {
    const a = (from >> shift) & 255
    const b = (to >> shift) & 255
    return Math.round(a + (b - a) * share) << shift
  }
  return channel(16) | channel(8) | channel(0)
}

const around = (colors: readonly number[], share: number): number => {
  const scaled = (share - Math.floor(share)) * colors.length
  const i = Math.floor(scaled)
  return mix(colors[i] ?? 0, colors[(i + 1) % colors.length] ?? 0, scaled - i)
}

// Row-major cells as the Raster takes them: little-endian u32 triplets, base64.
const packed = (words: readonly number[]): string => {
  const bytes = new Uint8Array(words.length * 4)
  for (const [i, word] of words.entries()) {
    bytes[i * 4] = word & 255
    bytes[i * 4 + 1] = (word >>> 8) & 255
    bytes[i * 4 + 2] = (word >>> 16) & 255
    bytes[i * 4 + 3] = (word >>> 24) & 255
  }
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0
    const b = bytes[i + 1]
    const c = bytes[i + 2]
    out += BASE64[a >> 2]
    out += BASE64[((a & 3) << 4) | ((b ?? 0) >> 4)]
    out += b === undefined ? '=' : BASE64[((b & 15) << 2) | ((c ?? 0) >> 6)]
    out += c === undefined ? '=' : BASE64[c & 63]
  }
  return out
}

// Two rows: the title on the colours, and under it a half-block row where the
// same colours run the other way.
const bannerCells = (): string => {
  const { columns, frame, phase, heat, label, motion } = banner
  const isDrifting = motion === 'always'
  const mark = heat > 0 ? SPIN[Math.floor(frame / 2) % SPIN.length] : BLINK[isDrifting ? Math.floor(frame / 14) % BLINK.length : 0]
  const title = ` ${mark} HUD`
  const right = label === '' ? '' : `${label} `
  const span = Math.max(24, columns * 1.6)
  const head = ((phase * 2.5) % (columns + 36)) - 18
  const light = (isDrifting ? 0.22 : 0) * (1 - heat) + 0.5 * heat
  const at = (x: number): number => mix(around(CALM, x / span), around(RING, x / span), heat)
  const top: number[] = []
  const under: number[] = []
  for (let x = 0; x < columns; x += 1) {
    const glow = Math.max(0, 1 - Math.abs(x - head) / 9)
    const color = mix(at(x + phase * 1.4), 0xffffff, glow * glow * light)
    const fromRight = x - (columns - right.length)
    const glyph = x < title.length ? title[x] : fromRight >= 0 ? right[fromRight] : ' '
    top.push((glyph ?? ' ').charCodeAt(0), 0xffffff, color)
    under.push(0x2580, mix(at(x - phase * 1.4), 0x000000, 0.6 - 0.25 * heat), DEFAULT_COLOR)
  }
  return packed([...top, ...under])
}

const stopSweep = (): void => {
  sweeping?.cancel()
  sweeping = undefined
}

const isMoving = (): boolean =>
  banner.motion === 'always' || (banner.motion === 'working' && (banner.isLive || banner.heat > 0))

// One frame, painted without a redraw. The colours ease to the full ring while
// something is under way and ease back after; the frames end once the pane is
// gone, or at rest when the banner only moves for work.
const sweepFrame = async ($: EngineInterface): Promise<void> => {
  if (banner.columns === 0) {
    stopSweep()
    return
  }
  banner.frame += 1
  banner.heat += ((banner.isLive ? 1 : 0) - banner.heat) * EASE
  if (!banner.isLive && banner.heat < 0.02) banner.heat = 0
  banner.phase += CALM_PACE + (1 - CALM_PACE) * banner.heat
  if (!isMoving()) stopSweep()
  // At rest every other frame is enough.
  else if (banner.heat === 0 && banner.frame % 2 === 1) return
  const painted = await $.ui.blit({ requestId: PANE, key: BANNER, cells: bannerCells(), columns: banner.columns, rows: 2 })
  if ('deny' in painted) stopSweep()
}

const startSweep = ($: EngineInterface): void => {
  if (sweeping !== undefined || banner.columns === 0) return
  sweeping = $.clock.every(SWEEP_MS, () => {
    sweepFrame($).catch(stopSweep)
  })
}

const setLive = async ($: EngineInterface, isLive: boolean, label: string): Promise<void> => {
  banner.isLive = isLive
  banner.label = label
  // Moving: the next frame carries the new label.
  if (isMoving()) {
    startSweep($)
    return
  }
  if (banner.columns === 0) return
  await $.ui
    .blit({ requestId: PANE, key: BANNER, cells: bannerCells(), columns: banner.columns, rows: 2 })
    .catch(() => undefined)
}

// Reads one finished turn with the small model and folds what it found into the board.
const digest = async (
  $: EngineInterface,
  model: string,
  isCurrent: () => boolean,
  ended: { prompts: readonly string[]; reply: string },
): Promise<boolean> => {
  const startedAt = await $.clock.now()
  const before = await read($, board)
  if (!isCurrent()) return false
  const open = before.asks
  const unanswered = before.answers.filter(answer => answer.isOpen === true)
  await update($, reading, (last): HudReading => isCurrent() ? { state: 'reading', at: startedAt, model } : last)
  await setLive($, true, 'reading')

  if (!isCurrent()) return false
  const answered = await $.model.complete({
    model,
    system: SYSTEM,
    prompt: JSON.stringify({
      open: open.map(ask => ({ id: ask.id, text: ask.text })),
      unanswered: unanswered.map(answer => ({ id: answer.id, q: answer.question })),
      person: ended.prompts,
      reply: clipped(ended.reply),
    }),
    maxTokens: 1500,
    effort: 'low',
    timeoutMs: READ_TIMEOUT_MS,
  }).catch(() => ({ isAnswered: false as const, reason: 'reader unavailable' }))

  const at = await $.clock.now()
  if (!isCurrent()) return false
  const found = answered.isAnswered ? parsed(answered.text) : undefined
  let after: HudReading
  if (!answered.isAnswered || found === undefined) {
    // No reading: the links are still worth keeping, and they need no model.
    const links = urlsIn(ended.reply).map(href => ({ kind: 'link', label: '', href }))
    await update($, board, current => isCurrent() ? { ...current, links: withLinks(current.links, links, at) } : current)
    // What the person wrote goes back for the next reading, so an answer in it still closes its question.
    await update($, turn, current => isCurrent()
      ? { ...current, prompts: [...ended.prompts, ...current.prompts].slice(-PROMPTS_KEPT) }
      : current)
    after = { state: 'failed', at, model, reason: answered.isAnswered ? 'unreadable answer' : answered.reason }
  } else {
    const sent = new Set(open.map(ask => ask.id))
    await update($, board, current => isCurrent() ? merged(current, found, at, sent) : current)
    const usage = answered.usage
    after = {
      state: 'read',
      at,
      model,
      tokens:
        usage.input_tokens + usage.output_tokens + usage.cache_read_input_tokens + usage.cache_creation_input_tokens,
    }
  }
  if (!isCurrent()) return false
  await update($, reading, last => isCurrent() ? after : last)
  await refreshAge($, at)
  const isWorking = (await read($, turn)).isWorking
  const all = await read($, board)
  await setLive($, isWorking, isWorking ? 'working' : restLabel(all))
  return hasAnything(all, await read($, jobs))
}

// Ages only show in the pane: with it closed there is nothing to move.
const tick = async ($: EngineInterface): Promise<void> => {
  const [all, running, look] = await Promise.all([read($, board), read($, jobs), read($, view)])
  if (!look.isPaneOpen || (all.asks.length === 0 && running.length === 0)) return
  const at = await $.clock.now()
  await refreshAge($, at)
}

// The questions of one dialog: an answered one closes its open question, the rest wait.
const noteDialog = async (
  $: EngineInterface,
  questions: readonly string[],
  answers: Record<string, unknown>,
  reader: boolean,
): Promise<void> => {
  const isAnswered = (question: string): boolean => {
    const answer = answers[question]
    return typeof answer === 'string' ? answer.trim() !== '' : answer !== undefined && answer !== null
  }
  const waiting = questions.filter(question => !isAnswered(question)).map(question => oneLine(question, 160))
  const done = questions.filter(isAnswered).map(question => oneLine(question, 160))
  const settled = new Set(done.map(slug))
  const at = await $.clock.now()
  await update($, board, current => ({
    ...current,
    asks: withAsks(
      current.asks.filter(ask => !settled.has(slug(ask.text))),
      waiting,
      'dialog',
      at,
    ),
    closed: remembered(current.closed, done),
  }))
  if (!reader) return
  // The reader words questions its own way: it gets the dialog's answers as the person's,
  // so the same question asked in the reply closes too.
  const said = questions
    .filter(isAnswered)
    .map(question => {
      const answer = answers[question]
      return `Answered in a dialog: "${oneLine(question, 160)}" → ${oneLine(typeof answer === 'string' ? answer : JSON.stringify(answer), 200)}`
    })
  if (said.length > 0) {
    await update($, turn, current => ({ ...current, prompts: [...current.prompts, ...said].slice(-PROMPTS_KEPT) }))
  }
}

const addJob = async ($: EngineInterface, id: string, label: string): Promise<void> => {
  const startedAt = await $.clock.now()
  await update($, jobs, running => [...running.filter(job => job.id !== id), { id, label, startedAt }])
}

const addLink = async ($: EngineInterface, href: string): Promise<void> => {
  const at = await $.clock.now()
  await update($, board, current => ({
    ...current,
    links: withLinks(current.links, [{ kind: 'link', label: '', href }], at),
  }))
}

async function open($: EngineInterface, focus?: true) {
  pane.canAutoOpen = false
  const opened = await $.ui.open({ id: PANE, title: 'HUD', focus, rows: 5, columns: 62 })
  await update($, view, current => ({ ...current, isPaneOpen: opened.isPlaced }))
  return opened
}

async function autoOpen($: EngineInterface) {
  if (!pane.canAutoOpen || !pane.isDocking) return
  // A display failure must never turn a successful spawn into a failed tool.
  await open($).catch(() => { pane.canAutoOpen = true })
}

let generation = 0

const clearBoard = async ($: EngineInterface) => {
  // A previous turn may be queued or still inside the model call.
  generation++
  await update($, board, () => EMPTY)
  await update($, jobs, () => [])
  await update($, reading, (): HudReading => ({ state: 'idle', at: 0 }))
  await update($, turn, current => ({ ...current, prompts: [] }))
  await update($, view, current => ({ ...current, isShowingAll: false }))
}

const stopPainting = () => {
  banner.columns = 0
  banner.heat = 0
  stopSweep()
  stopFlight()
}

const command = async ($: EngineInterface, e: CommandRunInput) => {
  const arg = e.args.trim()
  if (arg === 'close') {
    pane.canAutoOpen = false
    await $.ui.close({ id: PANE })
    return { text: 'HUD closed.' }
  }
  if (arg === 'clear') {
    await clearBoard($)
    return { text: 'HUD cleared. Agents unchanged.' }
  }
  const opened = await open($, true)
  return {
    text: opened.isPlaced
      ? `HUD open. Esc returns to the prompt. /${e.command} close closes the pane.`
      : `HUD is waiting for room: ${opened.reason}`,
  }
}

export const register: Register = (on, options) => {
  const model = typeof options['model'] === 'string' && options['model'].trim() !== '' ? options['model'].trim() : 'haiku'
  const reader = options['reader'] === true
  pane.canAutoOpen = options['autoOpen'] === true
  const isBandOn = options['band'] !== false
  banner.motion = options['motion'] === 'always' || options['motion'] === 'off' ? options['motion'] : 'working'
  // One reading at a time, in turn order: each one starts from the board the last one left.
  let reads: Promise<unknown> = Promise.resolve()

  on('session.start', async ($, e, next) => {
    const description = 'Open the crew, questions and resources. Close hides the pane. Clear resets session items.'
    await $.command.register({ name: 'hud', description, argumentHint: '[close|clear]' })
    startAgents($)
    $.clock.every(AGE_MS, () => {
      tick($).catch(() => undefined)
    })
    return next(e)
  })

  on('session.end', async ($, e, next) => {
    stopPainting()
    if (e.reason === 'clear') {
      await clearBoard($)
      await clearAgents($)
      await update($, turn, () => ({ isWorking: false, prompts: [] }))
      await update($, view, () => ({ isPaneOpen: false, isShowingAll: false }))
    } else generation++
    return next(e)
  })

  on('command.run', { command: 'hud' }, ($, e) => command($, e))
  trackAgents(on)
  on('agent.spawn', async ($, e, next) => {
    const ran = await next(e)
    if (ran.agentId !== undefined) {
      await addAgent($, ran.agentId, e, ran)
      await autoOpen($)
    }
    return ran
  })

  on('ui.close', async ($, e, next) => {
    if (e.id !== PANE) return next(e)
    const closed = await next(e)
    pane.canAutoOpen = false
    await update($, view, () => ({ isPaneOpen: false, isShowingAll: false }))
    stopPainting()
    return closed
  })

  on('prompt.submit', async ($, e, next) => {
    const kind = e.origin.kind
    const text = e.text.trim()
    if (kind === 'task-notification') {
      // A background shell that ended says so in a notification naming its id.
      await update($, jobs, running => {
        const live = running.filter(job => !e.text.includes(job.id))
        return live.length === running.length ? running : live
      })
    } else if (reader && (kind === 'composer' || kind === 'bridge' || kind === 'sdk') && text !== '' && !text.startsWith('/')) {
      await update($, turn, current => ({
        ...current,
        prompts: [...current.prompts, text.slice(0, 4_000)].slice(-PROMPTS_KEPT),
      }))
    }
    return next(e)
  })

  for (const skill of REVIEW_SKILLS) {
    on('skill.prompt', { skill }, async ($, e, next) => {
      const prompt = await next(e)
      await update($, turn, current => ({ ...current, reviewing: true }))
      return prompt
    })
  }

  on('turn.start', async ($, e, next) => {
    if (e.agentId !== undefined) return next(e)
    await update($, turn, current => ({ ...current, isWorking: true }))
    await setLive($, true, 'working')
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    // A subagent's turn is its own business: the main loop's reply reports it.
    if (e.agentId !== undefined) {
      await finishAgent($, e.agentId, e)
      return done
    }

    const queued = generation
    const reply = e.answer.trim()
    // A session nobody watches (a -p run, an SDK worker) has no HUD to fill: no model call.
    const isWatched = reader && (await $.session.surfaces()).length > 0
    if (queued !== generation || e.reason !== 'answer' || reply === '' || !isWatched) {
      // Unread, the person's words wait for the next reading: an answer in them still counts.
      await update($, turn, current => ({ ...current, isWorking: false, reviewing: false }))
      await setLive($, false, restLabel(await read($, board)))
      return done
    }
    const prompts = (await read($, turn)).prompts
    await update($, turn, () => ({ isWorking: false, prompts: [] }))

    // The host finishes this turn before the serial reader starts.
    const isCurrent = () => queued === generation
    $.clock.after(1, () => {
      reads = reads
        .then(() => isCurrent() && digest($, model, isCurrent, { prompts, reply }))
        .then(hasContent => { if (hasContent && isCurrent()) return autoOpen($) })
        .catch(() => undefined)
    })
    return done
  })

  // A question dialog the person closed, or left partly unanswered, still waits for them.
  on('tool.call', { tool: 'AskUserQuestion' }, async ($, e, next) => {
    const ran = await next(e)
    if (e.agentId !== undefined) return ran
    const answers: Record<string, unknown> =
      ran.deny === undefined && ran.isError !== true ? ((ran.result.answers ?? {}) as Record<string, unknown>) : {}
    await noteDialog($, e.questions.map(item => item.question), answers, reader).catch(() => undefined)
    return ran
  })

  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    const ran = await next(e)
    if (ran.deny !== undefined || ran.isError === true) return ran
    const result = ran.result
    const taskId = result.backgroundTaskId
    if (taskId !== undefined && e.agentId === undefined && result.backgroundEndsWithFinalResponse !== true) {
      await addJob($, taskId, oneLine(e.description ?? e.command, 60)).catch(() => undefined)
    }
    // A pull request or issue just opened is a link whatever the reply says of it.
    if (/\bgh\s+(pr|issue)\s+create\b/.test(e.command)) {
      const made = /https:\/\/github\.com\/[^\s/]+\/[^\s/]+\/(?:pull|issues)\/\d+/.exec(result.stdout)
      if (made !== null) await addLink($, made[0]).catch(() => undefined)
    }
    return ran
  })

  on('tool.call', { tool: 'TaskStop' }, async ($, e, next) => {
    const ran = await next(e)
    const stopped = e.task_id
    if (stopped !== undefined && ran.deny === undefined && ran.isError !== true) {
      await update($, jobs, running => running.filter(job => job.id !== stopped)).catch(() => undefined)
    }
    return ran
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.surface === 'terminal') pane.isDocking = e.viewport?.isFullscreen === true
    const below = await next(e)
    if (!isBandOn || e.props.hasSurvey) return below

    const [all, look] = await Promise.all([read($, board), read($, view)])
    // The band is for what needs the person, and only while the pane is shut:
    // answers, links, heads-ups and the reader's state live in the pane.
    if (all.asks.length === 0 || look.isPaneOpen) return below

    const { Box, Text, Button } = $.ui.resolve(e)
    const width = Math.max(1, e.props.bodyColumns)
    const short = width < 50
    const top = all.asks[0]
    const answer = (ask: HudAsk) => async () => {
      await $.prompt.fill({ text: `About "${oneLine(ask.text, 100)}": `, mode: 'append' })
    }

    // One row, always: the band never moves the prompt.
    const band: RenderElement = (
      <Box flexDirection="row" gap={1} width={width}>
        <Text color="#ff6047">▐<Text backgroundColor="#ff6047" color="#08070b">▪  ▪</Text>▌</Text>
        <Text color="warning" bold>{short ? `${all.asks.length}?` : `${all.asks.length} need you`}</Text>
        {top !== undefined && (
          <Text wrap="truncate-end">
            {oneLine(top.text, 200)}
          </Text>
        )}
        {top !== undefined && <Button key={`band-answer-${top.id}`} plain label="answer" onPress={answer(top)} />}
        {!short && <Text dimColor>/hud</Text>}
      </Box>
    )

    const isBelowEmpty = below.type === 'Box' && (below.children ?? []).length === 0
    return isBelowEmpty ? (
      band
    ) : (
      <Box flexDirection="column">
        {below}
        {band}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const ui = $.ui.resolve(e)
    const { Box, Text, Button, Link } = ui
    const Raster = e.surface === 'terminal' && 'Raster' in ui ? ui.Raster : undefined

    const [all, running, last, current, look, at] = await Promise.all([
      read($, board),
      read($, jobs),
      read($, reading),
      read($, turn),
      read($, view),
      $.clock.now(),
    ])
    const width = Math.max(1, e.props.bodyColumns)
    const widget = e.props.placement === 'widget'
    const compact = widget || e.props.placement === 'inline' || width < 40 || e.props.scroll.bodyRows < 16
    const folded = compact && (widget || !look.isShowingAll)
    // A reading cut off by a reload never reports back: past its time limit it is over.
    const isReading = last.state === 'reading' && at - last.at < READ_TIMEOUT_MS + 5_000
    const isLive = current.isWorking || isReading

    const motion = banner.motion !== 'off'
    const captain = {
      role: current.isWorking && current.reviewing ? 'Reviewer' : 'Captain',
      pose: all.asks.length > 0 ? 'needs you' : current.isWorking ? 'working' : isReading ? 'reading'
        : running.length ? 'waiting' : last.state === 'failed' ? 'failed' : last.state === 'read' ? 'done' : 'ready',
    } as const
    const crew = await renderAgents($, e, at, motion, compact, folded, captain)
    const pending = all.asks.length + crew.alerts.length
    const bannerLabel = isReading ? 'reading' : current.isWorking ? 'working'
      : pending ? `${pending} need you` : last.state === 'failed' ? 'reader failed' : ''
    if (Raster && compact) {
      banner.columns = 0
      banner.heat = 0
      stopSweep()
    } else if (Raster) {
      banner.columns = Math.min(512, width)
      banner.isLive = isLive
      banner.label = bannerLabel
      if (isMoving()) startSweep($)
    }

    const answer = (ask: HudAsk) => async () => {
      const filled = await $.prompt.fill({ text: `About "${oneLine(ask.text, 100)}": `, mode: 'append' })
      $.ui.toast(filled.isFilled ? 'In your prompt box. Esc gives the keyboard back.' : 'The prompt box is busy.')
    }
    const copy = (link: HudLink) => async () => {
      const copied = await $.ui.copy({ text: link.href, surface: e.surface })
      $.ui.toast(copied.isCopied ? `Copied ${link.label}` : link.href)
    }
    const settle = (ask: HudAsk) => () => {
      void update($, board, held => ({
        ...held,
        asks: held.asks.filter(one => one.id !== ask.id),
        closed: remembered(held.closed, [ask.text]),
      }))
    }
    const drop = (job: HudJob) => () => {
      void update($, jobs, held => held.filter(one => one.id !== job.id))
    }
    const useNext = (text: string) => async () => {
      await $.prompt.fill({ text, mode: 'append' })
    }
    const showAll = () => {
      void update($, view, held => ({ ...held, isShowingAll: !held.isShowingAll }))
    }

    const askActions = (ask: HudAsk, i: number) => (
      <Box flexDirection="row" gap={2}>
        <Button
          key={`answer-${ask.id}`}
          plain
          hotkey={crew.count ? (i === 0 ? 'a' : undefined) : i < 9 ? String(i + 1) : undefined}
          label="answer"
          onPress={answer(ask)}
        />
        <Button key={`done-${ask.id}`} plain dimColor label="done" onPress={settle(ask)} />
      </Box>
    )

    let summary: RenderElement | undefined
    if (compact) {
      const first = all.asks[0]
      const reviewing = captain.role === 'Reviewer' || crew.reviewing
      const title = pending ? (pending === 1 ? 'Needs you' : `${pending} need you`)
        : reviewing ? (crew.live ? `Reviewing · ${crew.live} running` : 'Reviewing')
        : crew.live ? `${crew.live} running` : current.isWorking ? 'Working'
        : isReading ? 'Reading' : last.state === 'failed' ? 'Reader failed'
        : running.length ? `${running.length} running` : crew.count ? `${crew.count} ${crew.count === 1 ? 'agent' : 'agents'}` : 'Clawd'
      const detail = first?.text ?? crew.approval ?? (isLive || crew.live ? crew.activity : undefined)
        ?? running[0]?.label ?? all.notes[0] ?? all.next ?? all.answers[0]?.answer ?? all.links[0]?.label
        ?? all.tips[0] ?? (isReading ? 'Summarizing this turn' : current.isWorking ? 'On it'
          : last.state === 'failed' ? last.reason ?? 'Open details' : 'Ready')
      const canExpand = !folded || crew.count > 0 || hasAnything(all, running) || last.state === 'failed'
      summary = compactHeader($, e, {
        role: reviewing ? 'Reviewer' : 'Captain',
        pose: pending ? 'needs you' : reviewing || (crew.live && !isLive) ? 'working' : captain.pose,
        motion, title, detail, folded, agents: crew.live > 0, loopIdle: banner.motion === 'always',
        cellsOnly: look.cellsOnly === true,
        fallback: () => void update($, view, held => ({ ...held, cellsOnly: true })),
        toggle: widget || !canExpand ? undefined : showAll,
      })
      if (widget) return summary
      if (folded) return (
        <Box flexDirection="column" width={width}>
          {summary}
          {first && askActions(first, 0)}
          {crew.detail}
          {crew.list}
        </Box>
      )
    }

    const heading = (title: string, color: string, count?: number): RenderElement => {
      const tail = count === undefined ? '' : ` ${count}`
      return (
        <Box flexDirection="row" marginTop={1}>
          <Text color={color} bold>
            ▍{title}{' '}
          </Text>
          <Text dimColor>
            {'─'.repeat(Math.max(1, width - title.length - tail.length - 2))}
            {tail}
          </Text>
        </Box>
      )
    }

    const latest = all.answers[0]?.at
    const answers = look.isShowingAll ? all.answers : all.answers.slice(0, ANSWERS_SHOWN)
    const links = look.isShowingAll ? all.links : all.links.slice(0, LINKS_SHOWN)
    const hidden = all.answers.length - answers.length + (all.links.length - links.length)

    const readerLine =
      isReading
        ? `◌ ${last.model ?? 'reader'} is reading the turn…`
        : last.state === 'read'
          ? `${last.model ?? 'reader'} read the last turn ${since(at - last.at)}${last.tokens === undefined ? '' : ` · ${kTokens(last.tokens)}`}`
          : last.state === 'failed'
            ? `reader failed (${last.reason ?? 'unknown'}) · links kept`
            : reader ? 'reads each turn when it ends' : 'Turn reader off · enable reader in plugin settings'

    return (
      <Box flexDirection="column" width={width}>
        {summary ?? (
          <Box flexDirection="column">
            {Raster ? (
              <Raster key={BANNER} columns={banner.columns} rows={2} cells={bannerCells()} />
            ) : (
              <Text bold wrap="truncate-end">HUD{bannerLabel ? ` · ${bannerLabel}` : ''}</Text>
            )}
            <Box flexDirection="row" alignItems="center">
              {crew.strip}
              {!crew.count && crew.strip && (
                <Box flexDirection="column" flexGrow={1}>
                  <Text bold wrap="truncate-end">{current.reviewing && current.isWorking ? 'Lizard · Reviewer' : 'Clawd · Captain'}</Text>
                  <Text dimColor wrap="truncate-end">{all.answers.length} {all.answers.length === 1 ? 'answer' : 'answers'}</Text>
                  <Text dimColor wrap="truncate-end">{all.links.length} {all.links.length === 1 ? 'resource' : 'resources'}</Text>
                  {running.length > 0 && <Text dimColor wrap="truncate-end">{running.length} running</Text>}
                </Box>
              )}
            </Box>
          </Box>
        )}

        {(!compact || pending > 0) && <Box
          flexDirection="column"
          borderStyle="round"
          borderColor={pending > 0 ? 'warning' : 'success'}
          paddingX={1}
        >
          {pending === 0 ? (
            <Text color="success">✓ Nothing needs you</Text>
          ) : (
            <Box flexDirection="row" justifyContent="space-between">
              <Text color="warning" bold>
                NEEDS YOU
              </Text>
              <Text color="warning" bold>
                {pending}
              </Text>
            </Box>
          )}
          {crew.alerts}
          {all.asks.map((ask, i) => (
            <Box key={`ask-${ask.id}`} flexDirection="column" marginTop={1}>
              <Box flexDirection="row">
                <Text color="warning">◆ </Text>
                <Text wrap="wrap">{ask.text}</Text>
              </Box>
              <Box flexDirection="row" gap={2}>
                <Text dimColor>
                  {'  '}
                  {since(at - ask.at)}
                  {ask.from === 'dialog' ? ' · dialog closed' : ''}
                </Text>
                {askActions(ask, i)}
              </Box>
            </Box>
          ))}
        </Box>}

        {crew.detail}
        {crew.list}
        {all.answers.length > 0 && heading('ANSWERS', 'suggestion', all.answers.length)}
        {answers.map(item => (
          <Box key={`answer-row-${item.id}`} flexDirection="column" marginTop={item === answers[0] ? 0 : 1}>
            <Text dimColor wrap="wrap">
              {item.question}
            </Text>
            <Box flexDirection="row">
              <Text color="suggestion">↳ </Text>
              <Text color={item.isOpen === true ? 'warning' : undefined} dimColor={item.at !== latest && item.isOpen !== true} wrap="wrap">
                {item.answer}
              </Text>
            </Box>
          </Box>
        ))}

        {all.links.length > 0 && heading('RESOURCES', 'claude', all.links.length)}
        {links.map(link => (
          <Box key={`link-${link.id}`} flexDirection="row" justifyContent="space-between">
            {canLink(link.href, e.surface) ? (
              <Text wrap="truncate-end">
                {KIND_ICON[link.kind]} <Link href={targetOf(link.href)}>{link.label}</Link>
              </Text>
            ) : (
              <Box flexDirection="row" gap={1}>
                <Text>{KIND_ICON[link.kind]}</Text>
                <Button key={`copy-${link.id}`} plain label={link.label} onPress={copy(link)} />
              </Box>
            )}
            <Text dimColor> {tailOf(link)}</Text>
          </Box>
        ))}

        {running.length > 0 && heading('RUNNING', 'success', running.length)}
        {running.map(job => (
          <Box key={`job-${job.id}`} flexDirection="row" justifyContent="space-between">
            <Text wrap="truncate-end">
              <Text color="success">● </Text>
              {job.label}
            </Text>
            <Box flexDirection="row" gap={1}>
              <Text dimColor> {ago(at - job.startedAt)}</Text>
              <Button key={`drop-${job.id}`} plain dimColor label="×" onPress={drop(job)} />
            </Box>
          </Box>
        ))}

        {all.notes.length + all.tips.length > 0 && heading('HEADS-UP', 'error')}
        {all.notes.map((note, i) => (
          <Box key={`note-${i}`} flexDirection="row">
            <Text color="error">▲ </Text>
            <Text wrap="wrap">{note}</Text>
          </Box>
        ))}
        {all.tips.map((tip, i) => (
          <Box key={`tip-${i}`} flexDirection="row" marginTop={i === 0 && all.notes.length > 0 ? 1 : 0}>
            <Text color="suggestion">✦ </Text>
            <Text wrap="wrap">
              <Text color="suggestion">Did you know? </Text>
              {tip}
            </Text>
          </Box>
        ))}

        {all.next !== null && heading('NEXT', 'permission')}
        {all.next !== null && (
          <Box flexDirection="column">
            <Box flexDirection="row">
              <Text color="permission">➜ </Text>
              <Text wrap="wrap">{all.next}</Text>
            </Box>
            <Box flexDirection="row">
              <Text>{'  '}</Text>
              <Button key="use-next" plain hotkey="n" label="put it in my prompt" onPress={useNext(all.next)} />
            </Box>
          </Box>
        )}

        <Box flexDirection="column" marginTop={1}>
          {!compact && (hidden > 0 || look.isShowingAll) && (
            <Button
              key="more"
              plain
              hotkey="m"
              label={look.isShowingAll ? 'show less' : `show ${hidden} more`}
              onPress={showAll}
            />
          )}
          <Text dimColor wrap="truncate-end">
            {readerLine}
          </Text>
          <Text dimColor wrap="truncate-end">
            {crew.count ? '1-9 agents' : all.asks.length ? '1-9 answer' : ''}
            {crew.count && all.asks.length ? ' · a answer' : ''}{crew.count || all.asks.length ? ' · ' : ''}Tab walks · Esc returns
          </Text>
        </Box>
      </Box>
    )
  })
}
