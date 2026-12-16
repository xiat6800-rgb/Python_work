# 定期実行・開発用のCLIコマンドを登録する。
# 業務処理は各サービスを呼び出すだけで、ここでは登録と結果表示だけを担当する。
# 定期処理はWindowsタスクスケジューラから実行する。
# 詳細は「設計・要件/関数定義.md」と「設計・要件/仕様決定事項-2026-10-26.md」を参照。

"""CLIコマンドの登録。

`flask --help` に現れるコマンドはここで登録する。
"""


def register_commands(application):
    """アプリにCLIコマンドを登録します。"""

    @application.cli.command("close-auctions")
    def close_auctions_command():
        """終了対象の競売を確定します。"""
        from app.services.auction_service import close_expired_auctions

        closed = close_expired_auctions()
        print(f"終了確定した競売: {closed}")

    @application.cli.command("seed-tags")
    def seed_tags_command():
        """初期タグを準備します。"""
        from app.common import transaction

        tags = (
            "free",
            "vehicle",
            "animal",
            "insect",
            "plant",
            "food",
            "chara",
            "domae",
        )
        with transaction() as cur:
            for name in tags:
                cur.execute(
                    "INSERT INTO tags(name) VALUES(%s) ON DUPLICATE KEY UPDATE name=VALUES(name)",
                    (name,),
                )
        print(f"初期タグを準備しました: {len(tags)}件")

    @application.cli.command("seed-users")
    def seed_users_command(count=5, password="Passw0rd!"):
        """開発用ユーザーを準備します。"""
        from werkzeug.security import generate_password_hash

        from app.common import transaction

        created = 0
        with transaction() as cur:
            for index in range(1, int(count) + 1):
                username = f"dev{index}"
                cur.execute("SELECT id FROM users WHERE username=%s", (username,))
                if cur.fetchone():
                    continue
                cur.execute(
                    "INSERT INTO users(username,disp_name,password_hash) VALUES(%s,%s,%s)",
                    (username, f"開発ユーザー{index}", generate_password_hash(password)),
                )
                created += 1
        print(f"作成した開発ユーザー: {created}件")

    @application.cli.command("close-stale-streams")
    def close_stale_streams_command():
        """復帰期限を超えた配信を終了します。"""
        from app.common import transaction
        from app.services import stream_service

        with transaction() as cur:
            closed = stream_service.close_stale_streams(cur)
        print(f"終了した配信: {closed}")

    @application.cli.command("purge-comment-bodies")
    def purge_comment_bodies_command():
        """保存期限に到達した非公開コメント本文を消去します。"""
        from app.common import transaction
        from app.services import comment_service

        with transaction() as cur:
            purged = comment_service.purge_expired_comment_bodies(cur)
        print(f"本文を消去したコメント: {purged}")
