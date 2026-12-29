import { expect, mock, test } from 'claude-code/testing'
import type { ModelCompleteResult, On } from 'claude-code'

const PANE = {
  component: 'Pane',
  requestId: 'hud',
  props: {
    title: 'HUD',
    isFocused: true,
    bodyColumns: 48,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

const BAND = {
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 8,
    bodyColumns: 110,
    scroll: { offset: 0, bodyRows: 8 },
    view: {},
  },
} as const

const SURFACES = ['terminal', 'desktop'] as const

const USAGE = { input_tokens: 900, output_tokens: 120, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }

type World = {
  // What the reader model answers each time it is asked, in order; the last one repeats.
  replies: ModelCompleteResult[]
  read: { model: string; prompt: string; system: string | undefined }[]
  filled: string[]
  registered: string[]
  opened: string[]
  copied: string[]
  // The banner frames painted, as cells.
  blits: string[]
  faces: string[]
  pictures: string[]
  rejectImages?: boolean
  // Where the session draws; empty for a -p run or an SDK worker.
  surfaces: ('terminal' | 'desktop')[]
}

const world = (...replies: ModelCompleteResult[]): World => ({ replies, read: [], filled: [], registered: [], opened: [], copied: [], blits: [], faces: [], pictures: [], surfaces: ['terminal'] })

const reading = (found: Record<string, unknown>): ModelCompleteResult => ({
  isAnswered: true,
  text: `Here it is:\n${JSON.stringify(found)}`,
  usage: USAGE,
})

// The machine beneath the plugin: the reader model, the prompt box and the surface.
const machine = (on: On, w: World): void => {
  on('model.complete', ($, e) => {
    w.read.push({ model: e.model, prompt: e.prompt, system: e.system })
    const reply = (w.replies.length > 1 ? w.replies.shift() : w.replies[0]) ?? reading({})
    return { value: reply }
  })
  on('prompt.fill', ($, e) => {
    w.filled.push(e.text)
    return { isFilled: true, text: e.text, cursor: e.text.length }
  })
  on('prompt.submit', ($, e) => ({ text: e.text }))
  on('turn.start', ($, e) => ({ turnId: e.turnId }))
  on('turn.complete', ($, e) => ({ text: e.answer }))
  on('command.register', ($, e) => {
    w.registered.push(e.name)
    return { value: { command: e.name } }
  })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('ui.open', ($, e) => {
    w.opened.push(e.id)
    return { value: { isPlaced: true } }
  })
  on('session.surfaces', () => ({ value: w.surfaces }))
  on('ui.blit', ($, e) => {
    if ('cells' in e) {
      if (e.key === 'banner') w.blits.push(e.cells)
      if (e.key === 'portrait') w.faces.push(e.cells)
    } else if ('png' in e.source) {
      w.pictures.push(e.source.png)
      if (w.rejectImages) return { value: { deny: 'blocked by tmux', fix: 'tmux-passthrough' as const } }
    }
    return { value: {} }
  })
  on('ui.copy', ($, e) => {
    w.copied.push(e.text)
    return { value: { isCopied: true } }
  })
  on('ui.toast', () => ({ value: undefined }))
  // What the engine draws above the prompt when no plugin adds anything.
  on('ui.render', () => ({ type: 'Box', props: {}, children: [] }))
}

const typed = (text: string) => ({ text, wait: false, origin: { kind: 'composer' } }) as const

const ended = (answer: string, turnId = 'turn-1') =>
  ({ answer, durationMs: 4_000, isAborted: false, turnId, reason: 'answer' }) as const

const FIRST = reading({
  resolved: [],
  asks: ['Should I bump forge-gate so both bands stack?'],
  answers: [{ q: 'Does it work on desktop?', a: 'Yes. The band and the pane both draw there.' }],
  links: [
    { kind: 'pr', label: '', href: 'https://github.com/tinyorbit-ai/skills/pull/41' },
    { kind: 'file', label: 'register.tsx', href: '/Users/me/code/skills/mods/hud/hooks/register.tsx:12' },
    { kind: 'link', label: 'bad', href: 'javascript:alert(1)' },
  ],
  notes: ['Not checked in the desktop app yet.'],
  tips: ['A pane opened unasked only seats on a wide terminal.'],
  next: 'Install the mod and open the desktop app.',
})

test('a finished turn fills the pane on every surface', { options: { reader: true } }, async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 })
  const w = world(FIRST)
  machine(on, w)

  await $.prompt.submit(typed('Does it work on desktop? Then open the PR.'))
  await $.turn.start({ text: 'Does it work on desktop? Then open the PR.', turnId: 'turn-1' })
  await $.turn.complete(ended('Yes, it draws on desktop. PR: https://github.com/tinyorbit-ai/skills/pull/41'))
  expect(w.read).toHaveLength(0)
  await clock.advance(5)

  expect(w.read).toHaveLength(1)
  expect(w.read[0]?.model).toBe('haiku')
  const sent = JSON.parse(w.read[0]?.prompt ?? '{}')
  expect(sent.person).toEqual(['Does it work on desktop? Then open the PR.'])
  expect(sent.reply).toContain('it draws on desktop')
  expect(sent.open).toEqual([])

  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ plugin: 'hud', surface, ...PANE })
    expect(await ui.find({ text: 'NEEDS YOU' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^Should I bump forge-gate so both bands stack\?$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^Yes\. The band and the pane both draw there\.$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^Not checked in the desktop app yet\.$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^Did you know\? A pane opened unasked only seats on a wide terminal\.$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^Install the mod and open the desktop app\.$/ })).toBeDefined()

    // A terminal opens a file; the other surfaces are sent https links only, so the
    // file is a button that copies its path.
    const links = await ui.findAll({ type: 'Link' })
    expect(links.map(link => link.props['href'])).toEqual(
      surface === 'terminal'
        ? ['https://github.com/tinyorbit-ai/skills/pull/41', 'file:///Users/me/code/skills/mods/hud/hooks/register.tsx']
        : ['https://github.com/tinyorbit-ai/skills/pull/41'],
    )
    expect(links[0]?.children).toEqual(['tinyorbit-ai/skills#41'])
    if (surface === 'desktop') {
      await ui.press({ key: 'copy-l1000001-1' })
      expect(w.copied).toEqual(['/Users/me/code/skills/mods/hud/hooks/register.tsx:12'])
    }
    expect(await ui.find({ text: /haiku read the last turn .* 1\.0k tok/ })).toBeDefined()
    expect(await ui.findAll({ type: 'Raster' })).toHaveLength(surface === 'terminal' ? 2 : 0)
    if (surface === 'desktop') {
      expect((await ui.find({ type: 'Svg' }))?.props['alt']).toBe('Clawd · Captain · needs you')
    }
    await ui.unmount()
  }
})

