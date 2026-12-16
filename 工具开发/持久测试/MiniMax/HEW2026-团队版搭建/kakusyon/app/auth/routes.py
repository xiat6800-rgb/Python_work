# 実装予定の概要（実装済みであることを示するものではありません）
# ユーザー名とパスワードによる登録・ログイン・ログアウトを受け付ける。メールは一切使用しない。
# ユーザー名重複・入力検証、パスワード照合、ログイン状態、本人の表示名変更を扱う。
# 復旧コードでの再設定と、現在のパスワード確認付きコード再発行を提供する。
# コードはハッシュ保存し、使用・再発行時に旧コードを無効化する。イベント終了後は新規登録不可。
# 詳細は「設計・要件/関数定義.md」と「設計・要件/仕様決定事項-2026-10-26.md」を参照。

from flask import flash, redirect, render_template, request, session, url_for

from app.common import app, connect_sql, transaction, event_open
from app.services import auth_service, rate_limit_service
from app.services.point_service import grant_bonus_points
from mysql.connector import IntegrityError

# パスワードの長さ制限。短すぎる入力を防ぎ、巨大な入力による負荷も避けます。
MIN_PASSWORD_LENGTH = 8
MAX_PASSWORD_LENGTH = 128


def password_problem(password):
    """パスワードが条件を満たさなければ理由の日本語を返します。満たせば None です。"""
    if not password:
        return "Please fill in the password."
    if len(password) < MIN_PASSWORD_LENGTH:
        return f"パスワードは{MIN_PASSWORD_LENGTH}文字以上で入力してください。"
    if len(password) > MAX_PASSWORD_LENGTH:
        return f"パスワードは{MAX_PASSWORD_LENGTH}文字以下で入力してください。"
    return None


@app.route("/sign_up", methods=["POST"])  # signup
def register():
    # email = request.args.get('email') #いる？要らない？
    password = request.form.get("password")
    confirmation = request.form.get("confirmation")
    # ユーザー名とディスプレイ名追加
    username = request.form.get("username")
    disp_name = request.form.get("display_name")

    if not event_open():
        flash("イベント期間外のため登録できません。", "error")
        return redirect(url_for("signup_page"))
    if not username or len(username) > 20 or len(disp_name or "") > 50:
        flash("ユーザー名は1〜20文字、表示名は50文字以内で入力してください。", "error")
        return redirect(url_for("signup_page"))
    username_double = is_username_taken(username)
    if username_double:
        flash("Username already taken.", "error")
        return redirect(url_for("signup_page"))  # expect bug

    if not disp_name:
        disp_name = username

    problem = password_problem(password)
    if problem:
        flash(problem, "error")
        return redirect(url_for("signup_page"))
    if password != confirmation:
        flash("Passwords do not match. Please try again.", "error")
        return redirect(url_for("signup_page"))  # expect bug

    recovery, recovery_hash = auth_service.generate_recovery_code()
    hashed_password = auth_service.hash_password(password)
    try:
        with transaction() as cur:
            cur.execute(
                "INSERT INTO users(username,disp_name,password_hash,recovery_hash) VALUES(%s,%s,%s,%s)",
                (
                    username,
                    disp_name,
                    hashed_password,
                    recovery_hash,
                ),
            )
            user_id = cur.lastrowid
            grant_bonus_points(cur, user_id, 1000)
    except IntegrityError:
        flash("Username already taken.", "error")
        return redirect(url_for("signup_page"))
    session.clear()
    session["user_id"] = user_id
    session["username"] = username
    session["disp_name"] = disp_name

    return (
        render_template("recovery.html", code=recovery),
        200,
        {"Cache-Control": "no-store"},
    )


def is_username_taken(username):
    """そのユーザー名が既に登録済みかを確認します。"""
    conn = connect_sql()
    cursor = conn.cursor()
    query = "SELECT username FROM users where username = %s"
    params = (username,)
    cursor.execute(query, params)
    result = cursor.fetchone()
    cursor.close()
    conn.close()
    value = False
    if result:
        value = True
    return value


@app.route("/log_in", methods=["POST"])
def login():
    username = request.form.get("username")
    password = request.form.get("password")

    # 連続した失敗で総当たりを止めるため、接続元とユーザー名の組で回数制限します。
    key = rate_limit_service.client_key(request, username or "")
    if not rate_limit_service.check("login", key):
        flash("試行回数が多すぎます。しばらくしてからお試しください。", "error")
        return redirect(url_for("login_page"))

    conn = connect_sql()
    cursor = conn.cursor()
    query = "SELECT id, username, disp_name, password_hash FROM users WHERE username = %s AND is_active"
    cursor.execute(query, (username,))
    result = cursor.fetchone()
    cursor.close()
    conn.close()

    if (not result) or (not auth_service.verify_password({"password_hash": result[3]}, password)):  # pyright: ignore[reportArgumentType]
        flash("Invalid username or Password", "error")
        return redirect(url_for("login_page"))

    rate_limit_service.reset("login", key)
    session.clear()
    session["user_id"] = result[0]  # pyright: ignore[reportArgumentType]
    session["username"] = result[1]  # pyright: ignore[reportArgumentType]
    session["disp_name"] = result[2]  # pyright: ignore[reportArgumentType]

    flash("Log in success!", "success")

    return redirect(url_for("index"))


