import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createInitialState,
  applyEvent,
  buildView,
  estimateTokens,
  preview,
  planRemovals,
  planSeqs,
  buildReplacementInputs,
  findPartialTurns,
} from '../context-core.js'

function ev(seq, type, data, extra = {}) {
  return { seq, type, time: 1000 + seq, data, ...extra }
}

function surface(seq, type, data) {
  return ev(seq, type, data, { surfaceOp: 'append' })
}

function replaceEvent(seq, type, data, shadowed) {
  return ev(seq, type, data, {
    surfaceOp: { op: 'replace', startSeq: shadowed[0], endSeq: shadowed[shadowed.length - 1] },
    sourceEventSeqs: shadowed,
  })
}

function userMessage(id, text, kind = 'user') {
  return { id, role: 'user', source: { kind }, content: [{ type: 'text', text }] }
}

function assistantEvent(seq, turn, step, id, content, extra = {}) {
  return surface(seq, 'assistant/message', {
    turn,
    step,
    message: {
      id,
      role: 'assistant',
      source: { kind: 'model', provider: 'p', model: 'm' },
      content,
    },
    stream: [],
    ...extra,
  })
}

function toolEvent(seq, turn, step, id, callId, text) {
  return surface(seq, 'tool/result', {
    turn,
    step,
    message: {
      id,
      role: 'tool',
      source: { kind: 'tool', callId },
      toolCallId: callId,
      content: [{ type: 'text', text }],
    },
  })
}

function systemEvent(seq, id, text) {
  return surface(seq, 'system/message', {
    turn: 0,
    step: 0,
    message: {
      id,
      role: 'system',
      source: { kind: 'system-prompt' },
      content: [{ type: 'text', text }],
    },
  })
}

test('initial state is empty and has no cursor', () => {
  const state = createInitialState()
  assert.equal(state.asOfSeq, -1)
  assert.deepEqual(state.nodes, [])
  assert.deepEqual(state.turns, [])
  assert.deepEqual(state.removals, [])
  assert.equal(state.effectiveSystemSeq, null)
  assert.equal(state.compactionOpen, false)
  assert.equal(state.removedCount, 0)
  assert.equal(state.removedTokens, 0)
})

test('user message creates a selectable turn unit', () => {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  state = applyEvent(state, surface(1, 'user/message', userMessage('u1', 'hello')))

  const view = buildView(state)
  assert.equal(view.asOfSeq, 1)
  assert.equal(view.turns.length, 1)
  assert.equal(view.turns[0].turn, 1)
  const unit = view.turns[0].units[0]
  assert.equal(unit.id, 1)
  assert.equal(unit.kind, 'user')
  assert.deepEqual(unit.seqs, [1])
  assert.equal(unit.text, 'hello')
  assert.equal(unit.selectable, true)
  assert.equal(unit.tokens, 2)
})

test('injected context outside a turn lands in session units', () => {
  let state = createInitialState()
  state = applyEvent(state, surface(0, 'user/message', userMessage('c1', 'skill text', 'skill')))

  const view = buildView(state)
  assert.equal(view.sessionUnits.length, 1)
  assert.equal(view.sessionUnits[0].kind, 'context')
  assert.equal(view.sessionUnits[0].sourceKind, 'skill')
  assert.equal(view.turns.length, 0)
})

test('compact-checkpoint source marks a summary without the text marker', () => {
  let state = createInitialState()
  state = applyEvent(state, surface(0, 'user/message', {
    id: 'c1',
    role: 'user',
    source: { kind: 'compact-checkpoint', compactionId: 'cmp-1' },
    content: [{ type: 'text', text: 'condensed earlier work' }],
  }))

  const unit = buildView(state).sessionUnits[0]
  assert.equal(unit.kind, 'compaction')
  assert.equal(unit.warning, 'compaction')
  assert.equal(unit.selectable, true)
})