test('answer puts the question in the prompt box, and done or the next turn closes it', { options: { reader: true } }, async ($, on) => {
  const clock = mock.clock(on, { now: 2_000_000 })
  const second = reading({ resolved: ['q2000001-0'], asks: [], answers: [], links: [], notes: [], next: null })
  const w = world(
    reading({ resolved: [], asks: ['Ship it tonight?', 'Rename the pane?'], answers: [], links: [], notes: [], next: null }),
    second,
  )
  machine(on, w)

  await $.turn.complete(ended('Two things for you: ship it tonight? And rename the pane?'))
  await clock.advance(5)

  const ui = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE })
  await ui.press({ key: 'answer-q2000001-0' })
  expect(w.filled).toEqual(['About "Ship it tonight?": '])

  await ui.press({ key: 'done-q2000001-1' })
  expect(await ui.find({ text: 'Rename the pane?' })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /^Ship it tonight\?$/ })).toBeDefined()

  await $.prompt.submit(typed('yes ship it'))
  await $.turn.complete(ended('Shipping now.', 'turn-2'))
  await clock.advance(5)
  const sent = JSON.parse(w.read[1]?.prompt ?? '{}')
  expect(sent.open).toEqual([{ id: 'q2000001-0', text: 'Ship it tonight?' }])
  expect(sent.person).toEqual(['yes ship it'])
  expect(await ui.find({ text: 'Ship it tonight?' })).toBeUndefined()
  expect(await ui.find({ text: 'Nothing needs you' })).toBeDefined()
})

test('a question of yours that got no answer waits until a later reply answers it', { options: { reader: true } }, async ($, on) => {
  const clock = mock.clock(on, { now: 2_500_000 })
  const w = world(
    reading({ answers: [{ id: '', q: 'Does it scale?', a: 'Not answered yet.' }, { id: '', q: 'Is it fast?', a: 'Yes, under 10ms.' }] }),
    // Named again and still unanswered: nothing changes.
    reading({ answers: [{ id: 'a2500001-0', q: 'Does it scale?', a: 'Not answered yet.' }] }),
    reading({ answers: [{ id: 'a2500001-0', q: 'Does it scale?', a: 'Yes, to about 10k rows.' }] }),
  )
  machine(on, w)

  await $.prompt.submit(typed('Does it scale? Is it fast?'))
  await $.turn.complete(ended('It is fast: under 10ms.'))
  await clock.advance(5)
  const ui = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE })
  expect((await ui.find({ type: 'Text', text: /^Not answered yet\.$/ }))?.props['color']).toBe('warning')

  await $.turn.complete(ended('Still thinking about scale.', 'turn-2'))
  await clock.advance(5)
  expect(JSON.parse(w.read[1]?.prompt ?? '{}').unanswered).toEqual([{ id: 'a2500001-0', q: 'Does it scale?' }])
  expect(await ui.findAll({ type: 'Text', text: /^Does it scale\?$/ })).toHaveLength(1)
  expect(await ui.find({ type: 'Text', text: /^Not answered yet\.$/ })).toBeDefined()

  await $.turn.complete(ended('It scales to about 10k rows.', 'turn-3'))
  await clock.advance(5)
  expect(JSON.parse(w.read[2]?.prompt ?? '{}').unanswered).toEqual([{ id: 'a2500001-0', q: 'Does it scale?' }])
  expect(await ui.find({ text: 'Not answered yet.' })).toBeUndefined()
  expect(await ui.findAll({ type: 'Text', text: /^Does it scale\?$/ })).toHaveLength(1)
  expect(await ui.find({ type: 'Text', text: /^Yes, to about 10k rows\.$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^Yes, under 10ms\.$/ })).toBeDefined()
})

test('a question dialog the person closed waits in the HUD, and an answered one does not', { options: { reader: true } }, async ($, on) => {
  mock.clock(on, { now: 3_000_000 })
  const w = world(reading({}))
  machine(on, w)
  let isClosed = true
  on('tool.call', { tool: 'AskUserQuestion' }, ($, e) =>
    isClosed
      ? { isError: true, result: undefined, text: 'The user closed the dialog.' }
      : { result: { questions: e.questions, answers: { 'Which database?': 'Turso' } } },
  )
  const option = (label: string) => ({ label, description: `Use ${label}.` })
  const ask = {
    tool: 'AskUserQuestion' as const,
    questions: [
      { question: 'Which database?', header: 'Database', multiSelect: false, options: [option('Turso'), option('Postgres')] },
      { question: 'Which region?', header: 'Region', multiSelect: false, options: [option('LHR'), option('FRA')] },
    ],
  }

  await $.tool.call(ask)
  const ui = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE })
  expect(await ui.find({ type: 'Text', text: /^Which database\?$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^Which region\?$/ })).toBeDefined()
  expect(await ui.find({ text: /dialog closed/ })).toBeDefined()

  // Asked again and half answered: the answered one closes, the other still waits.
  isClosed = false
  await $.tool.call(ask)
  expect(await ui.find({ text: 'Which database?' })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /^Which region\?$/ })).toBeDefined()
})

test('when the reader fails the links are kept and the HUD says so', { options: { reader: true } }, async ($, on) => {
  const clock = mock.clock(on, { now: 4_000_000 })
  const w = world({ isAnswered: false, reason: 'api-error', status: 529, error: 'overloaded', usage: { ...USAGE, input_tokens: 0, output_tokens: 0 } })
  machine(on, w)

  await $.turn.complete(ended('Deployed to https://hud.example.com/app. Docs at https://docs.example.com/hud.'))
  await clock.advance(5)

  const ui = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE })
  const links = await ui.findAll({ type: 'Link' })
  expect(links.map(link => link.props['href'])).toEqual(['https://hud.example.com/app', 'https://docs.example.com/hud'])
  expect(await ui.find({ text: /reader failed \(api-error\)/ })).toBeDefined()

  // The band is for questions only: a failed reading stays in the pane.
  const band = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...BAND })
  expect(await band.find({ type: 'Button' })).toBeUndefined()
})

