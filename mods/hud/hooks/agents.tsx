import { atom, read, update } from 'claude-code'
import type { AgentInfo, AgentSpawnInput, AgentSpawnResult, EngineInterface, On, RenderInput, TurnCompleteInput } from 'claude-code'

import type { HudAgent, HudStep, HudStepState } from '../types'

import { WIDTH, HEIGHT, cells, portrait } from './crew'
import { REVIEW_SKILLS, roleOf, poseOf } from './roles'
import type { Pose, Role } from './crew'
import { fly } from './flight'
import { ago, kTokens, oneLine } from './format'

const POLL_MS = 3_000
// A running agent with no tool call for this long is drawn as quiet: stuck on
// a permission prompt, a long command, or thinking hard.
const QUIET_MS = 90_000
// Only the last few are drawn; every subagent tool call copies what is kept.
const STEPS_KEPT = 12
const AGENTS_KEPT = 60

type Agents = Record<string, HudAgent>
type Row = { agent: HudAgent; depth: number }

const agents = atom({ plugin: 'hud', key: 'agents' } as const, {})
const selected = atom({ plugin: 'hud', key: 'selected' } as const, null)
const now = atom({ plugin: 'hud', key: 'now' } as const, 0)
const main = atom({ plugin: 'hud', key: 'main' } as const, { lastAt: 0, calls: 0 })

// The task statuses that mean an agent has stopped for good. Any other one is live:
// running, pending, or waiting on a background shell of its own.
const ENDED = new Set(['completed', 'failed', 'killed', 'stopped', 'cancelled', 'canceled', 'error'])
const isLive = (status: string): boolean => !ENDED.has(status)
// Live and doing something: an idle teammate is waiting for a message, not running.
const isBusy = (status: string): boolean => isLive(status) && status !== 'idle'

const shortPath = (path: string): string => path.split('/').filter(Boolean).slice(-2).join('/')

const DETAIL_KEYS = ['command', 'file_path', 'notebook_path', 'pattern', 'description', 'url', 'query', 'skill', 'path', 'prompt']

// What a trail line says about a call: the one input field a person would
// recognise it by, whatever the tool.
const detailOf = (input: Record<string, unknown>): string => {
  for (const key of DETAIL_KEYS) {
    const value = input[key]
    if (typeof value === 'string' && value.trim() !== '') {
      return key.endsWith('path') ? shortPath(value) : oneLine(value)
    }
  }
  return ''
}

const clockTime = (at: number): string => new Date(at).toTimeString().slice(0, 8)

const shortModel = (model: string | undefined): string | undefined => model?.replace(/^claude-/, '')

const blank = (id: string, at: number): HudAgent => ({
  id,
  label: id.slice(0, 8),
  type: 'agent',
  status: 'running',
  startedAt: at,
  lastAt: at,
  calls: 0,
  errors: 0,
  steps: [],
})

// Keeps the newest agents, and every live one however old.
const capped = (all: Agents): Agents => {
  const list = Object.values(all)
  if (list.length <= AGENTS_KEPT) return all
  const kept = [...list]
    .sort((a, b) => b.startedAt - a.startedAt)
    .filter((agent, i) => i < AGENTS_KEPT || isLive(agent.status))
  return Object.fromEntries(kept.map(agent => [agent.id, agent]))
}

const withStep = (all: Agents, id: string, step: HudStep): Agents => {
  const agent = all[id] ?? blank(id, step.at)
  return capped({
    ...all,
    [id]: {
      ...agent,
      status: isLive(agent.status) ? agent.status : 'running',
      lastAt: step.at,
      calls: agent.calls + 1,
      steps: [...agent.steps, step].slice(-STEPS_KEPT),
    },
  })
}

