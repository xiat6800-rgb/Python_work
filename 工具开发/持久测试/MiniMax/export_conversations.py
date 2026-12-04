#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
导出本机 MCode/MiniMax 本地对话为 Markdown。

数据源（只读，不修改任何原库）：
  1. SQLite  v2\\sqlite\\runtime-state.sqlite
       - local_runtime_sessions      会话元数据（标题/工作区/时间/归档）
       - local_runtime_message_rows  消息投影（仅 user/assistant 文本 + todo 事件）
  2. 文件系统 v2\\sessions\\<年>\\<月>\\<日>\\<时间>-session_<base64(session_id)>\\
       - messages.jsonl              完整对话流（user/assistant/toolResult/custom/
                                     compactionSummary，含工具调用参数与完整输出）

正文优先取 messages.jsonl，缺失时回退到 SQLite 投影。

用法：
  python export_conversations.py [--out <导出目录>] [--only-session <id>] [--no-index]
"""

import argparse
import base64
import html
import json
import os
import re
import shutil
import sqlite3
import sys
from collections import Counter
from datetime import datetime

DATA_DIR = os.path.join(os.path.expanduser('~'), '.minimax')
DB_PATH = os.path.join(DATA_DIR, 'v2', 'sqlite', 'runtime-state.sqlite')
SESSIONS_ROOT = os.path.join(DATA_DIR, 'v2', 'sessions')

# 单条工具结果超过该字节数则截断，避免个别巨型输出把 md 撑爆
MAX_TOOL_OUTPUT = 30 * 1024

ILLEGAL_FS = re.compile(r'[<>:"/\\|?*\x00-\x1f]')
SPACE_RUN = re.compile(r'\s+')


# ---------------------------------------------------------------- helpers

def ts_to_str(ms):
    if not ms:
        return '—'
    return datetime.fromtimestamp(ms / 1000).strftime('%Y-%m-%d %H:%M:%S')


def sanitize(name, maxlen=60):
    """把任意字符串变成安全的 Windows 文件名片段。"""
    if not name:
        return 'untitled'
    name = ILLEGAL_FS.sub('_', str(name))
    name = SPACE_RUN.sub(' ', name).strip().strip('. ')
    name = name.replace(':', '-')
    if len(name) > maxlen:
        name = name[:maxlen].rstrip()
    return name or 'untitled'


def escape_text(s):
    """正文里的尖括号转义，避免 <system-reminder> 之类被当成 HTML 吞掉。"""
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def fence_block(text, lang=''):
    """用比内容中最长反引号围栏更长的围栏包裹，避免内部 ``` 提前闭合。"""
    if text is None:
        text = ''
    longest = 0
    for m in re.finditer(r'`{3,}', text):
        longest = max(longest, len(m.group(0)))
    fence = '`' * max(3, longest + 1)
    return f'{fence}{lang}\n{text}\n{fence}'


def human_size(n):
    if n < 1024:
        return f'{n} B'
    if n < 1024 * 1024:
        return f'{n / 1024:.1f} KB'
    return f'{n / 1024 / 1024:.1f} MB'


def basename_any(path):
    if not path:
        return ''
    path = path.replace('\\', '/').rstrip('/')
    return path.rsplit('/', 1)[-1] if path else ''


def normalize_ws(path):
    """统一工作区路径写法（斜杠方向、重复/尾部分隔符），让同一个目录不会被拆成两组。"""
    if not path:
        return ''
    p = str(path).replace('/', '\\').strip()
    while '\\\\' in p:
        p = p.replace('\\\\', '\\')
    p = p.rstrip('\\')
    return p


def ws_label(path, maxlen=48):
    """用路径末两段生成可辨识的目录名；父目录是盘符时只用末段。"""
    p = normalize_ws(path)
    if not p:
        return '未指定工作区'
    parts = [x for x in p.split('\\') if x]
    if not parts:
        return '未指定工作区'
    if len(parts) == 1:
        label = parts[0]
    else:
        parent = parts[-2]
        label = parts[-1] if re.match(r'^[A-Za-z]:$', parent) else f'{parent}-{parts[-1]}'
    label = sanitize(label, maxlen)
    if label.startswith('.') and len(label) > 1:
        label = '点' + label[1:]          # .minimax → 点minimax，避免被当成隐藏目录
    return label or '未指定工作区'


# ---------------------------------------------------------------- 读取数据

