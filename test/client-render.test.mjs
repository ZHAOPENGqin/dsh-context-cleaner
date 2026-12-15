import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
const coreSource = readFileSync(new URL('../client.core.js', import.meta.url), 'utf8')

let coreDefinition
vm.runInNewContext(coreSource, {
  window: { __ModuleLoader__: { load: (value) => { coreDefinition = value } } },
  console,
}, { filename: 'client.core.js' })
const realCore = coreDefinition.factory()

function makeView(overrides = {}) {
  return {
    asOfSeq: 42,
    systemPrompt: { id: 7, kind: 'system', text: 'You are an AI agent.', tokens: 1500, selectable: false },
    supersededSystemCount: 0,
    memory: { count: 1, files: ['~/.dsh/AGENTS.md', 'AGENTS.md'], tokens: 1200 },
    sessionUnits: [{
      id: 9,
      kind: 'context',
      sourceKind: 'agent-instructions',
      text: '<system-reminder> workspace instructions',
      tokens: 1200,
      selectable: true,
      sources: ['~/.dsh/AGENTS.md', 'AGENTS.md'],
      sourceCount: 2,
    }],
    turns: [],
    removedCount: 0,
    removedTokens: 0,
    ...overrides,
  }
}

function createReact(view, open, overrides = {}) {
  const primed = [
    open,
    view,
    false,
    null,
    null,
    new Set(),
    false,
    false,
    null,
    false,
    'simple',
    'asc',
    false,
  ]
  let index = 0
  const setters = {}
  const values = []
  return {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useState: () => {
      const position = index
      const value = position in overrides ? overrides[position] : primed[position] ?? null
      values[position] = value
      index += 1
      return [value, (next) => {
        values[position] = typeof next === 'function' ? next(values[position]) : next
        setters[position] = values[position]
      }]
    },
    useEffect: () => {},
    useRef: (initial) => ({ current: initial ?? { getBoundingClientRect: () => ({ ...fakeRect }) } }),
    Fragment: Symbol('Fragment'),
    setters,
    reset: () => { index = 0 },
  }
}

let fakeRect = { top: 200, bottom: 218, left: 600, right: 618 }

function loadComponent(view, open = true, overrides = {}, storage = undefined, fetchImpl = undefined) {
  const React = createReact(view, open, overrides)
  let definition
  const window = { __ModuleLoader__: { load: (value) => { definition = value } } }
  vm.runInNewContext(source, {
    window,
    document: {},
    console,
    fetch: fetchImpl ?? (async () => ({ ok: true, json: async () => ({}) })),
    setTimeout,
    clearTimeout,
    localStorage: storage,
    innerHeight: 900,
    innerWidth: 1200,
  }, { filename: 'client.js' })

  const core = {
    toggleUnit: (selected) => new Set(selected),
    selectAll: () => new Set(),
    clearSelection: () => new Set(),
    summarizeSelection: () => ({ count: 0, tokens: 0 }),
    formatTokens: (value) => `${value}`,
    mergeSelection: () => new Set(),
    flattenUnits: (value) => [
      ...(value.systemPrompt === null ? [] : [value.systemPrompt]),
      ...value.sessionUnits,
      ...value.turns.flatMap(turn => turn.units),
    ],
    hasManageableUnits: () => true,
    childIdOf: () => undefined,
    summarizeBranch: realCore.summarizeBranch,
    branchErrorKey: realCore.branchErrorKey,
    sortTurns: realCore.sortTurns,
    cutIndex: realCore.cutIndex,
    groupTurnUnits: realCore.groupTurnUnits,
    toggleGroup: realCore.toggleGroup,
    dropPartialGroups: realCore.dropPartialGroups,
    readPreference: realCore.readPreference,
    writePreference: realCore.writePreference,
    readMode: realCore.readMode,
    readOrder: realCore.readOrder,
    helpEntriesFor: realCore.helpEntriesFor,
    DEFAULT_MODE: realCore.DEFAULT_MODE,
    DEFAULT_ORDER: realCore.DEFAULT_ORDER,
    MODE_KEY: realCore.MODE_KEY,
    ORDER_KEY: realCore.ORDER_KEY,
  }

  const requireFn = (name) => {
    if (name === 'react') return React
    if (name === 'react-dom') return { createPortal: (node) => node }
    throw new Error(`unexpected module ${name}`)
  }
  requireFn.async = async () => core

  const module = definition.factory(requireFn)
  let component
  const ctx = {
    effect: (callback) => callback(),
    locale: { register: () => () => {}, bind: () => undefined },
    slots: {
      inject: (name, callback) => callback(),
      register: (options, value) => {
        component = (props) => {
          React.reset()
          return value(props)
        }
        return () => {}
      },
    },
    sessions: { list: { getSnapshot: () => ({ byId: { s1: { origin: 'main' } } }) }, fork: async () => 'child-1' },
    uiSession: {},
    uiWorkspace: { openSession: () => {} },
    remote: { session: { fork: async () => ({}) } },
  }
  return { module, ctx, component: () => component, setters: React.setters }
}

