// Offline test for the session-move plugin's Host half.
// Runs the real `apply()` against a fake Cordis context and a throwaway
// directory, so no real session or Workspace is touched.
// Usage: node test/host.test.mjs
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const PLUGIN = pathToFileURL(path.resolve(HERE, '..', 'index.js')).href

const TARGET_ID = 'workspace-target'
const OTHER_ID = 'workspace-other'

let passed = 0
let failed = 0
async function check(name, fn) {
  try {
    await fn()
    passed++
    console.log(`PASS ${name}`)
  } catch (error) {
    failed++
    console.log(`FAIL ${name}: ${error.message}`)
  }
}

const ROOT = await fs.mkdtemp(path.join(tmpdir(), 'dsh-session-move-test-'))
const TARGET_DIR = path.join(ROOT, 'target-project')
await fs.mkdir(TARGET_DIR, { recursive: true })

const EVENTS = [
  { type: 'turn/start', seq: 0, time: 1000, data: { turn: 1 } },
  { type: 'user/message', seq: 1, time: 1001, data: { message: { role: 'user' } } },
  { type: 'turn/end', seq: 2, time: 1002, data: { turn: 1, reason: { kind: 'completed' } } },
]

function request({ sessionId, workspaceId = TARGET_ID, deleteSource, header = 'session-move', body } = {}) {
  const headers = { 'content-type': 'application/json' }
  if (header !== null) headers['x-dsh-local-action'] = header
  return new Request('http://127.0.0.1:52836/api/local/session-move', {
    method: 'POST',
    headers,
    body: body === undefined
      ? JSON.stringify({ sessionId, workspaceId, ...(deleteSource === undefined ? {} : { deleteSource }) })
      : body,
  })
}

async function exists(target) {
  try {
    await fs.stat(target)
    return true
  } catch {
    return false
  }
}

/**
 * Build one isolated fake Host. Every call gets a unique source Session id so
 * the plugin's module-level short-lived retry cache cannot leak between tests.
 */
async function install(overrides = {}) {
  const sessionId = overrides.sessionId ?? `session-${randomUUID()}`
  const home = path.join(ROOT, `home-${randomUUID().slice(0, 8)}`)
  const sessionsRoot = path.join(home, 'sessions')
  const projectionCacheDir = path.join(home, 'storages', 'session_projcache', 'sessions')
  const sessionDir = path.join(sessionsRoot, '--project--', sessionId)
  const cacheFile = path.join(projectionCacheDir, `${sessionId}.json`)
  if (overrides.createArtifacts !== false) {
    await fs.mkdir(sessionDir, { recursive: true })
    await fs.writeFile(path.join(sessionDir, 'session.v4.jsonl.zstd'), 'fake-log')
    await fs.mkdir(projectionCacheDir, { recursive: true })
    await fs.writeFile(cacheFile, '{}')
  }

  const calls = {
    route: null,
    created: [],
    attached: [],
    archived: [],
    unarchived: [],
    detached: [],
    pinned: [],
    mounted: [],
    emitted: [],
    disposed: 0,
  }
  const target = {
    id: TARGET_ID,
    path: overrides.targetPath ?? TARGET_DIR,
    title: 'Target project',
    sessionIds: overrides.targetSessions ?? [],
    async attachSession(id) {
      calls.attached.push(id)
      target.sessionIds.push(id)
    },
  }
  const sourceWorkspace = {
    id: OTHER_ID,
    path: path.join(ROOT, 'source-project'),
    title: 'Source project',
    sessionIds: [sessionId],
    async attachSession() {},
    async detachSession(id) { calls.detached.push(id) },
  }
  const registry = {
    get: id => (id === TARGET_ID ? target : undefined),
    list: () => [target, sourceWorkspace],
    pinnedSessionIds: overrides.pinned ?? [],
    async archiveSession(id) {
      calls.archived.push(id)
      if (overrides.archiveFails) throw new Error('archive refused')
    },
    async pinSession(id) { calls.pinned.push(id) },
    async unarchiveSession(id) { calls.unarchived.push(id) },
  }

  const events = overrides.events ?? EVENTS
  const observation = {
    source: 'prepared',
    header: { id: sessionId, cwd: path.join(ROOT, 'source-project'), ...(overrides.header ?? {}) },
    inheritedEventCount: 0,
    events,
    cursor: events.length === 0 ? -1 : events[events.length - 1].seq,
    projections: { values: { agentPreset: overrides.preset ?? 'preset-standard' } },
    [Symbol.dispose]() { calls.disposed++ },
  }

  const agents = overrides.agents ?? {
    get: () => undefined,
    async create(options) {
      calls.created.push(options)
      return { agent: { id: options.sessionId } }
    },
  }

  let activityIndex = 0
  const services = new Map([
    ['workspaceRegistry', registry],
    ['agents', agents],
    ['sessionQuery', {
      async observeSession(id) {
        if (id !== sessionId || overrides.sessionMissing) {
          const error = new Error('session not found')
          error.code = 'SESSION_QUERY_SESSION_NOT_FOUND'
          throw error
        }
        return observation
      },
    }],
    ['agentPresets', overrides.presets ?? {
      async resolve(id) { return { id: id ?? 'preset-standard' } },
      async mount(_ctx, id) { calls.mounted.push(id) },
    }],
    ['agentDefaultModel', {
      currentSelection: () => ({ provider: 'deepseek-account', model: 'deepseek-chat', reasoningEffort: 'medium' }),
    }],
  ])
  const ctx = {
    get: name => services.get(name),
    waterfall: async () => {
      const queue = overrides.waterfalls
      if (queue === undefined) return []
      return queue[activityIndex++] ?? []
    },
    emit(name, payload) { calls.emitted.push([name, payload]) },
    effect(fn) { fn(); return () => {} },
    connection: {
      fetch: {
        register(route) {
          calls.route = route
          return async () => {}
        },
      },
    },
  }

  const { apply } = await import(PLUGIN)
  apply(ctx, { sessionsRoot, projectionCacheDir })
  assert.ok(calls.route, 'route registered')
  assert.equal(calls.route.path, '/api/local/session-move')
  assert.deepEqual(calls.route.methods, ['POST'])

  return {
    sessionId, sessionDir, cacheFile, target, calls, ctx,
    fetch: options => calls.route.fetch(request({ sessionId, ...options })),
  }
}