test('agent instructions expose their file paths and aggregate into memory', () => {
  let state = createInitialState()
  state = applyEvent(state, surface(0, 'user/message', {
    id: 'm1',
    role: 'user',
    source: {
      kind: 'agent-instructions',
      form: 'instructions',
      baseline: true,
      changes: [
        { action: 'set', path: '~/.dsh/AGENTS.md' },
        { action: 'set', path: 'AGENTS.md' },
      ],
    },
    content: [{ type: 'text', text: '<system-reminder>workspace instructions</system-reminder>' }],
  }))

  const view = buildView(state)
  const unit = view.sessionUnits[0]
  assert.equal(unit.kind, 'context')
  assert.equal(unit.sourceKind, 'agent-instructions')
  assert.deepEqual(unit.sources, ['~/.dsh/AGENTS.md', 'AGENTS.md'])
  assert.equal(unit.sourceCount, 2)
  assert.deepEqual(view.memory.files, ['~/.dsh/AGENTS.md', 'AGENTS.md'])
  assert.equal(view.memory.count, 1)
  assert.ok(view.memory.tokens > 0)
})

test('a session without injected instructions has no memory summary', () => {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  state = applyEvent(state, surface(1, 'user/message', userMessage('u1', 'hello')))

  assert.equal(buildView(state).memory, null)
})

test('assistant and its tool results form one unit', () => {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  state = applyEvent(state, surface(1, 'user/message', userMessage('u1', 'go')))
  state = applyEvent(state, assistantEvent(2, 1, 1, 'a1', [
    { type: 'text', text: 'reply' },
    { type: 'tool-call', id: 'c1', name: 'read', arguments: '{}' },
    { type: 'tool-call', id: 'c2', name: 'grep', arguments: '{}' },
  ]))
  state = applyEvent(state, toolEvent(3, 1, 1, 't1', 'c1', 'out1'))
  state = applyEvent(state, toolEvent(4, 1, 1, 't2', 'c2', 'out2'))

  const units = buildView(state).turns[0].units
  assert.equal(units.length, 2)
  const unit = units[1]
  assert.equal(unit.kind, 'assistant')
  assert.deepEqual(unit.seqs, [2, 3, 4])
  assert.deepEqual(unit.toolNames, ['read', 'grep'])
  assert.equal(unit.toolCount, 2)
  assert.equal(unit.toolTokens, 2)
  assert.equal(unit.tokens, 4)
})

test('one turn shows one user choice and one DSH reply choice across steps', () => {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  state = applyEvent(state, surface(1, 'user/message', userMessage('u1', 'do it')))
  state = applyEvent(state, assistantEvent(2, 1, 1, 'a1', [
    { type: 'text', text: 'first step' },
    { type: 'tool-call', id: 'c1', name: 'read', arguments: '{}' },
  ]))
  state = applyEvent(state, toolEvent(3, 1, 1, 't1', 'c1', 'out'))
  state = applyEvent(state, assistantEvent(4, 1, 2, 'a2', [{ type: 'text', text: 'final answer' }]))

  const units = buildView(state).turns[0].units
  assert.equal(units.length, 2)
  assert.equal(units[0].kind, 'user')
  assert.deepEqual(units[0].seqs, [1])
  assert.equal(units[1].kind, 'assistant')
  assert.deepEqual(units[1].seqs, [2, 3, 4])
  assert.equal(units[1].stepCount, 2)
  assert.equal(units[1].toolCount, 1)
  assert.match(units[1].text, /first step/)
  assert.match(units[1].text, /final answer/)

  const plan = planRemovals(state, [units[1].id])
  assert.deepEqual(plan.runs.map(run => run.seqs), [[2, 3, 4]])
  assert.equal(plan.removedUnits, 1)
})

test('multiple user messages in one turn are one user choice', () => {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  state = applyEvent(state, surface(1, 'user/message', userMessage('u1', 'first')))
  state = applyEvent(state, surface(2, 'user/message', userMessage('u2', 'second')))
  state = applyEvent(state, assistantEvent(3, 1, 1, 'a1', [{ type: 'text', text: 'reply' }]))

  const units = buildView(state).turns[0].units
  assert.equal(units[0].kind, 'user')
  assert.deepEqual(units[0].seqs, [1, 2])
  assert.equal(units[0].messageCount, 2)

  const plan = planRemovals(state, [units[0].id])
  assert.deepEqual(plan.runs.map(run => run.seqs), [[1, 2]])
})