function collectStrings(node, out = []) {
  if (typeof node === 'string') {
    out.push(node)
    return out
  }
  if (Array.isArray(node)) {
    for (const item of node) collectStrings(item, out)
    return out
  }
  if (node && typeof node === 'object' && node.children !== undefined) {
    collectStrings(node.children, out)
  }
  return out
}

function findNode(node, predicate) {
  if (node === null || node === undefined || typeof node !== 'object') return undefined
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findNode(item, predicate)
      if (found !== undefined) return found
    }
    return undefined
  }
  if (predicate(node)) return node
  return findNode(node.children, predicate)
}

test('panel renders the compact header, memory summary and source row', async () => {
  const { module, ctx, component } = loadComponent(makeView())
  await module.apply(ctx)

  const tree = component()({ sessionId: 's1', t: (key) => key })
  const joined = collectStrings(tree).join('\n')

  assert.ok(joined.includes('modal.memory'), 'memory summary label')
  assert.ok(joined.includes('~/.dsh/AGENTS.md, AGENTS.md'), 'memory file list')
  assert.ok(joined.includes('modal.sourceFiles'), 'per-row source label')
  assert.ok(joined.includes('modal.kind.memory'), 'memory badge')
  assert.equal(joined.includes('modal.timeGroup'), false, 'no time group without time units')
  assert.equal(joined.includes('You are an AI agent.'), false, 'system text is not rendered')
})

test('time snapshots collapse into one group row', async () => {
  const times = [1, 3, 5].map((turn, index) => ({
    id: 300 + index,
    kind: 'context',
    sourceKind: 'time-context',
    text: `Time sampled while preparing turn ${turn}`,
    tokens: 65,
    selectable: true,
    sourceCount: 1,
  }))
  const view = makeView({ sessionUnits: [makeView().sessionUnits[0], ...times] })
  const { module, ctx, component } = loadComponent(view)
  await module.apply(ctx)

  const tree = component()({ sessionId: 's1', t: (key) => key })
  const joined = collectStrings(tree).join('\n')

  assert.ok(joined.includes('modal.timeGroup'), 'group summary label')
  assert.ok(joined.includes('modal.expand'), 'group expand toggle')
  assert.equal(joined.includes('Time sampled while preparing turn 1'), false, 'rows hidden while collapsed')
})

test('expanding the time group reveals its rows', async () => {
  const times = [1, 3].map((turn, index) => ({
    id: 400 + index,
    kind: 'context',
    sourceKind: 'time-context',
    text: `Time sampled while preparing turn ${turn}`,
    tokens: 65,
    selectable: true,
    sourceCount: 1,
  }))
  const view = makeView({ sessionUnits: [makeView().sessionUnits[0], ...times] })
  const { module, ctx, component } = loadComponent(view, true, { 9: true })
  await module.apply(ctx)

  const joined = collectStrings(component()({ sessionId: 's1', t: (key) => key })).join('\n')
  assert.ok(joined.includes('Time sampled while preparing turn 1'), 'first row visible')
  assert.ok(joined.includes('Time sampled while preparing turn 3'), 'second row visible')
  assert.ok(joined.includes('modal.collapse'), 'collapse toggle')
})

