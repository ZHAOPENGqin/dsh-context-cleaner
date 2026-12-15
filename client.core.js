window.__ModuleLoader__.load({
  id: 'dsh-context-cleaner',
  chunk: 'client.core.js',
  factory() {
    const DEFAULT_MODE = 'simple'
    const DEFAULT_ORDER = 'asc'
    const MODE_KEY = 'dsh-context-cleaner.mode'
    const ORDER_KEY = 'dsh-context-cleaner.order'
    const MODES = ['simple', 'full']
    const ORDERS = ['asc', 'desc']

    const HELP_KINDS = {
      'agent-instructions': 'memory',
      'runtime-context': 'runtime',
      'skill-catalog': 'skills',
      'time-context': 'time',
    }

    /** Read a remembered value, falling back when storage is unavailable or holds an unknown value. */
    function readPreference(storage, key, allowed, fallback) {
      try {
        const value = storage?.getItem?.(key)
        return allowed.includes(value) ? value : fallback
      } catch {
        return fallback
      }
    }

    /** Remember a value; a failing storage is ignored. */
    function writePreference(storage, key, value) {
      try {
        storage?.setItem?.(key, value)
      } catch {
        /* preferences are best-effort */
      }
    }

    /** Read the remembered display mode. */
    function readMode(storage) {
      return readPreference(storage, MODE_KEY, MODES, DEFAULT_MODE)
    }

    /** Read the remembered turn order. */
    function readOrder(storage) {
      return readPreference(storage, ORDER_KEY, ORDERS, DEFAULT_ORDER)
    }

    /** Toggle one unit id without mutating the previous set. */
    function toggleUnit(selected, unitId) {
      const next = new Set(selected)
      if (next.has(unitId)) next.delete(unitId)
      else next.add(unitId)
      return next
    }

    /** Select every selectable unit. */
    function selectAll(units) {
      const next = new Set()
      for (const unit of units) {
        if (unit.selectable === true) next.add(unit.id)
      }
      return next
    }

    /** An empty selection. */
    function clearSelection() {
      return new Set()
    }

    /** Count selected units and sum their estimates. */
    function summarizeSelection(units, selected) {
      let count = 0
      let tokens = 0
      for (const unit of units) {
        if (!selected.has(unit.id)) continue
        count += 1
        tokens += Number.isFinite(unit.tokens) ? unit.tokens : 0
      }
      return { count, tokens }
    }

    /** Format an approximate token count. */
    function formatTokens(tokens) {
      return tokens < 1000 ? String(tokens) : `${(tokens / 1000).toFixed(1)}k`
    }

    /** Keep only selected ids that are still present and selectable. */
    function mergeSelection(previous, units) {
      const available = new Set(units.filter(unit => unit.selectable === true).map(unit => unit.id))
      const next = new Set()
      for (const id of previous) {
        if (available.has(id)) next.add(id)
      }
      return next
    }

    /** Flatten the panel view into one unit list. */
    function flattenUnits(view) {
      const units = []
      if (view?.systemPrompt) units.push(view.systemPrompt)
      units.push(...(view?.sessionUnits ?? []))
      for (const turn of view?.turns ?? []) units.push(...(turn.units ?? []))
      return units
    }

    /** Whether the view has any unit the user can manage (system prompt excluded). */
    function hasManageableUnits(view) {
      if ((view?.sessionUnits ?? []).length > 0) return true
      for (const turn of view?.turns ?? []) {
        if ((turn.units ?? []).length > 0) return true
      }
      return false
    }

    /**
     * Summarize a branch cut: what the new session keeps and what stays behind.
     * @param view - panel view from the route `list` action
     * @param cut - the turn whose `turn/end` is the inclusive cut point
     * @returns counts and token estimates for both sides
     */
    function summarizeBranch(view, cut) {
      const turns = view?.turns ?? []
      let lastTurn = cut.turn
      let keptMessages = 0
      let keptTokens = 0
      let leftTurns = 0
      let leftTokens = 0
      for (const turn of turns) {
        lastTurn = Math.max(lastTurn, turn.turn)
        const units = turn.units ?? []
        const tokens = units.reduce((sum, unit) => sum + (unit.tokens ?? 0), 0)
        if (turn.turn <= cut.turn) {
          keptMessages += units.length
          keptTokens += tokens
        } else {
          leftTurns += 1
          leftTokens += tokens
        }
      }
      return { cutTurn: cut.turn, lastTurn, keptMessages, keptTokens, leftTurns, leftTokens }
    }

    /** Map a fork failure code to its locale key. */
    function branchErrorKey(code) {
      if (code === 'session/fork-unavailable') return 'branch.error.unavailable'
      if (code === 'session/migration-required') return 'branch.error.migration'
      return 'branch.error.failed'
    }

    /** Turns in display order; ascending keeps the given array. */
    function sortTurns(turns, order) {
      return order === 'desc' ? [...turns].reverse() : turns
    }

    /** Index of the last displayed turn that enters the new session, or -1. */
    function cutIndex(displayedTurns, cutTurn) {
      let index = -1
      displayedTurns.forEach((turn, position) => {
        if (turn.turn <= cutTurn) index = position
      })
      return index
    }

    /** Merge the question and the reply of one turn into one selectable group. */
    function groupTurnUnits(turn) {
      const units = turn.units ?? []
      const user = units.find(unit => unit.kind === 'user')
      const reply = units.find(unit => unit.kind === 'assistant')
      return {
        ids: units.map(unit => unit.id),
        tokens: units.reduce((sum, unit) => sum + (unit.tokens ?? 0), 0),
        text: user?.text ?? '',
        replyText: reply?.text ?? '',
        stepCount: reply?.stepCount ?? 0,
        toolCount: reply?.toolCount ?? 0,
        toolTokens: reply?.toolTokens ?? 0,
        selectable: units.length > 0 && units.every(unit => unit.selectable === true),
      }
    }

    /** Select or clear every unit of one group as a whole. */
    function toggleGroup(selected, ids) {
      const next = new Set(selected)
      const whole = ids.every(id => next.has(id))
      for (const id of ids) {
        if (whole) next.delete(id)
        else next.add(id)
      }
      return next
    }

    /** Drop the surviving half of any turn whose group is no longer complete. */
    function dropPartialGroups(selected, turns) {
      const next = new Set(selected)
      for (const turn of turns ?? []) {
        const ids = (turn.units ?? []).map(unit => unit.id)
        const present = ids.filter(id => next.has(id))
        if (present.length === 0 || present.length === ids.length) continue
        for (const id of present) next.delete(id)
      }
      return next
    }

    /** Help entry keys for the context kinds present, in order of first appearance. */
    function helpEntriesFor(units) {
      const keys = []
      for (const unit of units) {
        const key = unit.kind === 'compaction' ? 'compaction' : HELP_KINDS[unit.sourceKind] ?? 'context'
        if (!keys.includes(key)) keys.push(key)
      }
      return keys
    }

    return {
      DEFAULT_MODE,
      DEFAULT_ORDER,
      MODE_KEY,
      ORDER_KEY,
      readPreference,
      writePreference,
      readMode,
      readOrder,
      sortTurns,
      cutIndex,
      groupTurnUnits,
      toggleGroup,
      dropPartialGroups,
      helpEntriesFor,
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
    }
  },
})
