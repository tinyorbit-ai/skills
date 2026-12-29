import { expect, mock, test } from 'claude-code/testing'
import type { AgentInfo } from 'claude-code'

const TASK = {
  kind: 'local_agent', taskStatus: 'running', label: '', startTime: 0, cwd: '/repo',
  tokenCount: 0, hasRow: true,
} as const

const PANE = {
  component: 'Pane',
  requestId: 'hud',
  props: {
    title: 'HUD',
    isFocused: true,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

const SPAWN = {
  tool_use_id: 'toolu_spawn',
  prompt: 'Build the billing API',
  description: 'billing api',
  subagentType: 'general-purpose',
  provider: { plugin: 'engine', tier: 'core' },
  parentModel: 'claude-opus-5-5',
  background: true,
  fork: false,
} as const

const SURFACES = ['terminal', 'desktop'] as const

test('a spawned agent and its tool calls show in the pane', async ($, on) => {
  mock.clock(on, { now: 1_000_000 })
  on('agent.spawn', () => ({ model: 'claude-opus-5-5', agentId: 'agent-1' }))
  on('tool.call', () => ({ result: { stdout: 'ok', stderr: '' } }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isPlaced: true } }))

  await $.agent.spawn(SPAWN)
  // A subagent's call: the engine stamps agentId, which the kit's call type leaves out.
  const fromAgent = { tool: 'Bash', command: 'bun test billing', agentId: 'agent-1' } as const
  await $.tool.call(fromAgent)
  await $.tool.call({ tool: 'Read', file_path: '/repo/src/billing/plan.ts' })

  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ plugin: 'hud', surface, ...PANE })
    expect(await ui.find({ text: /1 running/ })).toBeDefined()
    expect(await ui.find({ text: /main: ✓ Read billing\/plan\.ts/ })).toBeDefined()
    expect(await ui.find({ key: 'pick-agent-1' })).toBeDefined()
    expect(await ui.find({ text: /1 calls/ })).toBeUndefined()

    await ui.press({ key: 'pick-agent-1' })
    expect(await ui.find({ text: /general-purpose · opus-5-5 · started .* · 1 calls/ })).toBeDefined()
    const trail = await ui.findAll({ type: 'Text', text: /^Bash bun test billing$/ })
    expect(trail).toHaveLength(1)

    await ui.press({ key: 'back' })
    expect(await ui.find({ text: /1 calls/ })).toBeUndefined()
    await ui.unmount()
  }
})

test('the message box and Stop reach the picked agent', async ($, on) => {
  mock.clock(on)
  const sent: unknown[] = []
  const stopped: unknown[] = []
  on('agent.spawn', () => ({ model: 'claude-sonnet-5-5', agentId: 'agent-2' }))
  on('session.send', ($, e) => {
    sent.push(e)
    return { isDelivered: true }
  })
  on('tool.call', { tool: 'TaskStop' }, ($, e) => {
    stopped.push(e.task_id)
    return { result: { message: 'stopped', task_id: 'agent-2', task_type: 'local_agent' } }
  })
  on('ui.status', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isPlaced: true } }))

  await $.agent.spawn({ ...SPAWN, name: 'billing' })

  const ui = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE })
  await ui.press({ key: 'pick-agent-2' })
  await ui.input({ key: 'msg-agent-2', text: 'Only touch billing code' })
  expect(sent).toHaveLength(1)
  expect(sent[0]).toMatchObject({ text: 'Only touch billing code' })
  expect(JSON.stringify(sent[0])).toContain('agent-2')

  await ui.press({ key: 'stop' })
  expect(stopped).toEqual(['agent-2'])
})