test('the group still renders when time snapshots are the only units', async () => {
  const view = makeView({
    memory: null,
    sessionUnits: [1, 2].map((turn, index) => ({
      id: 500 + index,
      kind: 'context',
      sourceKind: 'time-context',
      text: `Time sampled while preparing turn ${turn}`,
      tokens: 60,
      selectable: true,
      sourceCount: 1,
    })),
  })
  const { module, ctx, component } = loadComponent(view)
  await module.apply(ctx)

  const joined = collectStrings(component()({ sessionId: 's1', t: (key) => key })).join('\n')
  assert.ok(joined.includes('modal.timeGroup'), 'group header present')
})

test('an unknown injected source keeps the generic context badge', async () => {
  const view = makeView({
    memory: null,
    sessionUnits: [{
      id: 11,
      kind: 'context',
      sourceKind: 'some-future-context',
      text: 'injected by another plugin',
      tokens: 30,
      selectable: true,
    }],
  })
  const { module, ctx, component } = loadComponent(view)
  await module.apply(ctx)

  const joined = collectStrings(component()({ sessionId: 's1', t: (key) => key })).join('\n')
  assert.ok(joined.includes('modal.kind.context'), 'context badge fallback')
  assert.equal(joined.includes('modal.memory'), false, 'no memory row without instructions')
})

const turn = (n, tokens = 100) => ({
  turn: n,
  turnEndSeq: 100 + n,
  units: [{ id: 600 + n, kind: 'user', text: `turn ${n}`, tokens, selectable: true }],
})

test('a completed turn offers a branch entry instead of the old fork button', async () => {
  const view = makeView({ turns: [turn(1), turn(2)] })
  const { module, ctx, component } = loadComponent(view)
  await module.apply(ctx)

  const tree = component()({ sessionId: 's1', t: (key) => key })
  const entry = findNode(tree, node => node.props?.className === 'dsh-context-cleaner-branch')

  assert.ok(entry, 'branch entry rendered')
  assert.equal(entry.props['aria-label'], 'branch.entry')
  assert.equal(collectStrings(tree).join('\n').includes('modal.fork'), false, 'old fork label is gone')
})

test('an unfinished turn offers no branch entry', async () => {
  const view = makeView({ turns: [{ ...turn(1), turnEndSeq: null }] })
  const { module, ctx, component } = loadComponent(view)
  await module.apply(ctx)

  const tree = component()({ sessionId: 's1', t: (key) => key })
  assert.equal(findNode(tree, node => node.props?.className === 'dsh-context-cleaner-branch'), undefined)
})

test('the preview splits the list and summarizes both sides', async () => {
  const view = makeView({ turns: [turn(1, 100), turn(2, 200), turn(3, 300)] })
  const { module, ctx, component } = loadComponent(view, true, { 8: view.turns[1] })
  await module.apply(ctx)

  const joined = collectStrings(component()({ sessionId: 's1', t: (key) => key })).join('\n')

  assert.ok(joined.includes('branch.previewTitle'), 'preview header')
  assert.ok(joined.includes('branch.into'), 'kept turns are labelled')
  assert.ok(joined.includes('branch.cutHere'), 'cut line is labelled')
  assert.ok(joined.includes('branch.stays'), 'left-behind turns are labelled')
  assert.ok(joined.includes('branch.summaryNew'), 'new-session summary')
  assert.ok(joined.includes('branch.summaryOld'), 'original-session summary')
  assert.ok(joined.includes('branch.removedNote'), 'removal note')
  assert.ok(joined.includes('branch.create'), 'create action')
  assert.equal(joined.includes('modal.remove'), false, 'removal action is hidden while previewing')
})

