import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { attachRow, dayLabel, ownTldr, endNote, fillTldr, filterAsked, clipAnswer, isRowOf, isShortReply, noControls, withoutCutNote, plainInline, oneLine, parseSaved, previewOf, addAnswer, parseAnswers, stamp, stampTurn, stateOf, tldrColor, took } from '../hooks/register'

const PANE = {
  component: 'Pane',
  requestId: 'conclaude',
  props: { title: 'conClaude', isFocused: true, bodyColumns: 40, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const

const USAGE = { input_tokens: 10, output_tokens: 2, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }
const COMPOSER = { kind: 'composer' } as const
const DIR = 'C:/Users/t/.conclaude/sessions'
const norm = (path: string) => path.replace(/\\/g, '/')
const RUN = { command: 'conClaude', origin: COMPOSER, presentation: { isFullscreen: true, columns: 160 } } as const

type World = { files: Map<string, string>; id: { now: string }; isHaikuUp?: boolean; isOpen?: boolean; isDiskFull?: boolean; busy?: Set<string>; surface?: 'terminal' | 'desktop'; surfaces?: ('terminal' | 'desktop')[] }

const engine = (on: On, world: Partial<World> = {}) => {
  const files = world.files ?? new Map<string, string>()
  const id = world.id ?? { now: 's1' }
  const clock = mock.clock(on, { now: Date.UTC(2026, 9, 7, 12) })
  mock.env(on, { USERPROFILE: 'C:\\Users\\t' })
  const scrolled: string[] = []
  const toasts: string[] = []
  const closed: string[] = []
  const registered: string[] = []
  const summarized: string[] = []
  on('session.start', (_$, e) => ({ cwd: e.cwd }))
  on('session.end', (_$, e) => ({ sessionId: e.sessionId }))
  on('command.register', (_$, e) => {
    registered.push(e.name)
    return { value: { command: e.name } }
  })
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.panes', () => ({ value: world.isOpen ? [{ id: 'conclaude', title: 'conClaude', isShown: true, isFocused: true, isPlaced: true }] : [] }))
  on('ui.close', (_$, e) => {
    closed.push(e.id)
    return { value: undefined }
  })
  on('ui.copy', () => ({ value: { isCopied: true } }))
  on('session.id', () => ({ value: id.now }))
  on('session.cwd', () => ({ value: 'F:/projs/api' }))
  on('session.surfaces', () => ({ value: world.surfaces ?? [world.surface ?? 'terminal'] }))
  on('fs.exists', (_$, e) => ({ value: files.has(norm(e.path)) || [...files.keys()].some(k => k.startsWith(`${norm(e.path)}/`)) }))
  on('fs.read', (_$, e) => {
    if (world.busy?.has(norm(e.path))) throw new Error('EBUSY')
    const text = files.get(norm(e.path))
    if (text === undefined) throw new Error('ENOENT')
    return { value: text }
  })
  on('fs.write', (_$, e) => {
    if (world.isDiskFull) return { deny: 'ENOSPC' }
    files.set(norm(e.path), e.text)
    return { value: undefined }
  })
  on('fs.list', (_$, e) => ({
    value: [...files.keys()].filter(k => k.startsWith(`${norm(e.path)}/`)).map(k => ({ name: k.slice(norm(e.path).length + 1), kind: 'file' as const, size: 1, mtimeMs: 0, isLink: false })),
  }))
  on('prompt.submit', (_$, e) => (e.text === 'blocked' ? { drop: 'policy' } : { text: e.text }))
  on('turn.start', (_$, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_$, e) => ({ text: e.answer }))
  on('model.complete', (_$, e) => {
    summarized.push(String(e.prompt))
    return {
    value: world.isHaikuUp === false
      ? { isAnswered: false, reason: 'empty-reply', usage: USAGE }
      : { isAnswered: true, text: `Haiku: ${String(e.prompt).replace(/^<reply>\n/, '').slice(0, 5)}`, usage: USAGE },
    }
  })
  on('ui.scroll', (_$, e) => {
    scrolled.push(JSON.stringify(e))
    return {}
  })
  on('ui.toast', (_$, e) => {
    toasts.push(e.text)
    return { value: undefined }
  })
  return { clock, files, id, scrolled, toasts, closed, registered, summarized }
}

const answer = (turnId: string, text: string) =>
  ({ answer: text, durationMs: 10, isAborted: false, turnId, reason: 'answer' }) as const

const entry = (id: number, text: string, isIdle: boolean) => ({ id, text, isIdle })

const savedFile = (sessionId: string, asked: object[], savedAt = Date.UTC(2026, 9, 5, 9)) =>
  JSON.stringify({ version: 1, sessionId, cwd: 'F:/projs/upload', savedAt, asked })

test('oneLine flattens and truncates', () => {
  expect(oneLine('a\n  b', 10)).toBe('a b')
  expect(oneLine('abcdefghij', 5)).toBe('abcd…')
})

test('isRowOf matches a framed row and never an empty prompt', () => {
  expect(isRowOf('<queued>fix it</queued>', 'fix it')).toBe(true)
  expect(isRowOf('anything', '   ')).toBe(false)
})

test('a queued prompt joins the turn its row lands in; an idle one waits for the next turn', () => {
  const list = [entry(1, 'fix the login bug', true), entry(2, 'also add a test', false)]
  const started = stampTurn(list, 't1', 'fix the login bug')
  expect(started.map(one => one.turnId)).toEqual(['t1', undefined])
  const landed = attachRow(started, '<queued>also add a test</queued>', 'u2', 't1')
  expect(landed[1]).toEqual({ id: 2, text: 'also add a test', isIdle: false, uuid: 'u2', turnId: 't1' })
  expect(attachRow(landed, 'nothing matches', 'u9', null)).toBe(landed)
  const waiting = attachRow(list, 'also add a test', 'u2', null)
  expect(stampTurn(waiting, 't2', '')[1]?.turnId).toBe('t2')
})

test('a short prompt never takes the row of a longer one that contains it', () => {
  const list = [entry(1, 'yes', false), entry(2, 'yes, and also fix the docs', false)]
  const landed = attachRow(list, '<queued>yes, and also fix the docs</queued>', 'u2', 't1')
  expect(landed.map(one => one.uuid)).toEqual([undefined, 'u2'])
  expect(attachRow(landed, 'yes', 'u1', 't1')[0]?.uuid).toBe('u1')
  expect(attachRow([{ id: 1, text: 'why red here', isIdle: false }], 'why \x1b[31mred here', 'u9', 't1')[0]?.uuid).toBe('u9')
})

test('a turn stamps only the idle prompt that started it, not older strays', () => {
  const list = [entry(1, 'stray', true), entry(2, 'real one', true)]
  expect(stampTurn(list, 't1', 'real one').map(one => one.turnId)).toEqual([undefined, 't1'])
  expect(stampTurn(list, 't1', 'text the hooks rewrote').map(one => one.turnId)).toEqual([undefined, 't1'])
})

test('fillTldr fills only a pending TL;DR, never a finished one', () => {
  const list = [{ ...entry(1, 'a', true), turnId: 't1', tldr: 'kept' }, { ...entry(2, 'b', true), turnId: 't1', tldr: '…summarizing' }]
  expect(fillTldr(list, 't1', 'new').map(one => one.tldr)).toEqual(['kept', 'new'])
})

test('endNote names turns that have nothing to summarize', () => {
  expect(endNote('aborted', 'partial')).toBe('(interrupted)')
  expect(endNote('error', '')).toBe('(error)')
  expect(endNote('refusal', '')).toBe('(refusal)')
  expect(endNote('answer', '  ')).toBe('(no text reply)')
  expect(endNote('answer', 'hi')).toBeUndefined()
})

test('tldrColor: muted while pending, warning when interrupted, error on refusal and API errors, success when done', () => {
  expect(tldrColor(undefined).glyph).toBe('inactive')
  expect(tldrColor('…summarizing').text).toEqual({ color: 'inactive', italic: true })
  expect(tldrColor('(interrupted)').glyph).toBe('warning')
  expect(tldrColor('(refusal)').glyph).toBe('error')
  expect(tldrColor('(error)').text).toEqual({ color: 'error' })
  expect(tldrColor('Fixed it.')).toEqual({ glyph: 'success', text: {} })
})

test('took and stamp: the send time and how long the answer took, chat-bubble small', () => {
  expect(took(8_400)).toBe('8s')
  expect(took(64_000)).toBe('1m 4s')
  expect(took(3_725_000)).toBe('1h 2m')
  const at = new Date(2026, 9, 7, 14, 2).getTime()
  const now = new Date(2026, 9, 7, 15, 0).getTime()
  expect(stamp({ ...entry(1, 'a', true), at, tookMs: 64_000 }, now)).toBe('14:02 · 1m 4s')
  expect(stamp({ ...entry(1, 'a', true), at }, now)).toBe('14:02')
  expect(stamp(entry(1, 'a', true), now)).toBe('')
  expect(stamp({ ...entry(1, 'a', true), at: new Date(2026, 9, 2, 9, 5).getTime() }, now)).toBe('Oct 2 09:05')
  const rows = [{ ...entry(1, 'a', true), at, tookMs: 12_000 }, { ...entry(2, 'b', true), at: new Date(2026, 9, 7, 9, 41).getTime() }]
  expect(filterAsked(rows, '14:0').map(one => one.id)).toEqual([1])
  expect(filterAsked(rows, '9:4').map(one => one.id)).toEqual([2])
  expect(filterAsked(rows, 's')).toEqual([])
  expect(filterAsked(rows, '12')).toEqual([])
})

test('filterAsked: #n is a number only, bare digits put that row first, text searches prompt and TL;DR', () => {
  const list = [entry(1, 'fix ci', true), { ...entry(2, 'build 12 is slow', true), tldr: 'cache' }, entry(12, 'other', true)]
  expect(filterAsked(list, '#12').map(one => one.id)).toEqual([12])
  expect(filterAsked(list, '#99')).toEqual([])
  expect(filterAsked(list, '12').map(one => one.id)).toEqual([12, 2])
  expect(filterAsked(list, 'CACHE').map(one => one.id)).toEqual([2])
  expect(filterAsked(list, '  ').map(one => one.id)).toEqual([1, 2, 12])
})

test('parseSaved rejects broken or tombstoned files and marks unfinished summaries', () => {
  expect(parseSaved('not json')).toBeUndefined()
  expect(parseSaved('{"deleted":true}')).toBeUndefined()
  expect(parseSaved(savedFile('s', [{ id: 'x' }]))).toBeUndefined()
  const one = parseSaved(savedFile('s', [{ ...entry(1, 'a', true), turnId: 't', tldr: '…summarizing' }, { ...entry(2, 'b', true), tldr: 'done' }]))
  expect(one?.asked.map(a => a.tldr)).toEqual(['(no summary saved)', 'done'])
  expect(one?.asked[0]?.turnId).toBe('restored')
})

test('dayLabel says today, yesterday, or the date', () => {
  const now = new Date(2026, 9, 7, 15, 0).getTime()
  expect(dayLabel(new Date(2026, 9, 7, 9, 5).getTime(), now)).toBe('today 09:05')
  expect(dayLabel(new Date(2026, 9, 6, 9, 5).getTime(), now)).toBe('yesterday')
  expect(dayLabel(new Date(2026, 8, 30).getTime(), now)).toBe('Sep 30')
  expect(dayLabel(new Date(2026, 9, 6, 23, 59).getTime(), new Date(2026, 9, 7, 0, 30).getTime())).toBe('yesterday')
})

test('prompts list in order; the reply\'s own TL;DR line wins, else Haiku writes one off the turn; the list autosaves', async ($, on) => {
  const { clock, files } = engine(on)
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })

  await $.prompt.submit({ text: 'fix the login bug', wait: false, origin: COMPOSER })
  await $.turn.start({ text: 'fix the login bug', turnId: 't1' })
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'terminal', ...PANE })
  expect(await ui.find({ type: 'Text', text: /…working/ })).toBeDefined()

  await $.turn.complete(answer('t1', 'Done.\n**TL;DR:** Fixed the null check in auth.'))
  expect(await ui.find({ type: 'Text', text: /…summarizing/ })).toBeDefined()
  await $.prompt.submit({ text: 'also add a test', wait: false, origin: COMPOSER })
  expect(await ui.find({ type: 'Text', text: /queued/ })).toBeDefined()
  await $.turn.start({ text: 'also add a test', turnId: 't2' })
  await $.turn.complete(answer('t2', 'Added tests/auth.test.ts covering it.\nAll pass.'))
  await clock.advance(1000)
  await clock.advance(1000)

  expect(await ui.find({ type: 'Button', key: 'jump-1', text: /^fix the login bug$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /✓ Fixed the null check in auth\./ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^ · \d\d:\d\d · 0s$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /✓ Haiku: Added/ })).toBeDefined()
  const file = parseSaved(files.get(`${DIR}/s1.json`)!)
  expect(file?.asked.map(one => one.tldr)).toEqual(['Fixed the null check in auth.', 'Haiku: Added'])
})

