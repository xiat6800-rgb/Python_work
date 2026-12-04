// Offline test for the session-delete plugin's Host half.
// Runs the real `apply()` against a throwaway DSH_HOME, so no real session is
// touched. Usage: node test/host.test.mjs
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const PLUGIN = pathToFileURL(path.resolve(HERE, '..', 'index.js')).href
const HOME = path.join(tmpdir(), 'dsh-session-delete-test-home')
const SESSION_ID = 'session-11111111-2222-3333-4444-555555555555'
const PROJECT = '--D-python_work--'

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

async function resetHome() {
  await fs.rm(HOME, { recursive: true, force: true })
  const sessionDir = path.join(HOME, 'sessions', PROJECT, SESSION_ID)
  await fs.mkdir(sessionDir, { recursive: true })
  await fs.writeFile(path.join(sessionDir, 'session.v4.jsonl.zstd'), 'fake-log')
  const cacheDir = path.join(HOME, 'storages', 'session_projcache', 'sessions')
  await fs.mkdir(cacheDir, { recursive: true })
  await fs.writeFile(path.join(cacheDir, `${SESSION_ID}.json`), '{}')
  return { sessionDir, cacheFile: path.join(cacheDir, `${SESSION_ID}.json`) }
}

function makeCtx() {
  const state = { route: null, detached: [], unarchived: [], unpinned: [], emitted: [] }
  const registry = {
    list() {
      return [
        {
          sessionIds: [SESSION_ID],
          async detachSession(id) {
            state.detached.push(id)
          },
        },
        {
          sessionIds: ['session-other'],
          async detachSession(id) {
            state.detached.push(id)
          },
        },
      ]
    },
    async unarchiveSession(id) {
      state.unarchived.push(id)
    },
    async unpinSession(id) {
      state.unpinned.push(id)
    },
  }
  const services = new Map([
    ['sessions', { get: () => undefined }],
    ['agents', { get: () => undefined }],
    ['workspaceRegistry', registry],
  ])
  const ctx = {
    services,
    get(name) {
      return services.get(name)
    },
    async waterfall() {
      return []
    },
    emit(name, payload) {
      state.emitted.push([name, payload])
    },
    connection: {
      fetch: {
        register(route) {
          state.route = route
        },
      },
    },
  }
  return { ctx, state }
}

function makeRequest({ sessionId = SESSION_ID, header = 'session-delete', body } = {}) {
  const headers = { 'content-type': 'application/json' }
  if (header !== null) headers['x-dsh-local-action'] = header
  return new Request('http://127.0.0.1:52836/api/local/session-delete', {
    method: 'POST',
    headers,
    body: body === undefined ? JSON.stringify({ sessionId }) : body,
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

const { apply } = await import(PLUGIN)

async function fresh() {
  const { sessionDir, cacheFile } = await resetHome()
  const { ctx, state } = makeCtx()
  apply(ctx, { home: HOME })
  assert.ok(state.route, 'route registered')
  assert.equal(state.route.path, '/api/local/session-delete')
  return { sessionDir, cacheFile, ctx, state }
}

await check('deletes session dir + projection cache + workspace bookkeeping', async () => {
  const { sessionDir, cacheFile, state } = await fresh()
  const response = await state.route.fetch(makeRequest())
  assert.equal(response.status, 200)
  const body = await response.json()
  assert.equal(body.ok, true)
  assert.deepEqual(body.removed, [sessionDir])
  assert.equal(await exists(sessionDir), false, 'session dir removed')
  assert.equal(await exists(cacheFile), false, 'projection cache removed')
  assert.deepEqual(state.detached, [SESSION_ID], 'detach called only for owner workspace')
  assert.deepEqual(state.unarchived, [SESSION_ID])
  assert.deepEqual(state.unpinned, [SESSION_ID])
  assert.deepEqual(state.emitted, [['api-session/removed', SESSION_ID]])
})

await check('rejects a request without the custom action header', async () => {
  const { state, sessionDir } = await fresh()
  const response = await state.route.fetch(makeRequest({ header: null }))
  assert.equal(response.status, 403)
  assert.equal(await exists(sessionDir), true, 'nothing deleted')
})

await check('rejects a path-traversal session id', async () => {
  const { state, sessionDir } = await fresh()
  const response = await state.route.fetch(makeRequest({ sessionId: '../../escape' }))
  assert.equal(response.status, 400)
  assert.equal((await response.json()).code, 'bad-session-id')
  assert.equal(await exists(sessionDir), true, 'nothing deleted')
})

await check('deletes a session that is only loaded (idle) in the Host', async () => {
  const { ctx, state, sessionDir } = await fresh()
  ctx.services.set('sessions', { get: () => ({ id: SESSION_ID }) })
  ctx.services.set('agents', { get: () => ({ status: 'idle' }) })
  const response = await state.route.fetch(makeRequest())
  assert.equal(response.status, 200)
  assert.equal(await exists(sessionDir), false, 'session dir removed')
  assert.deepEqual(state.detached, [SESSION_ID])
})

await check('refuses a session whose Agent is still running', async () => {
  const { ctx, state, sessionDir } = await fresh()
  ctx.services.set('agents', { get: () => ({ status: 'running' }) })
  const response = await state.route.fetch(makeRequest())
  assert.equal(response.status, 409)
  assert.equal((await response.json()).code, 'session-live')
  assert.equal(await exists(sessionDir), true, 'nothing deleted')
})

await check('refuses a session with unfinished activity', async () => {
  const { ctx, state, sessionDir } = await fresh()
  ctx.waterfall = async () => [{ kind: 'turn' }]
  const response = await state.route.fetch(makeRequest())
  assert.equal(response.status, 409)
  const body = await response.json()
  assert.equal(body.code, 'session-active')
  assert.deepEqual(body.kinds, ['turn'])
  assert.equal(await exists(sessionDir), true, 'nothing deleted')
})

await check('reports session-not-found for an unknown session', async () => {
  const { state } = await fresh()
  const response = await state.route.fetch(
    makeRequest({ sessionId: 'session-99999999-0000-0000-0000-000000000000' }),
  )
  assert.equal(response.status, 409)
  assert.equal((await response.json()).code, 'session-not-found')
})

await check('handles malformed JSON body', async () => {
  const { state, sessionDir } = await fresh()
  const response = await state.route.fetch(makeRequest({ body: '{not json' }))
  assert.equal(response.status, 500)
  assert.equal((await response.json()).code, 'internal')
  assert.equal(await exists(sessionDir), true, 'nothing deleted')
})

await fs.rm(HOME, { recursive: true, force: true })

console.log(`\n${passed} passed, ${failed} failed`)
process.exitCode = failed === 0 ? 0 : 1