test('the last-turn cut says the new session keeps everything', async () => {
  const view = makeView({ turns: [turn(1), turn(2)] })
  const { module, ctx, component } = loadComponent(view, true, { 8: view.turns[1] })
  await module.apply(ctx)

  const joined = collectStrings(component()({ sessionId: 's1', t: (key) => key })).join('\n')
  assert.ok(joined.includes('branch.lastTurn'))
})

test('the first-turn cut says the new session keeps only turn 1', async () => {
  const view = makeView({ turns: [turn(1), turn(2)] })
  const { module, ctx, component } = loadComponent(view, true, { 8: view.turns[0] })
  await module.apply(ctx)

  const joined = collectStrings(component()({ sessionId: 's1', t: (key) => key })).join('\n')
  assert.ok(joined.includes('branch.onlyFirst'))
})

test('creating a branch forks at the cut and opens the child', async () => {
  const view = makeView({ turns: [turn(1), turn(2)] })
  const { module, ctx, component } = loadComponent(view, true, { 8: view.turns[1] })
  const forks = []
  ctx.sessions.fork = async (options) => { forks.push(options); return 'child-1' }
  const opened = []
  ctx.uiWorkspace.openSession = (id) => opened.push(id)
  await module.apply(ctx)

  const tree = component()({ sessionId: 's1', t: (key) => key })
  const primary = findNode(tree, node => node.props?.className === 'dsh-context-cleaner-primary')
  await primary.props.onClick()

  assert.equal(forks.length, 1)
  assert.equal(forks[0].sessionId, 's1')
  assert.equal(forks[0].atSeq, 102)
  assert.equal(forks[0].increaseTitle, true)
  assert.deepEqual(opened, ['child-1'])
})

test('a rejected fork reports a localized error and opens nothing', async () => {
  const view = makeView({ turns: [turn(1), turn(2)] })
  const { module, ctx, component, setters } = loadComponent(view, true, { 8: view.turns[1] })
  ctx.sessions.fork = async () => {
    const error = new Error('gone')
    error.rpcError = { code: 'session/fork-unavailable' }
    throw error
  }
  const opened = []
  ctx.uiWorkspace.openSession = (id) => opened.push(id)
  await module.apply(ctx)

  const tree = component()({ sessionId: 's1', t: (key) => key })
  const primary = findNode(tree, node => node.props?.className === 'dsh-context-cleaner-primary')
  await primary.props.onClick()

  assert.deepEqual(opened, [])
  assert.equal(setters[3], 'branch.error.unavailable')
})

function collectNodes(node, predicate, out = []) {
  if (node === null || node === undefined || typeof node !== 'object') return out
  if (Array.isArray(node)) {
    for (const item of node) collectNodes(item, predicate, out)
    return out
  }
  if (predicate(node)) out.push(node)
  collectNodes(node.children, predicate, out)
  return out
}

test('the removal confirm strip never coexists with the preview', async () => {
  const view = makeView({ turns: [turn(1), turn(2)] })
  const { module, ctx, component } = loadComponent(view, true, { 6: true, 8: view.turns[0] })
  await module.apply(ctx)

  const tree = component()({ sessionId: 's1', t: (key) => key })
  const joined = collectStrings(tree).join('\n')

  assert.ok(joined.includes('branch.previewTitle'), 'preview is open')
  assert.equal(collectNodes(tree, node => node.props?.className === 'dsh-context-cleaner-danger').length, 0)
})

test('preview rows are read-only', async () => {
  const view = makeView({ turns: [turn(1), turn(2)] })
  const { module, ctx, component } = loadComponent(view, true, { 8: view.turns[0] })
  await module.apply(ctx)

  const tree = component()({ sessionId: 's1', t: (key) => key })
  const boxes = collectNodes(tree, node => node.props?.type === 'checkbox')

  assert.ok(boxes.length > 0, 'there are rows')
  assert.equal(boxes.every(box => box.props.disabled === true), true)
})

