import test from 'node:test'
import assert from 'node:assert/strict'
import { createInitialState, applyEvent } from '../context-core.js'
import { CONTEXT_CLEANER_KEY, contextCleanerProjection } from '../context-projection.js'
import { busyReasonOf, createContextCleanerHandler } from '../context-route.js'

function ev(seq, type, data, extra = {}) {
  return { seq, type, time: 1000 + seq, data, ...extra }
}

function surface(seq, type, data) {
  return ev(seq, type, data, { surfaceOp: 'append' })
}

function userMessage(id, text) {
  return { id, role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text }] }
}

function stateWithUser() {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  state = applyEvent(state, surface(1, 'user/message', userMessage('u1', 'hello')))
  return state
}

function agentFor(state, overrides = {}) {
  return {
    status: 'idle',
    inbox: { nextTurn: [], nextStep: [] },
    session: { seq: state.asOfSeq + 1 },
    ...overrides,
  }
}

function handlerFor({ state, agent, sessions } = {}) {
  const activeAgent = agent === null ? undefined : agent ?? agentFor(state)
  const agents = { get: (id) => id === 's1' ? activeAgent : undefined }
  const projection = { stateOf: () => state }
  return createContextCleanerHandler({
    agents,
    sessions: sessions ?? { get: () => ({ id: 's1' }), flush: async () => true },
    projection,
    logger: { warn() {}, debug() {} },
  })
}

async function post(handler, body, rawBody) {
  const request = new Request('http://local/api/context-cleaner', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: rawBody ?? JSON.stringify(body),
  })
  const response = await handler.fetch(request)
  return { response, json: await response.json() }
}

test('projection exposes the contextCleaner key and validates state', () => {
  assert.equal(CONTEXT_CLEANER_KEY, 'contextCleaner')
  assert.equal(contextCleanerProjection.key, 'contextCleaner')
  assert.equal(contextCleanerProjection.stateVersion, 1)
  assert.deepEqual(contextCleanerProjection.init(), createInitialState())

  const state = stateWithUser()
  assert.equal(contextCleanerProjection.stateSchema.parse(state), state)
  assert.throws(() => contextCleanerProjection.stateSchema.parse({}), TypeError)
})

test('list returns the current view and busy state', async () => {
  const state = stateWithUser()
  const handler = handlerFor({ state })
  const { response, json } = await post(handler, { action: 'list', sessionId: 's1' })

  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type') ?? '', /application\/json/)
  assert.equal(json.ok, true)
  assert.equal(json.view.turns[0].units[0].text, 'hello')
  assert.equal(json.view.busy, false)
  assert.equal(json.view.busyReason, null)
  assert.equal(json.view.asOfSeq, 1)
})

test('list rejects an unknown or cold session', async () => {
  const state = stateWithUser()
  const handler = handlerFor({ state, agent: null })
  const { response, json } = await post(handler, { action: 'list', sessionId: 's1' })

  assert.equal(response.status, 404)
  assert.equal(json.ok, false)
  assert.equal(json.code, 'agent-not-live')
})

test('list reports running, pending-input, and compacting', async () => {
  const state = stateWithUser()

  const running = await post(handlerFor({ state, agent: agentFor(state, { status: 'running' }) }), {
    action: 'list',
    sessionId: 's1',
  })
  assert.equal(running.json.view.busyReason, 'running')

  const pending = await post(handlerFor({ state, agent: agentFor(state, { inbox: { nextTurn: [{}], nextStep: [] } }) }), {
    action: 'list',
    sessionId: 's1',
  })
  assert.equal(pending.json.view.busyReason, 'pending-input')

  const compactingState = applyEvent(state, ev(99, 'compaction/start', { turn: null }))
  const compacting = await post(handlerFor({ state: compactingState }), {
    action: 'list',
    sessionId: 's1',
  })
  assert.equal(compacting.json.view.busyReason, 'compacting')
})

test('busyReasonOf prefers running over pending and compacting', () => {
  const state = stateWithUser()
  assert.equal(busyReasonOf(agentFor(state), state), null)
  assert.equal(busyReasonOf(agentFor(state, { status: 'running' }), state), 'running')
  assert.equal(busyReasonOf(agentFor(state, { inbox: { nextTurn: [{}], nextStep: [] } }), state), 'pending-input')
  assert.equal(busyReasonOf(agentFor(state), { ...state, compactionOpen: true }), 'compacting')
})

