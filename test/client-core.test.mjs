import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const chunkSource = readFileSync(new URL('../client.core.js', import.meta.url), 'utf8')
let definition
const chunkWindow = { __ModuleLoader__: { load: (value) => { definition = value } } }
vm.runInNewContext(chunkSource, { window: chunkWindow, console }, { filename: 'client.core.js' })

assert.equal(definition?.id, 'dsh-context-cleaner')
assert.equal(definition?.chunk, 'client.core.js')
const {
  toggleUnit,
  selectAll,
  clearSelection,
  summarizeSelection,
  formatTokens,
  mergeSelection,
  flattenUnits,
  hasManageableUnits,
  summarizeBranch,
  branchErrorKey,
  DEFAULT_MODE,
  DEFAULT_ORDER,
  MODE_KEY,
  ORDER_KEY,
  readPreference,
  writePreference,
  sortTurns,
  cutIndex,
  groupTurnUnits,
  toggleGroup,
  helpEntriesFor,
} = definition.factory()

const units = [
  { id: 1, selectable: true, tokens: 10 },
  { id: 2, selectable: false, tokens: 5 },
  { id: 3, selectable: true, tokens: 1000 },
]

test('toggleUnit adds and removes without mutating the input', () => {
  const original = new Set([1])
  const added = toggleUnit(original, 3)
  assert.deepEqual([...added], [1, 3])
  assert.deepEqual([...original], [1])
  const removed = toggleUnit(added, 1)
  assert.deepEqual([...removed], [3])
})

test('selectAll picks only selectable units', () => {
  assert.deepEqual([...selectAll(units)], [1, 3])
})

test('clearSelection returns an empty set', () => {
  assert.deepEqual([...clearSelection()], [])
})

test('summarizeSelection counts selected units and their tokens', () => {
  assert.deepEqual({ ...summarizeSelection(units, new Set([1, 3])) }, { count: 2, tokens: 1010 })
  assert.deepEqual({ ...summarizeSelection(units, new Set()) }, { count: 0, tokens: 0 })
})

test('formatTokens uses a k suffix from one thousand', () => {
  assert.equal(formatTokens(0), '0')
  assert.equal(formatTokens(999), '999')
  assert.equal(formatTokens(1000), '1.0k')
  assert.equal(formatTokens(1234), '1.2k')
})

test('mergeSelection keeps only selectable units still present', () => {
  const merged = mergeSelection(new Set([1, 2, 99]), units)
  assert.deepEqual([...merged], [1])
})

test('flattenUnits merges the system prompt, session units and turn units', () => {
  const view = {
    systemPrompt: { id: 0, selectable: false },
    sessionUnits: [{ id: 1 }],
    turns: [{ units: [{ id: 2 }, { id: 3 }] }],
  }
  assert.deepEqual(Array.from(flattenUnits(view), unit => unit.id), [0, 1, 2, 3])
})

test('hasManageableUnits ignores a system-only view', () => {
  assert.equal(hasManageableUnits({ systemPrompt: { id: 0 }, sessionUnits: [], turns: [] }), false)
  assert.equal(hasManageableUnits({ systemPrompt: { id: 0 }, sessionUnits: [{ id: 1 }], turns: [] }), true)
  assert.equal(hasManageableUnits({ systemPrompt: null, sessionUnits: [], turns: [{ units: [{ id: 2 }] }] }), true)
})

const branchView = {
  turns: [
    { turn: 1, turnEndSeq: 11, units: [{ id: 101, tokens: 100, selectable: true }] },
    { turn: 2, turnEndSeq: 22, units: [{ id: 201, tokens: 200, selectable: true }, { id: 202, tokens: 20, selectable: true }] },
    { turn: 3, turnEndSeq: 33, units: [{ id: 301, tokens: 300, selectable: true }] },
  ],
}

test('summarizeBranch reports what each side keeps', () => {
  assert.deepEqual({ ...summarizeBranch(branchView, { turn: 2 }) }, {
    cutTurn: 2, lastTurn: 3, keptMessages: 3, keptTokens: 320, leftTurns: 1, leftTokens: 300,
  })
})

test('summarizeBranch handles the first and the last turn', () => {
  assert.deepEqual({ ...summarizeBranch(branchView, { turn: 1 }) },
    { cutTurn: 1, lastTurn: 3, keptMessages: 1, keptTokens: 100, leftTurns: 2, leftTokens: 520 })
  assert.deepEqual({ ...summarizeBranch(branchView, { turn: 3 }) },
    { cutTurn: 3, lastTurn: 3, keptMessages: 4, keptTokens: 620, leftTurns: 0, leftTokens: 0 })
})