test('each prompt shows how long it waited for its answer, queued time included', async ($, on) => {
  const { clock } = engine(on)
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'first', wait: false, origin: COMPOSER })
  await $.turn.start({ text: 'first', turnId: 't1' })
  await clock.advance(240_000)
  await $.prompt.submit({ text: 'second', wait: false, origin: COMPOSER })
  await clock.advance(60_000)
  await $.turn.complete(answer('t1', 'Done.'))
  await $.turn.start({ text: 'second', turnId: 't2' })
  await clock.advance(10_000)
  await $.turn.complete(answer('t2', 'Also done.'))
  await $.turn.complete(answer('t2', 'Repeat.'))
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'terminal', ...PANE })
  expect(await ui.find({ type: 'Text', text: /· \d\d:\d\d · 5m 0s$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /· \d\d:\d\d · 1m 10s$/ })).toBeDefined()
})

test('with Haiku down the TL;DR falls back to the trimmed reply, never stuck summarizing', async ($, on) => {
  const { clock } = engine(on, { isHaikuUp: false })
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'q', wait: false, origin: COMPOSER })
  await $.turn.start({ text: 'q', turnId: 't1' })
  await $.turn.complete(answer('t1', 'The whole reply.'))
  await clock.advance(1000)
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'terminal', ...PANE })
  expect(await ui.find({ type: 'Text', text: /The whole reply\./ })).toBeDefined()
})

test('quitting before the autosave tick still saves', async ($, on) => {
  const { files } = engine(on)
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'last words', wait: false, origin: COMPOSER })
  await $.session.end({ reason: 'prompt_input_exit', sessionId: 's1', resume: { id: 's1' } })
  expect(parseSaved(files.get(`${DIR}/s1.json`)!)?.asked[0]?.text).toBe('last words')
})

test('a session switch saves the old list first; an unreadable file turns autosave off instead of overwriting it', async ($, on) => {
  const files = new Map([[`${DIR}/s2.json`, '{"version":1,"broken']])
  const { clock, id } = engine(on, { files })
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'before clear', wait: false, origin: COMPOSER })
  id.now = 's2'
  await clock.advance(1000)
  expect(parseSaved(files.get(`${DIR}/s1.json`)!)?.asked[0]?.text).toBe('before clear')
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'terminal', ...PANE })
  expect(await ui.find({ type: 'Text', text: /couldn't read the saved session \(unreadable\); autosave is off for it/ })).toBeDefined()
  await $.prompt.submit({ text: 'new session prompt', wait: false, origin: COMPOSER })
  await clock.advance(1000)
  expect(files.get(`${DIR}/s2.json`)).toBe('{"version":1,"broken')
})

test('a summary that finishes after a session switch lands in the old session file', async ($, on) => {
  const { clock, files, id } = engine(on)
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'q', wait: false, origin: COMPOSER })
  await $.turn.start({ text: 'q', turnId: 't1' })
  await $.turn.complete(answer('t1', 'Reply text.\nWith a second line.'))
  id.now = 's2'
  await clock.advance(1000)
  await clock.advance(1000)
  expect(parseSaved(files.get(`${DIR}/s1.json`)!)?.asked[0]?.tldr).toBe('Haiku: Reply')
})

test('a resumed session restores its saved list; a new session id starts empty', async ($, on) => {
  const files = new Map([[`${DIR}/s1.json`, savedFile('s1', [{ ...entry(1, 'old prompt', true), uuid: 'u1', tldr: 'old answer' }])]])
  const { clock, id, toasts } = engine(on, { files })
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'terminal', ...PANE })
  expect(await ui.find({ type: 'Button', key: 'jump-1', text: /old prompt/ })).toBeDefined()
  expect(toasts).toContain('restored 1 prompt from the saved session')

  id.now = 's2'
  await clock.advance(1000)
  expect(await ui.find({ type: 'Button', text: /old prompt/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /No prompts yet/ })).toBeDefined()
})

