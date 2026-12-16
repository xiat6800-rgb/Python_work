
import {


  getDrawingTheme,


} from "../features/drawing-settings-data.js";



import {



  storageKeys,

} from "../features/local-storage.js";







import { createDrawingSaveDialog } from "../common/image-save-dialog.js";




let image = "";



let theme = "food";









const errorMessage = document.querySelector("#complete-error");



const saveButton = document.querySelector("#complete-save");















const descriptionInput = document.querySelector("#complete-description");



const descriptionCount = document.querySelector(

  "#complete-description-count",

);



const publishForm = document.querySelector("#complete-publish");

const publishButton = document.querySelector("#complete-publish-button");

const drawingId = publishForm?.dataset.drawingId || "";





function setError(message) {

  errorMessage.textContent = message;



  errorMessage.hidden = !message;

}



try {

  image = sessionStorage.getItem(storageKeys.lastDrawing) ?? "";



  theme = sessionStorage.getItem(storageKeys.lastTheme) ?? "food";





} catch {

  setError(

    "作品データを読み込めませんでした。保存設定を確認してください。",

  );

}



const selectedTheme = getDrawingTheme(theme);



document.querySelector("#complete-theme").textContent =

  "お題：" + selectedTheme.label;



document.querySelector("#complete-image-frame").hidden = !image;



document.querySelector("#complete-empty").hidden = Boolean(image);



if (image) document.querySelector("#complete-image").src = image;



saveButton.disabled = !image;



// 出品は正式保存が完了した作品のみ受け付けます。
if (publishButton) publishButton.disabled = !image || !drawingId;




createDrawingSaveDialog({

  dialog: document.querySelector("#complete-save-dialog"),



  trigger: saveButton,



  getImage: () => image,



  returnTo: "/draw/complete",

});




function updateDescriptionCount() {

  // Python strips Unicode whitespace and counts code points, including emoji joiners.
  const text = descriptionInput.value.replace(/^[\p{White_Space}\u001c-\u001f]+|[\p{White_Space}\u001c-\u001f]+$/gu, "");
  const count = Array.from(text).length;
  const invalid = count > 100;
  descriptionCount.textContent = count + " / 100字";
  descriptionCount.classList.toggle("is-invalid", invalid);
  descriptionInput.setAttribute("aria-invalid", String(invalid));
  descriptionInput.setCustomValidity(invalid ? "作品説明は100字以内で入力してください。" : "");
}



descriptionInput.addEventListener("input", updateDescriptionCount);



updateDescriptionCount();




document.querySelector("#complete-publish").addEventListener("submit", async (event) => {

  event.preventDefault();

  if (!drawingId) {

    setError("保存済みの作品がありません。もう一度描画してください。");

    return;

  }

  if (publishButton) publishButton.disabled = true;

  setError("");

  try {

    const response = await fetch("/post_art", {

      method: "POST",

      body: new FormData(publishForm),

    });

    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {

      throw new Error(payload.error || "出品に失敗しました。");

    }

    location.href = payload.redirect || "/";

  } catch (error) {

    setError(error.message || "出品に失敗しました。");

  } finally {

    if (publishButton) publishButton.disabled = false;

  }

});
