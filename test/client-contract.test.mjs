import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')

const React = {
  createElement: (...args) => ({ args }),
  useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
  useEffect: () => {},
  useRef: (initial) => ({ current: initial ?? null }),
  Fragment: Symbol('Fragment'),
}
const ReactDOM = { createPortal: (node) => node }

function loadClient() {
  let definition
  const window = { __ModuleLoader__: { load: (value) => { definition = value } } }
  vm.runInNewContext(source, {
    window,
    document: {},
    console,
    fetch: async () => ({ ok: true, json: async () => ({}) }),
    setTimeout,
    clearTimeout,
  }, { filename: 'client.js' })

  const requireFn = (name) => {
    if (name === 'react') return React
    if (name === 'react-dom') return ReactDOM
    throw new Error(`unexpected module ${name}`)
  }
  requireFn.async = async () => ({
    toggleUnit: () => new Set(),
    selectAll: () => new Set(),
    clearSelection: () => new Set(),
    summarizeSelection: () => ({ count: 0, tokens: 0 }),
    formatTokens: (value) => String(value),
    mergeSelection: () => new Set(),
    flattenUnits: () => [],
    hasManageableUnits: () => false,
    summarizeBranch: () => ({ cutTurn: 1, lastTurn: 1, keptMessages: 0, keptTokens: 0, leftTurns: 0, leftTokens: 0 }),
    branchErrorKey: () => 'branch.error.failed',
  })

  const module = definition.factory(requireFn)
  const captured = {}
  const ctx = {
    effect(callback) {
      return callback()
    },
    locale: {
      register(namespace, dictionaries) {
        captured.locale = { namespace, dictionaries }
      },
    },
    slots: {
      inject(name, callback) {
        return callback()
      },
      register(options, component) {
        captured.slot = { options, component }
        return () => {}
      },
    },
    sessions: { list: { getSnapshot: () => ({ byId: {} }) } },
    uiSession: {},
    uiWorkspace: {},
    remote: {},
  }
  return { module, ctx, captured }
}

test('client module declares the slot, locale dictionaries and fork wiring', async () => {
  const { module, ctx, captured } = loadClient()

  assert.deepEqual(Array.from(module.inject), ['slots', 'sessions', 'uiSession', 'uiWorkspace', 'remote', 'locale'])
  await module.apply(ctx)

  assert.equal(captured.locale.namespace, 'contextCleaner')
  const zhKeys = Object.keys(captured.locale.dictionaries.zh).sort()
  const enKeys = Object.keys(captured.locale.dictionaries.en).sort()
  assert.deepEqual(zhKeys, enKeys)
  for (const key of [
    'button.label',
    'modal.title',
    'modal.systemPrompt',
    'modal.remove',
    'modal.confirm',
    'branch.entry',
    'branch.create',
    'branch.error.failed',
    'mode.simple',
    'mode.full',
    'order.toDesc',
    'order.toAsc',
    'modal.kind.group',
    'modal.replyPrefix',
    'help.label',
    'help.title',
    'help.memory.risk',
    'help.context.risk',
    'modal.notDurable',
    'modal.steps',
    'modal.messages',
    'modal.memory',
    'modal.sourceFiles',
  ]) {
    assert.ok(zhKeys.includes(key), key)
  }

  assert.equal(captured.slot.options.name, 'conversation.composer.dock')
  assert.equal(captured.slot.options.id, 'context-cleaner')
  assert.equal(captured.slot.options.order, 30)
  assert.equal(typeof captured.slot.component, 'function')
})

test('client source keeps the documented loading and fork call shapes', () => {
  assert.match(source, /id: 'dsh-context-cleaner'/)
  assert.match(source, /require\.async\('\.\/client\.core\.js'\)/)
  assert.match(source, /api\/context-cleaner/)
  assert.match(source, /createPortal/)
  assert.doesNotMatch(source, /ctx\.remote\.session\.fork/)
  assert.match(source, /ctx\.sessions\.fork/)
  assert.match(source, /ctx\.uiWorkspace\.openSession/)
  assert.match(source, /--dsw-alias-label-primary/)
  assert.match(source, /--dsw-alias-label-secondary/)
  assert.match(source, /--dsw-alias-bg-layer-1/)
  assert.doesNotMatch(source, /--dsw-alias-text-primary/)
  assert.doesNotMatch(source, /--dsw-alias-text-secondary/)
  assert.doesNotMatch(source, /node:/)
  assert.doesNotMatch(source, /context-core\.js/)
})
