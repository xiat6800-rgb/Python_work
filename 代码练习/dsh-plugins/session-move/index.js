/**
 * Host half of the "move session to workspace" bundle.
 *
 * DSH stores a Session's original project directory in its immutable
 * SessionHeader, and Workspace membership is validated against that header, so
 * an existing Session can never be re-homed in place. This plugin therefore
 * performs a copy move: it creates a new Session in the target Workspace with
 * the source log copied through the supported fork-seed mechanism, attaches the
 * copy to that Workspace, archives the source Session, and — when the caller
 * asks for it — permanently removes the source log so repeated moves do not
 * accumulate archived generations.
 *
 * The browser half (`client.js`) adds the sidebar row menu entry and the
 * picker dialog, and calls `POST /api/local/session-move` on this route.
 *
 * The route uses `ctx.connection.fetch.register`, so the Host/Origin check and
 * the browser session cookie are already enforced by Connection; a same-origin
 * custom header additionally blocks cross-site form posts.
 */

import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'

/** The connection service owns authentication for `/api` requests. */
export const inject = ['connection']

const ROUTE = '/api/local/session-move'

/** Same-origin custom header, so a cross-site page cannot forge the request. */
const ACTION_HEADER = 'x-dsh-local-action'
const ACTION = 'session-move'

const MAX_BODY_BYTES = 64 * 1024

const SAFE_ID = /^[A-Za-z0-9._-]{1,128}$/

/** How long an identical completed move answers a retry with the same result. */
const RECENT_RESULT_TTL_MS = 15_000

/** Serialize moves per source Session and deduplicate double submissions. */
const activeMoves = new Set()
const recentResults = new Map()

/** A refusal raised while the move request is being validated. */
class MoveRefusal extends Error {
  /**
   * @param {string} code - stable machine-readable refusal code.
   * @param {string} message - user-facing explanation.
   * @param {Record<string, unknown>} [details] - optional extra fields for the caller.
   */
  constructor(code, message, details = {}) {
    super(message)
    this.name = 'MoveRefusal'
    this.code = code
    this.details = details
  }
}

function json(status, value) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

function failure(code, message, details = {}) {
  return { ok: false, code, message, ...details }
}

async function readJson(request) {
  const text = await request.text()
  if (text.length > MAX_BODY_BYTES) throw new MoveRefusal('bad-request', 'Request body is too large.')
  if (text.length === 0) return {}
  try {
    return JSON.parse(text)
  } catch {
    throw new MoveRefusal('bad-request', 'Request body is not valid JSON.')
  }
}

async function directoryExists(target) {
  try {
    return (await fs.stat(target)).isDirectory()
  } catch {
    return false
  }
}

/** DSH data root, overridable by the row config for tests and non-default installs. */
function dshHome(config) {
  if (typeof config?.home === 'string' && config.home.length > 0) return config.home
  if (typeof process.env.DSH_HOME === 'string' && process.env.DSH_HOME.length > 0) return process.env.DSH_HOME
  return path.join(homedir(), '.dsh')
}

function sessionsRoot(config) {
  if (typeof config?.sessionsRoot === 'string' && config.sessionsRoot.length > 0) return config.sessionsRoot
  return path.join(dshHome(config), 'sessions')
}

function projectionCacheDir(config) {
  if (typeof config?.projectionCacheDir === 'string' && config.projectionCacheDir.length > 0) {
    return config.projectionCacheDir
  }
  return path.join(dshHome(config), 'storages', 'session_projcache', 'sessions')
}

/** Ask the composed providers whether any work still runs for this Session. */
async function probeActivity(ctx, sessionId) {
  if (typeof ctx.waterfall !== 'function') return []
  try {
    const activity = await ctx.waterfall('workspace/session-activity', { sessionId }, () => Promise.resolve([]))
    return Array.isArray(activity) ? activity : []
  } catch (error) {
    console.warn('[session-move] activity probe failed:', error)
    return []
  }
}

function kindsOf(activity) {
  return [...new Set(activity.map(entry => (
    entry && typeof entry.kind === 'string' ? entry.kind : 'work'
  )))]
}

/**
 * Whether the durable log contains an open turn. A move only copies and closes
 * a balanced log; a running turn would need synthetic fork closers, so it is
 * refused and the user is asked to stop first.
 *
 * @param {readonly { type: string }[]} events - the durable log.
 * @returns {boolean} whether a `turn/start` has no matching `turn/end`.
 */
function hasOpenTurn(events) {
  let open = false
  for (const event of events) {
    if (event.type === 'turn/start') open = true
    else if (event.type === 'turn/end') open = false
  }
  return open
}

