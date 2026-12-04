/**
 * Browser half of the "move session to workspace" bundle.
 *
 * Adds a row to the sidebar Session "..." menu and a target-Workspace picker
 * rendered in the frame overlay. The actual copy move (and optional removal of
 * the source) happens in the package's Host half through
 * `POST /api/local/session-move`.
 */

window.__ModuleLoader__.load({
  id: '@local/session-move',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'sessionMove'
    // Document-relative, exactly like the shipped `connection.rpc.call` transport.
    const ROUTE = 'api/local/session-move'
    const ACTION_HEADER = 'x-dsh-local-action'
    const ACTION = 'session-move'

    /** Bound wait for the Host copy; a move of a large history can take a while. */
    const REQUEST_TIMEOUT_MS = 120000

    const zh = {
      'menu.move': '移动到工作区…',
      'dialog.title': '移动到工作区',
      'dialog.desc': '为「{title}」在目标工作区创建完整副本，并归档原会话。',
      'dialog.untitled': '未命名会话',
      'dialog.target': '目标工作区',
      'dialog.origin': '当前位置：{workspace}',
      'dialog.ungrouped': '当前位置：未分组',
      'dialog.hintArchive': '副本保留完整历史、标题与模型选择；未发送的草稿和队列中的消息不会被复制。副本使用新的会话 ID，原会话会归档，可在“全部对话（显示已归档）”中恢复。',
      'dialog.hintDelete': '副本保留完整历史、标题与模型选择；未发送的草稿和队列中的消息不会被复制。副本使用新的会话 ID；移动成功后原会话会被永久删除，无法恢复。',
      'dialog.deleteSource': '移动成功后删除原会话（不可恢复）',
      'dialog.pending': '正在复制并归档…',
      'dialog.cancel': '取消',
      'dialog.confirm': '移动',
      'dialog.empty': '还没有其他工作区。先在侧栏添加一个工作区，再回来移动这个会话。',
      'toast.moved': '已移动到「{workspace}」，原会话已归档。可在“全部对话（显示已归档）”中恢复。',
      'toast.movedDeleted': '已移动到「{workspace}」，原会话已删除。',
      'toast.already': '该会话已在「{workspace}」中。',
      'toast.movedUnarchived': '副本已创建在「{workspace}」，但原会话未能归档，仍留在原工作区。',
      'toast.deleteFailed': '已移动到「{workspace}」，但原会话删除失败；它仍处于归档状态，可稍后手动删除。',
      'toast.openFailed': '副本已创建在「{workspace}」（会话 ID：{id}），但自动打开失败，请在侧栏中找到它。',
      'error.active': '该会话仍在运行或还有未结束的工作，请先停止后再移动。',
      'error.notFound': '没有找到该会话，它可能已被删除。',
      'error.workspaceNotFound': '目标工作区已不存在，请刷新页面后重试。',
      'error.workspaceMissing': '目标工作区的目录不存在，请检查该目录后重试。',
      'error.unsupported': '子代理会话不支持移动工作区。',
      'error.attach': '副本已创建（{id}），但加入目标工作区失败：{message}。请关闭对话框后在侧栏中手动处理该副本。',
      'error.copy': '创建会话副本失败，请稍后重试。',
      'error.observe': '读取会话日志失败，请稍后重试。',
      'error.unavailable': '宿主缺少所需的会话服务，暂时无法移动。',
      'error.busy': '该会话正在移动中，请稍候再试。',
      'error.badRequest': '请求未被宿主接受，请刷新页面后重试。',
      'error.timeout': '移动超时。请稍后在目标工作区检查是否已出现副本。',
      'error.internal': '宿主处理移动时出错，请稍后重试。',
      'error.generic': '移动失败：{message}',
    }
    const en = {
      'menu.move': 'Move to workspace…',
      'dialog.title': 'Move to workspace',
      'dialog.desc': 'Create a complete copy of “{title}” in the target workspace, then archive the original.',
      'dialog.untitled': 'Untitled session',
      'dialog.target': 'Target workspace',
      'dialog.origin': 'Current location: {workspace}',
      'dialog.ungrouped': 'Current location: Ungrouped',
      'dialog.hintArchive': 'The copy keeps the full history, title, and model choice; unsent drafts and queued input are not copied. The copy uses a new session ID, and the original is archived so it can be restored from “All conversations (show archived)”.',
      'dialog.hintDelete': 'The copy keeps the full history, title, and model choice; unsent drafts and queued input are not copied. The copy uses a new session ID, and the original is permanently deleted after a successful move, with no way to recover it.',
      'dialog.deleteSource': 'Delete the original after moving (cannot be undone)',
      'dialog.pending': 'Copying and archiving…',
      'dialog.cancel': 'Cancel',
      'dialog.confirm': 'Move',
      'dialog.empty': 'There is no other workspace yet. Add a workspace in the sidebar first, then move this session.',
      'toast.moved': 'Moved to “{workspace}”; the original is archived and can be restored from “All conversations (show archived)”.',
      'toast.movedDeleted': 'Moved to “{workspace}”; the original was deleted.',
      'toast.already': 'This session is already in “{workspace}”.',
      'toast.movedUnarchived': 'The copy was created in “{workspace}”, but the original could not be archived and stays in its old workspace.',
      'toast.deleteFailed': 'Moved to “{workspace}”, but the original could not be deleted; it stays archived and can be removed later.',
      'toast.openFailed': 'The copy was created in “{workspace}” (session ID: {id}), but it could not be opened automatically. Find it in the sidebar.',
      'error.active': 'This session is still running or has unfinished work. Stop it before moving.',
      'error.notFound': 'This session was not found; it may already be deleted.',
      'error.workspaceNotFound': 'The target workspace no longer exists. Refresh the page and try again.',
      'error.workspaceMissing': 'The target workspace directory does not exist. Check it and try again.',
      'error.unsupported': 'Subagent sessions cannot be moved between workspaces.',
      'error.attach': 'The copy was created ({id}) but could not join the target workspace: {message}. Close this dialog and handle the copy from the sidebar.',
      'error.copy': 'The session copy could not be created. Try again later.',
      'error.observe': 'The session log could not be read. Try again later.',
      'error.unavailable': 'This Host is missing a required session service, so the move is unavailable.',
      'error.busy': 'This session is already being moved. Wait for the current move to finish.',
      'error.badRequest': 'The Host did not accept the request. Refresh the page and try again.',
      'error.timeout': 'The move timed out. Check the target workspace later for the copy.',
      'error.internal': 'The Host failed while moving the session. Try again later.',
      'error.generic': 'Move failed: {message}',
    }

    const CSS = [
      '.dsh-sm-item{display:flex;align-items:center;gap:8px;width:100%;box-sizing:border-box;padding:6px 10px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;text-align:left;cursor:pointer}',
      '.dsh-sm-item:hover{background:var(--dsw-alias-bg-layer-2)}',
      '.dsh-sm-item:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}',
      '.dsh-sm-item-icon{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;flex:none;color:var(--dsw-alias-label-secondary)}',
      '.dsh-sm-overlay{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.38);z-index:2147483000;pointer-events:auto}',
      '.dsh-sm-card{width:min(480px,calc(100vw - 48px));max-height:min(560px,calc(100vh - 64px));display:flex;flex-direction:column;box-sizing:border-box;padding:20px;border-radius:12px;overflow:hidden;background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l1);box-shadow:0 18px 48px rgba(0,0,0,.32)}',
      '.dsh-sm-title{margin:0 0 6px;font-size:15px;font-weight:600;line-height:22px}',
      '.dsh-sm-desc{margin:0 0 4px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary);word-break:break-word}',
      '.dsh-sm-origin{margin:0 0 12px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);word-break:break-all}',
      '.dsh-sm-body{display:flex;flex-direction:column;flex:1 1 auto;min-height:0;overflow:hidden}',
      '.dsh-sm-section{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);margin:0 0 6px;flex:none}',
      '.dsh-sm-list{display:flex;flex-direction:column;gap:2px;flex:1 1 auto;min-height:0;overflow:auto;padding:2px 0;margin:0}',
      '.dsh-sm-option{display:flex;align-items:flex-start;gap:10px;width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid transparent;border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:18px;text-align:left;cursor:pointer}',
      '.dsh-sm-option:hover{background:var(--dsw-alias-bg-layer-2)}',
      '.dsh-sm-option:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}',
      '.dsh-sm-option.is-selected{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-brand-primary)}',
      '.dsh-sm-option[disabled]{opacity:.6;cursor:default}',
      '.dsh-sm-radio{flex:none;width:14px;height:14px;margin-top:2px;border-radius:50%;border:1.5px solid var(--dsw-alias-border-l2);box-sizing:border-box}',
      '.dsh-sm-option.is-selected .dsh-sm-radio{border:4px solid var(--dsw-alias-brand-primary)}',
      '.dsh-sm-option-text{display:flex;flex-direction:column;gap:2px;min-width:0}',
      '.dsh-sm-option-title{font-weight:500;word-break:break-word}',
      '.dsh-sm-option-path{font-size:12px;line-height:17px;color:var(--dsw-alias-label-secondary);word-break:break-all}',
      '.dsh-sm-check{display:flex;align-items:flex-start;gap:8px;margin:12px 0 0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);cursor:pointer;flex:none}',
      '.dsh-sm-check input{margin:2px 0 0;accent-color:var(--dsw-alias-brand-primary);flex:none}',
      '.dsh-sm-check[disabled]{opacity:.6;cursor:default}',
      '.dsh-sm-hint{margin:10px 0 0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);flex:none}',
      '.dsh-sm-error{margin:12px 0 0;padding:8px 10px;border-radius:8px;font-size:12px;line-height:18px;color:var(--dsw-alias-state-error-primary);background:var(--dsw-alias-bg-layer-2);flex:none;max-height:96px;overflow:auto}',
      '.dsh-sm-status{margin:12px 0 0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);flex:none}',
      '.dsh-sm-empty{margin:0;padding:12px;border-radius:8px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2)}',
      '.dsh-sm-footer{display:flex;justify-content:flex-end;gap:8px;margin-top:16px;flex:none}',
      '.dsh-sm-btn{font:inherit;font-size:13px;line-height:20px;padding:6px 14px;border-radius:8px;cursor:pointer;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-primary)}',
      '.dsh-sm-btn:hover{background:var(--dsw-alias-bg-layer-2)}',
      '.dsh-sm-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}',
      '.dsh-sm-btn[disabled]{opacity:.5;cursor:default}',
      '.dsh-sm-btn-primary{border-color:transparent;background:var(--dsw-alias-brand-primary);color:#fff}',
      '.dsh-sm-btn-primary:hover{background:var(--dsw-alias-brand-primary);filter:brightness(1.08)}',
      '.dsh-sm-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483001;max-width:min(520px,calc(100vw - 48px));box-sizing:border-box;padding:10px 14px;border-radius:10px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-overlay);border:1px solid var(--dsw-alias-border-l1);box-shadow:0 12px 32px rgba(0,0,0,.28);pointer-events:none}',
      '.dsh-sm-toast.is-success{border-color:var(--dsw-alias-state-success-primary)}',
      '.dsh-sm-toast.is-warn{border-color:var(--dsw-alias-state-warn-primary)}',
      '.dsh-sm-toast.is-error{border-color:var(--dsw-alias-state-error-primary)}',
    ].join('\n')

    function emit(listeners) {
      for (const listener of [...listeners]) listener()
    }

    /* ---------------------------------------------------------------- store */

    /** One pending move for the whole page. */
    let pending = null
    const pendingListeners = new Set()
    function getPending() {
      return pending
    }
    function setPending(next) {
      pending = next
      emit(pendingListeners)
    }
    function subscribePending(listener) {
      pendingListeners.add(listener)
      return () => { pendingListeners.delete(listener) }
    }

    /** One transient notice. `duration: 0` keeps it until the next notice. */
    let toast = null
    let toastTimer = null
    const toastListeners = new Set()
    function getToast() {
      return toast
    }
    function setToast(next) {
      toast = next
      emit(toastListeners)
      if (toastTimer !== null) {
        clearTimeout(toastTimer)
        toastTimer = null
      }
      const duration = next === null ? 0 : (next.duration === undefined ? 5000 : next.duration)
      if (next !== null && duration > 0) {
        toastTimer = setTimeout(() => {
          toast = null
          toastTimer = null
          emit(toastListeners)
        }, duration)
      }
    }
    function subscribeToast(listener) {
      toastListeners.add(listener)
      return () => { toastListeners.delete(listener) }
    }

    /** Assigned by `apply`; navigates the main panel to the moved Session. */
    let openSession = () => {}

    const EMPTY_SNAPSHOT = { items: [], archivedSessionIds: [], pinnedSessionIds: [], state: 'idle', phase: 'pending', error: null }
    function selectAll(snapshot) {
      return snapshot
    }

    function workspaceOf(snapshot, sessionId) {
      return snapshot.items.find(workspace => workspace.sessionIds.includes(sessionId))
    }

    function interpolate(template, values) {
      return template.replace(/\{(\w+)\}/g, (_match, key) => (
        values[key] === undefined || values[key] === null ? '' : String(values[key])
      ))
    }

    async function moveOnHost(sessionId, workspaceId, deleteSource) {
      const controller = new AbortController()
      const timer = setTimeout(() => { controller.abort() }, REQUEST_TIMEOUT_MS)
      try {
        const response = await fetch(ROUTE, {
          method: 'POST',
          credentials: 'same-origin',
          signal: controller.signal,
          headers: {
            'content-type': 'application/json',
            [ACTION_HEADER]: ACTION,
          },
          body: JSON.stringify({ sessionId, workspaceId, deleteSource }),
        })
        let value = null
        try {
          value = await response.json()
        } catch {
          value = null
        }
        if (response.ok && value && value.ok === true) return { ok: true, value }
        return { ok: false, value, status: response.status }
      } catch (error) {
        if (error && error.name === 'AbortError') return { ok: false, aborted: true, value: null, status: 0 }
        throw error
      } finally {
        clearTimeout(timer)
      }
    }

    function errorText(t, value, status) {
      const result = value || {}
      const message = result.message || `HTTP ${status}`
      switch (result.code) {
        case 'session-active': return t('error.active')
        case 'session-not-found': return t('error.notFound')
        case 'workspace-not-found': return t('error.workspaceNotFound')
        case 'workspace-missing': return t('error.workspaceMissing')
        case 'unsupported': return t('error.unsupported')
        case 'busy': return t('error.busy')
        case 'copy-failed': return t('error.copy')
        case 'observe-failed': return t('error.observe')
        case 'unavailable': return t('error.unavailable')
        case 'bad-request':
        case 'bad-session-id':
        case 'bad-workspace-id': return t('error.badRequest')
        case 'internal': return t('error.internal')
        default: return interpolate(t('error.generic'), { message })
      }
    }

    const ArrowIntoFolderIcon = () => h(
      'svg',
      {
        viewBox: '0 0 16 16',
        width: 16,
        height: 16,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.4,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
      },
      h('path', { d: 'M2.2 4.3c0-.7.5-1.2 1.2-1.2h2.3l1.3 1.5h5.6c.7 0 1.2.5 1.2 1.2v5.9c0 .7-.5 1.2-1.2 1.2H3.4c-.7 0-1.2-.5-1.2-1.2V4.3z' }),
      h('path', { d: 'M8 7.2v3.1' }),
      h('path', { d: 'M6.7 9.1L8 10.4l1.3-1.3' }),
    )

    /* --------------------------------------------------------- menu entry */

    function SessionMoveMenuItem(props) {
      const { sessionId, displayTitle, useMenuOpenState, useWorkspaces, t } = props
      const [, setMenuOpen] = useMenuOpenState()
      const store = typeof useWorkspaces === 'function' ? useWorkspaces : () => EMPTY_SNAPSHOT
      const snapshot = store(selectAll)
      const archived = Array.isArray(snapshot.archivedSessionIds) && snapshot.archivedSessionIds.includes(sessionId)
      const current = workspaceOf(snapshot, sessionId)
      const others = snapshot.items.filter(workspace => !current || workspace.workspaceId !== current.workspaceId)
      if (archived || others.length === 0) return null
      return h(
        'button',
        {
          type: 'button',
          role: 'menuitem',
          className: 'dsh-sm-item',
          onClick: () => {
            setMenuOpen(false)
            setPending({ sessionId, displayTitle })
          },
        },
        h('span', { className: 'dsh-sm-item-icon' }, h(ArrowIntoFolderIcon)),
        h('span', null, t('menu.move')),
      )
    }

    /* ------------------------------------------------- dialog and notice */

    /** The dialog body for exactly one pending request; `key` resets its state. */
    function MoveDialogForm(props) {
      const { request, useWorkspaces, t } = props
      const store = typeof useWorkspaces === 'function' ? useWorkspaces : () => EMPTY_SNAPSHOT
      const snapshot = store(selectAll)
      const [selected, setSelected] = React.useState(null)
      const [deleteSource, setDeleteSource] = React.useState(true)
      const [busy, setBusy] = React.useState(false)
      const [error, setError] = React.useState(null)
      const [terminal, setTerminal] = React.useState(false)
      const cardRef = React.useRef(null)
      const optionRefs = React.useRef([])
      const previousFocus = React.useRef(null)
      const submitted = React.useRef(false)

      const current = workspaceOf(snapshot, request.sessionId)
      const candidates = snapshot.items.filter(workspace => !current || workspace.workspaceId !== current.workspaceId)
      const effective = selected !== null && candidates.some(workspace => workspace.workspaceId === selected)
        ? selected
        : null

      /* Remember the opener and restore focus when the dialog unmounts. */
      React.useEffect(() => {
        previousFocus.current = document.activeElement
        return () => {
          const opener = previousFocus.current
          if (opener && typeof opener.focus === 'function') {
            try { opener.focus() } catch { /* the opener may be gone */ }
          }
        }
      }, [])

      const move = () => {
        if (submitted.current || busy || terminal || effective === null) return
        submitted.current = true
        setBusy(true)
        setError(null)
        moveOnHost(request.sessionId, effective, deleteSource)
          .then((result) => {
            if (!result.ok) {
              submitted.current = false
              if (result.aborted) {
                setError(t('error.timeout'))
                return
              }
              const value = result.value || {}
              if (value.code === 'attach-failed') {
                setTerminal(true)
                setError(interpolate(t('error.attach'), {
                  id: value.childSessionId || '',
                  message: value.message || `HTTP ${result.status}`,
                }))
                return
              }
              setError(errorText(t, value, result.status))
              return
            }
            const value = result.value
            let opened = true
            try {
              openSession(value.sessionId)
            } catch (reason) {
              opened = false
              console.warn('[session-move] opening the copy failed:', reason)
            }
            if (!opened) {
              setToast({
                tone: 'error',
                text: interpolate(t('toast.openFailed'), { workspace: value.workspaceTitle, id: value.sessionId }),
                duration: 15000,
              })
            } else if (value.already === true) {
              setToast({
                tone: 'success',
                text: interpolate(t('toast.already'), { workspace: value.workspaceTitle }),
                duration: 4000,
              })
            } else if (value.deleted === true) {
              setToast({
                tone: 'success',
                text: interpolate(t('toast.movedDeleted'), { workspace: value.workspaceTitle }),
                duration: 6000,
              })
            } else if (deleteSource && value.deleteError !== undefined) {
              console.warn('[session-move] source removal failed:', value.deleteError)
              setToast({
                tone: 'warn',
                text: interpolate(t('toast.deleteFailed'), { workspace: value.workspaceTitle }),
                duration: 12000,
              })
            } else if (value.archived === false) {
              setToast({
                tone: 'warn',
                text: interpolate(t('toast.movedUnarchived'), { workspace: value.workspaceTitle }),
                duration: 10000,
              })
            } else {
              setToast({
                tone: 'success',
                text: interpolate(t('toast.moved'), { workspace: value.workspaceTitle }),
                duration: 6000,
              })
            }
            setPending(null)
          })
          .catch((reason) => {
            submitted.current = false
            setError(interpolate(t('error.generic'), {
              message: String(reason && reason.message ? reason.message : reason),
            }))
          })
          .finally(() => {
            setBusy(false)
          })
      }

      const onListKeyDown = (event) => {
        if (candidates.length === 0) return
        const index = effective === null
          ? -1
          : candidates.findIndex(workspace => workspace.workspaceId === effective)
        let next
        switch (event.key) {
          case 'ArrowDown':
          case 'ArrowRight': next = (index + 1 + candidates.length) % candidates.length; break
          case 'ArrowUp':
          case 'ArrowLeft': next = (index - 1 + candidates.length) % candidates.length; break
          case 'Home': next = 0; break
          case 'End': next = candidates.length - 1; break
          default: return
        }
        event.preventDefault()
        const workspace = candidates[next]
        setSelected(workspace.workspaceId)
        const element = optionRefs.current[next]
        if (element && typeof element.focus === 'function') element.focus()
      }

      const onCardKeyDown = (event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          if (!busy) setPending(null)
          return
        }
        if (event.key !== 'Tab') return
        const card = cardRef.current
        if (card === null) return
        const focusables = [...card.querySelectorAll('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')]
          .filter(element => element.offsetParent !== null)
        if (focusables.length === 0) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }

      return h(
        'div',
        {
          className: 'dsh-sm-overlay',
          onPointerDown: (event) => {
            if (event.target === event.currentTarget && !busy) setPending(null)
          },
        },
        h(
          'div',
          {
            className: 'dsh-sm-card',
            role: 'dialog',
            'aria-modal': true,
            'aria-label': t('dialog.title'),
            'aria-busy': busy,
            ref: cardRef,
            onKeyDown: onCardKeyDown,
          },
          h('h2', { className: 'dsh-sm-title' }, t('dialog.title')),
          h('p', { className: 'dsh-sm-desc' }, interpolate(t('dialog.desc'), {
            title: request.displayTitle || t('dialog.untitled'),
          })),
          current === undefined
            ? h('p', { className: 'dsh-sm-origin' }, t('dialog.ungrouped'))
            : h('p', { className: 'dsh-sm-origin' }, interpolate(t('dialog.origin'), { workspace: current.title })),
          h(
            'div',
            { className: 'dsh-sm-body' },
            candidates.length === 0
              ? h('p', { className: 'dsh-sm-empty' }, t('dialog.empty'))
              : h(
                React.Fragment,
                null,
                h('p', { className: 'dsh-sm-section' }, t('dialog.target')),
                h(
                  'div',
                  {
                    className: 'dsh-sm-list',
                    role: 'radiogroup',
                    'aria-label': t('dialog.target'),
                    onKeyDown: onListKeyDown,
                  },
                  candidates.map((workspace, index) => h(
                    'button',
                    {
                      key: workspace.workspaceId,
                      type: 'button',
                      role: 'radio',
                      'aria-checked': workspace.workspaceId === effective,
                      tabIndex: workspace.workspaceId === effective || (effective === null && index === 0) ? 0 : -1,
                      autoFocus: effective === null && index === 0,
                      className: `dsh-sm-option${workspace.workspaceId === effective ? ' is-selected' : ''}`,
                      disabled: busy || terminal,
                      ref: (element) => { optionRefs.current[index] = element },
                      onClick: () => setSelected(workspace.workspaceId),
                    },
                    h('span', { className: 'dsh-sm-radio', 'aria-hidden': true }),
                    h(
                      'span',
                      { className: 'dsh-sm-option-text' },
                      h('span', { className: 'dsh-sm-option-title' }, workspace.title || workspace.path),
                      h('span', { className: 'dsh-sm-option-path' }, workspace.path),
                    ),
                  )),
                ),
              ),
          ),
          h(
            'label',
            { className: 'dsh-sm-check', ...(busy || terminal ? { 'aria-disabled': true } : {}) },
            h('input', {
              type: 'checkbox',
              checked: deleteSource,
              disabled: busy || terminal,
              onChange: (event) => setDeleteSource(event.target.checked),
            }),
            h('span', null, t('dialog.deleteSource')),
          ),
          h('p', { className: 'dsh-sm-hint' }, deleteSource ? t('dialog.hintDelete') : t('dialog.hintArchive')),
          busy ? h('p', { className: 'dsh-sm-status', role: 'status', 'aria-live': 'polite' }, t('dialog.pending')) : null,
          error === null ? null : h('p', { className: 'dsh-sm-error', role: 'alert' }, error),
          h(
            'div',
            { className: 'dsh-sm-footer' },
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-sm-btn',
                disabled: busy,
                onClick: () => setPending(null),
                autoFocus: candidates.length === 0,
              },
              t('dialog.cancel'),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-sm-btn dsh-sm-btn-primary',
                disabled: busy || terminal || effective === null,
                onClick: move,
              },
              t('dialog.confirm'),
            ),
          ),
        ),
      )
    }

    function SessionMoveOverlay(props) {
      const { t, useWorkspaces } = props
      const request = React.useSyncExternalStore(subscribePending, getPending, getPending)
      const notice = React.useSyncExternalStore(subscribeToast, getToast, getToast)

      const dialog = request === null ? null : h(MoveDialogForm, {
        key: request.sessionId,
        request,
        t,
        useWorkspaces,
      })

      const toastNode = notice === null ? null : h(
        'div',
        {
          className: `dsh-sm-toast${notice.tone === undefined ? '' : ` is-${notice.tone}`}`,
          role: 'status',
          'aria-live': 'polite',
        },
        notice.text,
      )

      if (dialog === null && toastNode === null) return null
      return h(React.Fragment, null, dialog, toastNode)
    }

    return {
      inject: ['slots', 'locale', 'uiWorkspace'],
      apply(ctx) {
        openSession = (sessionId) => { ctx.uiWorkspace.openSession(sessionId) }

        ctx.effect(
          () => ctx.locale.register(NS, { zh, en }),
          'session-move: dictionaries',
        )

        ctx.effect(() => {
          const style = document.createElement('style')
          style.dataset.dshPlugin = 'session-move'
          style.textContent = CSS
          document.head.appendChild(style)
          return () => {
            style.remove()
            if (toastTimer !== null) {
              clearTimeout(toastTimer)
              toastTimer = null
            }
          }
        }, 'session-move: styles')

        ctx.slots.inject('sidebar.workspaces.session.menu.item', () => ctx.slots.register(
          {
            name: 'sidebar.workspaces.session.menu.item',
            id: 'session-move',
            order: 400,
            locale: NS,
          },
          SessionMoveMenuItem,
        ))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register(
          {
            name: 'shell.overlay',
            id: 'session-move-dialog',
            locale: NS,
          },
          SessionMoveOverlay,
        ))
      },
    }
  },
})
