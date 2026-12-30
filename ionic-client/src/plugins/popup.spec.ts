import { beforeEach, describe, expect, it, vi } from "vitest";

const { create } = vi.hoisted(() => ({ create: vi.fn() }));

vi.mock("@ionic/vue", () => ({
  alertController: { create },
}));

vi.mock("@/plugins/i18n", () => ({
  default: { global: { t: (key: string) => key } },
}));

import { showErrorPopup, showSuccessPopup } from "./popup";

describe("popup", () => {
  beforeEach(() => {
    create.mockReset();
    create.mockResolvedValue({
      present: vi.fn().mockResolvedValue(undefined),
      onDidDismiss: vi.fn().mockResolvedValue({ role: "cancel" }),
    });
  });

  it("показывает успех строкой с заголовком и кнопкой по умолчанию", async () => {
    await showSuccessPopup("Сохранено");

    expect(create).toHaveBeenCalledWith({
      cssClass: ["operation-popup", "operation-popup--success"],
      header: "ui.popup.success",
      message: "Сохранено",
      backdropDismiss: true,
      buttons: [{ text: "ui.buttons.close", role: "cancel" }],
    });
  });

  it("показывает ошибку с переданными заголовком, текстом и кнопкой", async () => {
    await showErrorPopup({
      title: "Не удалось удалить",
      message: "Попробуйте ещё раз",
      button: "Понятно",
      backdropDismiss: false,
    });

    expect(create).toHaveBeenCalledWith({
      cssClass: ["operation-popup", "operation-popup--error"],
      header: "Не удалось удалить",
      message: "Попробуйте ещё раз",
      backdropDismiss: false,
      buttons: [{ text: "Понятно", role: "cancel" }],
    });
  });

  it("ждёт закрытия окна", async () => {
    let resolveDismiss: (value: { role: string }) => void = () => undefined;
    const dismissed = new Promise<{ role: string }>((resolve) => {
      resolveDismiss = resolve;
    });
    const onDidDismiss = vi.fn().mockReturnValue(dismissed);
    const present = vi.fn().mockResolvedValue(undefined);
    create.mockResolvedValue({ present, onDidDismiss });

    let closed = false;
    const promise = showSuccessPopup("Готово").then(() => {
      closed = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(present).toHaveBeenCalled();
    expect(onDidDismiss).toHaveBeenCalled();
    expect(closed).toBe(false);

    resolveDismiss({ role: "cancel" });
    await promise;
    expect(closed).toBe(true);
  });
});