/**
 * Build the child Session seed from the source log.
 *
 * This mirrors `buildForkSeed` for a balanced log: the complete source prefix,
 * the inherited seed marker, and the exact inherited prefix length. A balanced
 * log needs no synthetic closers.
 *
 * @param {readonly { type: string, seq: number, time: number }[]} events - the durable source log.
 * @returns {{ seed: readonly object[] | null, inheritedEventCount: number | null }} seed data.
 * @throws {MoveRefusal} when the log is mid-turn.
 */
function buildMoveSeed(events) {
  if (events.length === 0) return { seed: null, inheritedEventCount: null }
  if (hasOpenTurn(events)) {
    throw new MoveRefusal('session-active', 'The session is inside a running turn. Stop it before moving.', { kinds: ['turn'] })
  }
  const last = events[events.length - 1]
  const endSeed = {
    type: 'session/end-seed',
    seq: last.seq + 1,
    time: last.time,
    data: { inherited: true },
  }
  return { seed: [...events, endSeed], inheritedEventCount: events.length }
}

/** Dispose an observation lease without letting a test double break the path. */
function releaseObservation(observation) {
  try {
    const dispose = observation && observation[Symbol.dispose]
    if (typeof dispose === 'function') dispose.call(observation)
  } catch (error) {
    console.warn('[session-move] observation release failed:', error)
  }
}

/**
 * Compose the child Agent's preset exactly as the Session controller does:
 * resolve the source's preset (or the configured default), then mount it into
 * the unpublished Agent scope.
 *
 * @param {object} ctx - Host context.
 * @param {string | undefined} presetId - source Session's recorded preset.
 * @returns {Promise<{ agentPreset?: string, setup?: (agentCtx: object) => Promise<void> }>} composition.
 */
async function composePreset(ctx, presetId) {
  const presets = ctx.get('agentPresets')
  if (presets === undefined || typeof presets.resolve !== 'function'
    || typeof presets.mount !== 'function') return {}
  try {
    const resolved = await presets.resolve(presetId)
    const id = resolved && typeof resolved.id === 'string' ? resolved.id : presetId
    if (id === undefined) return {}
    return {
      agentPreset: id,
      setup: async (agentCtx) => { await presets.mount(agentCtx, id) },
    }
  } catch (error) {
    console.warn('[session-move] preset composition failed; using the default composition:', error)
    return {}
  }
}

/** Remove stale entries from the short-lived retry cache. */
function pruneRecentResults(now = Date.now()) {
  for (const [key, entry] of recentResults) {
    if (now - entry.at > RECENT_RESULT_TTL_MS) recentResults.delete(key)
  }
  while (recentResults.size > 32) {
    const oldest = recentResults.keys().next().value
    if (oldest === undefined) break
    recentResults.delete(oldest)
  }
}

/**
 * Locate and delete every stored `<sessionsRoot>/<project>/<sessionId>` directory
 * plus the Session's projection-cache entry.
 *
 * The path is built only from the validated Session id and directory entries
 * read below the configured root, and each candidate must stay inside that root.
 *
 * @param {object} config - plugin row config with optional path overrides.
 * @param {string} sessionId - validated Session id.
 * @returns {Promise<{ removed: string[] }>} the removed directories.
 */
async function removeSessionArtifacts(config, sessionId) {
  const root = path.resolve(sessionsRoot(config))
  const removed = []
  let projects = []
  try {
    projects = await fs.readdir(root, { withFileTypes: true })
  } catch {
    return { removed }
  }
  for (const project of projects) {
    if (!project.isDirectory()) continue
    const candidate = path.resolve(root, project.name, sessionId)
    if (!candidate.startsWith(root + path.sep)) continue
    try {
      const info = await fs.stat(candidate)
      if (!info.isDirectory()) continue
    } catch {
      continue
    }
    await fs.rm(candidate, { recursive: true, force: true })
    removed.push(candidate)
  }
  if (removed.length > 0) {
    try {
      await fs.rm(path.join(projectionCacheDir(config), `${sessionId}.json`), { force: true })
    } catch (error) {
      console.warn('[session-move] projection cache cleanup failed:', error)
    }
  }
  return { removed }
}

/**
 * Drop every registry reference to a Session whose log was just removed:
 * unarchive it, detach it from each Workspace account, and tell the browser
 * roster. Every step is best effort; the log is already gone.
 *
 * @param {object} ctx - Host context.
 * @param {object} registry - Workspace registry.
 * @param {string} sessionId - removed Session id.
 */