test('/conClaude toggles the pane; /conClaude <n> jumps or explains', async ($, on) => {
  const world = { isOpen: false }
  const { closed, scrolled, registered } = engine(on, world)
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  expect(registered).toEqual(['conClaude'])
  expect((await $.command.run({ ...RUN, args: '' })).text).toMatch(/conClaude opened/)
  world.isOpen = true
  await $.command.run({ ...RUN, args: '' })
  expect(closed).toEqual(['conclaude'])

  expect((await $.command.run({ ...RUN, args: '3' })).text).toBe('no prompts yet')
  await $.prompt.submit({ text: 'hello', wait: false, origin: COMPOSER })
  expect((await $.command.run({ ...RUN, args: '#9' })).text).toBe('no prompt 9 (1-1)')
  expect((await $.command.run({ ...RUN, args: '1' })).text).toBe('that prompt is not in the transcript yet')
  expect((await $.command.run({ ...RUN, args: 'abc' })).text).toBe('usage: /conClaude [n]')
  expect(scrolled.length).toBe(0)
})

test('find filters by text or #n and keeps real numbers', async ($, on) => {
  const { toasts } = engine(on)
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  for (const text of ['fix ci', 'build docs', 'ci again']) await $.prompt.submit({ text, wait: false, origin: COMPOSER })
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'terminal', ...PANE })
  expect(await ui.find({ type: 'Input' })).toBeUndefined()
  await ui.press({ key: 'find' })
  await ui.input({ key: 'find-input', text: 'ci', kind: 'change' })
  expect(await ui.find({ type: 'Text', text: /2 of 3 match "ci"/ })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'jump-3', text: /ci again/ })).toBeDefined()
  expect(await ui.find({ type: 'Button', text: /build docs/ })).toBeUndefined()
  await ui.input({ key: 'find-input', text: 'ci', kind: 'submit' })
  expect(toasts).toContain('2 matches - Tab to pick one')
  await ui.input({ key: 'find-input', text: 'zzz', kind: 'change' })
  expect(await ui.find({ type: 'Text', text: /No prompt matches "zzz"/ })).toBeDefined()
})

test('clear asks first, then empties the list and tombstones the saved copy', async ($, on) => {
  const { clock, files, toasts } = engine(on)
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'hello', wait: false, origin: COMPOSER })
  await clock.advance(1000)
  expect(parseSaved(files.get(`${DIR}/s1.json`)!)).toBeDefined()
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'terminal', ...PANE })
  await ui.press({ key: 'clear' })
  expect(await ui.find({ type: 'Text', text: /Clear all 1 prompt from this list\?/ })).toBeDefined()
  await ui.press({ key: 'no' })
  expect(await ui.find({ type: 'Button', text: /hello/ })).toBeDefined()
  await ui.press({ key: 'clear' })
  await ui.press({ key: 'yes' })
  expect(await ui.find({ type: 'Text', text: /No prompts yet/ })).toBeDefined()
  expect(files.get(`${DIR}/s1.json`)).toBe('{"deleted":true}')
  expect(toasts).toContain('cleared 1 prompt')
})

test('saved view lists other sessions, opens one read-only, copies its resume command, deletes with confirm', async ($, on) => {
  const files = new Map([
    [`${DIR}/s0.json`, savedFile('s0', [{ ...entry(1, 'add retries to the uploader', true), tldr: 'Added backoff.' }])],
    [`${DIR}/gone.json`, '{"deleted":true}'],
  ])
  const { toasts } = engine(on, { files })
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'terminal', ...PANE })
  await ui.press({ key: 'view' })
  expect(await ui.find({ type: 'Text', text: /Saved · 1 session$/ })).toBeDefined()
  await ui.press({ key: 'open-s0' })
  expect(await ui.find({ type: 'Text', text: /✓ Added backoff\./ })).toBeDefined()
  expect(await ui.find({ type: 'Button', text: /add retries/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /^claude --resume s0$/ })).toBeDefined()
  await ui.press({ key: 'copy' })
  expect(toasts).toContain('copied: claude --resume s0')
  await ui.press({ key: 'delete' })
  expect(await ui.find({ type: 'Text', text: /Delete this saved session\?/ })).toBeDefined()
  await ui.press({ key: 'yes' })
  expect(files.get(`${DIR}/s0.json`)).toBe('{"deleted":true}')
  expect(await ui.find({ type: 'Text', text: /No saved sessions yet\./ })).toBeDefined()
})

test('a prompt sent right after a session switch files under the new session; switching back keeps a pending summary', async ($, on) => {
  const { clock, files, id } = engine(on)
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'q', wait: false, origin: COMPOSER })
  await $.turn.start({ text: 'q', turnId: 't1' })
  await $.turn.complete(answer('t1', 'Reply text.\nWith a second line.'))
  id.now = 's2'
  await $.prompt.submit({ text: 'other', wait: false, origin: COMPOSER })
  id.now = 's1'
  await $.prompt.submit({ text: 'back', wait: false, origin: COMPOSER })
  await clock.advance(1000)

  expect(parseSaved(files.get(`${DIR}/s2.json`)!)?.asked.map(one => one.text)).toEqual(['other'])
  expect(JSON.parse(files.get(`${DIR}/s1.answers.json`)!)).toEqual([['t1', 'Reply text.\nWith a second line.']])
  expect(files.has(`${DIR}/s2.answers.json`)).toBe(false)
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'terminal', ...PANE })
  expect(await ui.find({ type: 'Text', text: /✓ Haiku: Reply/ })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'jump-2', text: /back/ })).toBeDefined()
})

test('a turn that ends after a switch sends its summary to the session it started in', async ($, on) => {
  const { clock, files, id } = engine(on)
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'q', wait: false, origin: COMPOSER })
  await $.turn.start({ text: 'q', turnId: 't1' })
  id.now = 's2'
  await $.prompt.submit({ text: 'other', wait: false, origin: COMPOSER })
  await $.turn.complete(answer('t1', 'Reply text.\nWith a second line.'))
  await clock.advance(1000)

  expect(parseSaved(files.get(`${DIR}/s1.json`)!)?.asked[0]?.tldr).toBe('Haiku: Reply')
  expect(parseSaved(files.get(`${DIR}/s2.json`)!)?.asked.map(one => one.text)).toEqual(['other'])
})

test('leaving and returning mid-turn keeps the turn; an interrupted turn after a switch is noted in its own file', async ($, on) => {
  const { clock, files, id } = engine(on)
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'q', wait: false, origin: COMPOSER })
  await $.turn.start({ text: 'q', turnId: 't1' })
  id.now = 's2'
  await $.prompt.submit({ text: 'other', wait: false, origin: COMPOSER })
  id.now = 's1'
  await $.prompt.submit({ text: 'back', wait: false, origin: COMPOSER })
  await $.turn.complete(answer('t1', 'Reply text.\nWith a second line.'))
  await clock.advance(1000)
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'terminal', ...PANE })
  expect(await ui.find({ type: 'Text', text: /✓ Haiku: Reply/ })).toBeDefined()

  await $.turn.start({ text: 'back', turnId: 't2' })
  id.now = 's2'
  await $.prompt.submit({ text: 'again', wait: false, origin: COMPOSER })
  await $.turn.complete({ answer: '', durationMs: 5, isAborted: true, turnId: 't2', reason: 'aborted' })
  expect(parseSaved(files.get(`${DIR}/s1.json`)!)?.asked.map(one => one.tldr)).toEqual(['Haiku: Reply', '(interrupted)'])
})

test('a save that fails during a session switch still switches, and retries the old rows until they save', async ($, on) => {
  const world: Partial<World> = { isDiskFull: true }
  const { clock, files, id } = engine(on, world)
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'unsaved', wait: false, origin: COMPOSER })
  id.now = 's2'
  await $.prompt.submit({ text: 'new session', wait: false, origin: COMPOSER })
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'terminal', ...PANE })
  expect(await ui.find({ type: 'Button', key: 'jump-1', text: /new session/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /1 earlier session not saved yet; retrying/ })).toBeDefined()

  world.isDiskFull = false
  await clock.advance(1000)
  expect(parseSaved(files.get(`${DIR}/s1.json`)!)?.asked.map(one => one.text)).toEqual(['unsaved'])
  expect(parseSaved(files.get(`${DIR}/s2.json`)!)?.asked.map(one => one.text)).toEqual(['new session'])
})