test('a branch never fires twice from one click burst', async () => {
  const view = makeView({ turns: [turn(1), turn(2)] })
  const { module, ctx, component } = loadComponent(view, true, { 8: view.turns[1] })
  const forks = []
  ctx.sessions.fork = async (options) => { forks.push(options); return 'child-1' }
  await module.apply(ctx)

  const tree = component()({ sessionId: 's1', t: (key) => key })
  const primary = findNode(tree, node => node.props?.className === 'dsh-context-cleaner-primary')
  void primary.props.onClick()
  void primary.props.onClick()
  await Promise.resolve()

  assert.equal(forks.length, 1)
})

test('an unavailable cut leaves the preview and asks for a refresh', async () => {
  const view = makeView({ turns: [turn(1), turn(2)] })
  const { module, ctx, component, setters } = loadComponent(view, true, { 8: view.turns[1] })
  ctx.sessions.fork = async () => {
    const error = new Error('gone')
    error.rpcError = { code: 'session/fork-unavailable' }
    throw error
  }
  await module.apply(ctx)

  const tree = component()({ sessionId: 's1', t: (key) => key })
  const primary = findNode(tree, node => node.props?.className === 'dsh-context-cleaner-primary')
  await primary.props.onClick()

  assert.equal(setters[8], null, 'preview closed')
  assert.equal(setters[3], 'branch.error.unavailable')
})

test('the branch action is disabled while the session is busy', async () => {
  const view = makeView({ turns: [turn(1), turn(2)], busy: true, busyReason: 'running' })
  const { module, ctx, component } = loadComponent(view, true, { 8: view.turns[1] })
  await module.apply(ctx)

  const tree = component()({ sessionId: 's1', t: (key) => key })
  const primary = findNode(tree, node => node.props?.className === 'dsh-context-cleaner-primary')
  const joined = collectStrings(tree).join('\n')

  assert.equal(primary.props.disabled, true)
  assert.ok(joined.includes('modal.busy.running'))
})

test('a client without the fork service says so instead of failing silently', async () => {
  const view = makeView({ turns: [turn(1), turn(2)] })
  const { module, ctx, component, setters } = loadComponent(view, true, { 8: view.turns[1] })
  ctx.sessions.fork = undefined
  const opened = []
  ctx.uiWorkspace.openSession = (id) => opened.push(id)
  await module.apply(ctx)

  const tree = component()({ sessionId: 's1', t: (key) => key })
  const primary = findNode(tree, node => node.props?.className === 'dsh-context-cleaner-primary')
  await primary.props.onClick()

  assert.deepEqual(opened, [])
  assert.equal(setters[3], 'branch.error.unsupported')
})

test('prefix rows that enter the new session are labelled too', async () => {
  const view = makeView({ turns: [turn(1), turn(2), turn(3)] })
  const { module, ctx, component } = loadComponent(view, true, { 8: view.turns[1] })
  await module.apply(ctx)

  const tree = component()({ sessionId: 's1', t: (key) => key })
  const into = collectStrings(tree).filter(text => text === 'branch.into')

  assert.ok(into.length >= 4, `expected kept turns + system + other context, got ${into.length}`)
})

const twoTurns = () => [
  {
    turn: 1,
    turnEndSeq: 101,
    units: [
      { id: 11, kind: 'user', text: 'first question', tokens: 10, selectable: true },
      { id: 12, kind: 'assistant', text: 'first reply', tokens: 100, stepCount: 2, toolCount: 1, toolTokens: 5, selectable: true },
    ],
  },
  {
    turn: 2,
    turnEndSeq: 102,
    units: [
      { id: 21, kind: 'user', text: 'second question', tokens: 10, selectable: true },
      { id: 22, kind: 'assistant', text: 'second reply', tokens: 100, selectable: true },
    ],
  },
]

const isTurnSection = (className) =>
  className === 'dsh-context-cleaner-turn' || className?.startsWith('dsh-context-cleaner-turn ')
