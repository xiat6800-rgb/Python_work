# 実ブラウザ回帰テスト（tools/e2e）

報告書に記録した検証を、第三者が再現できる形で置くためのものです。
すべてのパス・接続先は環境変数で決まり、ハードコードされた機械固有の値
（DB 名・ポート・アップロード先・保存箇所）は使いません。

## 必要なもの

- Python 3.13（`pip install -r requirements.txt`）
- MySQL 8.0（MariaDB は未検証。`DB-deploy/deploy.sql` は MariaDB 前提の書き方を含みます）
- Google Chrome と Selenium Manager（`selenium` 4.38 以上。chromedriver は自動で解決）
- テスト-suite ごとに Chrome を3〜4枚起動します。メモリ8GB程度が目安

## 手順

```powershell
# 1) 設定を作る（.env は Git 管理外。.env.example をコピーして書き換える）
copy .env.example .env

# 2) 依存を入れる
pip install -r requirements.txt

# 3) テスト用データベースを作る（HEW_TEST_DB の名前のDBのみを操作します）
python tools/e2e/prepare_db.py --drop

# 4) 回帰を実行する（内部で waitress を起動し、終了後に停止します）
python tools/e2e/run_all.py
```

`run_all.py` はスイートが1つでも失敗すると終了コード `1` を返します。

### 既にサーバーを起動している場合

```powershell
python tools/e2e/run_all.py --no-server
```

その場合、起動中のサーバーが `HEW_TEST_BASE_URL` を指し、
`HEW_TEST_DB` のデータベースを参照している必要があります。

### スイートを絞って実行する

```powershell
python tools/e2e/run_all.py --only access,comment
```

## 環境変数

| 変数 | 既定 | 用途 |
|---|---|---|
| `HEW_TEST_DB` | `hew_test` | テスト用データベース名 |
| `HEW_TEST_BASE_URL` | `http://127.0.0.1:5000` | 対象URL |
| `HEW_TEST_PORT` | URLのポート | 内部で起動するサーバーのポート |
| `HEW_TEST_RESULT_DIR` | `tools/e2e/result` | スクリーンショットの出力先 |
| `HEW_ALLOW_NONTEST_DB` | 未設定 | `1` を指定すると test 以外のDBも許可します（本番DB禁止） |

`HEW_TEST_DB` に `test` が含まれない場合、ツールは接続を拒否して終了します。
本番データへ誤爆させないための保護です。

## スイート一覧

| ファイル | 対象 |
|---|---|
| `browser_test.py` | 描画→正式保存→出品（実ブラウザ・ZIP書き出し確認） |
| `confirm_test.py` | 確認ダイアログからの実送信（入札・取消・再出品・拒否系） |
| `autobid_test.py` | 自動入札の上限設定・停止・代理入札 |
| `autobid_match_test.py` | 同額上限での優先順位 |
| `balance_test.py` | 残高不足の拒否と残高の整合 |
| `favorite_test.py` | 作品とオークションのお気に入り |
| `points_test.py` | ポイント・チャージ・支払い画面 |
| `stream_test.py` | 配信準備・開始・中断・復帰・終了 |
| `comment_test.py` | 配信コメントの投稿・削除・非表示・限速 |
| `admin_test.py` | 管理者の出品取消・作品の非公開化・コメント監査 |
| `access_test.py` | 非公開リソースの直链、CSRF、パスワード方針、連続試行制限 |
| `edge_test.py` | 復旧コード（単回使用・再発行で旧コード無効）、自分の作品への入札、終了後の入札、アップロード検証、管理者取消での二重返還、並行入札での残高と台帳の整合 |
| `align_test.py` | 関数名・配置先の整備で移動した経路（アプリ内テスト） |
| `test_save_draft_assets.py` | 存在判定の修正（アプリ内テスト） |

`access_test.py` と `align_test.py` など、テストデータはそのスイート内で作成します。
固定のユーザーID・固定の競売価格・既存のアップロード
フォルダーに依存しません。

## 性能テストとの違い

`tools/perf/perf_test.py` は**テストデータを消去する**性能計測用です。
必ずテスト用データベースに対して単独で実行し、業務データには実行しないでください。
