/**
 * Host half of the "delete session" bundle.
 *
 * Claims one authenticated exact Fetch route on the connection's `/api`
 * channel: POST /api/local/session-delete.
 *
 * The route permanently removes a stored session: its JSONL log directory, its
 * projection-cache entry, and its workspace membership / archive / pin
 * bookkeeping. A session that is still live (owned by a running Agent) is
 * refused, because the Host still holds its log through a write handle.
 *
 * The browser half (`client.js`) adds the sidebar menu row and the confirm
 * dialog and calls this route through the same connection.
 */
import { promises as fs } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import path from 'node:path'

/** The connection service owns authentication for `/api` requests. */
export const inject = ['connection']

const ROUTE = '/api/local/session-delete'

/** Same-origin custom header, so a cross-site page cannot forge the request. */
const ACTION_HEADER = 'x-dsh-local-action'

const MAX_BODY_BYTES = 64 * 1024

const safeSessionId = /^[A-Za-z0-9._-]{1,128}$/

/**
 * Troubleshooting journal. Deleting is refused only while real work runs, so a
 * refusal is worth a record: it names the Agent status and the activity kinds
 * the Host reported. Lives outside DSH_HOME on purpose (throwaway diagnostics).
 */
const DEBUG_LOG = path.join(tmpdir(), 'dsh-session-delete-debug.jsonl')

async function logDiagnostic(entry) {
  try {
    const line = JSON.stringify({ time: new Date().toISOString(), pid: process.pid, ...entry })
    await fs.appendFile(DEBUG_LOG, `${line}\n`)
  } catch {
    // Diagnostics must never break the delete path.
  }
}