const turnSections = (tree) => collectNodes(tree, node =>
  isTurnSection(node.props?.className) || node.props?.className === 'dsh-context-cleaner-cut')

const sectionKey = (node) => (node.props.className === 'dsh-context-cleaner-cut' ? 'cut' : node.props.key ?? 'session')

test('simple mode renders one checkbox per turn with the question and the reply', async () => {
  const view = makeView({ turns: twoTurns() })
  const { module, ctx, component } = loadComponent(view)
  await module.apply(ctx)

  const tree = component()({ sessionId: 's1', t: (key) => key })
  const boxes = collectNodes(tree, node => node.props?.type === 'checkbox')
  const joined = collectStrings(tree).join('\n')

  assert.equal(boxes.length, 3, 'two turns plus the other-context row')
  assert.ok(joined.includes('modal.kind.group'), 'group badge')
  assert.ok(joined.includes('modal.replyPrefix'), 'reply preview')
  assert.ok(joined.includes('modal.steps'), 'step count of the merged reply')
})

test('checking a simple-mode row selects every unit of the turn', async () => {
  const view = makeView({ turns: twoTurns() })
  const { module, ctx, component, setters } = loadComponent(view)
  await module.apply(ctx)

  const tree = component()({ sessionId: 's1', t: (key) => key })
  const box = collectNodes(tree, node => node.props?.type === 'checkbox')[0]
  box.props.onChange()

  assert.deepEqual([...setters[5]].sort(), [11, 12])
})

test('full mode keeps two checkboxes per turn', async () => {
  const view = makeView({ turns: twoTurns() })
  const { module, ctx, component } = loadComponent(view, true, { 10: 'full' })
  await module.apply(ctx)

  const boxes = collectNodes(component()({ sessionId: 's1', t: (key) => key }), node => node.props?.type === 'checkbox')
  assert.equal(boxes.length, 5)
})

test('descending order lists the newest turn first and keeps other context last', async () => {
  const view = makeView({ turns: twoTurns() })
  const { module, ctx, component } = loadComponent(view, true, { 11: 'desc' })
  await module.apply(ctx)

  const tree = component()({ sessionId: 's1', t: (key) => key })
  const sections = collectNodes(tree, node => isTurnSection(node.props?.className))
  assert.deepEqual(sections.map(sectionKey), ['turn-2', 'turn-1', 'session'])
  assert.ok(collectStrings(sections[2]).join('\n').includes('modal.sessionContext'), 'other context is the last section')
})

test('the cut line follows the last kept turn in either order', async () => {
  for (const [order, expected] of [['asc', 1], ['desc', 2]]) {
    const view = makeView({ turns: twoTurns() })
    const { module, ctx, component } = loadComponent(view, true, { 8: view.turns[0], 11: order })
    await module.apply(ctx)

    const sections = turnSections(component()({ sessionId: 's1', t: (key) => key }))
    assert.equal(sections[expected].props.className, 'dsh-context-cleaner-cut', order)
  }
})

test('switching the mode clears the selection and persists the choice', async () => {
  const stored = []
  const storage = { getItem: () => null, setItem: (key, value) => stored.push([key, value]) }
  const view = makeView({ turns: twoTurns() })
  const { module, ctx, component, setters } = loadComponent(view, true, { 5: new Set([11]) }, storage)
  await module.apply(ctx)

  const tree = component()({ sessionId: 's1', t: (key) => key })
  findNode(tree, node => node.props?.['data-mode'] === 'full').props.onClick()

  assert.deepEqual([...setters[5]], [])
  assert.deepEqual(stored, [['dsh-context-cleaner.mode', 'full']])
})

const helpTree = (view, open) => loadComponent(view, true, { 12: open })