/* ------------------------------------------------------------- happy path */

await check('copies the log, attaches, archives, and deletes the source', async () => {
  const { fetch, calls, target, sessionDir, cacheFile, sessionId } = await install()
  const response = await fetch({ deleteSource: true })
  assert.equal(response.status, 200)
  const body = await response.json()
  assert.equal(body.ok, true)
  assert.equal(body.archived, true)
  assert.equal(body.deleted, true)
  assert.equal(body.deleteError, undefined)
  assert.equal(body.copiedEvents, EVENTS.length)
  assert.match(body.sessionId, /^session-/)

  const created = calls.created[0]
  assert.equal(created.sessionId, body.sessionId)
  assert.equal(created.meta.cwd, target.path)
  assert.equal(created.meta.isSeeded, true)
  assert.equal(created.meta.agentPreset, 'preset-standard')
  assert.equal(created.inheritedEventCount, EVENTS.length)
  assert.equal(created.seed.length, EVENTS.length + 1)
  assert.equal(created.seed.at(-1).type, 'session/end-seed')
  assert.equal(created.seed.at(-1).seq, EVENTS.length)

  await created.setup({})
  assert.deepEqual(calls.mounted, ['preset-standard'])

  assert.deepEqual(calls.attached, [body.sessionId])
  assert.deepEqual(calls.archived, [sessionId])
  assert.equal(await exists(sessionDir), false, 'source session dir removed')
  assert.equal(await exists(cacheFile), false, 'source projection cache removed')
  assert.deepEqual(calls.unarchived, [sessionId])
  assert.deepEqual(calls.detached, [sessionId])
  assert.deepEqual(calls.emitted, [['api-session/removed', sessionId]])
  assert.equal(calls.disposed, 1, 'observation released')
})

await check('keeps the source archived when deleteSource is false', async () => {
  const { fetch, calls, sessionDir, cacheFile, sessionId } = await install()
  const response = await fetch({ deleteSource: false })
  assert.equal(response.status, 200)
  const body = await response.json()
  assert.equal(body.archived, true)
  assert.equal(body.deleted, false)
  assert.equal(body.deleteError, undefined)
  assert.equal(await exists(sessionDir), true, 'source session dir kept')
  assert.equal(await exists(cacheFile), true, 'source cache kept')
  assert.deepEqual(calls.unarchived, [])
  assert.deepEqual(calls.detached, [])
  assert.deepEqual(calls.emitted, [])
  assert.deepEqual(calls.archived, [sessionId])
})

await check('defaults to keeping the source when deleteSource is omitted', async () => {
  const { fetch, sessionDir } = await install()
  const response = await fetch({})
  const body = await response.json()
  assert.equal(body.deleted, false)
  assert.equal(await exists(sessionDir), true)
})