const withStepEnded = (all: Agents, id: string, finished: HudStep, state: HudStepState, at: number): Agents => {
  const agent = all[id]
  if (agent === undefined) return all
  return {
    ...all,
    [id]: {
      ...agent,
      lastAt: at,
      approvalTool: agent.approvalTool === finished.tool ? undefined : agent.approvalTool,
      reviewing: agent.reviewing || (finished.tool === 'Skill' && REVIEW_SKILLS.includes(finished.detail) && state === 'ok'),
      errors: agent.errors + (state === 'err' ? 1 : 0),
      steps: agent.steps.map(step => (step.id === finished.id ? { ...step, state } : step)),
    },
  }
}

// The engine's list is the truth for status (it alone knows `killed`) and
// for agents started before this module loaded. Undefined when nothing moved.
const reconciled = (all: Agents, listed: readonly AgentInfo[], at: number): Agents | undefined => {
  let hasMoved = false
  const next = { ...all }
  for (const info of listed) {
    const agent = next[info.id]
    // Past the cap, an ended agent the map dropped stays dropped, or every poll would
    // re-add it as new and push out another.
    if (agent === undefined && !isLive(info.status) && Object.keys(next).length >= AGENTS_KEPT) continue
    if (agent === undefined) {
      next[info.id] = {
        ...blank(info.id, at),
        label: oneLine(info.description, 60) || info.id.slice(0, 8),
        type: info.type,
        name: info.name,
        teammateId: info.teammateId,
        parentId: info.parentId,
        status: info.status,
      }
      hasMoved = true
    } else if (agent.type === 'agent' && info.type !== 'agent') {
      // First seen through a tool call, before the list: fill in what it really is.
      next[info.id] = {
        ...agent,
        label: oneLine(info.description, 60) || agent.label,
        type: info.type,
        name: agent.name ?? info.name,
        teammateId: agent.teammateId ?? info.teammateId,
        parentId: agent.parentId ?? info.parentId,
        status: info.status,
      }
      hasMoved = true
    } else if (agent.status !== info.status) {
      next[info.id] = {
        ...agent,
        status: info.status,
        approvalTool: isBusy(info.status) ? agent.approvalTool : undefined,
        endedAt: isLive(info.status) ? undefined : (agent.endedAt ?? at),
      }
      hasMoved = true
    }
  }
  return hasMoved ? capped(next) : undefined
}

const treeOrder = (list: readonly HudAgent[]): Row[] => {
  const ids = new Set(list.map(agent => agent.id))
  const children = new Map<string | undefined, HudAgent[]>()
  for (const agent of list) {
    const parent = agent.parentId !== undefined && ids.has(agent.parentId) ? agent.parentId : undefined
    children.set(parent, [...(children.get(parent) ?? []), agent])
  }
  const rows: Row[] = []
  const walk = (parent: string | undefined, depth: number): void => {
    if (depth > 8) return
    for (const agent of [...(children.get(parent) ?? [])].sort((a, b) => a.startedAt - b.startedAt)) {
      rows.push({ agent, depth })
      walk(agent.id, depth + 1)
    }
  }
  walk(undefined, 0)
  return rows
}

const look = (agent: HudAgent, at: number): { glyph: string; color: string; word: string } => {
  if (isLive(agent.status) && agent.approvalTool) return { glyph: '!', color: 'yellow', word: 'needs approval' }
  if (agent.status === 'waiting') {
    return { glyph: '◐', color: 'cyan', word: `waiting ${ago(at - agent.lastAt)}` }
  }
  if (agent.status === 'idle') {
    return { glyph: '○', color: 'cyan', word: `idle ${ago(at - agent.lastAt)}` }
  }
  if (isLive(agent.status)) {
    const idle = at - agent.lastAt
    return idle > QUIET_MS
      ? { glyph: '◐', color: 'yellow', word: `quiet ${ago(idle)}` }
      : { glyph: '●', color: 'green', word: `running ${ago(at - agent.startedAt)}` }
  }
  const took = ago((agent.endedAt ?? agent.lastAt) - agent.startedAt)
  if (agent.status === 'completed') return { glyph: '✓', color: 'gray', word: `done in ${took}` }
  if (agent.status === 'failed') return { glyph: '✗', color: 'red', word: `failed after ${took}` }
  return { glyph: '■', color: 'red', word: `${agent.status} after ${took}` }
}

