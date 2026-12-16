# HEW 2026 グループワーク

## 動作環境
python 3.13.5\
MySQL 8.0.43（統合版で検証済み）／ MariaDB（`deploy.sql` の想定。実機では未検証）\
waitress 3.0.2（WSGI サーバー。`requirements.txt` に含む）\

## 使用ツール
Ver0.5ではStripe連携・テスト決済・実課金は行いません。

制作配信は「配信の状態管理・中断復旧・終了・コメント機能」までを実装しており、
リアルタイムの映像・音声の視聴は含みません（メディア方式は未決・別途設計が必要）。

## 設計資料

最新の合意は[仕様決定事項（2026/10/26）](docs/仕様決定事項-2026-10-26.md)を参照してください。
統合版の構成・検証結果・残課題は[統合版構成報告（2026/12/01）](docs/統合版構成報告-2026-12-01.md)を参照してください。
ユーザー名で認証し、メールアドレスは使用しません。1日開催・終了約2時間後の停止を想定しています。仕様は設計段階であり、コード・SQLが対応済みという意味ではありません。

## セットアップ

`.env` は Git 管理外です。`.env.example` をコピーして自分の環境へ書き換えてください。

```powershell
copy .env.example .env          # Windows のコマンドプロンプトの場合
pip install -r requirements.txt        # 実行時のみ
pip install -r requirements-dev.txt    # テスト・性能計測を行う場合
```

### データベースの準備

**アップグレードの前に必ずバックアップを取ってください。**

```powershell
# 1. バックアップ（DATABASE_URL の DB 名を指定）
mysqldump -u root -p --single-transaction hew > backup_before_migrate.sql

# 2. マイグレーション（deploy.sql → upgrade-drawing.sql → upgrade-stream.sql の順に自動適用）
python tools/db_migrate.py

# 適用状況の確認 / 実行予定の確認
python tools/db_migrate.py --status
python tools/db_migrate.py --dry-run
```

適用履歴は `schema_migrations` テーブルに記録され、適用済みのスクリプトはスキップされます。
各SQLスクリプトは冪等（再実行しても壊れない）なので、空のDB・手作業で更新済みのDBの
どちらに対して実行しても同じ結果になります。`mysql -u root -p < DB-deploy/deploy.sql`
のように手動で適用する場合も、同ファイル群をそのまま再実行できます。

## 起動

開発・展示・実運用・性能計測はすべて同じコマンド・同じ構成（waitress）で起動します。

```powershell
cd kakusyon
python main.py                  # waitress: http://127.0.0.1:5000
python main.py --dev            # Flask 開発サーバー（デバッグ用のみ）
```

接続先は `HOST` / `PORT` 環境変数で変えられます。従来どおり
`waitress-serve --listen=127.0.0.1:5000 --threads=32 main:app`（アプリ指定は
オプションの後ろ）でも起動できます。

リバースプロキシ配下で運用する場合は `.env` に `TRUSTED_PROXY_COUNT=1` を設定してください
（`X-Forwarded-For` / `-Proto` / `-Host` を信頼して接続元・URLを補正します）。

## テスト

```powershell
# テスト用データベースを作り、全回帰を実行します（テスト用DBのみを操作します）
python tools/e2e/prepare_db.py --drop
python tools/e2e/run_all.py
```

詳細は [tools/e2e/README.md](tools/e2e/README.md) を参照してください。
push / pull request ごとに GitHub Actions（[.github/workflows/ci.yml](.github/workflows/ci.yml)）が
MySQL 8.0 コンテナ + ヘッドレス Chrome で同じ回帰を実行します。
性能計測は `python tools/perf/perf_test.py` です。**テストデータが消去されるため、必ずテスト用データベースに対して単独で実行してください。**