async function forgetSession(ctx, registry, sessionId) {
  try {
    await registry.unarchiveSession(sessionId)
  } catch (error) {
    console.warn('[session-move] unarchive after removal failed:', error)
  }
  if (typeof registry.list === 'function') {
    for (const workspace of registry.list()) {
      try {
        if (Array.isArray(workspace.sessionIds) && workspace.sessionIds.includes(sessionId)) {
          await workspace.detachSession(sessionId)
        }
      } catch (error) {
        console.warn('[session-move] detach after removal failed:', error)
      }
    }
  }
  try {
    ctx.emit('api-session/removed', sessionId)
  } catch (error) {
    console.warn('[session-move] roster notification failed:', error)
  }
}

/**
 * Copy one Session into a target Workspace, archive the source, and optionally
 * remove the source log after the copy is safely attached.
 *
 * @param {object} ctx - Host context.
 * @param {object} config - plugin row config.
 * @param {string} sessionId - source Session id.
 * @param {string} workspaceId - target Workspace id.
 * @param {boolean} deleteSource - remove the source log after a successful archive.
 * @returns {Promise<object>} result payload.
 */
async function performMove(ctx, config, sessionId, workspaceId, deleteSource) {
  const registry = ctx.get('workspaceRegistry')
  if (registry === undefined || typeof registry.get !== 'function' || typeof registry.list !== 'function') {
    return failure('unavailable', 'The Workspace registry is not available in this Host.')
  }
  const target = registry.get(workspaceId)
  if (target === undefined) {
    return failure('workspace-not-found', 'The target Workspace no longer exists.')
  }
  if (!(await directoryExists(target.path))) {
    return failure('workspace-missing', `The target Workspace directory does not exist: ${target.path}`)
  }
  if (target.sessionIds.includes(sessionId)) {
    return { ok: true, already: true, sessionId, workspaceId, workspaceTitle: target.title }
  }

  const agents = ctx.get('agents')
  const liveAgent = agents !== undefined && typeof agents.get === 'function' ? agents.get(sessionId) : undefined
  if (liveAgent !== undefined && liveAgent.status === 'running') {
    return failure('session-active', 'The session is still running. Stop it before moving.', { kinds: ['turn'] })
  }
  const activity = await probeActivity(ctx, sessionId)
  if (activity.length > 0) {
    const kinds = kindsOf(activity)
    return failure(
      'session-active',
      `The session still has unfinished work (${kinds.join(', ')}). Stop it before moving.`,
      { kinds },
    )
  }

  const query = ctx.get('sessionQuery')
  if (query === undefined || typeof query.observeSession !== 'function') {
    return failure('unavailable', 'The Session query service is not available in this Host.')
  }

  let observation
  try {
    observation = await query.observeSession(sessionId)
  } catch (error) {
    if (error && error.code === 'SESSION_QUERY_SESSION_NOT_FOUND') {
      return failure('session-not-found', 'The session no longer exists in this Host.')
    }
    return failure('observe-failed', `Could not read the session log: ${String(error && error.message ? error.message : error)}`)
  }

  try {
    const header = observation.header
    if (header.origin === 'subagent') {
      return failure('unsupported', 'Subagent sessions cannot be moved between Workspaces.')
    }
    const events = observation.events
    let seedData
    try {
      seedData = buildMoveSeed(events)
    } catch (error) {
      if (error instanceof MoveRefusal) return failure(error.code, error.message, error.details)
      throw error
    }
    const projectedPreset = observation.projections && observation.projections.values
      ? observation.projections.values.agentPreset
      : undefined
    const presetId = projectedPreset ?? header.agentPreset
    const composition = await composePreset(ctx, presetId)

    const defaults = ctx.get('agentDefaultModel')
    const agentOptions = defaults === undefined || typeof defaults.currentSelection !== 'function'
      ? undefined
      : {
        get provider() { return defaults.currentSelection().provider },
        get model() { return defaults.currentSelection().model },
        get reasoningEffort() { return defaults.currentSelection().reasoningEffort },
      }

    if (agents === undefined || typeof agents.create !== 'function') {
      return failure('unavailable', 'The Agent registry is not available in this Host.')
    }

    const childId = `session-${randomUUID()}`
    try {
      await agents.create({
        sessionId: childId,
        ...(seedData.seed === null
          ? {}
          : { seed: seedData.seed, inheritedEventCount: seedData.inheritedEventCount }),
        meta: {
          cwd: target.path,
          ...(seedData.seed === null ? {} : { isSeeded: true }),
          ...(composition.agentPreset === undefined ? {} : { agentPreset: composition.agentPreset }),
        },
        ...(agentOptions === undefined ? {} : { agentOptions }),
        ...(composition.setup === undefined ? {} : { setup: composition.setup }),
      })
    } catch (error) {
      console.warn('[session-move] copy creation failed:', error)
      return failure('copy-failed', `Could not create the copy: ${String(error && error.message ? error.message : error)}`)
    }

    try {
      await target.attachSession(childId)
    } catch (error) {
      console.warn('[session-move] attach failed:', error)
      return failure(
        'attach-failed',
        `The copy was created but could not join the target Workspace: ${String(error && error.message ? error.message : error)}`,
        { childSessionId: childId },
      )
    }

    if (Array.isArray(registry.pinnedSessionIds) && registry.pinnedSessionIds.includes(sessionId)) {
      try {
        await registry.pinSession(childId)
      } catch (error) {
        console.warn('[session-move] pin copy failed:', error)
      }
    }

    let archived = false
    try {
      await registry.archiveSession(sessionId)
      archived = true
    } catch (error) {
      console.warn('[session-move] archiving the source failed:', error)
    }

    let deleted = false
    let deleteError
    if (deleteSource) {
      if (!archived) {
        deleteError = 'archive-failed'
      } else {
        const status = agents !== undefined && typeof agents.get === 'function'
          ? agents.get(sessionId)?.status
          : undefined
        const remaining = await probeActivity(ctx, sessionId)
        if (status === 'running' || remaining.length > 0) {
          deleteError = 'session-active'
        } else {
          try {
            const removal = await removeSessionArtifacts(config, sessionId)
            if (removal.removed.length === 0) {
              deleteError = 'not-found'
            } else {
              deleted = true
              await forgetSession(ctx, registry, sessionId)
            }
          } catch (error) {
            console.warn('[session-move] removing the source failed:', error)
            deleteError = String(error && error.message ? error.message : error)
          }
        }
      }
    }

    return {
      ok: true,
      sessionId: childId,
      sourceSessionId: sessionId,
      workspaceId,
      workspaceTitle: target.title,
      archived,
      deleted,
      ...(deleteError === undefined ? {} : { deleteError }),
      copiedEvents: events.length,
    }
  } finally {
    releaseObservation(observation)
  }
}

