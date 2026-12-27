import { describe, expect, it } from "vitest";
import { assistantContentParts } from "./assistantContent";

describe("assistantContentParts", () => {
  it("превращает относительную Markdown-ссылку в кликабельную часть", () => {
    expect(
      assistantContentParts(
        "[Открыть заявку №60](/ru/calculator/roof/folded_seam_roof/materialList?components=%7B%2254%22%3A10%7D&crew=1&zayavka=60)",
      ),
    ).toEqual([
      {
        kind: "link",
        text: "Открыть заявку №60",
        href: "/ru/calculator/roof/folded_seam_roof/materialList?components=%7B%2254%22%3A10%7D&crew=1&zayavka=60",
      },
    ]);
  });

  it("сохраняет текст вокруг внешней ссылки", () => {
    expect(
      assistantContentParts("Смотри [документ](https://example.test/norm)."),
    ).toEqual([
      { kind: "text", text: "Смотри " },
      { kind: "link", text: "документ", href: "https://example.test/norm" },
      { kind: "text", text: "." },
    ]);
  });

  it("не делает ссылкой javascript и протокол-relative адреса", () => {
    const javascript = "[нажми](javascript:alert(1))";
    const protocolRelative = "[нажми](//example.test)";
    expect(assistantContentParts(javascript)).toEqual([
      { kind: "text", text: javascript },
    ]);
    expect(assistantContentParts(protocolRelative)).toEqual([
      { kind: "text", text: protocolRelative },
    ]);
  });
});
