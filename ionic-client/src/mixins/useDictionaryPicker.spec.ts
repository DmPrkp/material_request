import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DictionaryMaterial, DictionaryVariant } from "@/types/dto";
import DictionaryModel from "@/models/DictionaryModel";
import { useDictionaryPicker } from "./useDictionaryPicker";

vi.mock("@/models/DictionaryModel", () => ({
  default: {
    materials: vi.fn(),
    handTools: vi.fn(),
    powerTools: vi.fn(),
    variants: vi.fn(),
  },
}));
vi.mock("vue-i18n", () => ({
  useI18n: () => ({ t: (key: string) => key }),
}));
vi.mock("@/components/pagesParts/catalog/paramLabel", () => ({
  useParamLabel: () => ({
    paramLabel: (param: { title: string }) => param.title,
  }),
}));
vi.mock("@/components/pagesParts/catalog/unitLabel", () => ({
  useUnitLabel: () => (unit: { name: string }) => unit.name,
}));

const material = (id: number): DictionaryMaterial =>
  ({
    id,
    name: `Материал ${id}`,
  }) as DictionaryMaterial;

const variant = (code: string, active = true): DictionaryVariant =>
  ({ code, isActive: active, params: [] }) as unknown as DictionaryVariant;

const setup = () => {
  const addVariant = vi.fn();
  const addPowerTool = vi.fn();
  const has = vi.fn(() => false);
  const state = useDictionaryPicker({
    sourceOf: (kind: string) =>
      kind === "m" ? "material" : kind === "h" ? "hand_tool" : "power_tool",
    has,
    addVariant,
    addPowerTool,
  });
  return { ...state, addVariant, addPowerTool, has };
};

describe("useDictionaryPicker", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("не применяет устаревший ответ поиска", async () => {
    let finishFirst!: (value: unknown) => void;
    vi.mocked(DictionaryModel.materials)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishFirst = resolve;
          }) as never,
      )
      .mockResolvedValueOnce({ items: [material(2)] } as never);

    const state = setup();
    state.openPicker("m");
    state.picker.q = "new";
    const second = state.search();
    finishFirst({ items: [material(1)] });
    await Promise.all([
      second,
      new Promise((resolve) => setTimeout(resolve, 0)),
    ]);

    expect(state.picker.results.map((item) => item.id)).toEqual([2]);
    expect(state.picker.loading).toBe(false);
  });

  it("для материала выбирает только активные сборки и одну сборку сразу добавляет", async () => {
    vi.mocked(DictionaryModel.variants).mockResolvedValueOnce([
      variant("1:1"),
      variant("1:2", false),
    ] as never);

    const state = setup();
    state.openPicker("m");
    await state.pickOwner(material(1));

    expect(state.addVariant).toHaveBeenCalledTimes(1);
    expect(state.addVariant.mock.calls[0][1]).toMatchObject({ code: "1:1" });
    expect(state.picker.kind).toBeNull();
  });

  it("не добавляет уже существующую сборку, но закрывает подбор", () => {
    const state = setup();
    state.openPicker("m");
    state.picker.owner = material(1);
    state.has.mockReturnValueOnce(true);
    state.pickVariant(variant("1:1"));

    expect(state.addVariant).not.toHaveBeenCalled();
    expect(state.picker.kind).toBeNull();
  });
});