def build_session_dir_index():
    """session_id -> 会话目录（含 messages.jsonl 的优先）。"""
    index = {}
    if not os.path.isdir(SESSIONS_ROOT):
        return index
    for dp, dn, fn in os.walk(SESSIONS_ROOT):
        if 'manifest.json' not in fn:
            continue
        name = os.path.basename(dp)
        if 'session_' not in name:
            continue
        try:
            sid = base64.b64decode(name.split('session_', 1)[1]).decode()
        except Exception:
            continue
        index[sid] = dp
    return index


def load_sessions(cur):
    cur.execute("""
        select session_id, title, workspace_dir, created_at_ms, updated_at_ms,
               archived, session_type, session_kind, agent_name, status,
               parent_session_id, history_relative_dir
        from local_runtime_sessions
        order by created_at_ms asc
    """)
    cols = [d[0] for d in cur.description]
    return [dict(zip(cols, r)) for r in cur.fetchall()]


def load_sqlite_messages(cur, session_id):
    """回退路径：只用 SQLite 投影（无工具结果）。"""
    cur.execute(
        "select id, role, created_at_ms, data_json from local_runtime_message_rows "
        "where session_id=? order by id asc", (session_id,))
    out = []
    for mid, role, ts, data_json in cur.fetchall():
        try:
            d = json.loads(data_json)
        except Exception:
            continue
        if not role:                       # todo 等事件，投影里 role 为 NULL
            content = d.get('msg_content', '')
            try:
                parsed = json.loads(content)
                out.append({
                    'role': 'custom', 'timestamp': ts,
                    'content': [{'type': 'text', 'text': content}],
                    '_custom_type': parsed.get('eventType', 'event') if isinstance(parsed, dict) else 'event',
                })
                continue
            except Exception:
                pass
            out.append({
                'role': 'custom', 'timestamp': ts,
                'content': [{'type': 'text', 'text': content}],
                '_custom_type': 'event',
            })
            continue
        parts = []
        if d.get('msg_content'):
            parts.append({'type': 'text', 'text': d['msg_content']})
        out.append({
            'role': role, 'timestamp': ts, 'content': parts,
            '_model': d.get('model'), '_provider': d.get('provider'),
            '_finish_reason': d.get('finish_reason'),
        })
    return out


def load_jsonl_messages(path):
    msgs = []
    with open(path, encoding='utf-8', errors='replace') as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                o = json.loads(line)
            except Exception:
                continue
            m = o.get('message') or {}
            role = m.get('role')
            if not role:
                continue
            content = m.get('content')
            if isinstance(content, str):
                content = [{'type': 'text', 'text': content}]
            elif not isinstance(content, list):
                content = []
            msgs.append({
                'role': role,
                'timestamp': m.get('timestamp'),
                'content': content,
                '_custom_type': m.get('customType'),
                '_tool_name': m.get('toolName'),
                '_tool_call_id': m.get('toolCallId'),
                '_is_error': m.get('isError'),
                '_model': m.get('model'),
                '_provider': m.get('provider'),
                '_stop_reason': m.get('stopReason'),
                '_summary': m.get('summary'),
                '_turn_id': o.get('turn_id'),
            })
    return msgs


# ---------------------------------------------------------------- 渲染

ROLE_HEAD = {
    'user': '👤 用户',
    'assistant': '🤖 助手',
    'toolResult': '🔧 工具结果',
    'custom': '⚙️ 事件',
    'compactionSummary': '🗜 上下文压缩摘要',
    'system': '⚡ 系统',
}