test('a session whose file could not be read still switches away', async ($, on) => {
  const files = new Map([[`${DIR}/s1.json`, 'not json']])
  const { clock, id } = engine(on, { files })
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'stuck?', wait: false, origin: COMPOSER })
  id.now = 's2'
  await clock.advance(1000)
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'terminal', ...PANE })
  expect(await ui.find({ type: 'Text', text: /No prompts yet/ })).toBeDefined()
})

test('a restored row never joins a new turn', async ($, on) => {
  const old = { ...entry(1, 'never ran', false), uuid: 'u1', at: 0 }
  const files = new Map([[`${DIR}/s1.json`, savedFile('s1', [old])]])
  engine(on, { files })
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'fresh', wait: false, origin: COMPOSER })
  await $.turn.start({ text: 'fresh', turnId: 't9' })
  await $.turn.complete(answer('t9', 'Done.'))
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'terminal', ...PANE })
  expect(await ui.find({ type: 'Text', text: /^ · \w{3} \d+ \d\d:\d\d$/ })).toBeDefined()
})

test('plugin prompts and dropped prompts stay out, an interrupted turn says so', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'from a plugin', wait: false, origin: { kind: 'plugin', name: 'other' } })
  await $.prompt.submit({ text: 'blocked', wait: false, origin: COMPOSER })
  await $.prompt.submit({ text: 'stop me', wait: false, origin: COMPOSER })
  await $.turn.start({ text: 'stop me', turnId: 't1' })
  await $.turn.complete({ answer: '', durationMs: 5, isAborted: true, turnId: 't1', reason: 'aborted' })

  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'terminal', ...PANE })
  expect(await ui.find({ type: 'Button', text: /stop me/ })).toBeDefined()
  expect(await ui.find({ type: 'Button', text: /from a plugin|blocked/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /\(interrupted\)/ })).toBeDefined()
})

test('a prompt with no transcript row yet toasts instead of jumping', async ($, on) => {
  const { scrolled, toasts } = engine(on)
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'hello', wait: false, origin: COMPOSER })
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'terminal', ...PANE })
  await ui.press({ key: 'jump-1' })
  expect(scrolled.length).toBe(0)
  expect(toasts).toContain('that prompt is not in the transcript yet')
})


test('on desktop, pressing a prompt opens its full prompt and answer in the pane, and Back returns', async ($, on) => {
  const { clock, files, scrolled } = engine(on, { files: new Map(), id: { now: 's1' }, surface: 'desktop' })
  await $.session.start({ cwd: '.', surface: 'desktop', isInteractive: true })
  await $.prompt.submit({ text: 'explain the auth flow', wait: false, origin: COMPOSER })
  await $.turn.start({ text: 'explain the auth flow', turnId: 't1' })
  await $.turn.complete(answer('t1', 'The token is checked first.\nThen the session loads.'))
  await clock.advance(1000)

  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'desktop', ...PANE })
  expect(await ui.find({ type: 'Text', text: /─/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /^Done$/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /^Haiku: The t$/ })).toBeDefined()
  await ui.press({ key: 'open-1' })
  expect(await ui.find({ type: 'Text', text: /^Prompt 1$/ })).toBeDefined()
  expect(await ui.find({ type: 'Markdown', text: /The token is checked first\./ })).toBeDefined()
  expect(scrolled.some(one => one.includes('requestId'))).toBe(false)
  expect(files.get(`${DIR}/s1.json`)!).not.toContain("checked first")
  expect(JSON.parse(files.get(`${DIR}/s1.answers.json`)!)).toEqual([['t1', 'The token is checked first.\nThen the session loads.']])

  await ui.press({ key: 'back' })
  expect(await ui.find({ type: 'Text', text: /^Prompt 1$/ })).toBeUndefined()
  expect(await ui.find({ type: 'Button', key: 'open-1' })).toBeDefined()
})

test('on desktop, a prompt still running opens with a note instead of an answer', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '.', surface: 'desktop', isInteractive: true })
  await $.prompt.submit({ text: 'still going', wait: false, origin: COMPOSER })
  await $.turn.start({ text: 'still going', turnId: 't1' })
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'desktop', ...PANE })
  expect(await ui.find({ type: 'Text', text: /^Working$/ })).toBeDefined()
  await ui.press({ key: 'open-1' })
  expect(await ui.find({ type: 'Text', text: /^Claude is answering$/ })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'copy-answer' })).toBeUndefined()
})

test('a one-line reply is its own TL;DR, without a model call', async ($, on) => {
  const { clock, files } = engine(on)
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'reply with one', wait: false, origin: COMPOSER })
  await $.turn.start({ text: 'reply with one', turnId: 't1' })
  await $.turn.complete(answer('t1', 'one'))
  await clock.advance(1000)
  await clock.advance(1000)
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'terminal', ...PANE })
  expect(await ui.find({ type: 'Text', text: /^one$/ })).toBeDefined()
  expect(parseSaved(files.get(`${DIR}/s1.json`)!)?.asked[0]?.tldr).toBe('one')
})

test('long answers open cut at a paragraph, and a cut code fence is closed', () => {
  const para = 'x'.repeat(4000)
  expect(previewOf('short')).toBe('short')
  expect(previewOf(`${para}\n\n${'y'.repeat(5000)}`)).toBe(para)
  const fenced = previewOf(`${'a'.repeat(3500)}\n\`\`\`ts\n${'b'.repeat(6000)}\n\`\`\``)
  expect(fenced.endsWith('\n```')).toBe(true)
  expect(isShortReply('one')).toBe(true)
  expect(isShortReply('one\ntwo')).toBe(false)
  expect(stateOf({ id: 1, text: 'a', isIdle: true }).word).toBe('Queued')
  expect(stateOf({ id: 1, text: 'a', isIdle: true, turnId: 't' }).word).toBe('Working')
  expect(stateOf({ id: 1, text: 'a', isIdle: true, tldr: '(interrupted)' }).word).toBe('Interrupted')
  expect(stateOf({ id: 1, text: 'a', isIdle: true, tldr: '(max_tokens)' }).note).toBe('Ended: max_tokens')
})

test('on desktop, /conClaude <n> opens the prompt in the pane, Next steps through, and a session switch closes it', async ($, on) => {
  const world = { surface: 'desktop' as const, id: { now: 's1' } }
  const { clock } = engine(on, world)
  await $.session.start({ cwd: '.', surface: 'desktop', isInteractive: true })
  for (const [text, turnId] of [['first', 't1'], ['second', 't2']] as const) {
    await $.prompt.submit({ text, wait: false, origin: COMPOSER })
    await $.turn.start({ text, turnId })
    await $.turn.complete(answer(turnId, `${text} answer.\nMore.`))
  }
  await clock.advance(1000)
  expect((await $.command.run({ ...RUN, args: '1' })).text).toBe('opened prompt 1 in the pane')
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'desktop', ...PANE })
  expect(await ui.find({ type: 'Text', text: /^1 of 2$/ })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'previous' })).toBeUndefined()
  await ui.press({ key: 'next' })
  expect(await ui.find({ type: 'Text', text: /^Prompt 2$/ })).toBeDefined()
  expect(await ui.find({ type: 'Markdown', text: /second answer\./ })).toBeDefined()

  world.id.now = 's2'
  await clock.advance(1000)
  for (const text of ['a', 'b']) await $.prompt.submit({ text, wait: false, origin: COMPOSER })
  expect(await ui.find({ type: 'Text', text: /^Prompt 2$/ })).toBeUndefined()
  expect(await ui.find({ type: 'Button', key: 'open-2' })).toBeDefined()
})

test('a one-line reply shaped like a state stays a plain TL;DR', async ($, on) => {
  const { clock, files } = engine(on)
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'anything?', wait: false, origin: COMPOSER })
  await $.turn.start({ text: 'anything?', turnId: 't1' })
  await $.turn.complete(answer('t1', '(none)'))
  await clock.advance(1000)
  await clock.advance(1000)
  const row = parseSaved(files.get(`${DIR}/s1.json`)!)!.asked[0]!
  expect(row.tldr).toBe('"(none)"')
  expect(stateOf(row).word).toBe('Done')
})