@app.route("/login_page")
def login_page():
    return render_template("login.html")


@app.route("/signup_page")
def signup_page():
    return render_template("signup.html")


@app.post("/logout")
def logout():
    session.clear()
    return redirect(url_for("index"))


@app.get("/account")
def show_account():
    """本人のアカウント画面を表示します。"""
    if not session.get("user_id"):
        return redirect(url_for("login_page"))
    with transaction() as cur:
        cur.execute(
            "SELECT username,disp_name FROM users WHERE id=%s", (session["user_id"],)
        )
        row = cur.fetchone() or {}
    return render_template(
        "personal.html",
        view="profile",
        log_in=True,
        username=row.get("username") or session.get("username"),
        disp_name=row.get("disp_name") or session.get("disp_name"),
    )


@app.post("/profile")
def update_display_name():
    if not session.get("user_id"):
        return redirect(url_for("login_page"))
    name = request.form.get("display_name", "").strip()
    if 1 <= len(name) <= 50:
        with transaction() as cur:
            cur.execute(
                "UPDATE users SET disp_name=%s WHERE id=%s", (name, session["user_id"])
            )
        session["disp_name"] = name
        flash("表示名を変更しました。", "success")
    else:
        flash("表示名は1〜50文字で入力してください。", "error")
    return redirect(url_for("show_account"))


@app.route("/recover", methods=["GET", "POST"])
def reset_password():
    if request.method == "GET":
        return render_template("recovery.html")
    name = request.form.get("username", "")
    password = request.form.get("password", "")
    # 復旧コードの連続推測を止めるため、接続元とユーザー名の組で回数制限します。
    key = rate_limit_service.client_key(request, name)
    if not rate_limit_service.check("recover", key, limit=5, window=600):
        flash("試行回数が多すぎます。しばらくしてからお試しください。", "error")
        return render_template("recovery.html"), 429
    problem = password_problem(password)
    if problem:
        flash(problem, "error")
        return render_template("recovery.html"), 400
    with transaction() as cur:
        cur.execute(
            "SELECT id,recovery_hash FROM users WHERE username=%s AND is_active FOR UPDATE",
            (name,),
        )
        user = cur.fetchone()
        if (
            not password
            or not user
            or not user["recovery_hash"]
            or not auth_service.verify_password(
                {"password_hash": user["recovery_hash"]}, request.form.get("code", "")
            )
        ):
            flash(
                "ユーザー名・復旧コード・新しいパスワードを確認してください。", "error"
            )
            return render_template("recovery.html"), 400
        cur.execute(
            "UPDATE users SET password_hash=%s,recovery_hash=NULL WHERE id=%s",
            (auth_service.hash_password(password), user["id"]),
        )
    rate_limit_service.reset("recover", key)
    session.clear()
    flash(
        "パスワードを再設定しました。ログイン後に復旧コードを再発行できます。",
        "success",
    )
    return redirect(url_for("login_page"))


@app.post("/profile/recovery")
def regenerate_recovery_code():
    if not session.get("user_id"):
        return redirect(url_for("login_page"))
    # 復旧コードの連続発行を止めるため、接続元とユーザーIDの組で回数制限します。
    key = rate_limit_service.client_key(request, str(session.get("user_id")))
    if not rate_limit_service.check("recovery_code", key, limit=5, window=600):
        flash("試行回数が多すぎます。しばらくしてからお試しください。", "error")
        return redirect(url_for("show_account"))
    with transaction() as cur:
        cur.execute(
            "SELECT password_hash FROM users WHERE id=%s FOR UPDATE",
            (session["user_id"],),
        )
        if not auth_service.verify_password(
            {"password_hash": cur.fetchone()["password_hash"]}, request.form.get("password", "")
        ):
            flash("現在のパスワードを確認してください。", "error")
            return redirect(url_for("show_account"))
        code, code_hash = auth_service.generate_recovery_code()
        cur.execute(
            "UPDATE users SET recovery_hash=%s WHERE id=%s",
            (code_hash, session["user_id"]),
        )
    return (
        render_template("recovery.html", code=code),
        200,
        {"Cache-Control": "no-store"},
    )