test('a background shell shows while it runs, and a pull request it opened is a link', { options: { reader: true } }, async ($, on) => {
  mock.clock(on, { now: 5_000_000 })
  const w = world(reading({}))
  machine(on, w)
  on('tool.call', { tool: 'Bash' }, ($, e) => ({
    result: {
      stdout: e.command.startsWith('gh pr create') ? 'https://github.com/tinyorbit-ai/skills/pull/42\n' : '',
      stderr: '',
      interrupted: false,
      ...(e.command === 'bun dev' ? { backgroundTaskId: 'bash_7' } : {}),
    },
  }))

  await $.tool.call({ tool: 'Bash', command: 'bun dev', description: 'Start the dev server' })
  await $.tool.call({ tool: 'Bash', command: 'gh pr create --fill' })

  const ui = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE })
  expect(await ui.find({ text: 'RUNNING' })).toBeDefined()
  expect(await ui.find({ text: /Start the dev server/ })).toBeDefined()
  expect((await ui.find({ type: 'Link' }))?.children).toEqual(['tinyorbit-ai/skills#42'])

  await $.prompt.submit({
    text: '<task-notification><task-id>bash_7</task-id><status>completed</status></task-notification>',
    wait: false,
    origin: { kind: 'task-notification' },
  })
  expect(await ui.find({ text: 'RUNNING' })).toBeUndefined()
  // The notification is not the person's words: the reader never gets it.
  expect(w.read).toHaveLength(0)
})

test('the band is one row, and only while a question waits and the pane is shut', { options: { reader: true } }, async ($, on) => {
  const clock = mock.clock(on, { now: 6_000_000 })
  const w = world(FIRST, reading({ open: [] }))
  machine(on, w)

  for (const surface of SURFACES) {
    const quiet = await $.ui.mount({ plugin: 'hud', surface, ...BAND })
    expect(await quiet.find({ type: 'Button' })).toBeUndefined()
    await quiet.unmount()
  }

  await $.prompt.submit(typed('Does it work on desktop?'))
  await $.turn.complete(ended('Yes.'))
  await clock.advance(5)

  for (const surface of SURFACES) {
    const band = await $.ui.mount({ plugin: 'hud', surface, ...BAND })
    expect(await band.find({ text: /^1 need you$/ })).toBeDefined()
    expect(await band.find({ text: /Should I bump forge-gate so both bands stack\?/ })).toBeDefined()
    // Answers, links and heads-ups live in the pane.
    expect(await band.find({ text: /Yes\. The band and the pane both draw there\./ })).toBeUndefined()
    expect(await band.findAll({ type: 'Link' })).toHaveLength(0)
    expect(await band.find({ text: /Not checked/ })).toBeUndefined()
    await band.redraw({ ...BAND.props, bodyColumns: 30 })
    expect(await band.find({ text: /▪  ▪/ })).toBeDefined()
    expect(await band.find({ text: '/hud' })).toBeUndefined()
    expect(await band.find({ text: '1?' })).toBeDefined()
    await band.press({ key: 'band-answer-q6000001-0' })
    await band.unmount()
  }
  expect(w.filled).toEqual(Array(2).fill('About "Should I bump forge-gate so both bands stack?": '))

  const survey = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...BAND, props: { ...BAND.props, hasSurvey: true } })
  expect(await survey.find({ type: 'Button' })).toBeUndefined()

  // Answered: nothing needs the person, so the band goes, links or not.
  await $.prompt.submit(typed('no, leave it'))
  await $.turn.complete(ended('Leaving forge-gate alone.', 'turn-2'))
  await clock.advance(5)
  const after = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...BAND })
  expect(await after.find({ type: 'Button' })).toBeUndefined()
})

test("a subagent's turn, an interrupted turn and an empty reply are not read", { options: { reader: true } }, async ($, on) => {
  const clock = mock.clock(on, { now: 7_000_000 })
  const w = world(FIRST)
  machine(on, w)

  await $.turn.complete({ ...ended('Found three handlers.'), agentId: 'agent-1' })
  await $.turn.complete({ ...ended('Half a thought'), isAborted: true, reason: 'aborted' })
  await $.turn.complete(ended('   '))
  await clock.advance(50)
  expect(w.read).toHaveLength(0)
})

test('a session nobody watches costs no model call', { options: { reader: true } }, async ($, on) => {
  const clock = mock.clock(on, { now: 7_500_000 })
  const w = world(FIRST)
  w.surfaces = []
  machine(on, w)

  await $.prompt.submit({ text: 'Is it done?', wait: false, origin: { kind: 'sdk' } })
  await $.turn.complete(ended('Yes, all done. Want me to deploy?'))
  await clock.advance(50)
  expect(w.read).toHaveLength(0)

  // The same session once a surface attaches (the desktop app) is read.
  w.surfaces = ['desktop']
  await $.turn.complete(ended('Deployed.', 'turn-2'))
  await clock.advance(5)
  expect(w.read).toHaveLength(1)
})

test('/hud opens the pane, and the reader model is a setting', { options: { reader: true, model: 'claude-haiku-5-5' } }, async ($, on) => {
  const clock = mock.clock(on, { now: 8_000_000 })
  const w = world(FIRST)
  machine(on, w)
  on('command.run', ($, e) => ({ text: `ran ${e.command}` }))

  const ran = await $.command.run({ command: 'hud', args: '', origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 160 } })
  expect(ran.text).toMatch(/HUD open/)
  expect(w.opened).toEqual(['hud'])

  await $.turn.complete(ended('Done.'))
  await clock.advance(5)
  expect(w.read[0]?.model).toBe('claude-haiku-5-5')

  const cleared = await $.command.run({ command: 'hud', args: 'clear', origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 160 } })
  expect(cleared.text).toBe('HUD cleared. Agents unchanged.')
  const ui = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE })
  expect(await ui.find({ text: 'Nothing needs you' })).toBeDefined()
  expect(await ui.findAll({ type: 'Link' })).toHaveLength(0)
})