const STEP_MARK: Record<HudStepState, string> = { run: '…', ok: '✓', err: '✗', deny: '⊘' }

const stepLine = (step: HudStep): string => `${step.tool} ${step.detail}`.trim()

let shownStatus: string | undefined

function showStatus($: EngineInterface, all: Agents): void {
  const live = Object.values(all).filter(agent => isBusy(agent.status)).length
  const text = live > 0 ? `${live} running · /hud` : undefined
  if (text !== shownStatus) {
    shownStatus = text
    $.ui.status(text)
  }
}

async function clearApproval($: EngineInterface, id: string, tool: string): Promise<void> {
  await update($, agents, all => {
    const agent = all[id]
    return agent?.approvalTool === tool ? { ...all, [id]: { ...agent, approvalTool: undefined } } : all
  })
}

async function sync($: EngineInterface): Promise<void> {
  const [listed, at, all] = await Promise.all([$.agent.list(), $.clock.now(), read($, agents)])
  const merged = reconciled(all, listed, at)
  if (merged !== undefined) {
    await update($, agents, current => reconciled(current, listed, at) ?? current)
  }
  const latest = merged ?? all
  showStatus($, latest)
  // Redraws the pane while something runs, so ages and quiet marks move.
  if (Object.values(latest).some(agent => isBusy(agent.status))) {
    await update($, now, () => at)
  }
}

export async function refreshAge($: EngineInterface, at: number) {
  await update($, now, () => at)
}

export function startAgents($: EngineInterface) {
  $.clock.every(POLL_MS, () => {
    sync($).catch(() => undefined)
  })
}

export async function clearAgents($: EngineInterface) {
  await update($, agents, () => ({}))
  await update($, selected, () => null)
  await update($, main, () => ({ lastAt: 0, calls: 0 }))
  showStatus($, {})
}

export async function addAgent($: EngineInterface, id: string, e: AgentSpawnInput, ran: AgentSpawnResult) {
  const at = await $.clock.now()
  await update($, agents, all => {
    const agent = all[id] ?? blank(id, at)
    return capped({
      ...all,
      [id]: {
        ...agent,
        label: oneLine(e.description, 60) || agent.label,
        type: e.subagentType,
        model: ran.model,
        name: e.name,
        teammateId: ran.teammateId,
        parentId: e.parentAgentId,
        status: 'running',
        approvalTool: undefined,
        reviewing: false,
        startedAt: Math.min(agent.startedAt, at),
      },
    })
  })
  showStatus($, await read($, agents))
}

export function trackAgents(on: On) {
  on('classic.PermissionRequest', async ($, e, next) => {
    const id = e.agent_id
    if (id === undefined) return next(e)
    await update($, agents, all => {
      const agent = all[id]
      return agent ? { ...all, [id]: { ...agent, approvalTool: e.tool_name } } : all
    })
    return next(e)
  })

  on('tool.run', async ($, e, next) => {
    if (e.agentId !== undefined) await clearApproval($, e.agentId, String(e.tool))
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    const at = await $.clock.now()
    const step: HudStep = {
      id: e.tool_use_id ?? `${at}-${String(e.tool)}`,
      at,
      tool: String(e.tool),
      detail: detailOf(e as unknown as Record<string, unknown>),
      state: 'run',
    }
    const agentId = e.agentId
    if (agentId === undefined) {
      await update($, main, top => ({ lastAt: at, calls: top.calls + 1, step }))
    } else {
      await update($, agents, all => withStep(all, agentId, step))
    }

    let state: HudStepState = 'err'
    try {
      const ran = await next(e)
      state = ran.deny !== undefined ? 'deny' : ran.isError === true ? 'err' : 'ok'
      return ran
    } finally {
      const end = await $.clock.now()
      if (agentId === undefined) {
        await update($, main, top =>
          top.step?.id === step.id ? { ...top, lastAt: end, step: { ...step, state } } : top,
        )
      } else {
        await update($, agents, all => withStepEnded(all, agentId, step, state, end))
      }
    }
  })}

