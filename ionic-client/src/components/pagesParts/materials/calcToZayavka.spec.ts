import { describe, expect, it } from "vitest";
import type { CalcResponseDTO } from "@/types/dto";
import { calcToZayavka } from "./calcToZayavka";

const stages: CalcResponseDTO[] = [
  {
    id: 2,
    title: "Укладка",
    materials: [
      {
        uniqKey: "m1",
        consumption: 1.025,
        id: 10,
        measure: "pcs",
        params: [],
        title: "Саморез",
        volume: 20,
        description: "",
      },
    ],
    hand_tools: [
      {
        uniqKey: "1:4",
        id: 1,
        title: "Молоток",
        adjusted_consumption: 1,
        description: "Разметка",
        params: [{ id: 4, param: "size", measure: "мм" }],
      },
    ],
    power_tools: [
      {
        uniqKey: "27:",
        id: 27,
        title: "Шуруповёрт",
        adjusted_consumption: 1,
        corded: false,
        params: [],
      },
    ],
  },
  {
    id: 3,
    title: "Пустой этап",
    materials: [],
    hand_tools: [
      {
        uniqKey: "1:4",
        id: 1,
        title: "Молоток",
        adjusted_consumption: 2,
        description: "Демонтаж",
        params: [{ id: 4, param: "size", measure: "мм" }],
      },
    ],
    power_tools: [
      {
        uniqKey: "27:",
        id: 27,
        title: "Шуруповёрт",
        adjusted_consumption: 3,
        corded: false,
        params: [],
      },
    ],
  },
];

describe("calcToZayavka", () => {
  it("собирает состав заявки: этапы без пустых, переведённую единицу и максимум инструмента", () => {
    const result = calcToZayavka("metal_tile", stages, (m) =>
      m === "pcs" ? "шт" : m,
    );

    expect(result).toEqual({
      system: "metal_tile",
      materials: [
        {
          id: 2,
          title: "Укладка",
          materials: [expect.objectContaining({ measure: "шт", volume: 20 })],
        },
      ],
      hand_tools: [
        expect.objectContaining({
          uniqKey: "1:4",
          adjusted_consumption: 2,
          descriptions: ["Разметка", "Демонтаж"],
        }),
      ],
      power_tools: [
        expect.objectContaining({ uniqKey: "27:", adjusted_consumption: 3 }),
      ],
    });
  });
});