test('a did-you-know stays up after its turn, and the heads-ups do not', { options: { reader: true } }, async ($, on) => {
  const clock = mock.clock(on, { now: 9_000_000 })
  const w = world(
    FIRST,
    reading({ tips: ['Hooks on turn.complete hold the turn open.', 'A pane opened unasked only seats on a wide terminal.'] }),
  )
  machine(on, w)

  await $.turn.complete(ended('Done, with one thing unchecked.'))
  await clock.advance(5)
  await $.turn.complete(ended('The read now runs on a timer.', 'turn-2'))
  await clock.advance(5)

  const ui = await $.ui.mount({ plugin: 'hud', surface: 'desktop', ...PANE })
  expect(await ui.find({ text: 'Not checked in the desktop app yet.' })).toBeUndefined()
  const tips = await ui.findAll({ type: 'Text', text: /^Did you know\? ./ })
  expect(tips.map(tip => tip.text)).toEqual([
    'Did you know? Hooks on turn.complete hold the turn open.',
    'Did you know? A pane opened unasked only seats on a wide terminal.',
  ])

})

// The banner's top row as text: every cell is three little-endian u32s, the first its glyph.
const titleOf = (cells: string): string => {
  const bytes = Uint8Array.from(atob(cells), char => char.charCodeAt(0))
  const words = new Uint32Array(bytes.buffer)
  const columns = words.length / 6
  return Array.from({ length: columns }, (_, x) => String.fromCodePoint(words[x * 3] ?? 32)).join('')
}

test('motion: always drifts the banner at rest and runs it while a turn works', { options: { reader: true, motion: 'always' } }, async ($, on) => {
  const clock = mock.clock(on, { now: 9_500_000 })
  const w = world(FIRST)
  machine(on, w)

  await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE })
  expect(w.blits).toHaveLength(0)
  await clock.advance(1_800)
  const calm = w.blits.length
  expect(calm).toBeGreaterThan(5)
  expect(new Set(w.blits).size).toBeGreaterThan(calm / 2)
  expect(titleOf(w.blits.at(-1) ?? '')).toMatch(/^ [▚▞] HUD +$/)

  await $.turn.start({ text: 'go', turnId: 'turn-1' })
  await clock.advance(900)
  // Working, every frame is painted: twice the pace of the drift.
  expect(w.blits.length - calm).toBeGreaterThan(8)
  expect(titleOf(w.blits.at(-1) ?? '')).toMatch(/^ [▖▘▝▗] HUD +working $/)

  await $.turn.complete({ ...ended('Half a thought'), isAborted: true, reason: 'aborted' })
  await clock.advance(6_000)
  expect(titleOf(w.blits.at(-1) ?? '')).toMatch(/^ [▚▞] HUD +$/)
})

test('motion: working moves the banner only for work', { options: { reader: true, motion: 'working' } }, async ($, on) => {
  const clock = mock.clock(on, { now: 9_600_000 })
  const w = world(FIRST)
  machine(on, w)

  await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE })
  await clock.advance(2_000)
  expect(w.blits).toHaveLength(0)

  await $.turn.start({ text: 'go', turnId: 'turn-1' })
  await clock.advance(900)
  const frames = w.blits.length
  expect(frames).toBeGreaterThan(5)
  expect(new Set(w.blits).size).toBe(frames)

  await $.turn.complete({ ...ended('Half a thought'), isAborted: true, reason: 'aborted' })
  await clock.advance(6_000)
  expect(titleOf(w.blits.at(-1) ?? '')).toBe(` ▚ HUD${' '.repeat(PANE.props.bodyColumns - 6)}`)
  const settled = w.blits.length
  await clock.advance(2_000)
  expect(w.blits).toHaveLength(settled)
})

test('motion: off keeps the banner still and only changes its label', { options: { reader: true, motion: 'off' } }, async ($, on) => {
  const clock = mock.clock(on, { now: 9_700_000 })
  const w = world(FIRST)
  machine(on, w)

  await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE })
  await $.turn.start({ text: 'go', turnId: 'turn-1' })
  await clock.advance(2_000)
  expect(w.faces).toHaveLength(0)
  expect(w.blits.map(cells => titleOf(cells).trim().replace(/ +/g, ' '))).toEqual(['▚ HUD working'])
})

test('the reader lists what still waits, and a question it leaves out closes for good', { options: { reader: true } }, async ($, on) => {
  const clock = mock.clock(on, { now: 10_000_000 })
  const w = world(
    reading({ asks: ['Deploy to staging first?', 'Keep the old flag?'] }),
    // The person went ahead: the reader keeps only the flag question open.
    reading({ open: ['q10000001-1'], asks: [] }),
    // A later reply repeats the answered question: it does not come back.
    reading({ open: ['q10000001-1'], asks: ['Deploy to staging first?'] }),
  )
  machine(on, w)

  await $.turn.complete(ended('Deploy to staging first? Keep the old flag?'))
  await clock.advance(5)
  await $.prompt.submit(typed('staging is fine, go'))
  await $.turn.complete(ended('Deployed to staging.', 'turn-2'))
  await clock.advance(5)

  const ui = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE })
  expect(await ui.find({ text: 'Deploy to staging first?' })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /^Keep the old flag\?$/ })).toBeDefined()

  await $.turn.complete(ended('As I asked: deploy to staging first?', 'turn-3'))
  await clock.advance(5)
  expect(await ui.find({ text: 'Deploy to staging first?' })).toBeUndefined()
})

test('a question left open through two later turns drops off', { options: { reader: true } }, async ($, on) => {
  const clock = mock.clock(on, { now: 11_000_000 })
  const w = world(reading({ asks: ['Rename the table?'] }), reading({ open: ['q11000001-0'] }))
  machine(on, w)

  await $.turn.complete(ended('Rename the table?'))
  await clock.advance(5)
  await $.turn.complete(ended('Working on the API instead.', 'turn-2'))
  await clock.advance(5)
  const ui = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE })
  expect(await ui.find({ type: 'Text', text: /^Rename the table\?$/ })).toBeDefined()

  await $.turn.complete(ended('Still on the API.', 'turn-3'))
  await clock.advance(5)
  expect(await ui.find({ text: 'Rename the table?' })).toBeUndefined()
  expect(await ui.find({ text: 'Nothing needs you' })).toBeDefined()
})