test('list rejects malformed bodies and unknown actions', async () => {
  const state = stateWithUser()
  const handler = handlerFor({ state })

  const malformed = await post(handler, undefined, '{')
  assert.equal(malformed.response.status, 400)
  assert.equal(malformed.json.code, 'invalid-body')

  const missingSession = await post(handler, { action: 'list' })
  assert.equal(missingSession.response.status, 400)
  assert.equal(missingSession.json.code, 'invalid-body')

  const unknown = await post(handler, { action: 'nope', sessionId: 's1' })
  assert.equal(unknown.response.status, 400)
  assert.equal(unknown.json.code, 'invalid-action')
})

function applyState() {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  state = applyEvent(state, ev(1, 'step/start', { turn: 1, step: 1 }))
  state = applyEvent(state, surface(2, 'user/message', userMessage('u1', 'hello')))
  state = applyEvent(state, surface(3, 'assistant/message', {
    turn: 1,
    step: 1,
    message: {
      id: 'a1',
      role: 'assistant',
      source: { kind: 'model', provider: 'p', model: 'm' },
      content: [{ type: 'text', text: 'reply' }],
    },
    stream: [],
  }))
  return state
}

function removalEvent(seq, shadowed) {
  return ev(seq, 'developer/message', {
    turn: 1,
    step: 1,
    message: { id: `d${seq}`, role: 'developer', source: { kind: 'context-cleaner' }, content: [] },
  }, {
    surfaceOp: { op: 'replace', startSeq: shadowed[0], endSeq: shadowed[shadowed.length - 1] },
    sourceEventSeqs: shadowed,
  })
}

function appendableAgent(state, sessionId = 's1') {
  const appended = []
  const agent = agentFor(state, {
    session: {
      id: sessionId,
      seq: state.asOfSeq + 1,
      append(inputs) {
        appended.push(...inputs)
        return []
      },
    },
  })
  return { agent, appended }
}

test('apply appends empty-developer replacements and reports counts', async () => {
  const state = applyState()
  const { agent, appended } = appendableAgent(state)
  const handler = handlerFor({ state, agent })

  const { response, json } = await post(handler, {
    action: 'apply',
    sessionId: 's1',
    asOfSeq: 3,
    unitIds: [2, 3],
  })

  assert.equal(response.status, 200)
  assert.equal(json.ok, true)
  assert.equal(json.removedUnits, 2)
  assert.equal(json.removedNodes, 2)
  assert.equal(json.tokens, 4)
  assert.equal(appended.length, 1)
  assert.equal(appended[0][0], 'developer/message')
  assert.deepEqual(appended[0][2].surfaceOp, { op: 'replace', startSeq: 2, endSeq: 3 })
})

test('apply rejects a stale cursor and an empty selection', async () => {
  const state = applyState()
  const stale = appendableAgent(state)
  const staleResult = await post(handlerFor({ state, agent: stale.agent }), {
    action: 'apply',
    sessionId: 's1',
    asOfSeq: 99,
    unitIds: [2],
  })
  assert.equal(staleResult.response.status, 409)
  assert.equal(staleResult.json.code, 'stale')
  assert.equal(stale.appended.length, 0)

  const empty = appendableAgent(state)
  const emptyResult = await post(handlerFor({ state, agent: empty.agent }), {
    action: 'apply',
    sessionId: 's1',
    asOfSeq: 3,
    unitIds: [],
  })
  assert.equal(emptyResult.response.status, 400)
  assert.equal(emptyResult.json.code, 'invalid-selection')
  assert.equal(empty.appended.length, 0)
})

