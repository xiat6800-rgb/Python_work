# 登録済みタグから検索条件を受け取り、公開作品の検索結果を表示する。
# 複数タグはすべてを持つ作品を返すAND条件とする。
# 具体的な取得処理はタグサービスへ委ね、下書き・非公開作品を除外する。
# 詳細は「設計・要件/関数定義.md」と「設計・要件/仕様決定事項-2026-10-26.md」を参照。

"""タグ検索の入口。

タグの取得とAND検索は `services/tag_service.py` が持つ。
"""

from flask import render_template, request

from app.common import app, transaction
from app.services import tag_service


@app.get("/search")
def search_artworks():
    """公開作品の検索条件を受け付け、結果を表示します。"""
    tag_ids = request.args.getlist("tag", type=int)
    with transaction() as cur:
        tags = tag_service.list_tags(cur)
        results = tag_service.find_artworks_by_tags(cur, tag_ids)
    return render_template(
        "search.html",
        tags=tags,
        results=results,
        selected_tags=set(tag_ids),
    )