test('readings run one at a time, so the second sees what the first found', { options: { reader: true } }, async ($, on) => {
  const clock = mock.clock(on, { now: 12_000_000 })
  const w = world(reading({ asks: ['Use Postgres?'] }), reading({ open: [] }))
  machine(on, w)

  // Two turns end before either is read.
  await $.turn.complete(ended('Use Postgres?'))
  await $.prompt.submit(typed('yes postgres'))
  await $.turn.complete(ended('Postgres it is.', 'turn-2'))
  await clock.advance(5)

  expect(w.read).toHaveLength(2)
  expect(JSON.parse(w.read[1]?.prompt ?? '{}').open).toEqual([{ id: 'q12000001-0', text: 'Use Postgres?' }])
  const ui = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE })
  expect(await ui.find({ text: 'Nothing needs you' })).toBeDefined()
})

test("an interrupted turn or a failed reading keeps the person's words for the next reading", { options: { reader: true } }, async ($, on) => {
  const clock = mock.clock(on, { now: 13_000_000 })
  const w = world(
    { isAnswered: false, reason: 'api-error', status: 529, error: 'overloaded', usage: { ...USAGE, input_tokens: 0, output_tokens: 0 } },
    reading({}),
  )
  machine(on, w)

  await $.prompt.submit(typed('yes, merge it'))
  await $.turn.complete({ ...ended('Half a thought'), isAborted: true, reason: 'aborted' })
  await $.prompt.submit(typed('and tag it'))
  await $.turn.complete(ended('Merged.', 'turn-2'))
  await clock.advance(5)
  expect(JSON.parse(w.read[0]?.prompt ?? '{}').person).toEqual(['yes, merge it', 'and tag it'])

  // That reading failed: its words go to the next one.
  await $.turn.complete(ended('Tagged.', 'turn-3'))
  await clock.advance(5)
  expect(JSON.parse(w.read[1]?.prompt ?? '{}').person).toEqual(['yes, merge it', 'and tag it'])
})

test("a dialog's answers reach the reader, and a done question can't come back", { options: { reader: true } }, async ($, on) => {
  const clock = mock.clock(on, { now: 14_000_000 })
  const w = world(reading({ asks: ['Which region should it run in?', 'Ship tonight?'] }), reading({ asks: ['Ship tonight?'] }))
  machine(on, w)
  on('tool.call', { tool: 'AskUserQuestion' }, ($, e) => ({ result: { questions: e.questions, answers: { 'Which region?': 'LHR' } } }))

  await $.tool.call({
    tool: 'AskUserQuestion',
    questions: [{ question: 'Which region?', header: 'Region', multiSelect: false, options: [{ label: 'LHR', description: 'London.' }, { label: 'FRA', description: 'Frankfurt.' }] }],
  })
  await $.turn.complete(ended('Running in LHR. Ship tonight?'))
  await clock.advance(5)
  expect(JSON.parse(w.read[0]?.prompt ?? '{}').person).toEqual(['Answered in a dialog: "Which region?" → LHR'])

  const ui = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE })
  await ui.press({ key: 'done-q14000001-1' })
  await $.turn.complete(ended('Ship tonight?', 'turn-2'))
  await clock.advance(5)
  expect(await ui.find({ text: 'Ship tonight?' })).toBeUndefined()
})

test('the same file with and without a line is one link, moved to the top', { options: { reader: true } }, async ($, on) => {
  const clock = mock.clock(on, { now: 15_000_000 })
  const w = world(
    reading({ links: [{ kind: 'file', label: '', href: '/Users/me/a.ts:12' }, { kind: 'link', label: '', href: 'https://example.com/docs/' }] }),
    reading({ links: [{ kind: 'file', label: '', href: '/Users/me/a.ts' }, { kind: 'link', label: '', href: 'https://example.com/docs' }] }),
  )
  machine(on, w)

  await $.turn.complete(ended('Files.'))
  await clock.advance(5)
  await $.turn.complete(ended('Same files.', 'turn-2'))
  await clock.advance(5)
  const ui = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE })
  const links = await ui.findAll({ type: 'Link' })
  expect(links.map(link => link.props['href'])).toEqual(['file:///Users/me/a.ts', 'https://example.com/docs'])
})

test('Lizard takes the HUD for a review, hands it back and never changes the skill prompt', { options: { reader: true } }, async ($, on) => {
  const clock = mock.clock(on)
  const w = world(reading({ asks: [] }))
  machine(on, w)
  on('skill.prompt', ($, e) => ({ text: e.text }))

  const desktop = await $.ui.mount({ plugin: 'hud', surface: 'desktop', ...PANE })
  const terminal = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE })
  const face = async () => (await desktop.find({ type: 'Svg' }))?.props
  const pixels = async () => (await terminal.find({ key: 'portrait' }))?.props['cells']
  expect((await face())?.['alt']).toBe('Clawd · Captain · ready')
  const resting = await pixels()
  expect(typeof resting).toBe('string')
  await $.turn.start({ text: 'review', turnId: 't' })
  expect((await face())?.['alt']).toBe('Clawd · Captain · working')
  const result = await $.skill.prompt({ skill: 'lizard', text: 'review this diff' })
  expect(result.text).toBe('review this diff')
  expect((await face())?.['alt']).toBe('Lizard · Reviewer · working')
  expect((await face())?.['source']).toContain('#98dc58')
  expect(await pixels()).not.toBe(resting)
  await clock.advance(1_200)
  expect(new Set(w.faces).size).toBe(2)
  await $.turn.complete(ended('Done', 't'))
  await clock.advance(5)
  expect((await face())?.['alt']).toBe('Clawd · Captain · done')
  expect(w.read).toHaveLength(1)

  await terminal.unmount()
  const compact = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE, props: { ...PANE.props, bodyColumns: 32 } })
  const mini = await compact.find({ key: 'portrait' })
  expect(mini?.props['columns']).toBe(6)
  expect(mini?.props['rows']).toBe(2)
  expect(await compact.find({ key: 'banner' })).toBeUndefined()
})

const shortcut = (args = '') => ({
  command: 'hud', args, origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 160 },
}) as const

