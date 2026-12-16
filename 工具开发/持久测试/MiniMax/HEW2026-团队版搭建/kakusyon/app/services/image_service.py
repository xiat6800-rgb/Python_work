from io import BytesIO
from pathlib import Path

from flask import abort, send_from_directory, session
from PIL import Image, UnidentifiedImageError

from app.common import ROOT, app, transaction
from app.config import get_setting
from app.services import access_control

STORAGE = Path(get_setting("UPLOAD_FOLDER", "kakusyon/art"))
if not STORAGE.is_absolute():
    STORAGE = ROOT / STORAGE
PUBLIC = STORAGE / "preview"
PRIVATE = STORAGE / "original"

# 合成PNGの上限。
MAX_PNG_BYTES = 5 * 1024 * 1024
# 公開用縮小画像の辺長。
PREVIEW_SIZE = (600, 600)


def validate_png(file):
    """実際の画像形式・ファイルサイズ・寸法を検証し、PNGのバイト列を返します。"""
    if not file:
        raise ValueError("画像がありません。")
    data = file.read(MAX_PNG_BYTES + 1)
    if len(data) > MAX_PNG_BYTES:
        raise ValueError("PNGは1枚5MiB以内です。")
    try:
        with Image.open(BytesIO(data)) as image:
            if image.format != "PNG" or image.size != (1024, 1024):
                raise ValueError("1024×1024のPNGが必要です。")
            image.load()
    except (OSError, UnidentifiedImageError, Image.DecompressionBombError) as exc:
        raise ValueError("PNGを読み込めません。") from exc
    return data


def save_png(key, file):
    """検証済みPNGをUUIDのファイル名で保存し、原寸と公開用の保存先を返します。"""
    png = validate_png(file)
    PRIVATE.mkdir(parents=True, exist_ok=True)
    PUBLIC.mkdir(parents=True, exist_ok=True)
    (PRIVATE / (key + ".png")).write_bytes(png)
    with Image.open(BytesIO(png)) as image:
        image.thumbnail(PREVIEW_SIZE)
        image.save(PUBLIC / (key + ".png"))
    return key + ".png"


@app.get("/drawings/<filename>")
def get_drawing(filename):
    """公開用プレビュー画像を返します。非公開・下書きの画像は作者等に限定します。"""
    with transaction() as cur:
        artwork = access_control.load_artwork_by_image(cur, filename)
        allowed = access_control.can_view_artwork(
            cur, artwork, session.get("user_id")
        )
    if (PUBLIC / filename).is_file():
        if not allowed:
            # 権限のない非公開画像は 404 で返します（存在を推測させないため）。
            abort(404)
        return send_from_directory(PUBLIC, filename)
    if artwork and not allowed:
        abort(404)
    # Existing installations stored public images here before private originals were introduced.
    return send_from_directory(Path(__file__).parent / "art", filename)
