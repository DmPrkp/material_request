import { alertController } from "@ionic/vue";
import i18n from "@/plugins/i18n";

/**
 * Итог операции (успех/ошибка) на штатном ion-alert.
 *
 * Своя вёрстка не нужна: Ionic сам рисует оверлей, анимацию, кнопку и
 * закрытие по Escape/клику по фону. Отсюда только смысловой класс для
 * цвета заголовка и кнопки (см. theme/variables.css).
 */
export type PopupType = "success" | "error";

export interface PopupOptions {
  /** Заголовок. По умолчанию — «Готово» / «Ошибка» из словаря. */
  title?: string;
  /** Что именно произошло. Можно передать строкой вместо объекта. */
  message?: string;
  /** Текст кнопки. По умолчанию — ui.buttons.close. */
  button?: string;
  /** Закрывать ли по клику на фон. По умолчанию да. */
  backdropDismiss?: boolean;
}

export type PopupInput = string | PopupOptions;

function normalize(input: PopupInput): PopupOptions {
  return typeof input === "string" ? { message: input } : input;
}

/**
 * Показывает окно и резолвится, когда пользователь его закрыл.
 * Вызывать можно и без await: тогда окно просто появится.
 */
export async function showPopup(
  type: PopupType,
  input: PopupInput,
): Promise<void> {
  const options = normalize(input);
  const alert = await alertController.create({
    cssClass: ["operation-popup", `operation-popup--${type}`],
    header: options.title ?? i18n.global.t(`ui.popup.${type}`),
    message: options.message,
    backdropDismiss: options.backdropDismiss ?? true,
    buttons: [
      {
        text: options.button ?? i18n.global.t("ui.buttons.close"),
        role: "cancel",
      },
    ],
  });
  await alert.present();
  await alert.onDidDismiss();
}

export function showSuccessPopup(input: PopupInput): Promise<void> {
  return showPopup("success", input);
}

export function showErrorPopup(input: PopupInput): Promise<void> {
  return showPopup("error", input);
}
