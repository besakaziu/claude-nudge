import { expect, mock, test } from 'claude-code/testing'

// Drives one `/fresh-chat` offer through to the dialog it opens (the
// AskUserQuestion tool.call $.ui.ask makes), without resolving it further:
// the mocked answer is always "Keep going here", so the offer ends there and
// never reaches the follow-up note-writing or clearing flow.
async function dialog(
  $: any,
  on: any,
  { percent, modelText }: { percent: number; modelText?: string },
) {
  mock.clock(on)

  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'fresh-chat' } }))
  on('session.usage', () => ({
    value: { startedAt: 0, context: { window: 100000, percent }, rateLimits: [] },
  }))
  on('session.surface', () => ({ value: 'terminal' }))
  on('session.messages', () => ({ value: [] }))
  on('ui.log', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  if (modelText !== undefined) {
    on('model.complete', () => ({
      value: {
        isAnswered: true,
        text: modelText,
        usage: { input_tokens: 100, output_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
      },
    }))
  }

  let asked: { question: string; options: { label: string }[] } | undefined
  let resolveAsked: () => void
  const waited = new Promise<void>(resolve => { resolveAsked = resolve })
  on('tool.call', { tool: 'AskUserQuestion' }, ($: any, e: any) => {
    asked = e.questions[0]
    resolveAsked()
    return { result: { questions: e.questions, answers: { [e.questions[0].question]: 'Keep going here' } } }
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.command.run({ command: 'fresh-chat' })
  await waited
  return asked!
}

test('below 40%, there is plenty of room and no model is asked', async ($, on) => {
  const asked = await dialog($, on, { percent: 20 })
  expect(asked.question).toMatch(/plenty of room/)
  expect(asked.options.map(o => o.label)).toEqual([
    'Continue in a new chat', 'Compact this chat', 'Add to handover list', 'Keep going here',
  ])
})

test('between 40% and the configured ask line, it points to the next break', { options: { firstAskAt: 80, recommend: false } }, async ($, on) => {
  // firstAskAt moved to 80: the default 75% used here falls in the
  // "40-69%-equivalent" band relative to that line, proving the option took.
  const asked = await dialog($, on, { percent: 75 })
  expect(asked.question).toMatch(/next natural break/)
})

test('past the ask line, memory is getting fuzzy', { options: { recommend: false } }, async ($, on) => {
  const asked = await dialog($, on, { percent: 75 })
  expect(asked.question).toMatch(/getting fuzzy/)
})

test('a NEW verdict is listed first and marked recommended', async ($, on) => {
  const asked = await dialog($, on, { percent: 75, modelText: 'NEW\nthe task just finished' })
  expect(asked.options.map(o => o.label)).toEqual([
    'Continue in a new chat (Recommended)', 'Compact this chat', 'Add to handover list', 'Keep going here',
  ])
})

test('a COMPACT verdict is listed first and marked recommended', async ($, on) => {
  const asked = await dialog($, on, { percent: 75, modelText: 'COMPACT\nstill mid-task' })
  expect(asked.options.map(o => o.label)).toEqual([
    'Compact this chat (Recommended)', 'Continue in a new chat', 'Add to handover list', 'Keep going here',
  ])
})

test('a garbled verdict falls back to no recommendation, default order', async ($, on) => {
  const asked = await dialog($, on, { percent: 75, modelText: 'banana' })
  expect(asked.options.map(o => o.label)).toEqual([
    'Continue in a new chat', 'Compact this chat', 'Add to handover list', 'Keep going here',
  ])
})

test('recommend: false skips the model call entirely, even past 40%', { options: { recommend: false } }, async ($, on) => {
  const asked = await dialog($, on, { percent: 75 })
  expect(asked.options.map(o => o.label)).toEqual([
    'Continue in a new chat', 'Compact this chat', 'Add to handover list', 'Keep going here',
  ])
})

// Drives one reopened chat through `classic.SessionStart`. The offer is fired
// and forgotten, so real macrotask turns are drained to let it settle.
async function reopen(
  $: any,
  on: any,
  { minutes, answer = 'Keep going here', never, files = {}, modelText = 'the note' }: {
    minutes?: number
    answer?: string
    never?: boolean
    files?: Record<string, string>
    modelText?: string
  },
) {
  const logs: string[] = []
  const toasts: string[] = []
  const written: Record<string, string> = {}
  const stored: Record<string, unknown> = never ? { idleOfferOff: true } : {}
  const commands: string[] = []
  const submitted: string[] = []
  const models: string[] = []
  let asked: { question: string; options: { label: string }[] } | undefined

  mock.clock(on)
  on('classic.SessionStart', () => ({}))
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'fresh-chat' } }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200000, percent: 0 }, rateLimits: [] } }))
  on('session.surface', () => ({ value: 'terminal' }))
  on('session.messages', () => ({ value: [{ role: 'user', text: 'fix the bug', toolUses: [] }] }))
  on('ui.log', (_: any, e: any) => { logs.push(e.text); return { value: undefined } })
  on('ui.toast', (_: any, e: any) => { toasts.push(e.text); return { value: undefined } })
  on('ui.status', () => ({ value: undefined }))
  on('store.get', (_: any, e: any) => ({ value: stored[e.key] }))
  on('store.set', (_: any, e: any) => { stored[e.key] = e.value; return { value: undefined } })
  on('fs.exists', (_: any, e: any) => ({ value: Object.keys(files).some(f => e.path.endsWith(f)) }))
  on('fs.read', (_: any, e: any) => ({ value: files[Object.keys(files).find(f => e.path.endsWith(f))!] }))
  on('fs.write', (_: any, e: any) => { written[e.path] = e.text; return { value: undefined } })
  on('process.run', () => ({ value: { exitCode: 0, stdout: '', stderr: '' } }))
  on('model.complete', (_: any, e: any) => {
    models.push(e.model)
    return {
      value: {
        isAnswered: true,
        text: modelText,
        usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
      },
    }
  })
  on('command.run', (_: any, e: any) => { commands.push(e.command); return { text: '' } })
  on('prompt.submit', (_: any, e: any) => { submitted.push(e.text); return { text: e.text } })
  on('tool.call', { tool: 'AskUserQuestion' }, (_: any, e: any) => {
    asked = e.questions[0]
    return { result: { questions: e.questions, answers: { [e.questions[0].question]: answer } } }
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.classic.SessionStart({
    source: 'resume',
    context_tokens: 100000,
    estimated_cache_write_usd: 0.36,
    ...(minutes === undefined ? {} : { seconds_since_last_response: minutes * 60 }),
  })
  for (let i = 0; i < 80; i++) await new Promise(resolve => setTimeout(resolve, 0))
  return { asked, logs, toasts, written, stored, commands, submitted, models }
}

test('a chat idle past the limit offers handover, never compact', async ($, on) => {
  const { asked, models } = await reopen($, on, { minutes: 90 })
  expect(asked!.question).toMatch(/Idle 1 h 30 min/)
  expect(asked!.question).toMatch(/100k tokens \(50%\) uncached, about \$0\.36 at API prices/)
  expect(asked!.options.map(o => o.label)).toEqual([
    'Continue in a new chat', 'Add to handover list', 'Keep going here', 'Never ask',
  ])
  expect(models).toEqual([])
})

test('a short idle says why there is no offer', async ($, on) => {
  const { asked, logs } = await reopen($, on, { minutes: 12 })
  expect(asked).toBe(undefined)
  expect(logs).toEqual(['Idle check: idle 12 min, below the 1 h limit, so no offer.'])
})

test('the idle limit is a setting', { options: { idleMinutes: 10 } }, async ($, on) => {
  const { asked } = await reopen($, on, { minutes: 12 })
  expect(asked!.question).toMatch(/Idle 12 min/)
})

test('"Never ask" is remembered', async ($, on) => {
  const { stored } = await reopen($, on, { minutes: 90, answer: 'Never ask' })
  expect(stored).toEqual({ idleOfferOff: true })
})

test('after "Never ask" there is no offer, and the line says so', async ($, on) => {
  const { asked, logs } = await reopen($, on, { minutes: 90, never: true })
  expect(asked).toBe(undefined)
  expect(logs[0]).toMatch(/you chose "Never ask"/)
})

test('a new chat starts from a note Haiku wrote, without compacting', async ($, on) => {
  const { models, written, commands, submitted } = await reopen($, on, { minutes: 90, answer: 'Continue in a new chat' })
  const [path, text] = Object.entries(written)[0]!
  expect(models).toEqual(['haiku'])
  expect(path).toMatch(/\.claude\/handoffs\//)
  expect(text).toMatch(/the note/)
  expect(commands).toEqual(['clear'])
  expect(submitted[0]).toMatch(/Continue from the previous chat/)
})

test('the handover list is appended to the project TODO file', async ($, on) => {
  const { written, commands } = await reopen($, on, {
    minutes: 90, answer: 'Add to handover list', files: { 'TODO.md': '# TODO\n' }, modelText: '- finish the fix',
  })
  const [path, text] = Object.entries(written)[0]!
  expect(path).toMatch(/TODO\.md$/)
  expect(text).toMatch(/^# TODO\n\n## Open work \([\d-]+\)/)
  expect(text).toMatch(/- finish the fix/)
  expect(commands).toEqual([])
})

test('without a project file, the handover list is the mod\'s own', async ($, on) => {
  const { written } = await reopen($, on, { minutes: 90, answer: 'Add to handover list' })
  expect(Object.keys(written)[0]).toMatch(/\.claude\/handoffs\/handover-list\.md$/)
})

test('a note Haiku cannot write is reported and nothing is cleared', async ($, on) => {
  const { toasts, commands, written } = await reopen($, on, { minutes: 90, answer: 'Continue in a new chat', modelText: ' ' })
  expect(toasts[0]).toMatch(/Could not write the handoff note/)
  expect(commands).toEqual([])
  expect(written).toEqual({})
})

test('a long idle is shown in days and hours', async ($, on) => {
  const { asked } = await reopen($, on, { minutes: 18579 })
  expect(asked!.question).toMatch(/^Idle 12 days 21 h,/)
})

test('a few hours are shown as hours and minutes', async ($, on) => {
  const { asked } = await reopen($, on, { minutes: 200 })
  expect(asked!.question).toMatch(/^Idle 3 h 20 min,/)
})
