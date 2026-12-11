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