test('a cut fence is closed with its own marker, tildes and indented fences included', () => {
  const tilde = previewOf(`${'a'.repeat(3500)}\n~~~~\n${'b'.repeat(6000)}\n~~~~`)
  expect(tilde.endsWith('\n~~~~')).toBe(true)
  const indented = previewOf(`${'a'.repeat(3500)}\n1. step\n   \`\`\`ts\n${'b'.repeat(6000)}\n   \`\`\``)
  expect(indented.endsWith('\n   ```')).toBe(true)
  const closed = previewOf(`\`\`\`\nx\n\`\`\`\n${'a'.repeat(4000)}\n\n${'y'.repeat(5000)}`)
  expect(closed.endsWith('```')).toBe(false)
})

test('answers stay out of the session file, come back on resume, and are not listed as sessions', async ($, on) => {
  const files = new Map<string, string>()
  const world = { files, id: { now: 's1' }, surface: 'desktop' as const }
  const { clock } = engine(on, world)
  await $.session.start({ cwd: '.', surface: 'desktop', isInteractive: true })
  await $.prompt.submit({ text: 'explain it', wait: false, origin: COMPOSER })
  await $.turn.start({ text: 'explain it', turnId: 't1' })
  await $.turn.complete(answer('t1', 'Long answer.\nSecond line.'))
  await clock.advance(1000)
  await clock.advance(1000)
  world.id.now = 's2'
  await clock.advance(1000)
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'desktop', ...PANE })
  await ui.press({ key: 'view' })
  expect(await ui.find({ type: 'Text', text: /^1 session$/ })).toBeDefined()
  world.id.now = 's1'
  await clock.advance(1000)
  await ui.press({ key: 'view' })
  await ui.press({ key: 'open-1' })
  expect(await ui.find({ type: 'Markdown', text: /Long answer\./ })).toBeDefined()
})

test('answers keep the newest that fit the budget, cut answers close their fence, and a fence with an info string does not close one', () => {
  const big = 'x'.repeat(700_000)
  expect(['t1', 't2', 't3'].reduce((list, id) => addAnswer(list, id, `${big}${id}`), [] as [string, string][]).map(([id]) => id)).toEqual(['t3'])
  expect(parseAnswers('[["t3","hi"]]')).toEqual([['t3', 'hi']])
  expect(parseAnswers('{"deleted":true}')).toEqual([])
  expect(() => parseAnswers('not json')).toThrow()
  const clipped = clipAnswer(`\`\`\`ts\n${'b'.repeat(30_000)}`)
  expect(clipped).toMatch(/\n```\n\n\*\(Cut here/)
  const nested = previewOf(`${'a'.repeat(3500)}\n\`\`\`\`md\n\`\`\`js\n${'b'.repeat(6000)}\n\`\`\`\`\n`)
  expect(nested.endsWith('\n````')).toBe(true)
})

test('the reply\'s own TL;DR line is found in its usual shapes', async () => {
  expect(ownTldr('Body.\n\n**TL;DR:** It works.')).toBe('It works.')
  expect(ownTldr('Body.\nTL;DR: plain line')).toBe('plain line')
  expect(ownTldr('Body.\n**TL;DR**: bold label')).toBe('bold label')
  expect(ownTldr('No summary here.')).toBeUndefined()
  expect(ownTldr(`TL;DR: ${'a'.repeat(400)}`)!.length).toBe(300)
})

test('the terminal pane keeps its text layout: rule, ✓ TL;DR, Find, Close, and jump buttons, none of the desktop parts', async ($, on) => {
  const { clock } = engine(on)
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'explain dns', wait: false, origin: COMPOSER })
  await $.turn.start({ text: 'explain dns', turnId: 't1' })
  await $.turn.complete(answer('t1', 'Long body.\n**TL;DR:** DNS maps names to addresses.'))
  await clock.advance(1000)
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'terminal', ...PANE })
  expect(await ui.find({ type: 'Text', text: /^─+$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /✓ DNS maps names to addresses\./ })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'jump-1' })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'find' })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'close' })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'open-1' })).toBeUndefined()
  expect(await ui.find({ type: 'Input' })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /^This session$/ })).toBeUndefined()
})

test('a TL;DR line needs its colon and must sit outside code blocks', () => {
  expect(ownTldr('TLDR mode is on by default.\nMore.')).toBeUndefined()
  expect(ownTldr('Real end.\n```\nTL;DR: quoted\n```\nAfter.')).toBeUndefined()
  expect(ownTldr('**TL;DR:** mine\n```\nTL;DR: quoted\n```')).toBe('mine')
})

test('an answer is kept once per turn, and a turn answered again moves to the newest', () => {
  const list = addAnswer(addAnswer(addAnswer([], 't1', 'one'), 't2', 'two'), 't1', 'again')
  expect(list).toEqual([['t2', 'two'], ['t1', 'again']])
})

test('in the terminal, a fence with an info string never closes one, and CRLF replies keep their TL;DR', () => {
  expect(ownTldr('Shown:\n````md\n```js\nx\n```\nTL;DR: example text\n````\nTL;DR: mine')).toBe('mine')
  expect(ownTldr('Body.\r\nTL;DR: crlf line\r\nMore.\r\n')).toBe('crlf line')
})

test('an unreadable answers file never locks the session', async ($, on) => {
  const files = new Map<string, string>()
  const world = { files, id: { now: 's1' } }
  const { clock } = engine(on, world)
  await $.session.start({ cwd: '.', surface: 'desktop', isInteractive: true })
  await $.prompt.submit({ text: 'hi', wait: false, origin: COMPOSER })
  await clock.advance(1000)
  world.id.now = 's2'
  await clock.advance(1000)
  files.set(`${DIR}/s1.answers.json`, '{not json')
  world.id.now = 's1'
  await clock.advance(1000)
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'desktop', ...PANE })
  expect(await ui.find({ type: 'Button', key: 'open-1' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Autosave problem/ })).toBeUndefined()
  await $.prompt.submit({ text: 'again', wait: false, origin: COMPOSER })
  await $.turn.start({ text: 'again', turnId: 't2' })
  await $.turn.complete(answer('t2', 'Hello.'))
  await clock.advance(1000)
  expect([...files].filter(([name]) => /\/s1\.answers\.json\.\d+\.bad$/.test(name)).map(([, text]) => text)).toEqual(['{not json'])
  expect(JSON.parse(files.get(`${DIR}/s1.answers.json`)!)).toEqual([['t2', 'Hello.']])
  await ui.press({ key: 'clear' })
  await ui.press({ key: 'yes' })
  await clock.advance(1000)
  expect([...files].filter(([name]) => /\/s1\.answers\.json/.test(name)).map(([, text]) => text)).toEqual(['{"deleted":true}', '{"deleted":true}'])
})

test('a reply\'s own TL;DR shows as plain text, and a bare label or inline code line is not taken for one', () => {
  expect(ownTldr('Body.\nTL;DR: **Done.** See `src/app.ts` and [the docs](http://x).')).toBe('Done. See src/app.ts and the docs.')
  expect(ownTldr('Body.\n**TL;DR:**\n- a\n- b')).toBeUndefined()
  expect(ownTldr('```npm test``` runs the suite.\nTL;DR: real one')).toBe('real one')
  expect(noControls('\x1b[31mred\x1b[0m\r\nnext\ttab \x1b]0;title\x07done')).toBe('red\nnext\ttab done')
})

test('clearing before the first autosave leaves no answer on disk', async ($, on) => {
  const { clock, files } = engine(on)
  await $.session.start({ cwd: '.', surface: 'desktop', isInteractive: true })
  await $.prompt.submit({ text: 'q', wait: false, origin: COMPOSER })
  await $.turn.start({ text: 'q', turnId: 't1' })
  await $.turn.complete(answer('t1', 'Secret answer.\nMore.'))
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'desktop', ...PANE })
  await ui.press({ key: 'clear' })
  await ui.press({ key: 'yes' })
  await clock.advance(1000)
  expect(files.get(`${DIR}/s1.answers.json`) ?? '{"deleted":true}').toBe('{"deleted":true}')
})