test('finished, killed, quiet and earlier agents read right', async ($, on) => {
  const clock = mock.clock(on, { now: 0 })
  const status: (string | undefined)[] = []
  let listed: AgentInfo[] = [{ ...TASK, tokenSamples: [], id: 'agent-3', description: 'research', type: 'Explore', status: 'running' }]
  on('agent.spawn', ($, e) =>
    e.description === 'research'
      ? { model: 'claude-haiku-4-5', agentId: 'agent-3' }
      : { model: 'claude-opus-5-5', agentId: 'agent-5' },
  )
  on('agent.list', () => ({ value: listed }))
  on('command.register', () => ({ value: { command: 'hud' } }))
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('ui.status', ($, e) => {
    status.push(e.text)
    return { value: undefined }
  })
  on('turn.complete', ($, e) => ({ text: e.answer }))
  on('ui.open', () => ({ value: { isPlaced: true } }))

  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await $.agent.spawn({ ...SPAWN, description: 'research', subagentType: 'Explore' })
  await $.agent.spawn({ ...SPAWN, tool_use_id: 'toolu_slow', description: 'slow migration' })
  expect(status[status.length - 1]).toBe('2 running · /hud')

  await clock.advance(5_000)
  await $.turn.complete({
    answer: 'Found 3 webhook handlers.\nDetails follow.',
    durationMs: 5_000,
    isAborted: false,
    turnId: 'turn-3',
    agentId: 'agent-3',
    reason: 'answer',
  })

  listed = [
    { ...TASK, tokenSamples: [], id: 'agent-3', description: 'research', type: 'Explore', status: 'completed', taskStatus: 'completed' },
    { ...TASK, tokenSamples: [], id: 'agent-4', description: 'security audit', type: 'general-purpose', status: 'killed', taskStatus: 'killed' },
    { ...TASK, tokenSamples: [], id: 'agent-5', description: 'slow migration', type: 'general-purpose', status: 'running' },
  ]
  await clock.advance(120_000)

  const ui = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE })
  expect(await ui.find({ text: /done in 5s/ })).toBeDefined()
  expect(await ui.find({ text: /killed after/ })).toBeDefined()
  expect(await ui.find({ key: 'pick-agent-4' })).toBeDefined()
  expect(await ui.find({ text: /quiet 2m/ })).toBeDefined()
  expect(await ui.find({ text: /1 running · 1 done · 1 stopped or failed/ })).toBeDefined()

  await ui.press({ key: 'pick-agent-3' })
  expect(await ui.find({ text: /Answer: Found 3 webhook handlers\. Details follow\./ })).toBeDefined()
  expect(await ui.find({ key: 'stop' })).toBeUndefined()
  expect(status[status.length - 1]).toBe('1 running · /hud')
})

test('a waiting agent counts as running and an idle teammate does not', async ($, on) => {
  const clock = mock.clock(on, { now: 0 })
  const status: (string | undefined)[] = []
  on('agent.list', () => ({
    value: [
      { ...TASK, tokenSamples: [], id: 'agent-7', description: 'long build', type: 'general-purpose', status: 'waiting' },
      { ...TASK, tokenSamples: [], kind: 'in_process_teammate', id: 'agent-8', description: 'pair', type: 'teammate', status: 'idle', teammateId: 'pair@team', name: 'pair' },
    ],
  }))
  on('command.register', () => ({ value: { command: 'hud' } }))
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('ui.status', ($, e) => {
    status.push(e.text)
    return { value: undefined }
  })

  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await clock.advance(3_000)

  const ui = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE })
  expect(await ui.find({ text: /waiting \d+s/ })).toBeDefined()
  expect(await ui.find({ text: /idle \d+s/ })).toBeDefined()
  expect(await ui.find({ text: /1 running · 0 done/ })).toBeDefined()
  expect(status[status.length - 1]).toBe('1 running · /hud')
})

test('the crew picks the right reviewer on both surfaces without exposing tool text in art', async ($, on) => {
  const clock = mock.clock(on)
  const sent: string[] = []
  const frames: string[] = []
  on('agent.spawn', ($, e) => ({ model: 'opus', agentId: e.tool_use_id }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.blit', ($, e) => {
    if (e.key === 'face-pr' && 'cells' in e) frames.push(e.cells)
    return { value: {} }
  })
  on('session.send', ($, e) => {
    sent.push(e.to)
    return { isDelivered: true }
  })
  await $.agent.spawn({ ...SPAWN, description: 'Build preview', tool_use_id: 'web' })
  await $.agent.spawn({ ...SPAWN, subagentType: 'code-reviewer', description: 'API <unsafe>', tool_use_id: 'pr' })
  await $.agent.spawn({ ...SPAWN, description: 'Review the diff', tool_use_id: 'diff' })
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ plugin: 'hud', surface, ...PANE })
    if (surface === 'desktop') {
      const art = await ui.findAll({ type: 'Svg' })
      expect(art.map(tile => tile.props['alt'])).toEqual([
        'Clawd · Builder · working', 'Lizard · Reviewer · working', 'Lizard · Reviewer · working', 'Clawd · Captain · ready',
      ])
      expect(art[0]?.props['source']).toContain('#ff6047')
      expect(art[1]?.props['source']).toContain('#98dc58')
      expect(art[1]?.props['source']).not.toContain('unsafe')
    } else {
      const art = (await ui.findAll({ type: 'Raster' })).filter(node => node.props['columns'] === 20)
      expect(art).toHaveLength(3)
      expect(art[0]?.props['cells']).not.toBe(art[1]?.props['cells'])
      expect(art[2]?.props['cells']).toBe(art[1]?.props['cells'])
      await clock.advance(1_100)
      expect(new Set(frames).size).toBe(2)
    }
    await ui.press({ key: 'crew-pr' })
    expect(await ui.find({ text: /code-reviewer · opus/ })).toBeDefined()
    await ui.input({ key: 'msg-pr', text: 'Review again' })
    await ui.press({ key: 'back' })
    await ui.unmount()
  }
  expect(sent).toEqual(['pr', 'pr'])
  const compact = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE, props: { ...PANE.props, bodyColumns: 32 } })
  expect(await compact.find({ key: 'face-pr' })).toBeUndefined()
  expect((await compact.find({ key: 'pick-pr' }))?.props['hotkey']).toBe('2')
  await compact.press({ key: 'pick-pr' })
  expect(await compact.find({ key: 'stop' })).toBeDefined()
  const count = frames.length
  await clock.advance(1_100)
  expect(frames).toHaveLength(count)
})