test('turn-attached injected context moves out of the two-choice rows', () => {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  state = applyEvent(state, surface(1, 'user/message', userMessage('u1', 'go')))
  state = applyEvent(state, surface(2, 'user/message', userMessage('c1', 'injected', 'skill')))
  state = applyEvent(state, assistantEvent(3, 1, 1, 'a1', [{ type: 'text', text: 'reply' }]))

  const view = buildView(state)
  assert.equal(view.turns[0].units.length, 2)
  assert.equal(view.sessionUnits.length, 1)
  assert.equal(view.sessionUnits[0].id, 2)
})

test('assistant without tool calls is a single-node unit', () => {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  state = applyEvent(state, surface(1, 'user/message', userMessage('u1', 'go')))
  state = applyEvent(state, assistantEvent(2, 1, 1, 'a1', [{ type: 'text', text: 'reply' }]))

  const unit = buildView(state).turns[0].units[1]
  assert.deepEqual(unit.seqs, [2])
  assert.equal(unit.toolCount, 0)
  assert.equal(unit.toolTokens, 0)
})

test('interrupted assistant keeps the interrupted flag', () => {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  state = applyEvent(state, surface(1, 'user/message', userMessage('u1', 'go')))
  state = applyEvent(state, assistantEvent(2, 1, 1, 'a1', [{ type: 'text', text: 'partial' }], { interrupted: true }))

  assert.equal(buildView(state).turns[0].units[1].interrupted, true)
})

test('the effective system prompt is the latest non-empty system node', () => {
  let state = createInitialState()
  state = applyEvent(state, systemEvent(0, 's1', 'first'))
  state = applyEvent(state, systemEvent(1, 's2', 'second'))

  const view = buildView(state)
  assert.equal(state.effectiveSystemSeq, 1)
  assert.equal(view.systemPrompt.id, 1)
  assert.equal(view.systemPrompt.selectable, false)
  assert.equal(state.nodes[0].selectable, false)
  assert.equal(state.nodes[0].kind, 'system')
})

test('an empty developer message is hidden from the view', () => {
  let state = createInitialState()
  state = applyEvent(state, surface(0, 'developer/message', {
    turn: 0,
    step: 0,
    message: { id: 'd1', role: 'developer', source: { kind: 'tool-registry' }, content: [] },
  }))

  assert.equal(state.nodes[0].hidden, true)
  assert.equal(state.nodes[0].selectable, false)
  assert.equal(state.removedCount, 0)
  assert.equal(buildView(state).sessionUnits.length, 0)
})

test('a legacy tool-registry replacement is still counted as a removal', () => {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  state = applyEvent(state, surface(1, 'user/message', userMessage('u1', 'hello')))
  state = applyEvent(state, assistantEvent(2, 1, 1, 'a1', [{ type: 'text', text: 'reply' }]))
  state = applyEvent(state, replaceEvent(3, 'developer/message', {
    turn: 1,
    step: 1,
    message: { id: 'd1', role: 'developer', source: { kind: 'tool-registry' }, content: [] },
  }, [1, 2]))

  assert.equal(state.removedCount, 2)
  assert.deepEqual(state.removals.map(removal => removal.seqs), [[1, 2]])
  assert.equal(state.nodes.length, 1)
})

test('a legacy context-manager replacement is still counted as a removal', () => {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  state = applyEvent(state, surface(1, 'user/message', userMessage('u1', 'hello')))
  state = applyEvent(state, assistantEvent(2, 1, 1, 'a1', [{ type: 'text', text: 'reply' }]))
  state = applyEvent(state, replaceEvent(3, 'developer/message', {
    turn: 1,
    step: 1,
    message: { id: 'd1', role: 'developer', source: { kind: 'context-manager' }, content: [] },
  }, [1, 2]))

  assert.equal(state.removedCount, 2)
  assert.deepEqual(state.removals.map(removal => removal.seqs), [[1, 2]])
  assert.equal(state.nodes.length, 1)
})