test('the other-context header shows a help icon that opens the list of kinds', async () => {
  const view = makeView({ sessionUnits: [
    makeView().sessionUnits[0],
    { id: 21, kind: 'context', sourceKind: 'skill-catalog', text: 'skills', tokens: 50, selectable: true, sourceCount: 45 },
  ] })
  const closed = helpTree(view, false)
  await closed.module.apply(closed.ctx)
  const closedTree = closed.component()({ sessionId: 's1', t: (key) => key })
  const icon = findNode(closedTree, node => node.props?.className === 'dsh-context-cleaner-help')

  assert.ok(icon, 'help icon rendered')
  assert.equal(icon.props['aria-describedby'], undefined)
  assert.equal(icon.props['aria-expanded'], false)
  assert.equal(findNode(closedTree, node => node.props?.role === 'tooltip'), undefined)
  findNode(closedTree, node => node.props?.className === 'dsh-context-cleaner-help-zone').props.onMouseEnter()
  assert.equal(closed.setters[12], true)
  findNode(closedTree, node => node.props?.className === 'dsh-context-cleaner-help-zone').props.onMouseLeave()
  assert.equal(closed.setters[12], false)
  icon.props.onBlur()
  assert.equal(closed.setters[12], false)

  const open = helpTree(view, true)
  await open.module.apply(open.ctx)
  const popover = findNode(open.component()({ sessionId: 's1', t: (key) => key }), node => node.props?.role === 'tooltip')
  const joined = collectStrings(popover).join('\n')
  for (const key of ['help.title', 'help.memory.meaning', 'help.memory.risk', 'help.skills.meaning', 'help.skills.risk']) {
    assert.ok(joined.includes(key), key)
  }
  assert.equal(joined.includes('help.time.meaning'), false, 'absent kinds are not listed')
})

test('an unknown context kind gets the generic help entry', async () => {
  const view = makeView({
    memory: null,
    sessionUnits: [{ id: 31, kind: 'context', sourceKind: 'some-future-context', text: 'x', tokens: 1, selectable: true }],
  })
  const open = helpTree(view, true)
  await open.module.apply(open.ctx)
  const joined = collectStrings(open.component()({ sessionId: 's1', t: (key) => key })).join('\n')
  assert.ok(joined.includes('help.context.meaning'))
  assert.equal(joined.includes('help.memory.meaning'), false)
})

test('no help icon without other-context rows', async () => {
  const view = makeView({ memory: null, sessionUnits: [] })
  const { module, ctx, component } = loadComponent(view)
  await module.apply(ctx)
  const tree = component()({ sessionId: 's1', t: (key) => key })
  assert.equal(findNode(tree, node => node.props?.className === 'dsh-context-cleaner-help'), undefined)
})

test('a selectable simple-mode row is not styled as read-only', async () => {
  const view = makeView({ turns: [twoTurns()[0]] })
  const { module, ctx, component } = loadComponent(view)
  await module.apply(ctx)
  const tree = component()({ sessionId: 's1', t: (key) => key })
  const rows = collectNodes(tree, node => node.props?.className?.startsWith('dsh-context-cleaner-row'))
    .filter(node => collectStrings(node).join('|').includes('modal.kind.group'))
  assert.equal(rows.length, 1)
  assert.equal(rows[0].props.className, 'dsh-context-cleaner-row')
})

test('a simple-mode row clamps the reply to one line and reveals everything on hover', async () => {
  const view = makeView({ turns: twoTurns() })
  const { module, ctx, component } = loadComponent(view)
  await module.apply(ctx)
  const tree = component()({ sessionId: 's1', t: (key) => key })
  const row = collectNodes(tree, node => node.props?.className === 'dsh-context-cleaner-row')
    .find(node => collectStrings(node).join('|').includes('modal.kind.group'))
  assert.equal(row.props.title, 'first question\n\nfirst reply')
  const reply = findNode(row, node => node.props?.className === 'dsh-context-cleaner-reply')
  assert.ok(reply, 'reply preview is a clamped element')
  assert.ok(collectStrings(reply).join('').includes('modal.replyPrefix'))
  assert.match(source, /\.dsh-context-cleaner-reply\s*\{[^}]*-webkit-line-clamp:\s*1/)
})