test('only an actual approval raises a flag, even with other tools and motion off', { options: { motion: 'off' } }, async ($, on) => {
  const clock = mock.clock(on)
  const paints: string[] = []
  on('agent.spawn', () => ({ model: 'opus', agentId: 'qa' }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.blit', ($, e) => { paints.push(e.key); return { value: {} } })
  on('tool.call', () => ({ result: { stdout: '', stderr: '' } }))
  on('classic.PermissionRequest', () => ({}))
  on('turn.complete', ($, e) => ({ text: e.answer }))
  await $.agent.spawn({ ...SPAWN, name: 'lizard-qa' })
  const terminal = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE })
  const desktop = await $.ui.mount({ plugin: 'hud', surface: 'desktop', ...PANE })
  const face = async () => (await desktop.find({ type: 'Svg' }))?.props
  expect((await face())?.['alt']).toBe('Lizard · Reviewer · working')
  expect((await face())?.['source']).not.toContain('animation')
  await clock.advance(100_000)
  expect(paints).toHaveLength(0)
  expect(await terminal.find({ text: 'needs approval' })).toBeUndefined()
  await $.classic.PermissionRequest({ agent_id: 'qa', tool_name: 'Bash', tool_input: {} })
  await $.tool.call({ agentId: 'qa', tool: 'Read', file_path: '/repo/file' })
  expect((await face())?.['alt']).toBe('Lizard · Reviewer · needs you')
  expect(await terminal.find({ text: 'needs approval' })).toBeDefined()
  await $.tool.call({ agentId: 'qa', tool: 'Bash', command: 'bun test' })
  expect(await terminal.find({ text: 'needs approval' })).toBeUndefined()
  await $.turn.complete({ agentId: 'qa', turnId: 'turn', durationMs: 100_000, isAborted: false, answer: 'ok', reason: 'answer' })
  expect((await face())?.['alt']).toBe('Lizard · Reviewer · done')
})

test('tool activity changes the pose, not the agent identity', async ($, on) => {
  const clock = mock.clock(on)
  on('agent.spawn', ($, e) => ({ model: 'opus', agentId: e.tool_use_id }))
  on('ui.status', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'hud' } }))
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('agent.list', () => ({ value: [] }))
  let during: unknown
  on('tool.call', async () => {
    await clock.advance(21_000)
    during = (await faces())[1]
    return { result: { stdout: '', stderr: '' } }
  })
  await $.session.start({ cwd: '/repo', surface: 'desktop', isInteractive: true })
  for (const [id, description] of [['design', 'Design screens'], ['test', 'Run tests'], ['scout', 'Research layouts'], ['misc', 'An unknown job']] as const) {
    await $.agent.spawn({ ...SPAWN, tool_use_id: id, description })
  }
  const desktop = await $.ui.mount({ plugin: 'hud', surface: 'desktop', ...PANE })
  const faces = async () => (await desktop.findAll({ type: 'Svg' })).map(x => x.props['alt'])
  expect(await faces()).toEqual(['Clawd · Designer · working', 'Clawd · Tester · working', 'Clawd · Scout · working', 'Clawd · Helper · working', 'Clawd · Captain · ready'])
  await $.tool.call({ agentId: 'test', tool: 'Bash', command: 'bun test' })
  expect(during).toBe('Clawd · Tester · coffee')
  expect((await faces())[1]).toBe('Clawd · Tester · working')
})

