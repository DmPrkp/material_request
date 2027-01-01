import { describe, expect, it } from "vitest";
import { canEditZayavka } from "./permissions";

describe("canEditZayavka", () => {
  it("автору разрешает правку независимо от ключа, чужому — только просмотр", () => {
    expect(canEditZayavka(9, "9", false)).toBe(true);
    expect(canEditZayavka(9, 9, false)).toBe(true);
    expect(canEditZayavka(9, "10", false)).toBe(false);
    expect(canEditZayavka(9, null, false)).toBe(false);
  });

  it("ничью заявку правит только браузер с ключом правки", () => {
    expect(canEditZayavka(null, null, true)).toBe(true);
    expect(canEditZayavka(null, "9", true)).toBe(true);
    expect(canEditZayavka(null, null, false)).toBe(false);
  });
});