await check('passes the default model route as live agent options', async () => {
  const { fetch, calls } = await install()
  await fetch({ deleteSource: false })
  const options = calls.created[0].agentOptions
  assert.equal(options.provider, 'deepseek-account')
  assert.equal(options.model, 'deepseek-chat')
  assert.equal(options.reasoningEffort, 'medium')
})

await check('copies a blank session without a seed', async () => {
  const { fetch, calls } = await install({ events: [] })
  const response = await fetch({ deleteSource: false })
  assert.equal(response.status, 200)
  const created = calls.created[0]
  assert.equal(created.seed, undefined)
  assert.equal(created.inheritedEventCount, undefined)
  assert.equal(created.meta.isSeeded, undefined)
})

await check('keeps the pin by pinning the copy', async () => {
  const pinnedId = `session-${randomUUID()}`
  const { fetch, calls } = await install({ sessionId: pinnedId, pinned: [pinnedId] })
  await fetch({ deleteSource: false })
  assert.deepEqual(calls.pinned, [calls.created[0].sessionId])
})

/* ------------------------------------------------------------ delete path */

await check('skips deletion when new activity appears before removal', async () => {
  const { fetch, calls, sessionDir } = await install({ waterfalls: [[], [{ kind: 'job' }]] })
  const response = await fetch({ deleteSource: true })
  assert.equal(response.status, 200)
  const body = await response.json()
  assert.equal(body.archived, true)
  assert.equal(body.deleted, false)
  assert.equal(body.deleteError, 'session-active')
  assert.equal(await exists(sessionDir), true)
  assert.deepEqual(calls.unarchived, [])
})

await check('reports deletion failure when no stored log is found', async () => {
  const { fetch } = await install({ createArtifacts: false })
  const response = await fetch({ deleteSource: true })
  const body = await response.json()
  assert.equal(body.archived, true)
  assert.equal(body.deleted, false)
  assert.equal(body.deleteError, 'not-found')
})

await check('does not delete when archiving the source failed', async () => {
  const { fetch, calls, sessionDir } = await install({ archiveFails: true })
  const response = await fetch({ deleteSource: true })
  const body = await response.json()
  assert.equal(body.ok, true)
  assert.equal(body.archived, false)
  assert.equal(body.deleted, false)
  assert.equal(body.deleteError, 'archive-failed')
  assert.equal(await exists(sessionDir), true)
  assert.deepEqual(calls.unarchived, [])
})

await check('does not delete when the copy cannot be attached', async () => {
  const { fetch, calls, sessionDir, target } = await install()
  target.attachSession = async () => { throw new Error('cwd mismatch') }
  const response = await fetch({ deleteSource: true })
  const body = await response.json()
  assert.equal(body.code, 'attach-failed')
  assert.equal(await exists(sessionDir), true)
  assert.deepEqual(calls.archived, [])
  assert.deepEqual(calls.unarchived, [])
})

/* --------------------------------------------------------------- dedupe */

await check('serializes one source and answers a repeated request from cache', async () => {
  let release
  const gate = new Promise((resolve) => { release = resolve })
  let creates = 0
  const { fetch, ctx } = await install({
    agents: {
      get: () => undefined,
      async create(options) {
        creates += 1
        await gate
        return { agent: { id: options.sessionId } }
      },
    },
  })
  const first = fetch({ deleteSource: true })
  // Let the first request reach agents.create before the second one arrives.
  await new Promise(resolve => setTimeout(resolve, 20))
  const second = await fetch({ deleteSource: true })
  assert.equal(second.status, 409)
  assert.equal((await second.json()).code, 'busy')
  release()
  const firstResponse = await first
  assert.equal(firstResponse.status, 200, 'first request finished')
  const firstBody = await firstResponse.json()
  assert.equal(creates, 1, 'only one copy created')

  // The source log is gone now, but the short-lived retry cache answers.
  const retry = await fetch({ deleteSource: true })
  assert.equal(retry.status, 200)
  const retryBody = await retry.json()
  assert.equal(retryBody.sessionId, firstBody.sessionId)
  assert.equal(retryBody.cached, true)
})

/* ------------------------------------------------------------- refusals */

await check('refuses a running agent', async () => {
  const { fetch } = await install({
    agents: { get: () => ({ status: 'running' }), async create() { throw new Error('unexpected') } },
  })
  const response = await fetch({ deleteSource: true })
  assert.equal(response.status, 409)
  const body = await response.json()
  assert.equal(body.code, 'session-active')
  assert.deepEqual(body.kinds, ['turn'])
})