def render_message(msg):
    role = msg.get('role') or 'unknown'
    head = ROLE_HEAD.get(role, role)
    ts = msg.get('timestamp')
    stamp = f' · {ts_to_str(ts)}' if ts else ''
    if role == 'toolResult':
        name = msg.get('_tool_name')
        err = ' · **错误**' if msg.get('_is_error') else ''
        head = f'🔧 工具结果 · `{name or "result"}`{err}'
    lines = [f'### {head}{stamp}', '']

    if role == 'compactionSummary':
        s = msg.get('_summary')
        if isinstance(s, str):
            lines += [escape_text(s), '']
        elif isinstance(s, list):
            for item in s:
                lines += [f'- {escape_text(str(item))}', '']
        else:
            lines += ['_(无摘要内容)_', '']
        return lines

    if role == 'custom':
        ct = msg.get('_custom_type')
        if ct:
            lines += [f'`{ct}`', '']

    for part in msg.get('content') or []:
        if not isinstance(part, dict):
            continue
        ptype = part.get('type')

        if ptype == 'text':
            text = part.get('text') or ''
            if not text.strip():
                continue
            if role == 'toolResult':
                # 工具输出原样进代码块，避免被当成 Markdown 渲染
                raw = text.encode('utf-8')
                truncated = False
                if len(raw) > MAX_TOOL_OUTPUT:
                    text = raw[:MAX_TOOL_OUTPUT].decode('utf-8', errors='ignore')
                    truncated = True
                lines += [fence_block(text)]
                if truncated:
                    lines += [f'_[已截断，完整输出 {human_size(len(raw))}]_']
                lines += ['']
            else:
                lines += [escape_text(text), '']

        elif ptype == 'thinking':
            think = part.get('thinking') or ''
            if think.strip():
                lines += [
                    '<details><summary>💭 思考过程</summary>', '',
                    fence_block(think), '', '</details>', ''
                ]

        elif ptype == 'toolCall':
            name = part.get('name') or 'unknown'
            args = part.get('arguments')
            if isinstance(args, str):
                try:
                    args = json.dumps(json.loads(args), ensure_ascii=False, indent=2)
                except Exception:
                    pass
            elif args is None:
                args = ''
            elif not isinstance(args, str):
                args = json.dumps(args, ensure_ascii=False, indent=2)
            lines += [
                f'<details><summary>🔨 工具调用 · <code>{escape_text(name)}</code></summary>', '',
                fence_block(args, 'json'), '', '</details>', ''
            ]

        elif ptype == 'image':
            mime = part.get('mimeType') or 'image'
            b64 = part.get('data') or ''
            approx = len(b64) * 3 / 4
            lines += [f'_[图片 {escape_text(mime)}，内联 base64 约 {human_size(int(approx))}]_', '']

    if role == 'toolResult':
        pass

    return lines


def render_session(sess, msgs, source_note):
    title = sess.get('title') or '(无标题)'
    role_counts = Counter(m.get('role') for m in msgs)

    out = [f'# {escape_text(title)}', '']
    out += [
        '| 项 | 值 |',
        '| --- | --- |',
        f'| 会话 ID | `{sess["session_id"]}` |',
        f'| 创建时间 | {ts_to_str(sess.get("created_at_ms"))} |',
        f'| 最后活动 | {ts_to_str(sess.get("updated_at_ms"))} |',
        f'| 工作区 | `{sess.get("workspace_dir") or "—"}` |',
        f'| 会话类型 | {sess.get("session_type")} / {sess.get("session_kind")} |',
        f'| Agent | {sess.get("agent_name")} |',
        f'| 归档 | {"是" if sess.get("archived") else "否"} |',
        f'| 消息数 | {len(msgs)}（用户 {role_counts.get("user", 0)} · 助手 {role_counts.get("assistant", 0)}'
        f' · 工具结果 {role_counts.get("toolResult", 0)} · 事件 {role_counts.get("custom", 0)}） |',
        f'| 数据来源 | {source_note} |',
        '',
        '---',
        '',
    ]

    if not msgs:
        out += ['_这个会话没有任何消息内容。_', '']
        return '\n'.join(out)

    for m in msgs:
        out += render_message(m)

    return '\n'.join(out)


