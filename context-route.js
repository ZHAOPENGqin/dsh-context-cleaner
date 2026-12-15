/**
 * Authenticated Host route for the context-cleaner panel.
 *
 * Actions:
 * - list: read the host-only projection and return the client view.
 * - apply: remove selected units by appending empty-developer replacements.
 */

import {
  buildView,
  planRemovals,
  buildReplacementInputs,
  findPartialTurns,
  ContextCleanerError,
} from './context-core.js'

const ROUTE = '/api/context-cleaner'
const MAX_UNITS = 5000
const MODES = new Set(['simple', 'full'])

/** A route failure with a stable JSON code and HTTP status. */
class HttpError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.code = code
    this.extra = extra
  }
}

/** Why apply must wait, or null when the session is editable. */
export function busyReasonOf(agent, state) {
  if (agent.status !== 'idle') return 'running'
  const inbox = agent.inbox
  if ((inbox?.nextTurn?.length ?? 0) > 0 || (inbox?.nextStep?.length ?? 0) > 0) return 'pending-input'
  if (state.compactionOpen === true) return 'compacting'
  return null
}

/** Build a JSON Response. */
function jsonResponse(status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

/** Read and validate the request body. */
async function readBody(request) {
  let body
  try {
    body = await request.json()
  } catch {
    throw new HttpError(400, 'invalid-body', 'request body must be JSON')
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError(400, 'invalid-body', 'request body must be an object')
  }
  return body
}

/** Require a non-empty string field. */
function requireString(body, field) {
  const value = body[field]
  if (typeof value !== 'string' || value.length === 0) {
    throw new HttpError(400, 'invalid-body', `${field} must be a non-empty string`)
  }
  return value
}

/** Map one core error to its route failure. */
function mapError(error) {
  if (error instanceof HttpError) return error
  if (error instanceof ContextCleanerError) {
    return new HttpError(400, error.code, error.message)
  }
  return undefined
}

/** Build the route handler. */
export function createContextCleanerHandler({ agents, sessions, projection, logger }) {
  /** list action. */
  function list(body) {
    const sessionId = requireString(body, 'sessionId')
    const agent = agents.get(sessionId)
    if (agent === undefined) {
      throw new HttpError(404, 'agent-not-live', 'the session has no live agent')
    }
    const state = projection.stateOf(agent.session)
    const reason = busyReasonOf(agent, state)
    const view = buildView(state)
    return jsonResponse(200, {
      ok: true,
      view: { ...view, busy: reason !== null, busyReason: reason },
    })
  }

  /** apply action. */
  async function apply(body) {
    const sessionId = requireString(body, 'sessionId')
    const asOfSeq = body.asOfSeq
    if (asOfSeq !== null && !Number.isSafeInteger(asOfSeq)) {
      throw new HttpError(400, 'invalid-body', 'asOfSeq must be an integer or null')
    }
    const unitIds = body.unitIds
    if (!Array.isArray(unitIds) || unitIds.length > MAX_UNITS
      || !unitIds.every(id => Number.isSafeInteger(id) && id >= 0)) {
      throw new HttpError(400, 'invalid-body', 'unitIds must be an array of non-negative integers')
    }
    const mode = body.mode ?? 'full'
    if (!MODES.has(mode)) {
      throw new HttpError(400, 'invalid-body', 'mode must be simple or full')
    }

    const agent = agents.get(sessionId)
    if (agent === undefined) {
      throw new HttpError(404, 'agent-not-live', 'the session has no live agent')
    }
    const state = projection.stateOf(agent.session)
    const reason = busyReasonOf(agent, state)
    if (reason !== null) {
      throw new HttpError(409, 'busy', 'the session is not editable', { reason })
    }
    const stateAsOf = state.asOfSeq === -1 ? null : state.asOfSeq
    if (stateAsOf !== asOfSeq) {
      throw new HttpError(409, 'stale', 'the session changed since the list was read')
    }
    if (mode === 'simple' && findPartialTurns(buildView(state), unitIds).length > 0) {
      throw new HttpError(400, 'invalid-selection', 'simple mode removes whole turns')
    }

    const plan = planRemovals(state, unitIds)
    const inputs = buildReplacementInputs(plan.runs, state)
    try {
      agent.session.append(inputs)
    } catch (error) {
      throw new HttpError(500, 'append-failed', 'the session rejected the removal', {
        cause: error instanceof Error ? error.message : String(error),
      })
    }

    let durable
    try {
      durable = await sessions.flush(agent.session)
    } catch (error) {
      throw new HttpError(500, 'flush-failed', 'the removal was committed but not flushed', {
        cause: error instanceof Error ? error.message : String(error),
      })
    }
    if (durable === false) {
      return jsonResponse(200, {
        ok: false,
        code: 'not-durable',
        applied: true,
        removedUnits: plan.removedUnits,
        removedNodes: plan.removedNodes,
        tokens: plan.tokens,
        message: 'Removed from the current context, but no durability listener confirmed it.',
      })
    }
    return jsonResponse(200, {
      ok: true,
      removedUnits: plan.removedUnits,
      removedNodes: plan.removedNodes,
      tokens: plan.tokens,
    })
  }

  /** Route entry. */
  async function fetch(request) {
    try {
      const body = await readBody(request)
      const action = body.action
      if (action === 'list') return list(body)
      if (action === 'apply') return await apply(body)
      throw new HttpError(400, 'invalid-action', 'action must be list or apply')
    } catch (error) {
      const mapped = mapError(error)
      if (mapped !== undefined) {
        return jsonResponse(mapped.status, {
          ok: false,
          code: mapped.code,
          message: mapped.message,
          ...mapped.extra,
        })
      }
      logger?.warn?.('context-cleaner route failed', error)
      return jsonResponse(500, { ok: false, code: 'internal', message: 'internal error' })
    }
  }

  return { fetch, route: ROUTE, maxUnits: MAX_UNITS }
}
