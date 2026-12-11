/**
 * Host-only session projection: folds the context-cleaner state from committed
 * session events. No client `wire` block; the route reads `stateOf(session)`.
 */

import { createInitialState, applyEvent, isContextState } from './context-core.js'

export const CONTEXT_CLEANER_KEY = 'contextCleaner'

export const contextCleanerProjection = {
  key: CONTEXT_CLEANER_KEY,
  stateSchema: {
    parse(value) {
      if (!isContextState(value)) throw new TypeError('invalid context-cleaner projection state')
      return value
    },
  },
  init: () => createInitialState(),
  apply: applyEvent,
  stateVersion: 1,
}