await check('refuses unfinished activity', async () => {
  const { fetch } = await install({ waterfalls: [[{ kind: 'job' }, { kind: 'subagent' }]] })
  const response = await fetch({ deleteSource: true })
  const body = await response.json()
  assert.equal(body.code, 'session-active')
  assert.deepEqual(body.kinds, ['job', 'subagent'])
})

await check('refuses a log with an open turn', async () => {
  const { fetch } = await install({
    events: [...EVENTS, { type: 'turn/start', seq: 3, time: 1003, data: { turn: 2 } }],
  })
  const response = await fetch({ deleteSource: true })
  assert.equal(response.status, 409)
  assert.equal((await response.json()).code, 'session-active')
})

await check('reports an unknown workspace', async () => {
  const { fetch } = await install()
  const response = await fetch({ workspaceId: 'workspace-nope', deleteSource: true })
  assert.equal(response.status, 409)
  assert.equal((await response.json()).code, 'workspace-not-found')
})

await check('reports a missing workspace directory', async () => {
  const { fetch } = await install({ targetPath: path.join(ROOT, 'does-not-exist') })
  const response = await fetch({ deleteSource: true })
  assert.equal(response.status, 409)
  assert.equal((await response.json()).code, 'workspace-missing')
})

await check('reports an unknown session', async () => {
  const { fetch } = await install({ sessionMissing: true })
  const response = await fetch({ deleteSource: true })
  assert.equal(response.status, 409)
  assert.equal((await response.json()).code, 'session-not-found')
})

await check('refuses a subagent-origin session', async () => {
  const { fetch } = await install({ header: { origin: 'subagent' } })
  const response = await fetch({ deleteSource: true })
  assert.equal(response.status, 409)
  assert.equal((await response.json()).code, 'unsupported')
})

await check('is a no-op when the session already belongs to the target', async () => {
  const { fetch, calls, target, sessionId } = await install()
  target.sessionIds.push(sessionId)
  const response = await fetch({ deleteSource: true })
  const body = await response.json()
  assert.equal(response.status, 200)
  assert.equal(body.already, true)
  assert.equal(body.sessionId, sessionId)
  assert.equal(calls.created.length, 0)
  assert.equal(calls.archived.length, 0)
})

await check('rejects a request without the custom action header', async () => {
  const { fetch, calls } = await install()
  const response = await fetch({ header: null, deleteSource: true })
  assert.equal(response.status, 403)
  assert.equal(calls.created.length, 0)
})

await check('rejects malformed identifiers and deleteSource', async () => {
  const { fetch, sessionId } = await install()
  const badSession = await fetch({ sessionId: '../../escape', deleteSource: true })
  assert.equal(badSession.status, 400)
  assert.equal((await badSession.json()).code, 'bad-session-id')
  const badWorkspace = await fetch({ workspaceId: 'a b', deleteSource: true })
  assert.equal(badWorkspace.status, 400)
  assert.equal((await badWorkspace.json()).code, 'bad-workspace-id')
  const badFlag = await fetch({
    body: JSON.stringify({ sessionId, workspaceId: TARGET_ID, deleteSource: 'yes' }),
  })
  assert.equal(badFlag.status, 400)
  assert.equal((await badFlag.json()).code, 'bad-request')
})

await check('rejects a malformed JSON body', async () => {
  const { fetch } = await install()
  const response = await fetch({ body: '{not json' })
  assert.equal(response.status, 400)
  assert.equal((await response.json()).code, 'bad-request')
})

await check('falls back to the default composition when preset resolution fails', async () => {
  const { fetch, calls } = await install({
    presets: {
      async resolve() { throw new Error('roster unavailable') },
      async mount() {},
    },
  })
  const response = await fetch({ deleteSource: false })
  assert.equal(response.status, 200)
  assert.equal(calls.created[0].meta.agentPreset, undefined)
  assert.equal(calls.created[0].setup, undefined)
})

await check('reports copy-failed when agent creation throws', async () => {
  const { fetch, calls, sessionDir } = await install({
    agents: {
      get: () => undefined,
      async create() { throw new Error('persistence unavailable') },
    },
  })
  const response = await fetch({ deleteSource: true })
  assert.equal(response.status, 409)
  const body = await response.json()
  assert.equal(body.code, 'copy-failed')
  assert.match(body.message, /persistence unavailable/)
  assert.equal(await exists(sessionDir), true)
  assert.deepEqual(calls.archived, [])
})

await fs.rm(ROOT, { recursive: true, force: true })

console.log(`\n${passed} passed, ${failed} failed`)
process.exitCode = failed === 0 ? 0 : 1