test('a minimized desktop pane shows the count and the newest TL;DR, nothing to press', async ($, on) => {
  const { clock } = engine(on)
  await $.session.start({ cwd: '.', surface: 'desktop', isInteractive: true })
  await $.prompt.submit({ text: 'q', wait: false, origin: COMPOSER })
  await $.turn.start({ text: 'q', turnId: 't1' })
  await $.turn.complete(answer('t1', 'Short reply.'))
  await clock.advance(1000)
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'desktop', ...PANE, props: { ...PANE.props, placement: 'widget' } })
  expect(await ui.find({ type: 'Text', text: /^1 prompt$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^1\. Short reply\.$/ })).toBeDefined()
  expect(await ui.find({ type: 'Button' })).toBeUndefined()
})

test('the terminal shows a long TL;DR in full, never cut', async ($, on) => {
  const { clock } = engine(on)
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  const long = `Start ${'word '.repeat(40)}end of the summary.`
  await $.prompt.submit({ text: 'summarize', wait: false, origin: COMPOSER })
  await $.turn.start({ text: 'summarize', turnId: 't1' })
  await $.turn.complete(answer('t1', `Body.\nTL;DR: ${long}`))
  await clock.advance(1000)
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'terminal', ...PANE })
  expect(await ui.find({ type: 'Text', text: /✓ Start (word ){40}end of the summary\./ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /…/ })).toBeUndefined()
})

test('in the terminal, only a done row trades its ↳ for a ✓', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'stop me', wait: false, origin: COMPOSER })
  await $.turn.start({ text: 'stop me', turnId: 't1' })
  await $.turn.complete({ ...answer('t1', ''), reason: 'aborted' })
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'terminal', ...PANE })
  expect(await ui.find({ type: 'Text', text: /↳ \(interrupted\)/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /✓/ })).toBeUndefined()
})

test('plain-text TL;DRs keep code, globs and names as written, and drop control characters', async ($, on) => {
  expect(plainInline('Renamed `__init__.py` imports')).toBe('Renamed __init__.py imports')
  expect(plainInline('Pass `*args` and `**kwargs` through')).toBe('Pass *args and **kwargs through')
  expect(plainInline('Check *.json and *.md files')).toBe('Check *.json and *.md files')
  expect(plainInline('**Fixed** the *flaky* test')).toBe('Fixed the flaky test')
  expect(ownTldr('Body.\nTL;DR: kept `__init__.py` as is')).toBe('kept __init__.py as is')
  const { clock, files } = engine(on)
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'run tests', wait: false, origin: COMPOSER })
  await $.turn.start({ text: 'run tests', turnId: 't1' })
  await $.turn.complete(answer('t1', '\x1b[31mFAIL\x1b[0m auth.test'))
  await clock.advance(1000)
  await clock.advance(1000)
  expect(parseSaved(files.get(`${DIR}/s1.json`)!)?.asked[0]?.tldr).toBe('FAIL auth.test')
})

test('a prompt with pasted escapes still finds its turn; italic, markup-only and NUL replies get sane TL;DRs', async ($, on) => {
  expect(ownTldr('Body.\n*TL;DR: It works.*')).toBe('It works.')
  const { clock, files } = engine(on)
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  const pasted = 'why \x1b[31mred\x1b[0m here'
  const replies = ['Short one.', '**', '\u00000\u0000 bytes']
  for (const [at, reply] of replies.entries()) {
    const text = at === 0 ? pasted : `p${at}`
    await $.prompt.submit({ text, wait: false, origin: COMPOSER })
    await $.turn.start({ text, turnId: `t${at}` })
    await $.turn.complete(answer(`t${at}`, reply))
  }
  await clock.advance(1000)
  await clock.advance(1000)
  const rows = parseSaved(files.get(`${DIR}/s1.json`)!)?.asked
  expect(rows?.map(one => one.text)[0]).toBe('why red here')
  expect(rows?.map(one => one.tldr)).toEqual(['Short one.', '**', '0 bytes'])
})

test('C1 controls are dropped too, and a copied cut answer leaves out conClaude\'s note', () => {
  expect(noControls('a\u009Bb\u0085c')).toBe('ab\nc')
  const cut = clipAnswer('x'.repeat(30_000))
  expect(cut).toMatch(/Cut here/)
  expect(withoutCutNote(cut)).toBe('x'.repeat(20_000))
})

test('with a terminal attached too, pressing a desktop card jumps instead of opening, so the shared pane keeps following', async ($, on) => {
  const world = { files: new Map<string, string>(), id: { now: 's1' }, surface: 'desktop' as const, surfaces: ['desktop' as const, 'terminal' as const] }
  const { clock, toasts } = engine(on, world)
  await $.session.start({ cwd: '.', surface: 'desktop', isInteractive: true })
  await $.prompt.submit({ text: 'q', wait: false, origin: COMPOSER })
  await $.turn.start({ text: 'q', turnId: 't1' })
  await $.turn.complete(answer('t1', 'Reply.\nMore.'))
  await clock.advance(1000)
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'desktop', ...PANE })
  await ui.press({ key: 'open-1' })
  expect(await ui.find({ type: 'Text', text: /^Prompt 1$/ })).toBeUndefined()
  expect(toasts.length).toBe(1)
})

test('an answer that lands while its prompt is open shows up without another press', async ($, on) => {
  const world = { files: new Map<string, string>(), id: { now: 's1' }, surface: 'desktop' as const }
  const { clock } = engine(on, world)
  await $.session.start({ cwd: '.', surface: 'desktop', isInteractive: true })
  await $.prompt.submit({ text: 'q', wait: false, origin: COMPOSER })
  await $.turn.start({ text: 'q', turnId: 't1' })
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'desktop', ...PANE })
  await ui.press({ key: 'open-1' })
  expect(await ui.find({ type: 'Markdown' })).toBeUndefined()
  // A refusal gets no summary, so nothing else redraws the open prompt.
  await $.turn.complete({ ...answer('t1', 'Arrived later.\nSecond line.'), reason: 'refusal', refusal: { category: null, explanation: null } })
  await clock.advance(1000)
  expect(await ui.find({ type: 'Markdown', text: /Arrived later\./ })).toBeDefined()
})

test('with a terminal attached too, a saved session\'s card still opens in the desktop pane', async ($, on) => {
  const files = new Map([
    [`${DIR}/s0.json`, savedFile('s0', [{ ...entry(1, 'old question', true), tldr: 'Old answer.', answerKey: 'k1' }])],
    [`${DIR}/s0.answers.json`, JSON.stringify([['k1', 'The old full answer.']])],
  ])
  engine(on, { files, id: { now: 's1' }, surface: 'desktop', surfaces: ['desktop', 'terminal'] })
  await $.session.start({ cwd: '.', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'desktop', ...PANE })
  expect(await ui.find({ type: 'Text', text: /go to it in the transcript/ })).toBeUndefined()
  await ui.press({ key: 'view' })
  await ui.press({ key: 'open-s0' })
  await ui.press({ key: 'open-1' })
  expect(await ui.find({ type: 'Markdown', text: /The old full answer\./ })).toBeDefined()
  // A new prompt 1 in this session must not close the saved session's prompt 1.
  await $.prompt.submit({ text: 'new question', wait: false, origin: COMPOSER })
  expect(await ui.find({ type: 'Markdown', text: /The old full answer\./ })).toBeDefined()
})

test('glob stars at a TL;DR\'s edges stay; leftover emphasis markers go', () => {
  expect(plainInline('*.json files are now ignored')).toBe('*.json files are now ignored')
  expect(plainInline('matched src/**')).toBe('matched src/**')
  expect(plainInline('It works.*')).toBe('It works.')
  expect(plainInline('Bold close**')).toBe('Bold close')
})

test('a pressed desktop card opens in the pane when no terminal shares the session, whatever else does', async ($, on) => {
  const world = { files: new Map<string, string>(), id: { now: 's1' }, surface: 'desktop' as const, surfaces: ['desktop', 'vscode'] as ('terminal' | 'desktop')[] }
  const { clock } = engine(on, world)
  await $.session.start({ cwd: '.', surface: 'desktop', isInteractive: true })
  await $.prompt.submit({ text: 'q', wait: false, origin: COMPOSER })
  await clock.advance(1000)
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'desktop', ...PANE })
  await ui.press({ key: 'open-1' })
  expect(await ui.find({ type: 'Text', text: /^Prompt 1$/ })).toBeDefined()
})