test('turn end records the fork boundary', () => {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  state = applyEvent(state, surface(1, 'user/message', userMessage('u1', 'hello')))
  state = applyEvent(state, ev(2, 'turn/end', { turn: 1, reason: { kind: 'completed' } }))

  assert.equal(buildView(state).turns[0].turnEndSeq, 2)
})

test('log-only events advance the cursor without rebuilding the surface', () => {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  const next = applyEvent(state, ev(1, 'step/end', { turn: 1, step: 1 }))

  assert.notEqual(next, state)
  assert.equal(next.asOfSeq, 1)
  assert.equal(next.nodes, state.nodes)
})

test('preview and token estimation are bounded', () => {
  assert.equal(estimateTokens('abcd'), 1)
  assert.equal(estimateTokens('abcde'), 2)
  assert.equal(preview('x'.repeat(200)).length, 160)
  assert.equal(preview('[image]'), '[image]')
})

test('empty session view is a stable empty shape', () => {
  const view = buildView(createInitialState())
  assert.equal(view.asOfSeq, null)
  assert.equal(view.systemPrompt, null)
  assert.deepEqual(view.sessionUnits, [])
  assert.deepEqual(view.turns, [])
  assert.equal(view.removedCount, 0)
  assert.equal(view.removedTokens, 0)
})

test('an empty developer replacement hides the selected range', () => {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  state = applyEvent(state, surface(1, 'user/message', userMessage('u1', 'hello')))
  state = applyEvent(state, assistantEvent(2, 1, 1, 'a1', [{ type: 'text', text: 'reply' }]))
  const removedTokens = state.nodes.reduce((sum, node) => sum + node.tokens, 0)

  state = applyEvent(state, replaceEvent(3, 'developer/message', {
    turn: 1,
    step: 1,
    message: { id: 'd1', role: 'developer', source: { kind: 'context-cleaner' }, content: [] },
  }, [1, 2]))

  assert.equal(state.nodes.length, 1)
  assert.equal(state.nodes[0].seq, 3)
  assert.equal(state.nodes[0].hidden, true)
  assert.equal(state.removedCount, 2)
  assert.equal(state.removedTokens, removedTokens)
  assert.deepEqual(state.removals, [{ seqs: [1, 2], tokens: removedTokens }])
  assert.deepEqual(buildView(state).turns, [])
})

test('a later turn survives a replacement in an earlier turn', () => {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  state = applyEvent(state, surface(1, 'user/message', userMessage('u1', 'first')))
  state = applyEvent(state, assistantEvent(2, 1, 1, 'a1', [{ type: 'text', text: 'answer' }]))
  state = applyEvent(state, ev(3, 'turn/end', { turn: 1, reason: { kind: 'completed' } }))
  state = applyEvent(state, ev(4, 'turn/start', { turn: 2 }))
  state = applyEvent(state, surface(5, 'user/message', userMessage('u2', 'second')))
  state = applyEvent(state, replaceEvent(6, 'developer/message', {
    turn: 1,
    step: 1,
    message: { id: 'd1', role: 'developer', source: { kind: 'context-cleaner' }, content: [] },
  }, [1, 2]))

  const view = buildView(state)
  assert.equal(view.turns.length, 1)
  assert.equal(view.turns[0].turn, 2)
  assert.equal(view.turns[0].units[0].text, 'second')
})

test('a compaction summary replacement becomes a compaction unit', () => {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  state = applyEvent(state, surface(1, 'user/message', userMessage('u1', 'hello')))
  state = applyEvent(state, assistantEvent(2, 1, 1, 'a1', [{ type: 'text', text: 'reply' }]))

  const summary = userMessage('c1', 'preamble\n<compacted-summary>\nold\n</compacted-summary>')
  state = applyEvent(state, replaceEvent(3, 'user/message', summary, [1, 2]))

  const view = buildView(state)
  assert.equal(view.turns.length, 0)
  const unit = view.sessionUnits[0]
  assert.equal(unit.kind, 'compaction')
  assert.equal(unit.warning, 'compaction')
  assert.equal(unit.selectable, true)
})

