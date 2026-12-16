# レイヤーPNGとZIPの検証・保存をまとめる。
# 最大10レイヤー、各5MiB・合計50MiB、1024×1024、構成情報を検証し、ZIPへ保存する。
# 詳細は「設計・要件/関数定義.md」と「設計・要件/仕様決定事項-2026-10-26.md」を参照。

"""レイヤー群の検証とアーカイブ保存。"""

import json
from zipfile import ZipFile

from app.services.image_service import PRIVATE, validate_png

# レイヤー数の上限。
MAX_LAYERS = 10
# レイヤーPNG1枚と全レイヤー合計の容量上限。
MAX_LAYER_BYTES = 5 * 1024 * 1024
MAX_TOTAL_LAYER_BYTES = 50 * 1024 * 1024


def validate_layer_assets(files, metadata):
    """レイヤー構成と各画像の形式・容量を検証します。

    検証済みのレイヤー画像と構成情報の組を返します。
    """
    layers = files.getlist("layer")
    if not isinstance(metadata, list) or not 1 <= len(metadata) == len(layers) <= MAX_LAYERS:
        raise ValueError("レイヤー構成が不正です。")
    total = 0
    validated = []
    for file, layer in zip(layers, metadata):
        if (
            not isinstance(layer, dict)
            or not isinstance(layer.get("visible"), bool)
            or not isinstance(layer.get("opacity"), (float, int))
            or not 0 <= layer["opacity"] <= 1
        ):
            raise ValueError("レイヤー設定が不正です。")
        data = validate_png(file)
        if len(data) > MAX_LAYER_BYTES:
            raise ValueError("レイヤーPNGは1枚5MiB以内です。")
        total += len(data)
        if total > MAX_TOTAL_LAYER_BYTES:
            raise ValueError("レイヤーの合計容量は50MiB以内です。")
        validated.append((data, layer))
    return validated


def save_layer_archive(key, files, metadata):
    """検証済みの全レイヤーPNGと構成情報をZIPとして保存します。"""
    validated = validate_layer_assets(files, metadata)
    PRIVATE.mkdir(parents=True, exist_ok=True)
    with ZipFile(PRIVATE / (key + ".zip"), "w") as archive:
        manifest = []
        for index, (data, layer) in enumerate(validated):
            filename = f"layer-{index + 1}.png"
            archive.writestr(filename, data)
            manifest.append(
                dict(
                    file=filename,
                    name=str(layer.get("name", ""))[:80],
                    visible=layer["visible"],
                    opacity=layer["opacity"],
                )
            )
        archive.writestr("manifest.json", json.dumps(manifest, ensure_ascii=False))
    return key + ".zip"