test('branchErrorKey maps the fork failure codes', () => {
  assert.equal(branchErrorKey('session/fork-unavailable'), 'branch.error.unavailable')
  assert.equal(branchErrorKey('session/migration-required'), 'branch.error.migration')
  assert.equal(branchErrorKey('gateway/internal'), 'branch.error.failed')
  assert.equal(branchErrorKey(undefined), 'branch.error.failed')
})

test('preferences fall back when storage is missing, throws, or holds an unknown value', () => {
  const throwing = { getItem() { throw new Error('denied') }, setItem() { throw new Error('denied') } }
  assert.equal(DEFAULT_MODE, 'simple')
  assert.equal(DEFAULT_ORDER, 'asc')
  assert.equal(readPreference(undefined, MODE_KEY, ['simple', 'full'], DEFAULT_MODE), 'simple')
  assert.equal(readPreference(throwing, MODE_KEY, ['simple', 'full'], DEFAULT_MODE), 'simple')
  assert.equal(readPreference({ getItem: () => 'full' }, MODE_KEY, ['simple', 'full'], DEFAULT_MODE), 'full')
  assert.equal(readPreference({ getItem: () => 'turbo' }, MODE_KEY, ['simple', 'full'], DEFAULT_MODE), 'simple')
  assert.doesNotThrow(() => writePreference(throwing, ORDER_KEY, 'desc'))
  const written = []
  writePreference({ setItem: (key, value) => written.push([key, value]) }, ORDER_KEY, 'desc')
  assert.deepEqual(written, [['dsh-context-cleaner.order', 'desc']])
})

test('sortTurns reverses a copy in desc and keeps asc identical', () => {
  const turns = [{ turn: 1 }, { turn: 2 }, { turn: 3 }]
  assert.equal(sortTurns(turns, 'asc'), turns)
  assert.deepEqual(Array.from(sortTurns(turns, 'desc'), turn => turn.turn), [3, 2, 1])
  assert.deepEqual(Array.from(turns, turn => turn.turn), [1, 2, 3])
})

test('cutIndex lands after the last kept turn in display order', () => {
  const asc = [{ turn: 1 }, { turn: 2 }, { turn: 3 }]
  const desc = sortTurns(asc, 'desc')
  assert.equal(cutIndex(asc, 2), 1)
  assert.equal(cutIndex(desc, 2), 2)
  assert.equal(cutIndex(asc, 1), 0)
  assert.equal(cutIndex(desc, 1), 2)
  assert.equal(cutIndex([], 1), -1)
})

test('groupTurnUnits merges the question and the reply of one turn', () => {
  const turn = {
    turn: 4,
    units: [
      { id: 10, kind: 'user', text: 'do it', tokens: 2, selectable: true },
      { id: 11, kind: 'assistant', text: 'done', tokens: 30, stepCount: 2, toolCount: 1, toolTokens: 5, selectable: true },
    ],
  }
  assert.deepEqual({ ...groupTurnUnits(turn) }, {
    ids: [10, 11], tokens: 32, text: 'do it', replyText: 'done', stepCount: 2, toolCount: 1, toolTokens: 5, selectable: true,
  })
  assert.deepEqual(
    { ...groupTurnUnits({ turn: 5, units: [{ id: 12, kind: 'user', text: 'q', tokens: 1, selectable: true }] }) },
    { ids: [12], tokens: 1, text: 'q', replyText: '', stepCount: 0, toolCount: 0, toolTokens: 0, selectable: true },
  )
})

test('toggleGroup adds or removes the whole group', () => {
  const added = toggleGroup(new Set([99]), [10, 11])
  assert.deepEqual([...added].sort(), [10, 11, 99])
  assert.deepEqual([...toggleGroup(added, [10, 11])], [99])
  assert.deepEqual([...added].sort(), [10, 11, 99])
})

test('helpEntriesFor lists each present context kind once', () => {
  const units = [
    { kind: 'context', sourceKind: 'time-context' },
    { kind: 'compaction' },
    { kind: 'context', sourceKind: 'skill-catalog' },
    { kind: 'context', sourceKind: 'agent-instructions' },
    { kind: 'context', sourceKind: 'runtime-context' },
    { kind: 'context', sourceKind: 'time-context' },
    { kind: 'context', sourceKind: 'some-future-context' },
  ]
  assert.deepEqual(Array.from(helpEntriesFor(units)), ['time', 'compaction', 'skills', 'memory', 'runtime', 'context'])
  assert.deepEqual(Array.from(helpEntriesFor([])), [])
})