test('a Lizard review keeps its portrait when its Skill call rolls out of the trail', async ($, on) => {
  mock.clock(on)
  on('agent.spawn', () => ({ model: 'opus', agentId: 'general' }))
  on('ui.status', () => ({ value: undefined }))
  on('tool.call', () => ({ result: {} }))
  await $.agent.spawn(SPAWN)
  await $.tool.call({ agentId: 'general', tool: 'Skill', skill: 'lizard' })
  for (let i = 0; i < 13; i++) await $.tool.call({ agentId: 'general', tool: 'Read', file_path: '/repo/file' })
  const ui = await $.ui.mount({ plugin: 'hud', surface: 'desktop', ...PANE })
  expect((await ui.find({ type: 'Svg' }))?.props['alt']).toBe('Lizard · Reviewer · working')
})

test('compact prioritizes approvals, keeps original digits and tucks history behind More', async ($, on) => {
  mock.clock(on)
  on('agent.spawn', ($, e) => ({ model: 'opus', agentId: e.tool_use_id }))
  on('ui.status', () => ({ value: undefined }))
  on('classic.PermissionRequest', () => ({}))
  on('turn.complete', ($, e) => ({ text: e.answer }))
  for (const id of ['one', 'two', 'three', 'four', 'five']) {
    await $.agent.spawn({ ...SPAWN, name: id, tool_use_id: id })
  }
  await $.classic.PermissionRequest({ agent_id: 'five', tool_name: 'Bash', tool_input: {} })
  const props = { ...PANE.props, placement: 'inline' } as const
  const ui = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE, props })
  expect(await ui.find({ text: 'Bash · five' })).toBeDefined()
  expect(await ui.find({ key: 'pick-four' })).toBeUndefined()
  expect((await ui.find({ key: 'pick-five' }))?.props['hotkey']).toBe('5')
  await ui.press({ key: 'pick-five' })
  expect(await ui.find({ key: 'stop' })).toBeDefined()
  expect(await ui.find({ key: 'pick-one' })).toBeUndefined()
  await ui.press({ key: 'back' })
  await ui.press({ key: 'more' })
  expect(await ui.find({ key: 'pick-four' })).toBeDefined()
  await ui.press({ key: 'more' })
  for (const agentId of ['one', 'two', 'three', 'four', 'five']) {
    await $.turn.complete({ agentId, turnId: agentId, durationMs: 200, isAborted: false, answer: 'ok', reason: 'answer' })
  }
  expect(await ui.findAll({ type: 'Text' })).toHaveLength(2)
  await ui.press({ key: 'more' })
  expect(await ui.find({ key: 'pick-one' })).toBeDefined()
})

const inline = { ...PANE.props, placement: 'inline', bodyColumns: 42, scroll: { offset: 0, bodyRows: 5 } } as const
const finish = (agentId?: string) => ({
  agentId, turnId: 't', durationMs: 2000, isAborted: false, answer: 'OK', reason: 'answer',
}) as const

