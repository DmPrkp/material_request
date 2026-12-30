import { beforeEach, describe, expect, it, vi } from "vitest";

describe("режим закрытого меню", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it("по умолчанию полностью скрывает меню", async () => {
    const { closedMenuMode } = await import("./menuMode");
    expect(closedMenuMode.value).toBe("hidden");
  });

  it("восстанавливает режим иконок", async () => {
    localStorage.setItem("mr-closed-menu-mode", "icons");
    const { closedMenuMode } = await import("./menuMode");
    expect(closedMenuMode.value).toBe("icons");
  });

  it("сохраняет явный выбор", async () => {
    const { closedMenuMode, setClosedMenuMode } = await import("./menuMode");
    setClosedMenuMode("icons");
    expect(closedMenuMode.value).toBe("icons");
    expect(localStorage.getItem("mr-closed-menu-mode")).toBe("icons");
  });
});
