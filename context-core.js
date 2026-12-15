/**
 * Pure session-surface fold, unit model, and removal planning for the
 * context-cleaner plugin. No I/O, no DSH imports.
 *
 * The state is a compact, JSON-safe projection of the model-visible surface:
 * it keeps every surface node (including hidden replacement nodes), groups
 * assistant messages with their tool results, and records the empty-developer
 * replacements this plugin appends.
 */

import { randomUUID } from 'node:crypto'

export const PREVIEW_MAX = 160

const IMAGE_TOKENS = 200
const FILE_TOKENS = 50

/** One empty state for a session with no events. */
export function createInitialState() {
  return {
    asOfSeq: -1,
    turnOpen: false,
    currentTurn: 0,
    currentStep: 0,
    lastTurn: 0,
    lastStep: 0,
    effectiveSystemSeq: null,
    compactionOpen: false,
    removals: [],
    nodes: [],
    turns: [],
    removedCount: 0,
    removedTokens: 0,
  }
}

/** Minimal runtime validator for the persisted projection state. */
export function isContextState(value) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  return typeof value.asOfSeq === 'number'
    && typeof value.turnOpen === 'boolean'
    && typeof value.currentTurn === 'number'
    && typeof value.currentStep === 'number'
    && typeof value.lastTurn === 'number'
    && typeof value.lastStep === 'number'
    && (value.effectiveSystemSeq === null || typeof value.effectiveSystemSeq === 'number')
    && typeof value.compactionOpen === 'boolean'
    && Array.isArray(value.removals)
    && Array.isArray(value.nodes)
    && Array.isArray(value.turns)
    && typeof value.removedCount === 'number'
    && typeof value.removedTokens === 'number'
}

/** Rough token estimate used only for UI hints. */
export function estimateTokens(text) {
  return Math.ceil(text.length / 4)
}

