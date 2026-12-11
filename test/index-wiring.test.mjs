import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, inject } from '../index.js'

test('apply registers the projection and the authenticated route', async () => {
  const routes = []
  let disposed = 0
  let registered
  let cleanup
  const ctx = {
    connection: {
      fetch: {
        register(route) {
          routes.push(route)
          return async () => { disposed += 1 }
        },
      },
    },
    sessionProjections: {
      async register(definition) {
        registered = definition
        return { stateOf: () => ({}) }
      },
    },
    sessions: { flush: async () => true },
    agents: { get: () => undefined },
    logger: () => ({ warn() {}, debug() {} }),
    effect(callback) {
      cleanup = callback()
      return cleanup
    },
  }

  await apply(ctx)

  assert.deepEqual(inject, ['connection', 'sessionProjections', 'sessions', 'agents'])
  assert.equal(registered.key, 'contextCleaner')
  assert.equal(routes.length, 1)
  assert.equal(routes[0].path, '/api/context-cleaner')
  assert.deepEqual(routes[0].methods, ['POST'])
  assert.equal(routes[0].requestBody, 'buffered')
  assert.equal(typeof routes[0].fetch, 'function')
  assert.equal(typeof cleanup, 'function')
  assert.equal(disposed, 0)
})