test('only /hud registers and owns the pane, reader and controls on both surfaces', { options: { reader: true } }, async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 })
  const w = world(FIRST)
  machine(on, w)
  const closed: string[] = []
  on('ui.close', ($, e) => { closed.push(e.id); return { value: undefined } })
  on('ui.status', () => ({ value: undefined }))
  on('agent.spawn', () => ({ model: 'opus', agentId: 'review' }))
  on('classic.PermissionRequest', () => ({}))
  on('tool.call', () => ({ result: {} }))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  expect(w.registered).toEqual(['hud'])
  await $.agent.spawn({
    tool_use_id: 'agent', prompt: 'private agent prompt', description: 'Review the diff',
    subagentType: 'code-reviewer', provider: { plugin: 'engine', tier: 'core' },
    parentModel: 'opus', background: true, fork: false,
  })
  await $.tool.call({ agentId: 'review', tool: 'Read', file_path: '/repo/private-agent-file.ts' })
  await $.classic.PermissionRequest({ agent_id: 'review', tool_name: 'Bash', tool_input: {} })
  await $.turn.complete({ ...ended('private agent result'), agentId: 'other' })
  await $.turn.complete(ended('Main answer'))
  await clock.advance(5)
  expect(w.read).toHaveLength(1)
  expect(w.read[0]?.prompt).not.toContain('private')
  await $.command.run(shortcut())
  const band = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...BAND })
  expect(await band.find({ text: /1 need you/ })).toBeUndefined()
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ plugin: 'hud', surface, ...PANE })
    expect(await ui.find({ key: 'inspect-review' })).toBeDefined()
    expect(await ui.find({ text: /Should I bump/ })).toBeDefined()
    expect((await ui.find({ key: 'pick-review' }))?.props['hotkey']).toBe('1')
    expect((await ui.find({ key: 'answer-q1000001-0' }))?.props['hotkey']).toBe('a')
    await ui.press({ key: 'crew-review' })
    await $.command.run(shortcut())
    expect(await ui.find({ key: 'msg-review' })).toBeDefined()
    expect(await ui.find({ key: 'stop' })).toBeDefined()
    await ui.press({ key: 'answer-q1000001-0' })
    expect(w.filled.at(-1)).toContain('Should I bump')
    await ui.press({ key: 'back' })
    await ui.unmount()
  }
  expect(w.opened).toEqual(['hud', 'hud', 'hud'])
  await $.command.run(shortcut('close'))
  expect(closed).toEqual(['hud'])
  expect(await band.find({ text: /1 need you/ })).toBeDefined()
  await $.command.run(shortcut())
  const ui = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE })
  await ui.press({ key: 'pick-review' })
  await $.command.run(shortcut('clear'))
  expect(await ui.find({ key: 'msg-review' })).toBeDefined()
  expect(await ui.find({ text: /Should I bump/ })).toBeUndefined()
  expect(await ui.find({ key: 'inspect-review' })).toBeDefined()
  await $.command.run(shortcut('close'))
  expect(closed).toEqual(['hud', 'hud'])
})

test('a new HUD installation makes no reader calls by default', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(FIRST)
  machine(on, w)
  await $.command.run(shortcut())
  await $.prompt.submit(typed('Build the feature'))
  await $.turn.complete(ended('Done'))
  await clock.advance(100)
  expect(w.read).toHaveLength(0)
})

test('clear cancels a queued reading before it can restore dismissed items', { options: { reader: true } }, async ($, on) => {
  const clock = mock.clock(on)
  const w = world(FIRST)
  machine(on, w)
  await $.turn.complete(ended('Keep this?'))
  await $.command.run(shortcut('clear'))
  await clock.advance(50)
  expect(w.read).toHaveLength(0)
  const ui = await $.ui.mount({ plugin: 'hud', surface: 'desktop', ...PANE })
  expect(await ui.find({ text: 'Nothing needs you' })).toBeDefined()
})

test('auto-open happens once for the whole crew and a close stays closed', { options: { reader: true, autoOpen: true } }, async ($, on) => {
  const clock = mock.clock(on)
  const w = world(FIRST)
  machine(on, w)
  on('ui.status', () => ({ value: undefined }))
  on('ui.close', () => ({ value: undefined }))
  on('agent.spawn', ($, e) => ({ model: 'opus', agentId: e.tool_use_id }))
  const band = await $.ui.mount({
    plugin: 'hud', surface: 'terminal', ...BAND,
    viewport: { isFullscreen: true, columns: 180, rows: 60 },
  })
  const task = {
    tool_use_id: 'a', prompt: 'Build', description: 'Build', subagentType: 'general-purpose',
    provider: { plugin: 'engine', tier: 'core' }, parentModel: 'opus', background: true, fork: false,
  } as const
  await $.agent.spawn(task)
  expect(w.opened).toEqual(['hud'])
  await $.turn.complete(ended('Main answer'))
  await clock.advance(5)
  expect(await band.find({ text: /1 need you/ })).toBeUndefined()
  await $.command.run(shortcut('close'))
  await $.agent.spawn({ ...task, tool_use_id: 'b' })
  await $.turn.complete(ended('Follow-up', 'second'))
  await clock.advance(5)
  expect(w.opened).toEqual(['hud'])
  expect(await band.find({ text: /1 need you/ })).toBeDefined()
})

test('an in-flight read cannot undo a clear', { options: { reader: true } }, async ($, on) => {
  const clock = mock.clock(on)
  on('session.surfaces', () => ({ value: ['desktop'] }))
  on('turn.complete', ($, e) => ({ text: e.answer }))
  let ran = false
  on('model.complete', async $ => {
    ran = true
    await $.command.run(shortcut('clear'))
    return { value: FIRST }
  })
  await $.turn.complete(ended('Question'))
  await clock.advance(50)
  expect(ran).toBe(true)
  const ui = await $.ui.mount({ plugin: 'hud', surface: 'desktop', ...PANE })
  expect(await ui.find({ text: 'Nothing needs you' })).toBeDefined()
  expect(await ui.findAll({ type: 'Link' })).toHaveLength(0)
})

