// @ts-check

/**
 * 正式保存（PNG と全レイヤー）の送信を担当します。
 * サーバーは ZIP 化と検証を行うため、クライアントは
 * 合成 PNG 1 枚と各レイヤーの PNG をそのまま送ります。
 */



/**
 * @typedef {{
 *   id: string;
 *   blobs: Blob[];
 *   metadata: {name:string, visible:boolean, opacity:number}[];
 * }} LayerExport
 */



/**
 * Canvas を PNG Blob へ変換します。
 * @param {HTMLCanvasElement} canvas 変換対象の Canvas。
 * @returns {Promise<Blob>} PNG の Blob。
 */
export function canvasToPngBlob(canvas) {

  return new Promise((resolve, reject) => {

    canvas.toBlob(blob => {

      if (blob) resolve(blob);

      else reject(new Error("PNGに変換できませんでした。"));

    }, "image/png");

  });

}



/**
 * 正式保存の送信データを作ります。
 * @param {string} drawingId サーバーが発行した描画ID。
 * @param {Blob} image 合成後の 1024角 PNG。
 * @param {LayerExport} layers 送信するレイヤー群。
 * @returns {FormData} 送信用の FormData。
 */
export function buildSaveFormData(drawingId, image, layers) {

  const form = new FormData();

  form.append("drawing", drawingId);

  form.append("image", image, "image.png");

  layers.blobs.forEach((blob, index) => {

    form.append("layer", blob, `layer-${index + 1}.png`);

  });

  form.append("metadata", JSON.stringify(layers.metadata));

  return form;

}



/**
 * 正式保存をサーバーに要求します。
 * @param {string} drawingId サーバーが発行した描画ID。
 * @param {Blob} image 合成後の 1024角 PNG。
 * @param {LayerExport} layers 送信するレイヤー群。
 * @returns {Promise<{ok: boolean, error?: string}>} サーバーが返した結果。
 */
export async function saveDrawing(drawingId, image, layers) {

  const response = await fetch("/draw/save", {

    method: "POST",

    body: buildSaveFormData(drawingId, image, layers),

  });

  let payload = {};

  try {

    payload = await response.json();

  } catch {

    payload = {};

  }

  if (!response.ok) {

    return {

      ok: false,

      error: payload.error || "正式保存に失敗しました。",

    };

  }

  return { ok: true };

}