# ---------------------------------------------------------------- 主流程

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), '对话导出'))
    ap.add_argument('--only-session', default=None, help='只导出会话 ID')
    ap.add_argument('--no-index', action='store_true', help='不生成索引.md')
    ap.add_argument('--clean', action='store_true', help='导出前清空输出目录')
    args = ap.parse_args()

    out_root = os.path.abspath(args.out)
    if args.clean and os.path.isdir(out_root):
        shutil.rmtree(out_root)
    os.makedirs(out_root, exist_ok=True)

    con = sqlite3.connect('file:' + DB_PATH + '?mode=ro', uri=True)
    cur = con.cursor()

    sessions = load_sessions(cur)
    if args.only_session:
        sessions = [s for s in sessions if s['session_id'] == args.only_session]
    dir_index = build_session_dir_index()

    ws_names = {}          # 目录名 -> 工作区路径（用于冲突判定）

    rows = []
    stats = Counter()
    total_bytes = 0

    for s in sessions:
        sid = s['session_id']
        ws = normalize_ws(s.get('workspace_dir') or '')
        s['workspace_dir'] = ws
        base = None
        for cand, path in ws_names.items():
            if path == ws:            # 同一个工作区 → 复用已有目录名
                base = cand
                break
        if base is None:
            cand = ws_label(ws)
            if cand not in ws_names:
                base = cand
            else:
                n = 2
                while f'{cand}-{n}' in ws_names:
                    n += 1
                base = f'{cand}-{n}'
            ws_names[base] = ws

        ws_dir = os.path.join(out_root, base)
        os.makedirs(ws_dir, exist_ok=True)

        created = s.get('created_at_ms') or 0
        dt = datetime.fromtimestamp(created / 1000)
        title = s.get('title') or '(无标题)'
        fname = sanitize(f'{dt.strftime("%Y-%m-%d_%H-%M")}_{title}_{sid[:12]}.md', 115)
        fpath = os.path.join(ws_dir, fname)

        sdir = dir_index.get(sid)
        jsonl = os.path.join(sdir, 'messages.jsonl') if sdir else None
        msgs, source_note = [], ''
        if jsonl and os.path.exists(jsonl) and os.path.getsize(jsonl) > 0:
            msgs = load_jsonl_messages(jsonl)
            source_note = f'`messages.jsonl`（完整对话流）'
            stats['from_jsonl'] += 1
        else:
            msgs = load_sqlite_messages(cur, sid)
            source_note = 'SQLite 消息投影（无工具调用明细）'
            stats['from_sqlite'] += 1

        if not msgs:
            stats['empty'] += 1
        content = render_session(s, msgs, source_note)
        with open(fpath, 'w', encoding='utf-8', newline='\n') as f:
            f.write(content)
        size = len(content.encode('utf-8'))
        total_bytes += size

        role_counts = Counter(m.get('role') for m in msgs)
        rows.append({
            'sid': sid, 'title': title, 'ws': ws, 'ws_base': base,
            'created': created, 'updated': s.get('updated_at_ms'),
            'archived': s.get('archived'), 'n': len(msgs), 'path': fpath,
            'rel': os.path.relpath(fpath, out_root).replace('\\', '/'),
            'counts': role_counts, 'source': source_note,
        })
        stats['total'] += 1

    con.close()

    # ---------------- 索引
    if not args.no_index:
        idx = ['# 本地对话导出索引', '']
        idx += [f'共 **{len(rows)}** 个会话，导出时间 {datetime.now().strftime("%Y-%m-%d %H:%M:%S")}，'
                f'合计约 {human_size(total_bytes)}。', '']
        idx += ['| 目录 | 会话数 |', '| --- | --- |']
        ws_count = Counter(r['ws_base'] for r in rows)
        for k, v in ws_count.most_common():
            idx.append(f'| [{k}]({encode(k)}/) | {v} |')
        idx += ['', '---', '', '## 全部会话', '',
                '| 创建时间 | 标题 | 工作区 | 消息数 | 状态 | 文件 |',
                '| --- | --- | --- | --- | --- | --- |']
        for r in sorted(rows, key=lambda x: x['created'], reverse=True):
            st = '已归档' if r['archived'] else '活跃'
            title = escape_text(r['title'] or '(无标题)')
            idx.append(
                f'| {ts_to_str(r["created"])} | {title} | `{r["ws"] or "—"}` | {r["n"]} | {st} '
                f'| [打开]({encode(r["rel"])}) |')
        with open(os.path.join(out_root, '索引.md'), 'w', encoding='utf-8', newline='\n') as f:
            f.write('\n'.join(idx) + '\n')

    print('=' * 60)
    print(f'输出目录 : {out_root}')
    print(f'会话总数 : {stats["total"]}')
    print(f'  来自 messages.jsonl : {stats["from_jsonl"]}')
    print(f'  来自 SQLite 投影     : {stats["from_sqlite"]}')
    print(f'  空会话               : {stats["empty"]}')
    print(f'合计大小 : {human_size(total_bytes)}')
    print('=' * 60)


def encode(rel):
    """把 Windows 路径转成 URL 友好的相对链接。"""
    out = []
    for ch in rel:
        if ch == ' ':
            out.append('%20')
        elif ch in '()<>[]{}':
            out.append('%%%02X' % ord(ch))
        else:
            out.append(ch)
    return ''.join(out)


if __name__ == '__main__':
    sys.exit(main())