test('inline has a real two-row Clawd even in a wide terminal and folds the session board', { options: { reader: true } }, async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 })
  const w = world(FIRST)
  machine(on, w)
  const props = { ...PANE.props, placement: 'inline', bodyColumns: 100 } as const
  const ui = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE, props })
  const face = await ui.find({ key: 'portrait' })
  expect(face?.props['rows']).toBe(2)
  expect(face?.props['columns']).toBe(6)
  if (face?.type === 'Image') {
    expect(JSON.stringify(face.props['source'])).toContain('iVBORw0KGgo')
  } else {
    const data = Uint8Array.from(atob(String(face?.props['cells'])), char => char.charCodeAt(0))
    expect(data.byteLength).toBe(6 * 2 * 12)
    const ink = new Uint32Array(data.buffer)
    expect([...ink].filter(word => word === 0xff6047).length).toBeGreaterThan(9)
    expect([...ink].filter(word => word === 0x08070b)).toHaveLength(2)
    // Two half-width eyes. Four feet with the same wide middle gap as the supplied portrait.
    expect(String.fromCharCode(...[...ink].filter((_, i) => i % 3 === 0))).toBe(' ▛█▛█ ▀▛▛▜▜▀')
  }
  expect(await ui.findAll({ type: 'Text' })).toHaveLength(2)
  expect(await ui.find({ key: 'banner' })).toBeUndefined()
  expect(await ui.find({ text: /Nothing needs you|reads each turn|Tab walks/ })).toBeUndefined()
  await $.turn.start({ text: 'go', turnId: 'turn-1' })
  await clock.advance(1_100)
  expect(new Set([...w.faces, ...w.pictures]).size).toBeGreaterThan(2)
  expect(w.blits).toHaveLength(0)
  await $.turn.complete(ended('Ready'))
  await clock.advance(5)
  expect(await ui.find({ text: /Should I bump/ })).toBeDefined()
  expect(await ui.findAll({ type: 'Link' })).toHaveLength(0)
  await ui.press({ key: 'answer-q1001101-0' })
  expect(w.filled[0]).toContain('Should I bump')
  expect((await ui.find({ key: 'more' }))?.props['hotkey']).toBe('m')
  await ui.press({ key: 'more' })
  expect(await ui.find({ text: 'RESOURCES' })).toBeDefined()
  expect(await ui.findAll({ type: 'Link' })).toHaveLength(2)
  await ui.press({ key: 'more' })
  expect(await ui.find({ text: 'RESOURCES' })).toBeUndefined()
  expect(w.read).toHaveLength(1)
})

test('the desktop widget always shows a glance, including at a size that could fit the full board', { options: { reader: true } }, async ($, on) => {
  const clock = mock.clock(on)
  const w = world(FIRST)
  machine(on, w)
  await $.turn.complete(ended('Ready'))
  await clock.advance(5)
  for (const [bodyColumns, bodyRows] of [[22, 3], [60, 40]] as const) {
    const props = { ...PANE.props, placement: 'widget', bodyColumns, scroll: { offset: 0, bodyRows } } as const
    const ui = await $.ui.mount({ plugin: 'hud', surface: 'desktop', ...PANE, props })
    expect((await ui.find({ type: 'Svg' }))?.props['alt']).toBe('Clawd · Captain · needs you')
    expect(await ui.find({ text: /Should I bump/ })).toBeDefined()
    expect(await ui.findAll({ type: 'Text' })).toHaveLength(2)
    expect(await ui.findAll({ type: 'Button' })).toHaveLength(0)
    expect(await ui.findAll({ type: 'Link' })).toHaveLength(0)
    await ui.redraw(PANE.props)
    expect(await ui.find({ text: 'RESOURCES' })).toBeDefined()
    await ui.unmount()
  }
})

test('resizing a working dock swaps painters and closing it cancels both', async ($, on) => {
  const clock = mock.clock(on)
  const w = world()
  machine(on, w)
  on('ui.close', () => ({ value: undefined }))
  const ui = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE })
  await $.turn.start({ text: 'go', turnId: 'turn-1' })
  await clock.advance(600)
  const banners = w.blits.length
  expect(banners).toBeGreaterThan(0)
  expect(atob(w.faces.at(-1) ?? '').length).toBe(20 * 7 * 12)
  await ui.redraw({ ...PANE.props, scroll: { offset: 0, bodyRows: 8 } })
  expect(await ui.find({ key: 'banner' })).toBeUndefined()
  await clock.advance(600)
  expect(w.blits).toHaveLength(banners)
  if ((await ui.find({ key: 'portrait' }))?.type === 'Image') {
    expect(w.pictures.at(-1)).toMatch(/^iVBORw0KGgo/)
  } else expect(atob(w.faces.at(-1) ?? '').length).toBe(6 * 2 * 12)
  const images = w.pictures.length
  await ui.redraw(PANE.props)
  await clock.advance(600)
  expect(w.pictures).toHaveLength(images)
  expect(w.blits.length).toBeGreaterThan(banners)
  expect(atob(w.faces.at(-1) ?? '').length).toBe(20 * 7 * 12)
  await ui.redraw({ ...PANE.props, bodyColumns: 30 })
  await clock.advance(600)
  if ((await ui.find({ key: 'portrait' }))?.type === 'Image') {
    expect(w.pictures.at(-1)).toMatch(/^iVBORw0KGgo/)
  } else expect(atob(w.faces.at(-1) ?? '').length).toBe(6 * 2 * 12)
  // The host removes the mounted tree as part of close. The mock only acknowledges it.
  await ui.unmount()
  await $.command.run(shortcut('close'))
  const paints = w.blits.length + w.faces.length + w.pictures.length
  await clock.advance(1_100)
  expect(w.blits.length + w.faces.length + w.pictures.length).toBe(paints)
})

test('compact honours motion off, including on desktop', { options: { motion: 'off' } }, async ($, on) => {
  const clock = mock.clock(on)
  const w = world()
  machine(on, w)
  await $.turn.start({ text: 'go', turnId: 'turn-1' })
  const props = { ...PANE.props, bodyColumns: 24 }
  const terminal = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE, props })
  const desktop = await $.ui.mount({ plugin: 'hud', surface: 'desktop', ...PANE, props })
  expect((await terminal.find({ key: 'portrait' }))?.props['rows']).toBe(2)
  const svg = (await desktop.find({ type: 'Svg' }))?.props
  expect(svg?.['height']).toBe(32)
  expect(svg?.['source']).not.toContain('animation')
  await clock.advance(1_100)
  expect(w.pictures).toHaveLength(0)
  expect(w.faces).toHaveLength(0)
  expect(w.blits).toHaveLength(0)
})

