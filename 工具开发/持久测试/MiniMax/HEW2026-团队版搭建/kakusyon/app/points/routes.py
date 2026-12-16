from flask import redirect, render_template, session, url_for

from app.common import app, transaction
from app.services import point_service

# ボーナス付与条件（仮データ。仕様決定事項5章と同じ）。
BONUS_RULES = (
    {"label": "ユーザー登録成功", "amount": 1000, "note": "1アカウントにつき1回"},
    {"label": "初出品成功", "amount": 300, "note": "1アカウントにつき1回"},
    {
        "label": "PNGとレイヤーZIPの正式保存成功",
        "amount": 100,
        "note": "日本時間の暦日で1日1回",
    },
)


@app.get("/points")
def show_bonus_points():
    """ボーナス条件と獲得履歴を表示します。受け取り操作は設けません。"""
    user = session.get("user_id")
    if not user:
        return redirect(url_for("login_page"))
    with transaction() as cur:
        balance = point_service.get_point_balance(cur, user)
        ledger = point_service.list_point_transactions(cur, user)
    return render_template(
        "points.html", balance=balance, ledger=ledger, rules=BONUS_RULES
    )


@app.get("/points/charge")
def show_charge():
    """チャージ画面を表示します。Ver0.5では課金機能は提供しません。"""
    user = session.get("user_id")
    if not user:
        return redirect(url_for("login_page"))
    with transaction() as cur:
        balance = point_service.get_point_balance(cur, user)
    return render_template("charge.html", balance=balance)


@app.get("/points/payment")
def show_payment():
    """支払い画面への遷移先を表示します。決済処理は行いません。"""
    user = session.get("user_id")
    if not user:
        return redirect(url_for("login_page"))
    with transaction() as cur:
        balance = point_service.get_point_balance(cur, user)
    return render_template("payment.html", balance=balance)