/**
 * Move one Session with per-source serialization and a short-lived retry cache.
 * A concurrent request for the same source is refused as busy; an identical
 * request repeated after success returns that earlier result, so a double
 * submission or a retried request cannot create a second copy.
 *
 * @param {object} ctx - Host context.
 * @param {object} config - plugin row config.
 * @param {string} sessionId - source Session id.
 * @param {string} workspaceId - target Workspace id.
 * @param {boolean} deleteSource - remove the source log after a successful archive.
 * @returns {Promise<object>} result payload.
 */
async function moveSession(ctx, config, sessionId, workspaceId, deleteSource) {
  const key = `${sessionId}\u0000${workspaceId}\u0000${deleteSource ? '1' : '0'}`
  pruneRecentResults()
  const recent = recentResults.get(key)
  if (recent !== undefined) return { ...recent.value, cached: true }
  if (activeMoves.has(sessionId)) {
    return failure('busy', 'This session is already being moved. Wait for the current move to finish.')
  }
  activeMoves.add(sessionId)
  try {
    const result = await performMove(ctx, config, sessionId, workspaceId, deleteSource)
    if (result.ok) {
      recentResults.set(key, { at: Date.now(), value: result })
      pruneRecentResults()
    }
    return result
  } finally {
    activeMoves.delete(sessionId)
  }
}

export function apply(ctx, config = {}) {
  const route = {
    path: ROUTE,
    methods: ['POST'],
    requestBody: 'buffered',
    async fetch(request) {
      try {
        if (request.headers.get(ACTION_HEADER) !== ACTION) {
          return json(403, failure('bad-request', 'Missing the local action header.'))
        }
        const body = await readJson(request)
        const sessionId = body && body.sessionId
        const workspaceId = body && body.workspaceId
        const deleteSource = body && body.deleteSource
        if (typeof sessionId !== 'string' || !SAFE_ID.test(sessionId)) {
          return json(400, failure('bad-session-id', 'The session id is not valid.'))
        }
        if (typeof workspaceId !== 'string' || !SAFE_ID.test(workspaceId)) {
          return json(400, failure('bad-workspace-id', 'The workspace id is not valid.'))
        }
        if (deleteSource !== undefined && typeof deleteSource !== 'boolean') {
          return json(400, failure('bad-request', 'deleteSource must be a boolean.'))
        }
        const result = await moveSession(ctx, config, sessionId, workspaceId, deleteSource === true)
        return json(result.ok ? 200 : 409, result)
      } catch (error) {
        if (error instanceof MoveRefusal) return json(400, failure(error.code, error.message, error.details))
        console.warn('[session-move] request failed:', error)
        return json(500, failure('internal', String(error && error.message ? error.message : error)))
      }
    },
  }

  ctx.effect(() => {
    const dispose = ctx.connection.fetch.register(route)
    return () => {
      if (typeof dispose === 'function') void dispose()
    }
  }, 'session-move: route')
}
