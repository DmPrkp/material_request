import BaseCalcModel from "./BaseCalcModel";
import type { CalcOption, CalcResponseDTO } from "@/types/dto";

export default class CalcModel extends BaseCalcModel {
  /** Расчёт материалов по объёмам этапов, числу звеньев и параметрам технологии. */
  static calculate(
    system: string,
    body: {
      components: Record<string, number>;
      crew: number;
      options: number[];
    },
  ) {
    return this.post<CalcResponseDTO[]>({
      params: `/calc/${system}`,
      body,
    });
  }

  /**
   * Чем технология умеет различаться: толщина перегородки и подобное. Этапы
   * передаём сами — calc-server технологию не знает, она живёт в словаре.
   * Пустой список — параметров нет, выбирать нечего.
   */
  static options(system: string, stageIds: number[]) {
    if (!stageIds.length) return Promise.resolve<CalcOption[]>([]);
    return this.get<CalcOption[]>(
      `/calc/${system}/options?stages=${stageIds.join(",")}`,
    );
  }
}