test('a copied cut answer drops only the fence conClaude added, never one Claude wrote', () => {
  const insideCode = clipAnswer(`\`\`\`ts\n${'b'.repeat(30_000)}`)
  expect(withoutCutNote(insideCode)).toBe(`\`\`\`ts\n${'b'.repeat(19_994)}`)
  // Claude's own closing fence ends exactly at the 20k cut: nothing is added, so nothing is taken.
  const closedByClaude = clipAnswer(`${'a'.repeat(19_990)}\n\`\`\`\nx\n\`\`\`${'\nmore'.repeat(5)}`)
  expect(withoutCutNote(closedByClaude)).toBe(`${'a'.repeat(19_990)}\n\`\`\`\nx\n\`\`\``)
})

test('a pre-0.2.0 "(none)" TL;DR reads as done; real end reasons still read as errors', () => {
  expect(tldrColor('(none)').glyph).toBe('success')
  expect(tldrColor('(max_tokens)').glyph).toBe('error')
  expect(tldrColor('(refusal)').glyph).toBe('error')
})

test('control characters in a hand-edited answers file never reach the pane', () => {
  expect(parseAnswers(JSON.stringify([['t1', 'a\u001b[31mb\u0000c']]))).toEqual([['t1', 'abc']])
})

test('a saved session reopened after another process saved to it shows the new answer', async ($, on) => {
  const files = new Map([
    [`${DIR}/s0.json`, savedFile('s0', [{ ...entry(1, 'old question', true), tldr: 'Old.', answerKey: 'k1' }])],
    [`${DIR}/s0.answers.json`, JSON.stringify([['k1', 'First answer.']])],
  ])
  engine(on, { files, id: { now: 's1' }, surface: 'desktop', surfaces: ['desktop'] })
  await $.session.start({ cwd: '.', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'desktop', ...PANE })
  await ui.press({ key: 'view' })
  await ui.press({ key: 'open-s0' })
  await ui.press({ key: 'open-1' })
  expect(await ui.find({ type: 'Markdown', text: /First answer\./ })).toBeDefined()
  files.set(`${DIR}/s0.json`, savedFile('s0', [{ ...entry(1, 'old question', true), tldr: 'Old.', answerKey: 'k1' }, { ...entry(2, 'next question', true), tldr: 'New.', answerKey: 'k2' }]))
  files.set(`${DIR}/s0.answers.json`, JSON.stringify([['k1', 'First answer.'], ['k2', 'Second answer.']]))
  await ui.press({ key: 'back' })
  await ui.press({ key: 'back' })
  await ui.press({ key: 'open-s0' })
  await ui.press({ key: 'open-2' })
  expect(await ui.find({ type: 'Markdown', text: /Second answer\./ })).toBeDefined()
})

test('TL;DR edge cases: parens in link URLs, a glob star at the end, bidi controls, escape-only replies', () => {
  expect(plainInline('see [docs](http://x.com/a_(b)) now')).toBe('see docs now')
  expect(plainInline('Use the glob foo*')).toBe('Use the glob foo*')
  expect(noControls('a\u202Eb\u2028c\u200Fd')).toBe('ab\ncd')
  expect(endNote('answer', '\x1b[0m\x07')).toBe('(no text reply)')
})

test('an italic TL;DR line loses its closing star; unbalanced link parens and escape-only replies stay sane', () => {
  expect(ownTldr('Body.\n*TL;DR: Fixed 3 bugs*')).toBe('Fixed 3 bugs')
  expect(ownTldr('Body.\n*TL;DR:* match foo*')).toBe('match foo*')
  expect(plainInline('see [a](http://x/(b) now')).toBe('see a now')
  expect(isShortReply('\x1b[0m\x07')).toBe(true)
})

test('italic TL;DR closers go wherever the line ends; a stray link opener never swallows prose', () => {
  expect(ownTldr('Body.\n*TL;DR: It works*  ')).toBe('It works')
  expect(ownTldr('Body.\n*TL;DR: It works*.')).toBe('It works.')
  expect(ownTldr('Body.\n*TL;DR: It **works***')).toBe('It works')
  expect(ownTldr('Body.\x85TL;DR: Fixed it')).toBe('Fixed it')
  expect(plainInline('see [a](http://x/(b now, then (c) later')).toBe('see [a](http://x/(b now, then (c) later')
})

test('TL;DR labels: the italic closer pairs with its opener, list markers count, colon stars stay out of the text', () => {
  expect(ownTldr('Body.\n*TL;DR: It works* and *fast*')).toBe('It works and fast')
  expect(ownTldr('Body.\n*TL;DR: It works*, mostly')).toBe('It works, mostly')
  expect(ownTldr('Body.\n*TL;DR: **Done** now*')).toBe('Done now')
  expect(ownTldr('Body.\n- **TL;DR:** Fixed it')).toBe('Fixed it')
  expect(ownTldr('Body.\n_TL;DR:_ Fixed it')).toBe('Fixed it')
  expect(ownTldr('Body.\nTL;DR:**Fixed** it')).toBe('Fixed it')
  expect(ownTldr('Body.\nTL;DR:* match foo*')).toBe('match foo*')
})

test('empty Enter: terminal Find still answers, desktop search stays quiet', async ($, on) => {
  const { toasts } = engine(on)
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  for (const text of ['one', 'two']) await $.prompt.submit({ text, wait: false, origin: COMPOSER })
  const term = await $.ui.mount({ plugin: 'conclaude', surface: 'terminal', ...PANE })
  await term.press({ key: 'find' })
  await term.input({ key: 'find-input', text: '', kind: 'submit' })
  expect(toasts).toContain('2 matches - Tab to pick one')
  const desk = await $.ui.mount({ plugin: 'conclaude', surface: 'desktop', ...PANE })
  const before = toasts.length
  await desk.input({ key: 'find-input', text: '', kind: 'submit' })
  expect(toasts.length).toBe(before)
})

