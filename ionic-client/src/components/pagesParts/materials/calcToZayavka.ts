import type {
  CalcResponseDTO,
  MaterialListDTO,
  MergedHandTool,
  PowerTool,
} from "@/types/dto";
import type { ZayavkaType } from "@/types/entity/zayavka";

/**
 * Первичный состав заявки из ответа расчёта: этапы с материалами, переведённые
 * единицы и инструмент, сложенный по максимуму между этапами.
 */
export function calcToZayavka(
  system: string,
  stages: CalcResponseDTO[],
  measureLabel: (measure: string) => string,
): ZayavkaType {
  const materials: MaterialListDTO[] = stages
    .filter((stage) => stage.materials?.length)
    .map((stage) => ({
      id: stage.id,
      title: stage.title,
      materials: stage.materials.map((material) => ({
        ...material,
        measure: measureLabel(material.measure),
      })),
    }));

  const handToolsMap = new Map<string, MergedHandTool>();
  const powerToolsMap = new Map<string, PowerTool>();

  for (const stage of stages) {
    for (const tool of stage.hand_tools) {
      const current = handToolsMap.get(tool.uniqKey);
      const descriptions = [...(current?.descriptions ?? [])];
      if (tool.description) descriptions.push(tool.description);

      handToolsMap.set(tool.uniqKey, {
        id: tool.id,
        uniqKey: tool.uniqKey,
        params: tool.params,
        title: tool.title,
        adjusted_consumption: Math.max(
          current?.adjusted_consumption ?? 0,
          tool.adjusted_consumption,
        ),
        ...(descriptions.length ? { descriptions } : {}),
      });
    }

    for (const tool of stage.power_tools) {
      const uniqKey = `${tool.id}:${tool.params.map((param) => param.id).join()}`;
      const current = powerToolsMap.get(uniqKey);
      const source =
        current && current.adjusted_consumption > tool.adjusted_consumption
          ? current
          : tool;
      powerToolsMap.set(uniqKey, { ...source, uniqKey });
    }
  }

  return {
    system,
    materials,
    hand_tools: [...handToolsMap.values()],
    power_tools: [...powerToolsMap.values()],
  };
}