test('a system replacement updates the effective prompt', () => {
  let state = createInitialState()
  state = applyEvent(state, systemEvent(0, 's1', 'first'))
  state = applyEvent(state, replaceEvent(1, 'system/message', {
    turn: 0,
    step: 0,
    message: {
      id: 's2',
      role: 'system',
      source: { kind: 'system-prompt' },
      content: [{ type: 'text', text: 'second' }],
    },
  }, [0]))

  assert.equal(state.effectiveSystemSeq, 1)
  assert.equal(state.nodes.length, 1)
  assert.equal(buildView(state).systemPrompt.text, 'second')
})

test('compaction brackets gate the removal operation', () => {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'compaction/start', { turn: null }))
  assert.equal(state.compactionOpen, true)
  state = applyEvent(state, ev(1, 'compaction/end', { turn: null }))
  assert.equal(state.compactionOpen, false)
  state = applyEvent(state, ev(2, 'compaction/start', { turn: null }))
  state = applyEvent(state, ev(3, 'session/end-seed', { inherited: true }))
  assert.equal(state.compactionOpen, false)
})

test('planRemovals rejects empty, unknown, and non-selectable units', () => {
  let state = createInitialState()
  state = applyEvent(state, systemEvent(0, 's1', 'sys'))
  state = applyEvent(state, ev(1, 'turn/start', { turn: 1 }))
  state = applyEvent(state, surface(2, 'user/message', userMessage('u1', 'hello')))

  const codeOf = (fn) => {
    try {
      fn()
      return undefined
    } catch (error) {
      return error.code
    }
  }
  assert.equal(codeOf(() => planRemovals(state, [])), 'invalid-selection')
  assert.equal(codeOf(() => planRemovals(state, [999])), 'invalid-selection')
  assert.equal(codeOf(() => planRemovals(state, [0])), 'invalid-selection')
})

test('adjacent selectable units merge into one run', () => {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  state = applyEvent(state, ev(1, 'step/start', { turn: 1, step: 1 }))
  state = applyEvent(state, surface(2, 'user/message', userMessage('u1', 'hello')))
  state = applyEvent(state, assistantEvent(3, 1, 1, 'a1', [{ type: 'text', text: 'reply' }]))

  const plan = planRemovals(state, [2, 3])
  assert.equal(plan.runs.length, 1)
  assert.deepEqual(plan.runs[0].seqs, [2, 3])
  assert.equal(plan.removedUnits, 2)
})

test('a non-selectable node splits selected runs', () => {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  state = applyEvent(state, ev(1, 'step/start', { turn: 1, step: 1 }))
  state = applyEvent(state, surface(2, 'user/message', userMessage('u1', 'hello')))
  state = applyEvent(state, surface(3, 'developer/message', {
    turn: 1,
    step: 1,
    message: { id: 'd1', role: 'developer', source: { kind: 'tool-registry' }, content: [] },
  }))
  state = applyEvent(state, assistantEvent(4, 1, 1, 'a1', [{ type: 'text', text: 'reply' }]))

  const plan = planRemovals(state, [2, 4])
  assert.deepEqual(plan.runs.map(run => run.seqs), [[2], [4]])
})

test('selecting an assistant step includes every tool result', () => {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  state = applyEvent(state, ev(1, 'step/start', { turn: 1, step: 1 }))
  state = applyEvent(state, surface(2, 'user/message', userMessage('u1', 'go')))
  state = applyEvent(state, assistantEvent(3, 1, 1, 'a1', [
    { type: 'text', text: 'reply' },
    { type: 'tool-call', id: 'c1', name: 'read', arguments: '{}' },
    { type: 'tool-call', id: 'c2', name: 'grep', arguments: '{}' },
  ]))
  state = applyEvent(state, toolEvent(4, 1, 1, 't1', 'c1', 'out1'))
  state = applyEvent(state, toolEvent(5, 1, 1, 't2', 'c2', 'out2'))

  const plan = planRemovals(state, [3])
  assert.equal(plan.runs.length, 1)
  assert.deepEqual(plan.runs[0].seqs, [3, 4, 5])
  assert.equal(plan.removedNodes, 3)
})