/** Bound a preview string. */
export function preview(text, max = PREVIEW_MAX) {
  if (typeof text !== 'string') return ''
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`
}

/** Readable text for a preview, including placeholders for non-text blocks. */
function contentText(content) {
  if (!Array.isArray(content)) return ''
  const parts = []
  for (const block of content) {
    if (!block || typeof block !== 'object') continue
    if ((block.type === 'text' || block.type === 'reasoning') && typeof block.text === 'string') {
      parts.push(block.text)
    } else if (block.type === 'image') {
      parts.push('[image]')
    } else if (block.type === 'file') {
      parts.push('[file]')
    } else if (block.type === 'tool-call') {
      parts.push(`[tool] ${typeof block.name === 'string' ? block.name : ''}`)
    } else if (block.type === 'tool-addition' || block.type === 'tool-removal') {
      parts.push(`[tool] ${typeof block.toolName === 'string' ? block.toolName : ''}`)
    }
  }
  return parts.join('\n')
}

/** Text length used for token estimation; tool-call payloads are not counted. */
function contentChars(content) {
  if (!Array.isArray(content)) return 0
  let chars = 0
  for (const block of content) {
    if (!block || typeof block !== 'object') continue
    if ((block.type === 'text' || block.type === 'reasoning') && typeof block.text === 'string') {
      chars += block.text.length
    }
  }
  return chars
}

/** Estimated token cost of a content array. */
function contentTokens(content) {
  if (!Array.isArray(content)) return 0
  let tokens = Math.ceil(contentChars(content) / 4)
  for (const block of content) {
    if (block?.type === 'image') tokens += IMAGE_TOKENS
    else if (block?.type === 'file') tokens += FILE_TOKENS
  }
  return tokens
}

/** Tool names in an assistant content array, in order. */
function toolNamesOf(content) {
  if (!Array.isArray(content)) return []
  const names = []
  for (const block of content) {
    if (block?.type === 'tool-call' && typeof block.name === 'string' && block.name.length > 0) {
      names.push(block.name)
    }
  }
  return names
}

/** File paths and entry counts carried by a sourced message, when present. */
function sourceDetails(source) {
  const details = {}
  const paths = []
  for (const change of Array.isArray(source.changes) ? source.changes : []) {
    if (typeof change?.path === 'string' && change.path.length > 0) paths.push(change.path)
  }
  if (paths.length > 0) details.sources = [...new Set(paths)]
  const entries = Array.isArray(source.entries) ? source.entries
    : Array.isArray(source.sections) ? source.sections
      : Array.isArray(source.changes) ? source.changes : []
  if (entries.length > 0) details.sourceCount = entries.length
  return details
}

/** Build one state node. */
function makeNode({ seq, kind, turn, step, unitId = null, selectable, hidden = false, content, sourceKind, sources, sourceCount, isError, interrupted, compaction }) {
  const text = contentText(content)
  const chars = contentChars(content)
  const node = {
    seq,
    kind,
    turn,
    step,
    unitId,
    selectable,
    hidden,
    text: preview(text),
    chars,
    tokens: contentTokens(content),
  }
  if (sourceKind !== undefined) node.sourceKind = sourceKind
  if (sources !== undefined) node.sources = sources
  if (sourceCount !== undefined) node.sourceCount = sourceCount
  const toolNames = toolNamesOf(content)
  if (toolNames.length > 0) node.toolNames = toolNames
  if (isError === true) node.isError = true
  if (interrupted === true) node.interrupted = true
  if (compaction === true) node.compaction = true
  return node
}

/** Advance only the cursor while preserving the surface arrays. */
function withCursor(state, event) {
  return { ...state, asOfSeq: event.seq }
}

/** Find the assistant unit for a tool result. */
function assistantUnitId(nodes, turn, step) {
  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    const node = nodes[index]
    if (node.kind === 'assistant' && node.turn === turn && node.step === step) return node.seq
  }
  return null
}

/** Whether a surface op replaces an existing range. */
function isReplaceOp(op) {
  return typeof op === 'object' && op !== null && op.op === 'replace'
}

/** The latest non-empty system node, which is the effective prompt. */
function latestNonEmptySystem(nodes) {
  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    const node = nodes[index]
    if (node.kind === 'system' && node.chars > 0) return node.seq
  }
  return null
}

/** Build the node for one surface event, using the current fold for context. */
function surfaceNode(state, event, unitIdOverride) {
  const data = event.data ?? {}
  switch (event.type) {
    case 'user/message': {
      const source = data.source ?? {}
      const sourceKind = source.kind
      const text = contentText(data.content)
      const compaction = sourceKind === 'compact-checkpoint' || text.includes('<compacted-summary>')
      return makeNode({
        seq: event.seq,
        kind: compaction ? 'compaction' : sourceKind === 'user' ? 'user' : 'context',
        turn: state.turnOpen ? state.currentTurn : null,
        step: state.turnOpen ? state.currentStep : 0,
        unitId: event.seq,
        selectable: true,
        content: data.content,
        sourceKind,
        ...sourceDetails(source),
        compaction,
      })
    }
    case 'system/message': {
      return makeNode({
        seq: event.seq,
        kind: 'system',
        turn: typeof data.turn === 'number' ? data.turn : null,
        step: typeof data.step === 'number' ? data.step : 0,
        selectable: false,
        content: data.message?.content,
      })
    }
    case 'developer/message': {
      const content = data.message?.content
      return makeNode({
        seq: event.seq,
        kind: 'developer',
        turn: typeof data.turn === 'number' ? data.turn : null,
        step: typeof data.step === 'number' ? data.step : 0,
        selectable: false,
        hidden: !Array.isArray(content) || content.length === 0,
        content,
        sourceKind: data.message?.source?.kind,
      })
    }
    case 'assistant/message': {
      return makeNode({
        seq: event.seq,
        kind: 'assistant',
        turn: typeof data.turn === 'number' ? data.turn : state.turnOpen ? state.currentTurn : null,
        step: typeof data.step === 'number' ? data.step : state.currentStep,
        unitId: event.seq,
        selectable: true,
        content: data.message?.content,
        interrupted: data.interrupted === true,
      })
    }
    case 'tool/result': {
      const turn = typeof data.turn === 'number' ? data.turn : state.currentTurn
      const step = typeof data.step === 'number' ? data.step : state.currentStep
      return makeNode({
        seq: event.seq,
        kind: 'tool',
        turn,
        step,
        unitId: unitIdOverride ?? assistantUnitId(state.nodes, turn, step) ?? event.seq,
        selectable: true,
        content: data.message?.content,
        isError: data.message?.isError === true,
      })
    }
    default:
      return null
  }
}

/** Append one surface node to the fold. */
function appendSurface(state, event) {
  const node = surfaceNode(state, event)
  if (node === null) return withCursor(state, event)
  const nodes = [...state.nodes, node]
  return {
    ...state,
    asOfSeq: event.seq,
    nodes,
    effectiveSystemSeq: latestNonEmptySystem(nodes),
  }
}

/** Replace one current surface range with the event's node. */
function applyReplace(state, event) {
  const op = event.surfaceOp
  const startIdx = state.nodes.findIndex(node => node.seq === op.startSeq)
  const endIdx = state.nodes.findIndex(node => node.seq === op.endSeq)
  if (startIdx === -1 || endIdx === -1 || startIdx > endIdx) {
    throw new Error(`context-cleaner: replacement range ${op.startSeq}..${op.endSeq} not found in surface`)
  }
  const shadowed = state.nodes.slice(startIdx, endIdx + 1)
  const toolParent = shadowed.find(node => node.kind === 'tool')?.unitId
  const node = surfaceNode(state, event, toolParent)
  if (node === null) {
    throw new Error(`context-cleaner: unsupported replacement event ${event.type}`)
  }
  const nodes = [...state.nodes.slice(0, startIdx), node, ...state.nodes.slice(endIdx + 1)]
  const emptyDeveloper = event.type === 'developer/message'
    && node.kind === 'developer'
    && node.hidden === true
    && (node.sourceKind === 'context-cleaner'
      || node.sourceKind === 'context-manager'
      || node.sourceKind === 'tool-registry')
  const shadowedTokens = shadowed.reduce((sum, item) => sum + item.tokens, 0)
  return {
    ...state,
    asOfSeq: event.seq,
    nodes,
    effectiveSystemSeq: latestNonEmptySystem(nodes),
    removedCount: state.removedCount + (emptyDeveloper ? shadowed.length : 0),
    removedTokens: state.removedTokens + (emptyDeveloper ? shadowedTokens : 0),
    removals: emptyDeveloper
      ? [...state.removals, { seqs: shadowed.map(item => item.seq), tokens: shadowedTokens }]
      : state.removals,
  }
}

/** Fold one committed session event into the projection state. */
export function applyEvent(state, event) {
  const data = event.data ?? {}
  switch (event.type) {
    case 'turn/start': {
      const turn = data.turn
      return {
        ...state,
        asOfSeq: event.seq,
        turnOpen: true,
        currentTurn: turn,
        currentStep: 0,
        lastTurn: turn,
        lastStep: 0,
        turns: [...state.turns, { turn, startedAt: event.time, endedAt: null, turnEndSeq: null }],
      }
    }
    case 'step/start': {
      return {
        ...state,
        asOfSeq: event.seq,
        currentStep: data.step,
        lastStep: data.step,
      }
    }
    case 'turn/end': {
      const turns = state.turns.map(turn => turn.turn === data.turn
        ? { ...turn, endedAt: event.time, turnEndSeq: event.seq }
        : turn)
      return {
        ...state,
        asOfSeq: event.seq,
        turnOpen: false,
        lastTurn: data.turn,
        lastStep: state.currentStep,
        turns,
      }
    }
    case 'compaction/start': {
      return { ...state, asOfSeq: event.seq, compactionOpen: true }
    }
    case 'compaction/end': {
      return { ...state, asOfSeq: event.seq, compactionOpen: false }
    }
    case 'session/end-seed': {
      return { ...state, asOfSeq: event.seq, compactionOpen: false }
    }
    case 'user/message':
    case 'system/message':
    case 'developer/message':
    case 'assistant/message':
    case 'tool/result': {
      if (event.surfaceOp === undefined) return withCursor(state, event)
      return isReplaceOp(event.surfaceOp) ? applyReplace(state, event) : appendSurface(state, event)
    }
    default:
      return withCursor(state, event)
  }
}

/** Build a unit for one node that is not an assistant step. */
function singleUnit(node) {
  const unit = {
    id: node.seq,
    kind: node.kind,
    seqs: [node.seq],
    text: node.text,
    tokens: node.tokens,
    selectable: node.selectable,
  }
  if (node.sourceKind !== undefined) unit.sourceKind = node.sourceKind
  if (node.sources !== undefined) unit.sources = node.sources
  if (node.sourceCount !== undefined) unit.sourceCount = node.sourceCount
  if (node.compaction === true) unit.warning = 'compaction'
  if (node.interrupted === true) unit.interrupted = true
  return unit
}

/** Build an assistant unit; tool results are appended later. */
function assistantUnit(node) {
  const unit = {
    id: node.seq,
    kind: 'assistant',
    seqs: [node.seq],
    text: node.text,
    tokens: node.tokens,
    selectable: node.selectable,
    toolCount: 0,
    toolTokens: 0,
  }
  if (node.toolNames !== undefined) unit.toolNames = [...node.toolNames]
  if (node.interrupted === true) unit.interrupted = true
  return unit
}

/** Merge same-role units within one turn into one selectable choice. */
function groupUnits(units, kind) {
  const first = units[0]
  const group = {
    ...first,
    id: first.id,
    kind,
    grouped: true,
    seqs: units.flatMap(unit => unit.seqs),
    text: units.map(unit => unit.text).filter(text => text.length > 0).join('\n\n'),
    tokens: units.reduce((sum, unit) => sum + unit.tokens, 0),
    selectable: units.every(unit => unit.selectable === true),
  }
  if (kind === 'user') {
    group.messageCount = units.length
    return group
  }
  group.stepCount = units.length
  group.toolCount = units.reduce((sum, unit) => sum + (unit.toolCount ?? 0), 0)
  group.toolTokens = units.reduce((sum, unit) => sum + (unit.toolTokens ?? 0), 0)
  const toolNames = [...new Set(units.flatMap(unit => unit.toolNames ?? []))]
  if (toolNames.length > 0) group.toolNames = toolNames
  if (units.some(unit => unit.interrupted === true)) group.interrupted = true
  return group
}

/** Split a turn into the user choice, the DSH-reply choice, and other context. */
function groupTurnUnits(units) {
  const users = units.filter(unit => unit.kind === 'user')
  const assistants = units.filter(unit => unit.kind === 'assistant')
  const others = units.filter(unit => unit.kind !== 'user' && unit.kind !== 'assistant')
  const grouped = []
  if (users.length > 0) grouped.push(groupUnits(users, 'user'))
  if (assistants.length > 0) grouped.push(groupUnits(assistants, 'assistant'))
  return { grouped, others }
}

/** Group the surface nodes into the client-facing units and turns. */
export function buildView(state) {
  const systemNode = state.nodes.find(node => node.seq === state.effectiveSystemSeq)
  const systemPrompt = systemNode === undefined ? null : singleUnit(systemNode)

  const sessionUnits = []
  const otherTurnUnits = []
  const unitsByTurn = new Map()
  const unitById = new Map()
  const turnOrder = []

  for (const node of state.nodes) {
    if (node.hidden || node.kind === 'system' || node.kind === 'developer') continue
    if (node.turn === null) {
      const unit = singleUnit(node)
      unitById.set(unit.id, unit)
      sessionUnits.push(unit)
      continue
    }
    if (!unitsByTurn.has(node.turn)) {
      unitsByTurn.set(node.turn, [])
      turnOrder.push(node.turn)
    }
    const units = unitsByTurn.get(node.turn)
    if (node.kind === 'assistant') {
      const unit = assistantUnit(node)
      unitById.set(unit.id, unit)
      units.push(unit)
      continue
    }
    if (node.kind === 'tool') {
      const parent = unitById.get(node.unitId)
      if (parent !== undefined) {
        parent.seqs.push(node.seq)
        parent.tokens += node.tokens
        parent.toolTokens += node.tokens
        parent.toolCount += 1
      } else {
        const unit = singleUnit(node)
        unit.kind = 'assistant'
        unitById.set(unit.id, unit)
        units.push(unit)
      }
      continue
    }
    const unit = singleUnit(node)
    unitById.set(unit.id, unit)
    units.push(unit)
  }

  const turnMeta = new Map(state.turns.map(turn => [turn.turn, turn]))
  const turns = []
  for (const turn of turnOrder) {
    const units = unitsByTurn.get(turn)
    if (units === undefined || units.length === 0) continue
    const { grouped, others } = groupTurnUnits(units)
    otherTurnUnits.push(...others)
    if (grouped.length === 0) continue
    const meta = turnMeta.get(turn)
    turns.push({
      turn,
      startedAt: meta?.startedAt ?? null,
      endedAt: meta?.endedAt ?? null,
      turnEndSeq: meta?.turnEndSeq ?? null,
      units: grouped,
    })
  }
  sessionUnits.push(...otherTurnUnits)

  const memoryUnits = [...sessionUnits, ...turns.flatMap(turn => turn.units)]
    .filter(unit => unit.sourceKind === 'agent-instructions')
  const memory = memoryUnits.length === 0 ? null : {
    count: memoryUnits.length,
    files: [...new Set(memoryUnits.flatMap(unit => unit.sources ?? []))],
    tokens: memoryUnits.reduce((sum, unit) => sum + unit.tokens, 0),
  }

  return {
    asOfSeq: state.asOfSeq === -1 ? null : state.asOfSeq,
    systemPrompt,
    supersededSystemCount: Math.max(
      0,
      state.nodes.filter(node => node.kind === 'system' && node.chars > 0).length - (systemPrompt === null ? 0 : 1),
    ),
    memory,
    sessionUnits,
    turns,
    removedCount: state.removedCount,
    removedTokens: state.removedTokens,
  }
}

/** A selection failure that maps to a stable route error code. */
export class ContextCleanerError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'ContextCleanerError'
    this.code = code
  }
}

/** Flatten every unit a panel can show, including the read-only system prompt. */
export function flattenUnits(view) {
  const units = []
  if (view.systemPrompt !== null) units.push(view.systemPrompt)
  units.push(...view.sessionUnits)
  for (const turn of view.turns) units.push(...turn.units)
  return units
}

/** Turn numbers whose grouped units are only partly selected. */
export function findPartialTurns(view, unitIds) {
  const selected = unitIds instanceof Set ? unitIds : new Set(unitIds)
  const partial = []
  for (const turn of view.turns) {
    const chosen = turn.units.filter(unit => selected.has(unit.id)).length
    if (chosen > 0 && chosen < turn.units.length) partial.push(turn.turn)
  }
  return partial
}

/**
 * Group selected surface seqs into contiguous runs. Unknown seqs and
 * non-selectable nodes end the current run; they are never shadowed.
 */
export function planSeqs(state, seqs) {
  const selected = seqs instanceof Set ? seqs : new Set(seqs)
  const runs = []
  let current = null
  for (const node of state.nodes) {
    if (selected.has(node.seq) && node.selectable === true && node.hidden !== true) {
      if (current === null) {
        current = { startSeq: node.seq, endSeq: node.seq, seqs: [node.seq], tokens: node.tokens }
        runs.push(current)
      } else {
        current.endSeq = node.seq
        current.seqs.push(node.seq)
        current.tokens += node.tokens
      }
    } else {
      current = null
    }
  }
  return {
    runs,
    removedNodes: runs.reduce((sum, run) => sum + run.seqs.length, 0),
    tokens: runs.reduce((sum, run) => sum + run.tokens, 0),
  }
}

/** Validate selected unit ids and turn them into replacement runs. */
export function planRemovals(state, unitIds) {
  if (!Array.isArray(unitIds) || unitIds.length === 0) {
    throw new ContextCleanerError('invalid-selection', 'select at least one unit')
  }
  const unique = []
  const seen = new Set()
  for (const id of unitIds) {
    if (!Number.isSafeInteger(id) || id < 0) {
      throw new ContextCleanerError('invalid-selection', `invalid unit id: ${String(id)}`)
    }
    if (seen.has(id)) continue
    seen.add(id)
    unique.push(id)
  }
  const units = new Map(flattenUnits(buildView(state)).map(unit => [unit.id, unit]))
  const selected = new Set()
  for (const id of unique) {
    const unit = units.get(id)
    if (unit === undefined || unit.selectable !== true) {
      throw new ContextCleanerError('invalid-selection', `unit ${id} is not selectable`)
    }
    for (const seq of unit.seqs) selected.add(seq)
  }
  return { ...planSeqs(state, selected), removedUnits: unique.length }
}

/**
 * Build the empty-developer replacement tuples for one apply pass.
 * @param runs - contiguous runs from `planSeqs`.
 * @param state - projection state at the plan's cut.
 * @param newId - message id factory, injectable for tests.
 */
export function buildReplacementInputs(runs, state, newId = randomUUID) {
  return runs.map((run) => {
    const first = state.nodes.find(node => node.seq === run.startSeq)
    const turn = first === undefined || first.turn === null ? state.lastTurn : first.turn
    const step = first === undefined || first.turn === null ? state.lastStep : first.step
    return [
      'developer/message',
      {
        turn,
        step,
        message: {
          id: newId(),
          role: 'developer',
          content: [],
          source: { kind: 'context-cleaner' },
        },
      },
      {
        surfaceOp: { op: 'replace', startSeq: run.startSeq, endSeq: run.endSeq },
        sourceEventSeqs: [...run.seqs],
      },
    ]
  })
}