for (const textOnly of [false, true]) {
  test('compact Lizard follows a mixed crew through approval and back to Clawd' +
    (textOnly ? ' without images' : ''), async ($, on) => {
    const clock = mock.clock(on)
    const pictures: string[] = [], cells: string[] = []
    on('agent.spawn', ($, e) => ({ model: 'opus', agentId: e.tool_use_id }))
    on('ui.status', () => ({ value: undefined }))
    on('turn.complete', ($, e) => ({ text: e.answer }))
    on('classic.PermissionRequest', () => ({}))
    on('tool.call', () => ({ result: {} }))
    on('ui.blit', ($, e) => {
      if ('cells' in e) cells.push(e.cells)
      else if ('png' in e.source) {
        if (textOnly) return { value: { deny: 'No images' } }
        pictures.push(e.source.png)
      }
      return { value: {} }
    })
    await $.agent.spawn({ ...SPAWN, name: 'Builder', description: 'Build preview', tool_use_id: 'web' })
    const ui = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE, props: inline })
    const widget = await $.ui.mount({ plugin: 'hud', surface: 'desktop', ...PANE, props: { ...inline, placement: 'widget' } })
    const face = async () => (await widget.find({ type: 'Svg' }))?.props
    const portrait = async () => ui.find({ key: 'portrait' })
    const hasImages = (await portrait())?.type === 'Image'
    expect((await face())?.['alt']).toBe('Clawd · Captain · working')
    await $.agent.spawn({ ...SPAWN, name: 'Lizard', subagentType: 'code-reviewer', tool_use_id: 'pr', description: 'Check the patch' })
    expect((await face())?.['alt']).toBe('Lizard · Reviewer · working')
    expect((await face())?.['source']).toContain('#98dc58')
    expect((await face())?.['source']).toContain('animation')
    expect(await ui.find({ text: /Reviewing.*2 running/ })).toBeDefined()
    expect(await ui.find({ text: 'Lizard' })).toBeDefined()
    expect((await ui.find({ key: 'pick-pr' }))?.props['hotkey']).toBe('2')
    const tile = await portrait()
    expect(tile?.props['rows']).toBe(2)
    expect(tile?.props['columns']).toBe(6)
    await clock.advance(1_800)
    if (hasImages && !textOnly) {
      expect(tile?.props['alt']).toBe('Lizard')
      expect(new Set(pictures).size).toBeGreaterThan(2)
      expect(cells).toHaveLength(0)
    } else {
      expect((await portrait())?.type).toBe('Raster')
      expect(new Set(cells).size).toBeGreaterThan(2)
      for (const raw of cells) {
        const words = new Uint32Array(Uint8Array.from(atob(raw), c => c.charCodeAt(0)).buffer)
        expect([...words]).toContain(0x98dc58)
        expect([...words]).toContain(0xffc547)
      }
    }
    await $.classic.PermissionRequest({ agent_id: 'pr', tool_name: 'Read', tool_input: {} })
    expect(await ui.find({ text: 'Needs you' })).toBeDefined()
    expect((await face())?.['alt']).toBe('Clawd · Captain · needs you')
    await $.tool.call({ agentId: 'pr', tool: 'Read', file_path: '/repo/file' })
    expect((await face())?.['alt']).toBe('Lizard · Reviewer · working')
    await ui.press({ key: 'pick-web' })
    expect((await face())?.['alt']).toBe('Clawd · Captain · working')
    await ui.press({ key: 'back' })
    expect((await face())?.['alt']).toBe('Lizard · Reviewer · working')
    await $.turn.complete(finish('pr'))
    expect(await ui.find({ text: '1 running' })).toBeDefined()
    expect((await face())?.['alt']).toBe('Clawd · Captain · working')
    await $.tool.call({ agentId: 'web', tool: 'Skill', skill: 'lizard' })
    expect((await face())?.['alt']).toBe('Lizard · Reviewer · working')
    await $.turn.complete(finish('web'))
    expect((await face())?.['alt']).toBe('Clawd · Captain · ready')
  })
}

test('main compact reviews keep the Lizard still with motion off and clear it on completion',
  { options: { motion: 'off' } }, async ($, on) => {
    const clock = mock.clock(on)
    const paints: string[] = []
    on('turn.start', ($, e) => ({ turnId: e.turnId }))
    on('turn.complete', ($, e) => ({ text: e.answer }))
    on('skill.prompt', ($, e) => ({ text: e.text }))
    on('ui.blit', ($, e) => { paints.push(e.key); return { value: {} } })
    const ui = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE, props: inline })
    const desktop = await $.ui.mount({ plugin: 'hud', surface: 'desktop', ...PANE, props: inline })
    const face = async () => (await desktop.find({ type: 'Svg' }))?.props
    for (const skill of ['lizard', 'code-review', 'forge-review', 'review']) {
      await $.turn.start({ text: 'Check patch', turnId: 't' })
      await $.skill.prompt({ skill, text: 'Look at this patch' })
      expect(await ui.find({ text: 'Reviewing' })).toBeDefined()
      expect((await face())?.['alt']).toBe('Lizard · Reviewer · working')
      expect((await face())?.['source']).not.toContain('animation')
      const raw = String((await ui.find({ key: 'portrait' }))?.props['cells'])
      expect([...new Uint32Array(Uint8Array.from(atob(raw), c => c.charCodeAt(0)).buffer)]).toContain(0x98dc58)
      await ui.redraw({ ...inline, scroll: { offset: 0, bodyRows: 1 } })
      expect(await ui.find({ text: /◔▟◉/ })).toBeDefined()
      await ui.redraw(inline)
      await clock.advance(2_000)
      await $.turn.complete(finish())
      expect((await face())?.['alt']).toBe('Clawd · Captain · ready')
    }
    expect(paints).toHaveLength(0)
  })
