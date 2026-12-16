# イベント開催期間と操作ごとの受付期限を検証する。
# イベント終了と約2時間後のアプリ停止を区別し、終了後は新規登録・描画開始・出品を拒否する。
# 詳細は「設計・要件/関数定義.md」と「設計・要件/仕様決定事項-2026-10-26.md」を参照。

"""イベント期間と操作の受付可否。"""

from datetime import datetime, timedelta, timezone

from app.config import get_setting

# 操作ごとの受付に必要な開催時間の余裕（分）。
OPERATION_LEAD_MINUTES = {
    "register": 0,
    "draw_start": 0,
    "publish": 0,
    "relist": 0,
    "stream_start": 0,
    "comment": 0,
}


def event_time(name):
    """環境変数からイベント日時を取得します。設定が無ければ None を返します。"""
    value = get_setting(name)
    if value:
        dt = datetime.fromisoformat(value)
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone(timedelta(hours=9)))
    return None


def validate_event_operation(operation, minutes=0):
    """操作ごとの受付期限を検証し、受付できる場合は True を返します。

    `minutes` は操作後に確保したい開催時間（分）です。
    """
    start = event_time("EVENT_START")
    end = event_time("EVENT_END")
    now = datetime.now(timezone.utc)
    if start and now < start:
        return False
    if not end:
        return True
    if now >= end:
        return False
    required = minutes or OPERATION_LEAD_MINUTES.get(operation, 0)
    return now + timedelta(minutes=required) <= end


def is_event_open(minutes=0):
    """イベント期間内なら True を返します。"""
    return validate_event_operation("generic", minutes)