test('the full HUD keeps the supplied silhouette and eye placement', async ($, on) => {
  mock.clock(on)
  machine(on, world())
  const terminal = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE })
  const raw = String((await terminal.find({ key: 'portrait' }))?.props['cells'])
  const words = new Uint32Array(Uint8Array.from(atob(raw), char => char.charCodeAt(0)).buffer)
  const grid = Array<string>(20 * 14).fill('.')
  for (let i = 0; i < words.length / 3; i++) {
    const [glyph, fg, bg] = words.slice(i * 3, i * 3 + 3)
    const ink = (v?: number) => v === 0xff6047 ? 'r' : v === 0x08070b ? 'k' : v === 0x01000000 ? '.' : '?'
    const at = i % 20 + 40 * Math.floor(i / 20)
    grid[at] = ink(glyph === 0x2580 ? fg : bg)
    grid[at + 20] = ink(glyph === 0x2584 ? fg : bg)
  }
  expect(grid.join('').match(/.{20}/g)?.filter(line => /[^.]/.test(line)).map(line => line.slice(4,16))).toEqual([
    '..rrrrrrrr..', '..rkrrrkrr..', 'rrrrrrrrrrrr', 'rrrrrrrrrrrr',
    '..rrrrrrrr..', '..rrrrrrrr..', '..r.r..r.r..', '..r.r..r.r..',
  ])
  expect(grid).not.toContain('?')
  const desktop = await $.ui.mount({ plugin: 'hud', surface: 'desktop', ...PANE })
  const source = String((await desktop.find({ type: 'Svg' }))?.props['source'])
  expect(source).toContain('#ff6047')
  expect(source).toContain('#08070b')
  expect(source).toContain('#ffffff')
  expect(source).not.toContain('#263352')
  await $.turn.start({ text: 'not part of the art', turnId: 'turn-1' })
  const typing = String((await desktop.find({ type: 'Svg' }))?.props['source'])
  expect(typing).toContain('prefers-reduced-motion')
  expect(typing).not.toContain('not part of the art')
  expect(typing.length).toBeLessThan(131073)
})

for (const rejectImages of [false, true]) {
  test('compact idle, solo, crew and question have distinct stills and actions' +
    (rejectImages ? ' when images are refused' : ''), { options: { reader: true } }, async ($, on) => {
    const clock = mock.clock(on, { now: 1_000_000 })
    const w = world(reading({ asks: ['Ship the settings update?'] }))
    w.rejectImages = rejectImages
    machine(on, w)
    on('agent.spawn', () => ({ model: 'opus', agentId: 'builder' }))
    on('ui.status', () => ({ value: undefined }))
    const props = { ...PANE.props, placement: 'inline', bodyColumns: 42, scroll: { offset: 0, bodyRows: 5 } } as const
    const ui = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE, props })
    const initial = await ui.find({ key: 'portrait' })
    const desktop = await $.ui.mount({ plugin: 'hud', surface: 'desktop', ...PANE, props })
    const starts = new Set<string>()
    const avatars = new Set<string>()
    const inspect = async (label: string, duration: number) => {
      expect(await ui.find({ text: label })).toBeDefined()
      const face = await ui.find({ key: 'portrait' })
      expect(face?.props['rows']).toBe(2)
      expect(face?.props['columns']).toBe(6)
      const first = JSON.stringify(face?.props['source'] ?? face?.props['cells'])
      starts.add(first)
      const avatar = String((await desktop.find({ type: 'Svg' }))?.props['source'])
      avatars.add(avatar)
      expect(initial?.type).toBe('Image')
      expect(avatar).toContain('#08070b')
      expect(avatar).toContain('#ffffff')
      expect(avatar).toContain('animation')
      const f = w.faces.length, p = w.pictures.length
      await clock.advance(duration)
      const frames = [...w.faces.slice(f), ...w.pictures.slice(p)]
      expect(new Set(frames).size).toBeGreaterThan(1)
      if (rejectImages) {
        expect((await ui.find({ key: 'portrait' }))?.type).toBe('Raster')
        for (const cells of w.faces.slice(f)) {
          const words = new Uint32Array(Uint8Array.from(atob(cells), c => c.charCodeAt(0)).buffer)
          const glyphs = String.fromCharCode(...words.filter((_, i) => i % 3 === 0))
          if (label === 'Working') expect(glyphs).toContain('▦▦')
          if (label === '1 running') expect(glyphs).toContain('▛▛▗>')
          if (label === 'Needs you') expect(glyphs).toMatch(/[◴◷◶◵]/)
        }
      }
    }
    await inspect('Clawd', 4_500)
    const settled = w.faces.length + w.pictures.length
    await clock.advance(1_000)
    expect(w.faces.length + w.pictures.length).toBe(settled)
    await $.turn.start({ text: 'Build', turnId: 'turn-1' })
    await inspect('Working', 1_200)
    await $.agent.spawn({
      tool_use_id: 'agent', name: 'Builder', prompt: 'Build', description: 'Build settings',
      subagentType: 'general-purpose', provider: { plugin: 'engine', tier: 'core' }, parentModel: 'opus',
      background: true, fork: false,
    })
    await inspect('1 running', 2_500)
    await $.turn.complete(ended('Ship the settings update?'))
    await clock.advance(5)
    await inspect('Needs you', 1_100)
    expect(avatars.size).toBe(4)
    expect(starts.size).toBe(4)
    if (initial?.type === 'Image') {
      if (rejectImages) expect(w.pictures).toHaveLength(1)
      else expect(w.pictures.length).toBeGreaterThan(10)
    }
    expect(w.read).toHaveLength(1)
    expect(w.blits).toHaveLength(0)
  })
}

test('always repeats the compact glance until the terminal hides the portrait',
  { options: { motion: 'always' } }, async ($, on) => {
    const clock = mock.clock(on)
    const w = world()
    machine(on, w)
    const props = { ...PANE.props, bodyColumns: 30, scroll: { offset: 0, bodyRows: 2 } }
    const ui = await $.ui.mount({ plugin: 'hud', surface: 'terminal', ...PANE, props })
    const paints = () => w.faces.length + w.pictures.length
    await clock.advance(4_000)
    const first = paints()
    expect(first).toBeGreaterThan(1)
    await clock.advance(4_000)
    expect(paints()).toBeGreaterThan(first)
    await ui.redraw({ ...props, scroll: { offset: 0, bodyRows: 1 } })
    expect(await ui.find({ key: 'portrait' })).toBeUndefined()
    const hidden = paints()
    await clock.advance(4_000)
    expect(paints()).toBe(hidden)
    await ui.redraw(props)
    await clock.advance(1_000)
    expect(paints()).toBeGreaterThan(hidden)
  })