test('the apply request carries the display mode', async () => {
  const bodies = []
  const fetchImpl = async (_url, init) => {
    bodies.push(JSON.parse(init.body))
    return { ok: false, json: async () => ({ ok: false, code: 'internal' }) }
  }
  const view = makeView({ turns: twoTurns() })
  const { module, ctx, component } = loadComponent(view, true, { 5: new Set([11, 12]), 6: true }, undefined, fetchImpl)
  await module.apply(ctx)
  findNode(component()({ sessionId: 's1', t: (key) => key }), node => node.props?.className === 'dsh-context-cleaner-danger').props.onClick()
  await settle()
  assert.deepEqual(bodies[0], { action: 'apply', sessionId: 's1', asOfSeq: 42, unitIds: [11, 12], mode: 'simple' })
})

test('a refresh that breaks a selected group drops the remaining half in simple mode', async () => {
  const [question, reply] = twoTurns()[0].units
  const refreshed = makeView({ turns: [{ ...twoTurns()[0], units: [question, { ...reply, selectable: false }] }] })
  const fetchImpl = async () => ({ ok: true, json: async () => ({ ok: true, view: refreshed }) })
  const view = makeView({ turns: twoTurns() })
  const { module, ctx, component, setters } = loadComponent(view, true, { 5: new Set([11, 12]) }, undefined, fetchImpl)
  await module.apply(ctx)
  const tree = component()({ sessionId: 's1', t: (key) => key })
  collectNodes(tree, node => node.props?.className === 'dsh-context-cleaner-link')
    .find(node => collectStrings(node).join('') === 'modal.refresh').props.onClick()
  await settle()
  assert.deepEqual([...setters[5]], [])
})

const settle = () => new Promise(resolve => setTimeout(resolve, 0))

test('the generic help entry uses the generic context badge', async () => {
  const view = makeView({
    memory: null,
    sessionUnits: [{ id: 31, kind: 'context', sourceKind: 'some-future-context', text: 'x', tokens: 1, selectable: true }],
  })
  const open = helpTree(view, true)
  await open.module.apply(open.ctx)
  const popover = findNode(open.component()({ sessionId: 's1', t: (key) => key }), node => node.props?.role === 'tooltip')
  const badges = collectNodes(popover, node => node.props?.className === 'dsh-context-cleaner-badge')
  assert.deepEqual(collectStrings(badges[0]), ['modal.kind.context'])
})

test('the help opens inline under the header instead of floating over the rows', async () => {
  const view = makeView({ sessionUnits: [
    makeView().sessionUnits[0],
    { id: 21, kind: 'context', sourceKind: 'skill-catalog', text: 'skills', tokens: 50, selectable: true },
  ] })
  const open = helpTree(view, true)
  await open.module.apply(open.ctx)
  const tree = open.component()({ sessionId: 's1', t: (key) => key })
  const section = collectNodes(tree, node => isTurnSection(node.props?.className))
    .find(node => collectStrings(node).join('|').includes('modal.sessionContext'))
  const [zone] = section.children
  const firstRow = section.children.find(child => child !== null && child !== zone)
  assert.equal(zone.props.className, 'dsh-context-cleaner-help-zone')
  const help = findNode(zone, node => node.props?.role === 'tooltip')
  assert.ok(help, 'help block sits inside the zone above the rows')
  assert.notEqual(help.props.style?.position, 'fixed')
  assert.ok(collectNodes(firstRow, node => node.props?.type === 'checkbox').length > 0, 'rows follow the zone')
  assert.doesNotMatch(source, /\.dsh-context-cleaner-help-panel\s*\{[^}]*position:\s*(fixed|absolute)/)
})

test('the help icon uses the strong text colour', async () => {
  assert.match(source, /\.dsh-context-cleaner-help\s*\{[^}]*color:\s*var\(--dsw-alias-label-primary/)
})