test('apply reports each busy reason without appending', async () => {
  const state = applyState()
  const cases = [
    ['running', agentFor(state, { status: 'running' })],
    ['pending-input', agentFor(state, { inbox: { nextTurn: [{}], nextStep: [] } })],
    ['compacting', agentFor(state)],
  ]
  for (const [reason, agent] of cases) {
    const activeState = reason === 'compacting'
      ? applyEvent(state, ev(98, 'compaction/start', { turn: null }))
      : state
    const { appended, agent: activeAgent } = appendableAgent(activeState)
    const withOverrides = { ...activeAgent, status: agent.status, inbox: agent.inbox }
    const { response, json } = await post(handlerFor({ state: activeState, agent: withOverrides }), {
      action: 'apply',
      sessionId: 's1',
      asOfSeq: activeState.asOfSeq,
      unitIds: [2],
    })
    assert.equal(response.status, 409)
    assert.equal(json.code, 'busy')
    assert.equal(json.reason, reason)
    assert.equal(appended.length, 0)
  }
})

test('apply maps append and flush failures', async () => {
  const state = applyState()
  const brokenAppend = agentFor(state, {
    session: { id: 's1', seq: 4, append() { throw new Error('append exploded') } },
  })
  const appendFailure = await post(handlerFor({ state, agent: brokenAppend }), {
    action: 'apply',
    sessionId: 's1',
    asOfSeq: 3,
    unitIds: [2],
  })
  assert.equal(appendFailure.response.status, 500)
  assert.equal(appendFailure.json.code, 'append-failed')

  const { agent } = appendableAgent(state)
  const flushFailure = await post(handlerFor({
    state,
    agent,
    sessions: {
      get: () => ({ id: 's1' }),
      flush: async () => { throw new Error('flush exploded') },
    },
  }), {
    action: 'apply',
    sessionId: 's1',
    asOfSeq: 3,
    unitIds: [2],
  })
  assert.equal(flushFailure.response.status, 500)
  assert.equal(flushFailure.json.code, 'flush-failed')
})

test('apply reports not-durable when flush has no listener', async () => {
  const state = applyState()
  const { agent, appended } = appendableAgent(state)
  const { response, json } = await post(handlerFor({
    state,
    agent,
    sessions: {
      get: () => ({ id: 's1' }),
      flush: async () => false,
    },
  }), {
    action: 'apply',
    sessionId: 's1',
    asOfSeq: 3,
    unitIds: [2, 3],
  })

  assert.equal(response.status, 200)
  assert.equal(json.ok, false)
  assert.equal(json.code, 'not-durable')
  assert.equal(json.applied, true)
  assert.equal(json.removedUnits, 2)
  assert.equal(appended.length, 1)
})

test('a sync request is no longer an action', async () => {
  const state = stateWithUser()
  const handler = handlerFor({ state })
  const { response, json } = await post(handler, {
    action: 'sync',
    parentSessionId: 'parent',
    childSessionId: 'child',
    atSeq: 3,
  })
  assert.equal(response.status, 400)
  assert.equal(json.code, 'invalid-action')
})

test('apply in simple mode rejects a half-selected turn and accepts a whole one', async () => {
  const state = applyState()
  const half = appendableAgent(state)
  const rejected = await post(handlerFor({ state, agent: half.agent }), {
    action: 'apply',
    sessionId: 's1',
    asOfSeq: 3,
    unitIds: [2],
    mode: 'simple',
  })
  assert.equal(rejected.response.status, 400)
  assert.equal(rejected.json.code, 'invalid-selection')
  assert.equal(half.appended.length, 0)

  const whole = appendableAgent(state)
  const accepted = await post(handlerFor({ state, agent: whole.agent }), {
    action: 'apply',
    sessionId: 's1',
    asOfSeq: 3,
    unitIds: [2, 3],
    mode: 'simple',
  })
  assert.equal(accepted.json.ok, true)
  assert.equal(whole.appended.length, 1)
})

test('apply without mode behaves as full and rejects an unknown mode', async () => {
  const state = applyState()
  const full = appendableAgent(state)
  const legacy = await post(handlerFor({ state, agent: full.agent }), {
    action: 'apply',
    sessionId: 's1',
    asOfSeq: 3,
    unitIds: [2],
  })
  assert.equal(legacy.json.ok, true)

  const bad = await post(handlerFor({ state, agent: appendableAgent(state).agent }), {
    action: 'apply',
    sessionId: 's1',
    asOfSeq: 3,
    unitIds: [2],
    mode: 'turbo',
  })
  assert.equal(bad.response.status, 400)
  assert.equal(bad.json.code, 'invalid-body')
})