function dshHome(config) {
  if (typeof config?.home === 'string' && config.home.length > 0) return config.home
  const fromEnv = process.env.DSH_HOME
  if (typeof fromEnv === 'string' && fromEnv.length > 0) return fromEnv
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

function json(status, value) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

async function readJson(request) {
  const text = await request.text()
  if (text.length > MAX_BODY_BYTES) throw new Error('request body too large')
  if (text.length === 0) return {}
  return JSON.parse(text)
}

async function directoryExists(target) {
  try {
    const info = await fs.stat(target)
    return info.isDirectory()
  } catch {
    return false
  }
}

/** Locate every `<root>/<project>/<sessionId>` directory that belongs to the session. */
async function findSessionDirectories(root, sessionId) {
  const found = []
  let projects
  try {
    projects = await fs.readdir(root, { withFileTypes: true })
  } catch {
    return found
  }
  for (const project of projects) {
    if (!project.isDirectory()) continue
    const candidate = path.join(root, project.name, sessionId)
    if (await directoryExists(candidate)) found.push(candidate)
  }
  return found
}

/** Detach the session from every workspace that still lists it. */
async function detachFromWorkspaces(registry, sessionId) {
  if (registry === undefined || typeof registry.list !== 'function') return
  for (const workspace of registry.list()) {
    try {
      const ids = workspace.sessionIds
      if (Array.isArray(ids) && ids.includes(sessionId) && typeof workspace.detachSession === 'function') {
        await workspace.detachSession(sessionId)
      }
    } catch (error) {
      console.warn('[session-delete] workspace detach failed:', error)
    }
  }
}

async function removeBookkeeping(registry, sessionId) {
  if (registry === undefined) return
  for (const [method, label] of [
    ['unarchiveSession', 'unarchive'],
    ['unpinSession', 'unpin'],
  ]) {
    try {
      if (typeof registry[method] === 'function') await registry[method](sessionId)
    } catch (error) {
      console.warn(`[session-delete] ${label} failed:`, error)
    }
  }
}

/** Ask the composed providers whether any work still runs for this session. */
async function sessionActivity(ctx, sessionId) {
  try {
    if (typeof ctx.waterfall !== 'function') return []
    const activity = await ctx.waterfall('workspace/session-activity', { sessionId }, () => Promise.resolve([]))
    return Array.isArray(activity) ? activity : []
  } catch (error) {
    console.warn('[session-delete] activity probe failed:', error)
    return []
  }
}

/**
 * Delete one stored session.
 *
 * A session is "busy" only while real work runs on it: its Agent is inside a
 * turn, or a composed provider reports activity. Being merely *loaded* in this
 * Host (the Session/Agent object still cached after the user switched away)
 * does not block deletion — an idle object writes nothing, and the session is
 * detached from its Workspace anyway. (DSH has no API to release another
 * plugin's live Session, so a loaded-but-idle session is the common case.)
 *
 * @returns `{ ok: true, removed: string[] }` or `{ ok: false, code, kinds?, message }`.
 */
async function deleteSession(ctx, config, sessionId) {
  const sessions = ctx.get('sessions')
  const liveSession = sessions !== undefined && typeof sessions.get === 'function' ? sessions.get(sessionId) : undefined
  const agents = ctx.get('agents')
  const agent = agents !== undefined && typeof agents.get === 'function' ? agents.get(sessionId) : undefined
  const agentStatus = typeof agent?.status === 'string' ? agent.status : null
  const activity = await sessionActivity(ctx, sessionId)
  const kinds = [...new Set(activity.map((entry) => (entry && typeof entry.kind === 'string' ? entry.kind : 'work')))]

  if (agentStatus === 'running') {
    await logDiagnostic({ sessionId, event: 'refused', reason: 'agent-running', agentStatus, kinds })
    return {
      ok: false,
      code: 'session-live',
      kinds,
      message: '该会话正在运行中，请先停止后再删除。',
    }
  }
  if (kinds.length > 0) {
    await logDiagnostic({ sessionId, event: 'refused', reason: 'activity', agentStatus, kinds })
    return {
      ok: false,
      code: 'session-active',
      kinds,
      message: `该会话还有未结束的工作（${kinds.join('、')}），请先停止后再删除。`,
    }
  }

  const directories = await findSessionDirectories(sessionsRoot(config), sessionId)
  if (directories.length === 0) {
    await logDiagnostic({ sessionId, event: 'refused', reason: 'not-found', agentStatus, kinds })
    return {
      ok: false,
      code: 'session-not-found',
      message: '没有找到该会话的存储日志，可能已经被删除。',
    }
  }

  // Registry bookkeeping first: it is the durable state the sidebar reads, and
  // dropping it publishes a live upsert to the open page.
  const registry = ctx.get('workspaceRegistry')
  await removeBookkeeping(registry, sessionId)
  await detachFromWorkspaces(registry, sessionId)

  const removed = []
  try {
    for (const directory of directories) {
      await fs.rm(directory, { recursive: true, force: true })
      removed.push(directory)
    }
  } catch (error) {
    await logDiagnostic({
      sessionId,
      event: 'failed',
      reason: 'remove',
      agentStatus,
      removed,
      error: String(error?.message ?? error),
    })
    return {
      ok: false,
      code: 'remove-failed',
      message: `删除会话文件失败：${String(error?.message ?? error)}`,
    }
  }

  try {
    await fs.rm(path.join(projectionCacheDir(config), `${sessionId}.json`), { force: true })
  } catch (error) {
    console.warn('[session-delete] projection cache cleanup failed:', error)
  }

  // Drop the row from the browser's live session roster immediately.
  try {
    ctx.emit('api-session/removed', sessionId)
  } catch (error) {
    console.warn('[session-delete] roster notification failed:', error)
  }

  await logDiagnostic({
    sessionId,
    event: 'deleted',
    agentStatus,
    hadLiveSession: liveSession !== undefined,
    removed,
  })
  return { ok: true, removed }
}

export function apply(ctx, config = {}) {
  void logDiagnostic({ event: 'boot', version: '1.1.0', pid: process.pid })
  ctx.connection.fetch.register({
    path: ROUTE,
    methods: ['POST'],
    fetch: async (request) => {
      try {
        if (request.headers.get(ACTION_HEADER) !== 'session-delete') {
          return json(403, { ok: false, code: 'bad-request' })
        }
        const body = await readJson(request)
        const sessionId = body?.sessionId
        if (typeof sessionId !== 'string' || !safeSessionId.test(sessionId)) {
          return json(400, { ok: false, code: 'bad-session-id' })
        }
        const result = await deleteSession(ctx, config, sessionId)
        return json(result.ok ? 200 : 409, result)
      } catch (error) {
        console.warn('[session-delete] request failed:', error)
        return json(500, { ok: false, code: 'internal', message: String(error?.message ?? error) })
      }
    },
  })
}