export async function finishAgent($: EngineInterface, agentId: string, e: TurnCompleteInput) {
  const at = await $.clock.now()
  const usage = e.usage
  const tokens =
    usage === undefined
      ? undefined
      : usage.input_tokens + usage.output_tokens + usage.cache_read_input_tokens + usage.cache_creation_input_tokens
  const status = e.reason === 'answer' ? 'completed' : e.reason === 'aborted' ? 'stopped' : 'failed'
  await update($, agents, all => {
    const agent = all[agentId]
    if (agent === undefined) return all
    return {
      ...all,
      [agentId]: {
        ...agent,
        status,
        approvalTool: undefined,
        endedAt: at,
        lastAt: at,
        answer: e.answer.trim() === '' ? agent.answer : oneLine(e.answer, 200),
        tokens: tokens === undefined ? agent.tokens : (agent.tokens ?? 0) + tokens,
      },
    }
  })
  showStatus($, await read($, agents))
}

export async function renderAgents(
  $: EngineInterface,
  e: RenderInput<'Pane'>,
  at: number,
  motion: boolean,
  compact: boolean,
  folded: boolean,
  captain: { role: Role; pose: Pose },
) {
  const ui = $.ui.resolve(e)
  const { Box, Text, Button } = ui
  const Input = 'Input' in ui ? ui.Input : undefined

  const [all, picked, top] = await Promise.all([
    read($, agents),
    read($, selected),
    read($, main),
    read($, now),
  ])
  const rows = treeOrder(Object.values(all))
  const live = rows.filter(row => isBusy(row.agent.status)).length
  const done = rows.filter(row => row.agent.status === 'completed').length
  const other = rows.filter(row => !isLive(row.agent.status) && row.agent.status !== 'completed').length
  const focusId = picked ?? e.props.view.agentId ?? null
  const focus = focusId === null ? undefined : all[focusId]

  const pick = (id: string) => () => {
    void update($, selected, current => (current === id ? null : id))
  }

  const Svg = e.surface === 'desktop' && 'Svg' in ui ? ui.Svg : undefined
  const Raster = e.surface === 'terminal' && 'Raster' in ui ? ui.Raster : undefined
  const room = e.props.bodyColumns
  const crew = rows.map(({ agent, depth }, index) => ({
    agent, depth, index, key: `face-${agent.id}`, role: roleOf(agent), pose: poseOf(agent, at, isLive(agent.status)),
  }))
  // The full tree stays in its original order, including teammates outside this strip.
  const seats = !compact ? Math.min(6, Math.floor(room / (Raster ? WIDTH : 12))) : 0
  const priority = (a: HudAgent) => a.id === focusId ? 0 : a.approvalTool && isLive(a.status) ? 1 : isBusy(a.status) ? 2 : 3
  // Reserve room for approvals without renumbering the rest of the tree.
  const prioritized = (limit: number, activeOnly: boolean) => crew
    .filter(({ agent }) => !activeOnly || isBusy(agent.status) || (agent.approvalTool && isLive(agent.status)))
    .sort((a, b) => priority(a.agent) - priority(b.agent) || a.index - b.index)
    .slice(0, limit).sort((a, b) => a.index - b.index)
  const visible = seats > 0 && (Svg || Raster) ? prioritized(seats, false) : []
  const approvals = crew.filter(({ agent }) => agent.approvalTool && isLive(agent.status))
  const leader = { ...captain, key: 'portrait' }
  const showLeader = !!(Svg || Raster) && seats > visible.length
  if (Raster && !compact) fly($, motion ? (showLeader ? [...visible, leader] : visible) : [])

  const send = (agent: HudAgent) => async (text: string) => {
    const message = text.trim()
    if (message === '') return
    const sent = await $.session.send({ to: { agentId: agent.id }, text: message })
    $.ui.toast(sent.isDelivered ? `Sent to ${agent.label}` : `Not sent: ${sent.reason}`)
  }

  const stop = (agent: HudAgent) => async () => {
    const ran = await $.tool.call({
      tool: 'TaskStop',
      task_id: agent.teammateId ?? agent.id,
      consent: `The user pressed "Stop" on agent ${agent.label} in the agent control pane.`,
    })
    if (ran.deny !== undefined) $.ui.toast(`Not stopped: ${ran.deny}`)
    else if (ran.isError === true) $.ui.toast(`Not stopped: ${ran.text}`)
    else $.ui.toast(`Stopped ${agent.label}`)
  }

  const count = rows.length
  const strip = visible.length > 0 || showLeader ? (
    <Box flexDirection="row">
      {visible.map(({ agent, index, key, role, pose }) => {
        const label = `${agent.id === focusId ? '›' : ''}${index + 1} ${role}`
        return (
          <Box key={key} flexDirection="column" width={Raster ? WIDTH : 12} alignItems="center">
            {Raster && <Raster key={key} columns={WIDTH} rows={HEIGHT / 2} cells={cells(role, pose, false)} />}
            <Button key={`crew-${agent.id}`} plain label={label} onPress={pick(agent.id)}>
              {Svg ? (
                <Box flexDirection="column" alignItems="center">
                  <Svg source={portrait(role, pose, motion)} alt={`${role === 'Reviewer' ? 'Lizard' : 'Clawd'} · ${role} · ${pose}`} width={84} height={56} />
                  <Text bold={agent.id === focusId}>{label}</Text>
                </Box>
              ) : label}
            </Button>
          </Box>
        )
      })}
      {showLeader && (
        <Box flexDirection="column" width={Raster ? WIDTH : 12} alignItems="center">
          {Raster && <Raster key={leader.key} columns={WIDTH} rows={HEIGHT / 2} cells={cells(leader.role, leader.pose, false)} />}
          {Svg && <Svg source={portrait(leader.role, leader.pose, motion)}
            alt={`${leader.role === 'Captain' ? 'Clawd · Captain' : 'Lizard · Reviewer'} · ${leader.pose}`}
            width={84} height={56} />}
          {count > 0 && <Text dimColor>{leader.role === 'Captain' ? 'Captain' : 'Lizard'}</Text>}
        </Box>
      )}
    </Box>
  ) : null

  const alerts = approvals.map(({ agent, index }) => (
    <Box key={`approval-${agent.id}`} flexDirection="row" gap={1}>
      <Button key={`inspect-${agent.id}`} plain label={`${index + 1} ${agent.name ?? agent.label}`} onPress={pick(agent.id)} />
      <Text color="warning" wrap="truncate-end">{agent.approvalTool} needs approval</Text>
    </Box>
  ))

  const trail = folded ? focus?.steps.slice(-1) : focus?.steps
  const detail = focus === undefined ? null : (
    <Box flexDirection="column" marginTop={folded ? 0 : 1}>
      <Text bold wrap="truncate-end">
        {focus.name ?? focus.label}
      </Text>
      {!folded && <Text dimColor wrap="truncate-end">
        {[
          focus.type,
          shortModel(focus.model),
          `started ${clockTime(focus.startedAt)}`,
          `${focus.calls} calls`,
          focus.errors > 0 ? `${focus.errors} errors` : undefined,
          focus.tokens !== undefined ? kTokens(focus.tokens) : undefined,
        ]
          .filter(part => part !== undefined)
          .join(' · ')}
      </Text>}
      {!folded && focus.name !== undefined && (
        <Text dimColor wrap="truncate-end">
          {focus.label}
        </Text>
      )}
      {trail?.map(step => (
        <Box key={`step-${step.id}`} flexDirection="row">
          {!folded && <Text dimColor>{clockTime(step.at)} </Text>}
          <Text color={step.state === 'err' || step.state === 'deny' ? 'red' : undefined}>
            {STEP_MARK[step.state]}{' '}
          </Text>
          <Text wrap="truncate-end">{stepLine(step)}</Text>
        </Box>
      ))}
      {!folded && focus.steps.length === 0 && <Text dimColor>No tool calls yet.</Text>}
      {focus.answer !== undefined && !isLive(focus.status) && (
        <Text wrap={folded ? 'truncate-end' : 'wrap'}>Answer: {focus.answer}</Text>
      )}
      {Input !== undefined && (
        <Input
          key={`msg-${focus.id}`}
          placeholder={isLive(focus.status) ? 'Message this agent…' : 'Ask it a follow-up…'}
          submitLabel="Send"
          onSubmit={send(focus)}
        />
      )}
      <Box flexDirection="row" gap={1}>
        {isLive(focus.status) && (
          <Button key="stop" label="Stop" onPress={stop(focus)} />
        )}
        {picked !== null && (
          <Button key="back" label="Back" hotkey="b" onPress={() => void update($, selected, () => null)} />
        )}
      </Box>
    </Box>
  )
  const listed = folded ? (picked && focus ? [] : prioritized(3, true)) : crew
  const list = listed.length === 0 && (folded || !top.step) ? null : (
    <Box flexDirection="column" marginTop={folded ? 0 : 1}>
      {!folded && <Text bold wrap="truncate-end">
        {rows.length === 0
          ? 'No subagents yet'
          : `${live} running · ${done} done${other > 0 ? ` · ${other} stopped or failed` : ''}`}
      </Text>}
      {!folded && top.step !== undefined && (
        <Text dimColor wrap="truncate-end">
          main: {STEP_MARK[top.step.state]} {stepLine(top.step)} · {ago(at - top.lastAt)} ago
        </Text>
      )}
      {listed.map(({ agent, depth, index: i, role }) => {
        const { glyph, color, word } = look(agent, at)
        const last = agent.steps[agent.steps.length - 1]
        return (
          <Box key={`row-${agent.id}`} flexDirection="row">
            <Text color={color}>
              {'  '.repeat(folded ? Math.min(depth, 1) : depth)}
              {agent.id === focusId ? '›' : ' '}
              {glyph}{' '}
            </Text>
            <Button
              key={`pick-${agent.id}`}
              plain
              hotkey={i < 9 ? String(i + 1) : undefined}
              label={folded ? oneLine(agent.name ?? agent.label, Math.max(5, Math.floor(room / 2) - 3)) : agent.name ?? agent.label}
              onPress={pick(agent.id)}
            />
            <Text dimColor wrap="truncate-end">
              {'  '}
              {!folded && role !== 'Helper' ? `${role} · ` : ''}{word}
              {!folded && isLive(agent.status) && last !== undefined ? `  ${stepLine(last)}` : ''}
            </Text>
          </Box>
        )
      })}
    </Box>
  )
  const first = approvals[0]?.agent
  const active = crew.find(row => row.agent.id === focusId && isBusy(row.agent.status))
    ?? crew.find(row => row.role === 'Reviewer' && isBusy(row.agent.status))
    ?? crew.find(row => isBusy(row.agent.status))
  const reviewing = active?.role === 'Reviewer'
  const approval = first ? `${first.approvalTool} · ${first.name ?? first.label}` : undefined
  const activity = active?.agent.name ?? active?.agent.label ?? (top.step && stepLine(top.step))
  return { count, live, reviewing, strip, alerts, approval, activity, detail, list }
}
