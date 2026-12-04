/**
 * Browser half of the "delete session" bundle.
 *
 * Adds a destructive row to the sidebar session "..." menu and renders a
 * confirmation dialog in the frame overlay. The actual deletion happens in the
 * package's Host half through POST /api/local/session-delete.
 */
window.__ModuleLoader__.load({
  id: '@local/session-delete',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'sessionDelete'
    // Document-relative, exactly like the shipped `connection.rpc.call` transport.
    const ROUTE = 'api/local/session-delete'
    const ACTION_HEADER = 'x-dsh-local-action'

    const zh = {
      'menu.deleteSession': '删除会话',
      'dialog.title': '删除此会话？',
      'dialog.desc': '“{title}”的会话记录将从本机永久删除，且无法恢复。',
      'dialog.hint': '如果只是想从列表中收起，请改用“归档会话”，归档可以撤销。',
      'dialog.pending': '正在删除…',
      'dialog.cancel': '取消',
      'dialog.confirm': '永久删除',
      'error.live': '该会话正在运行中，请先停止后再删除。',
      'error.active': '该会话还有未结束的工作（{kinds}），请先停止后再删除。',
      'error.kind': '未结束的工作',
      'error.notFound': '没有找到该会话的存储记录，可能已经被删除。',
      'error.generic': '删除失败：{message}',
    }
    const en = {
      'menu.deleteSession': 'Delete session',
      'dialog.title': 'Delete this session?',
      'dialog.desc': 'The transcript of “{title}” will be permanently removed from this device and cannot be recovered.',
      'dialog.hint': 'To hide it from the list instead, use “Archive session”, which can be undone.',
      'dialog.pending': 'Deleting…',
      'dialog.cancel': 'Cancel',
      'dialog.confirm': 'Delete permanently',
      'error.live': 'This session is still running. Stop it before deleting.',
      'error.active': 'This session still has unfinished work ({kinds}). Stop it before deleting.',
      'error.kind': 'unfinished work',
      'error.notFound': 'No stored log was found for this session; it may already be deleted.',
      'error.generic': 'Delete failed: {message}',
    }

    const CSS = [
      '.dsh-sd-item{display:flex;align-items:center;gap:8px;width:100%;box-sizing:border-box;padding:6px 10px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-state-error-primary);font:inherit;font-size:13px;line-height:20px;text-align:left;cursor:pointer}',
      '.dsh-sd-item:hover{background:var(--dsw-alias-bg-layer-2)}',
      '.dsh-sd-item:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}',
      '.dsh-sd-icon{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;flex:none}',
      '.dsh-sd-overlay{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.38);z-index:2147483000;pointer-events:auto}',
      '.dsh-sd-card{width:min(440px,calc(100vw - 48px));box-sizing:border-box;padding:20px;border-radius:12px;background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l1);box-shadow:0 18px 48px rgba(0,0,0,.32)}',
      '.dsh-sd-title{margin:0 0 8px;font-size:15px;font-weight:600;line-height:22px}',
      '.dsh-sd-desc{margin:0 0 8px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary);word-break:break-word}',
      '.dsh-sd-hint{margin:0 0 16px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-sd-error{margin:0 0 16px;padding:8px 10px;border-radius:8px;font-size:12px;line-height:18px;color:var(--dsw-alias-state-error-primary);background:var(--dsw-alias-bg-layer-2)}',
      '.dsh-sd-status{margin:0 0 16px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-sd-footer{display:flex;justify-content:flex-end;gap:8px}',
      '.dsh-sd-btn{font:inherit;font-size:13px;line-height:20px;padding:6px 14px;border-radius:8px;cursor:pointer;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-primary)}',
      '.dsh-sd-btn:hover{background:var(--dsw-alias-bg-layer-2)}',
      '.dsh-sd-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}',
      '.dsh-sd-btn[disabled]{opacity:.5;cursor:default}',
      '.dsh-sd-btn-danger{border-color:transparent;background:var(--dsw-alias-state-error-primary);color:#fff}',
      '.dsh-sd-btn-danger:hover{background:var(--dsw-alias-state-error-primary);filter:brightness(1.08)}',
    ].join('\n')

    /** One pending confirmation for the whole page. */
    const listeners = new Set()
    let pending = null
    const setPending = (next) => {
      pending = next
      for (const listener of [...listeners]) listener()
    }
    const subscribe = (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    }
    const snapshot = () => pending

    const TrashIcon = () =>
      h(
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
        h('path', { d: 'M3 4.5h10' }),
        h('path', { d: 'M6.2 4.5V3.2h3.6v1.3' }),
        h('path', { d: 'M4.3 4.5l.6 8.1a1.2 1.2 0 0 0 1.2 1.1h3.8a1.2 1.2 0 0 0 1.2-1.1l.6-8.1' }),
        h('path', { d: 'M6.6 7v4M9.4 7v4' }),
      )

    function interpolate(template, values) {
      return template.replace(/\{(\w+)\}/g, (_match, key) =>
        values[key] === undefined || values[key] === null ? '' : String(values[key]),
      )
    }

    async function deleteOnHost(sessionId) {
      const response = await fetch(ROUTE, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'content-type': 'application/json',
          [ACTION_HEADER]: 'session-delete',
        },
        body: JSON.stringify({ sessionId }),
      })
      let value = null
      try {
        value = await response.json()
      } catch {
        value = null
      }
      if (response.ok && value && value.ok === true) return { ok: true, value }
      return { ok: false, value, status: response.status }
    }

    /** One row of a Session's "..." menu: the destructive delete action. */
    function DeleteSessionMenuItem(props) {
      const { sessionId, displayTitle, useMenuOpenState, t } = props
      const [, setMenuOpen] = useMenuOpenState()
      return h(
        'button',
        {
          type: 'button',
          role: 'menuitem',
          className: 'dsh-sd-item',
          onClick: () => {
            setMenuOpen(false)
            setPending({ sessionId, displayTitle })
          },
        },
        h('span', { className: 'dsh-sd-icon' }, h(TrashIcon)),
        h('span', null, t('menu.deleteSession')),
      )
    }

    /** Frame-overlay confirmation dialog. */
    function DeleteSessionConfirmDialog(props) {
      const { t } = props
      const request = React.useSyncExternalStore(subscribe, snapshot, snapshot)
      const [busy, setBusy] = React.useState(false)
      const [error, setError] = React.useState(null)
      const sessionId = request ? request.sessionId : null

      React.useEffect(() => {
        setBusy(false)
        setError(null)
      }, [sessionId])

      React.useEffect(() => {
        if (sessionId === null) return undefined
        const onKeyDown = (event) => {
          if (event.key === 'Escape' && !busy) {
            event.stopPropagation()
            setPending(null)
          }
        }
        window.addEventListener('keydown', onKeyDown, true)
        return () => window.removeEventListener('keydown', onKeyDown, true)
      }, [sessionId, busy])

      if (request === null || sessionId === null) return null

      const title = request.displayTitle || sessionId

      const confirm = () => {
        if (busy) return
        setBusy(true)
        setError(null)
        deleteOnHost(sessionId)
          .then((result) => {
            if (result.ok) {
              setPending(null)
              return
            }
            const value = result.value || {}
            const code = value.code
            if (code === 'session-live') {
              setError(t('error.live'))
            } else if (code === 'session-active') {
              const kinds = Array.isArray(value.kinds) && value.kinds.length > 0 ? value.kinds.join(', ') : t('error.kind')
              setError(interpolate(t('error.active'), { kinds }))
            } else if (code === 'session-not-found') {
              setError(t('error.notFound'))
              setPending(null)
            } else {
              const message = value.message || `HTTP ${result.status}`
              setError(interpolate(t('error.generic'), { message }))
            }
          })
          .catch((reason) => {
            setError(interpolate(t('error.generic'), { message: String(reason && reason.message ? reason.message : reason) }))
          })
          .finally(() => {
            setBusy(false)
          })
      }

      return h(
        'div',
        {
          className: 'dsh-sd-overlay',
          onClick: () => {
            if (!busy) setPending(null)
          },
        },
        h(
          'div',
          {
            className: 'dsh-sd-card',
            role: 'dialog',
            'aria-modal': true,
            'aria-label': t('dialog.title'),
            onClick: (event) => event.stopPropagation(),
          },
          h('h2', { className: 'dsh-sd-title' }, t('dialog.title')),
          h('p', { className: 'dsh-sd-desc' }, interpolate(t('dialog.desc'), { title })),
          h('p', { className: 'dsh-sd-hint' }, t('dialog.hint')),
          busy ? h('p', { className: 'dsh-sd-status' }, t('dialog.pending')) : null,
          error === null ? null : h('p', { className: 'dsh-sd-error', role: 'alert' }, error),
          h(
            'div',
            { className: 'dsh-sd-footer' },
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-sd-btn',
                disabled: busy,
                onClick: () => setPending(null),
                autoFocus: true,
              },
              t('dialog.cancel'),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-sd-btn dsh-sd-btn-danger',
                disabled: busy,
                onClick: confirm,
              },
              t('dialog.confirm'),
            ),
          ),
        ),
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () =>
            ctx.locale.register(NS, {
              zh,
              en,
            }),
          'session-delete: dictionaries',
        )

        ctx.effect(() => {
          const style = document.createElement('style')
          style.dataset.dshPlugin = 'session-delete'
          style.textContent = CSS
          document.head.appendChild(style)
          return () => {
            style.remove()
          }
        }, 'session-delete: styles')

        ctx.slots.inject('sidebar.workspaces.session.menu.item', () =>
          ctx.slots.register(
            {
              name: 'sidebar.workspaces.session.menu.item',
              id: 'session-delete',
              order: 500,
              locale: NS,
            },
            DeleteSessionMenuItem,
          ),
        )

        ctx.slots.inject('shell.overlay', () =>
          ctx.slots.register(
            {
              name: 'shell.overlay',
              id: 'session-delete-confirm',
              locale: NS,
            },
            DeleteSessionConfirmDialog,
          ),
        )
      },
    }
  },
})
