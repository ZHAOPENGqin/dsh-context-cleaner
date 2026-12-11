/**
 * Host half of the context-cleaner bundle: registers the host-only session
 * projection and the authenticated panel route.
 */

import { contextCleanerProjection } from './context-projection.js'
import { createContextCleanerHandler } from './context-route.js'

export const inject = ['connection', 'sessionProjections', 'sessions', 'agents']

export async function apply(ctx) {
  const projection = await ctx.sessionProjections.register(contextCleanerProjection)
  const handler = createContextCleanerHandler({
    agents: ctx.agents,
    sessions: ctx.sessions,
    projection,
    logger: ctx.logger('context-cleaner'),
  })
  ctx.effect(() => ctx.connection.fetch.register({
    path: '/api/context-cleaner',
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: handler.fetch,
  }), 'context-cleaner: route')
}