test('replacement inputs carry turn, step, range and shadowed seqs', () => {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  state = applyEvent(state, ev(1, 'step/start', { turn: 1, step: 1 }))
  state = applyEvent(state, surface(2, 'user/message', userMessage('u1', 'hello')))
  state = applyEvent(state, assistantEvent(3, 1, 1, 'a1', [{ type: 'text', text: 'reply' }]))

  const plan = planRemovals(state, [2, 3])
  const inputs = buildReplacementInputs(plan.runs, state, () => 'fixed-id')
  assert.deepEqual(inputs, [[
    'developer/message',
    {
      turn: 1,
      step: 1,
      message: { id: 'fixed-id', role: 'developer', content: [], source: { kind: 'context-cleaner' } },
    },
    { surfaceOp: { op: 'replace', startSeq: 2, endSeq: 3 }, sourceEventSeqs: [2, 3] },
  ]])
})

test('planSeqs skips seqs that are no longer in the surface', () => {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  state = applyEvent(state, surface(1, 'user/message', userMessage('u1', 'hello')))

  assert.deepEqual(planSeqs(state, [999]), { runs: [], removedNodes: 0, tokens: 0 })
  const plan = planSeqs(state, [1, 999])
  assert.deepEqual(plan.runs[0].seqs, [1])
  assert.equal(plan.removedNodes, 1)
})

test('findPartialTurns reports turns selected by half', () => {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  state = applyEvent(state, surface(1, 'user/message', userMessage('u1', 'hello')))
  state = applyEvent(state, assistantEvent(2, 1, 1, 'a1', [{ type: 'text', text: 'reply' }]))
  const view = buildView(state)
  assert.deepEqual(findPartialTurns(view, [1]), [1])
  assert.deepEqual(findPartialTurns(view, [1, 2]), [])
  assert.deepEqual(findPartialTurns(view, [2, 999]), [1])
})

test('turn-less units use the last known turn and step', () => {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  state = applyEvent(state, ev(1, 'step/start', { turn: 1, step: 1 }))
  state = applyEvent(state, ev(2, 'turn/end', { turn: 1, reason: { kind: 'completed' } }))
  state = applyEvent(state, surface(3, 'user/message', userMessage('c1', 'injected', 'skill')))

  const plan = planRemovals(state, [3])
  const inputs = buildReplacementInputs(plan.runs, state, () => 'fixed-id')
  assert.equal(inputs[0][1].turn, 1)
  assert.equal(inputs[0][1].step, 1)
})

test('a system node splits selected runs', () => {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  state = applyEvent(state, ev(1, 'step/start', { turn: 1, step: 1 }))
  state = applyEvent(state, surface(2, 'user/message', userMessage('u1', 'hello')))
  state = applyEvent(state, systemEvent(3, 's1', 'in-history prompt'))
  state = applyEvent(state, assistantEvent(4, 1, 1, 'a1', [{ type: 'text', text: 'reply' }]))

  const plan = planRemovals(state, [2, 4])
  assert.deepEqual(plan.runs.map(run => run.seqs), [[2], [4]])
  assert.equal(state.effectiveSystemSeq, 3)
})

test('an interrupted assistant still owns its tool results', () => {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  state = applyEvent(state, ev(1, 'step/start', { turn: 1, step: 1 }))
  state = applyEvent(state, surface(2, 'user/message', userMessage('u1', 'go')))
  state = applyEvent(state, assistantEvent(3, 1, 1, 'a1', [
    { type: 'text', text: 'partial' },
    { type: 'tool-call', id: 'c1', name: 'read', arguments: '{}' },
  ], { interrupted: true }))
  state = applyEvent(state, toolEvent(4, 1, 1, 't1', 'c1', 'out'))

  const unit = buildView(state).turns[0].units[1]
  assert.equal(unit.interrupted, true)
  assert.deepEqual(unit.seqs, [3, 4])
  assert.equal(unit.toolCount, 1)
})