test('a restored prompt whose answers file is damaged says so, without calling its note a TL;DR', async ($, on) => {
  const files = new Map([
    [`${DIR}/s0.json`, savedFile('s0', [{ ...entry(1, 'old question', true), tldr: '(no summary saved)', answerKey: 'k1' }])],
    [`${DIR}/s0.answers.json`, '{not json'],
  ])
  engine(on, { files, id: { now: 's1' }, surface: 'desktop', surfaces: ['desktop'] })
  await $.session.start({ cwd: '.', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'desktop', ...PANE })
  await ui.press({ key: 'view' })
  await ui.press({ key: 'open-s0' })
  await ui.press({ key: 'open-1' })
  expect(await ui.find({ type: 'Text', text: /^The saved answers couldn't be read\.$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /this is its TL;DR/ })).toBeUndefined()
})

test('TL;DR labels read as a Markdown renderer pairs them; quoted lines are not the reply\'s own', () => {
  expect(ownTldr('Body.\n*TL;DR: edit src/*.ts files*')).toBe('edit src/*.ts files')
  expect(ownTldr('Body.\n**TL;DR: update src/**/*.ts now**')).toBe('update src/**/*.ts now')
  expect(plainInline('*see /usr/* and src/*')).toBe('see /usr/ and src/*')
  expect(ownTldr('Body.\n*TL;DR: 2*3 = 6*')).toBe('2*3 = 6')
  expect(ownTldr('Body.\nTL;DR: edit src/*.ts files')).toBe('edit src/*.ts files')
  expect(ownTldr('Body.\n*TL;DR: use `a*` now*')).toBe('use a* now')
  expect(ownTldr('Body.\n**TL;DR:**Fixed it')).toBe('Fixed it')
  expect(ownTldr('Body.\n***TL;DR:*** Fixed it')).toBe('Fixed it')
  expect(ownTldr('Body.\n_TL;DR: Fixed it_')).toBe('Fixed it')
  expect(ownTldr('Body.\n__TL;DR: Fixed it__')).toBe('Fixed it')
  expect(ownTldr('Body.\nTL;DR: update src/**/*.ts now')).toBe('update src/**/*.ts now')
  expect(ownTldr('Body.\n> Doc says\n> TL;DR: quoted thing\nMy reply.')).toBeUndefined()
  expect(ownTldr('Body.\n- Item\n    - **TL;DR:** nested')).toBe('nested')
  expect(ownTldr('Body.\n*TL;DR: *really* works*')).toBe('really works')
  expect(ownTldr('Body.\n**TL;DR: it is **really** done**')).toBe('it is really done')
  expect(ownTldr('Body.\n**_TL;DR: Fixed it_**')).toBe('Fixed it')
  expect(ownTldr('Body.\n_TL;DR: Fixed it_.')).toBe('Fixed it.')
  expect(ownTldr('Body.\n*TL;DR:**Fixed** it')).toBe('Fixed it')
  expect(ownTldr('Body.\n*TL;DR: done')).toBe('done')
  expect(plainInline('see **docs/** folder and snake_case_name')).toBe('see docs/ folder and snake_case_name')
})

test('emphasis follows CommonMark per line: code keeps its backslashes, the rule of 3 holds, indented code is not a label', () => {
  expect(ownTldr('Body.\n**TL;DR:** fix `x\\_y` now')).toBe('fix x\\_y now')
  expect(ownTldr('Body.\n*TL;DR: use x**2 here*')).toBe('use x**2 here')
  expect(ownTldr('Body.\n**TL;DR: use x*y now**')).toBe('use x*y now')
  expect(ownTldr('Example:\n\n    TL;DR: example text')).toBeUndefined()
  expect(ownTldr('Body.\n\n\tTL;DR: tabbed')).toBeUndefined()
  expect(plainInline('Pass **kwargs to f.\n\nUse foo** bar')).toBe('Pass **kwargs to f.\n\nUse foo** bar')
  expect(ownTldr('Body.\nTL;DR: see **foo**/**bar**')).toBe('see foo/bar')
  expect(ownTldr('Body.\nTL;DR:*.ts files lint clean')).toBe('*.ts files lint clean')
  expect(ownTldr('Body.\nTL;DR: edit my_dir/_cache_ now')).toBe('edit my_dir/cache now')
  expect(ownTldr('Body.\nTL;DR: ship 𝐀_x_𝐀 now')).toBe('ship 𝐀_x_𝐀 now')
})

test('bold paths ending a sentence still unwrap; escaped backticks stay literal; indented lines under text are text', () => {
  expect(ownTldr('Body.\n**TL;DR:** Moved the helpers into **src/utils/**.')).toBe('Moved the helpers into src/utils/.')
  expect(ownTldr('Body.\nTL;DR: Edit **docs/**, then ship')).toBe('Edit docs/, then ship')
  expect(ownTldr('Body.\nTL;DR: Call the endpoint (**/health**) now')).toBe('Call the endpoint (/health) now')
  expect(ownTldr('Body.\nTL;DR: **50%**/**75%** done')).toBe('50%/75% done')
  expect(plainInline('the \\`raw\\` way')).toBe('the `raw` way')
  expect(ownTldr('Summary of changes\n    TL;DR: lazy')).toBe('lazy')
  expect(ownTldr('Example:\n\n    x = 1\n    TL;DR: still code')).toBeUndefined()
})

test('globs next to slashes keep their stars wherever they sit; code ending in a backslash stays whole', () => {
  expect(ownTldr('Body.\nTL;DR: Ignore node_modules/**, dist/** and coverage/**.')).toBe('Ignore node_modules/**, dist/** and coverage/**.')
  expect(ownTldr('Body.\nTL;DR: Removed dist/*, build/*, and out/*.')).toBe('Removed dist/*, build/*, and out/*.')
  expect(ownTldr('Body.\nTL;DR: Watches (src/*) and (lib/*) now')).toBe('Watches (src/*) and (lib/*) now')
  expect(ownTldr('Body.\nTL;DR: lint (**/*.ts) and (**/*.md) files')).toBe('lint (**/*.ts) and (**/*.md) files')
  expect(ownTldr('Body.\nTL;DR: Moved helpers (into **src/utils/**).')).toBe('Moved helpers (into src/utils/).')
  expect(ownTldr('Body.\nTL;DR: edit **config/**...')).toBe('edit config/...')
  expect(ownTldr('Body.\nTL;DR: Copy `C:\\tmp\\` to `D:\\out\\` now')).toBe('Copy C:\\tmp\\ to D:\\out\\ now')
  expect(ownTldr('## Example\n    TL;DR: sample')).toBeUndefined()
  expect(ownTldr('```\ncode\n```\n    TL;DR: example in code')).toBeUndefined()
})

test('a cut inside a code block in a list item closes at the block\'s indent; Copy drops that fence', () => {
  const fence = '`'.repeat(3)
  const clipped = clipAnswer(`1. Install:\n\n   ${fence}bash\n${'   echo line\n'.repeat(2000)}`)
  expect(clipped).toContain(`\n   ${fence}\n\n*(Cut here, inside a code block`)
  expect(withoutCutNote(clipped).trimEnd().endsWith(fence)).toBe(false)
})

test('a turn no prompt in the pane started gets no Haiku call', async ($, on) => {
  const { clock, summarized } = engine(on)
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  await $.turn.start({ text: 'task notification', turnId: 't9' })
  await $.turn.complete(answer('t9', 'x'.repeat(3000)))
  await clock.advance(1000)
  expect(summarized).toEqual([])
})

test('the main turn still fills its row when a subagent starts mid-turn', async ($, on) => {
  const { clock } = engine(on)
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'main ask', wait: false, origin: COMPOSER })
  await $.turn.start({ text: 'main ask', turnId: 't1' })
  await $.turn.start({ text: 'sub task', turnId: 'sub1', agentId: 'a1' })
  await $.prompt.submit({ text: 'queued while it ran', wait: false, origin: COMPOSER })
  await $.turn.complete(answer('t1', 'Done.'))
  await clock.advance(1000)
  const ui = await $.ui.mount({ plugin: 'conclaude', surface: 'terminal', ...PANE })
  expect(await ui.find({ type: 'Text', text: /Done\./ })).toBeDefined()
})

test('a fence opened on the line of a list item is seen, and its closer ends it', () => {
  const fence = '`'.repeat(3)
  expect(ownTldr(`- ${fence}bash\n  TL;DR: inside\n  ${fence}\nTL;DR: mine`)).toBe('mine')
  expect(clipAnswer(`- ${fence}bash\n  npm i\n  ${fence}\n${'x'.repeat(30_000)}`).includes('inside a code block')).toBe(false)
})

test('a fence opened on a deep list line closes at its column; Copy drops a deep closer conClaude added', () => {
  const fence = '`'.repeat(3)
  expect(ownTldr(`10. ${fence}bash\n    npm i\n    ${fence}\nTL;DR: mine`)).toBe('mine')
  const clipped = clipAnswer(`10. ${fence}bash\n${'    echo line\n'.repeat(2000)}`)
  expect(withoutCutNote(clipped).trimEnd().endsWith(fence)).toBe(false)
})

test('a summary whose session file is busy waits for the next tick instead of being dropped', async ($, on) => {
  const busy = new Set<string>()
  const { clock, files, id } = engine(on, { busy })
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'q', wait: false, origin: COMPOSER })
  await $.turn.start({ text: 'q', turnId: 't1' })
  id.now = 's2'
  await clock.advance(1000)
  busy.add(`${DIR}/s1.json`)
  await $.turn.complete(answer('t1', 'Reply text.\nWith a second line.'))
  for (let i = 0; i < 50; i++) await clock.advance(1000)
  busy.clear()
  await clock.advance(1000)
  await clock.advance(1000)
  expect(parseSaved(files.get(`${DIR}/s1.json`)!)?.asked[0]?.tldr).toBe('Haiku: Reply')
})

test('a fence opened on a nested list line is seen', () => {
  const fence = '`'.repeat(3)
  expect(ownTldr(`10. Setup\n    - ${fence}bash\n      TL;DR: inside\n      ${fence}\nTL;DR: mine`)).toBe('mine')
})

test('a summary whose session file stays busy gives up after a minute instead of retrying for good', async ($, on) => {
  const busy = new Set<string>()
  const { clock, id, summarized } = engine(on, { busy })
  await $.session.start({ cwd: '.', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'q', wait: false, origin: COMPOSER })
  await $.turn.start({ text: 'q', turnId: 't1' })
  id.now = 's2'
  await clock.advance(1000)
  busy.add(`${DIR}/s1.json`)
  await $.turn.complete(answer('t1', 'Reply text.\nWith a second line.'))
  for (let i = 0; i < 70; i++) await clock.advance(1000)
  busy.clear()
  await clock.advance(1000)
  await clock.advance(1000)
  expect(summarized).toEqual([])
})
