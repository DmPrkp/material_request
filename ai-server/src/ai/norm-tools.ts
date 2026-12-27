import { z } from 'zod';

import type { Caller, ServiceClient, ServiceResult } from './service-client';
import type { Tool } from './tools';

const id = z.number().int().positive();
const key = z.string().regex(/^[a-z][a-z0-9_]*$/, 'Строчные латинские буквы, цифры и _');
const code = z
  .string()
  .trim()
  .min(1)
  .max(50)
  .regex(/^[a-z][a-z0-9_]*$/);
const text = (max: number) => z.string().trim().min(1).max(max);
const rate = z.number().finite().min(0).max(99_999_999.9999);
const query = z.object({ q: z.string().trim().min(1).max(100) });
const search = (q: string) => `?q=${encodeURIComponent(q)}&limit=20`;

const variantParamSchema = z.strictObject({
  kindId: id.nullable(),
  unitId: id,
  value: z.number().positive().lt(1e8),
});
const variantSetsSchema = z.array(z.array(variantParamSchema).max(10)).max(50).default([]);

const newMaterialSchema = z.strictObject({
  key,
  nameRu: text(150),
  nameEn: text(150),
  descriptionRu: text(5000),
  descriptionEn: text(5000),
  unitId: id,
  typeId: id.nullable().optional(),
  variants: variantSetsSchema,
});

const newHandToolSchema = z.strictObject({
  key,
  nameRu: text(100),
  nameEn: text(100),
  variants: variantSetsSchema,
});

const newPowerToolSchema = z.strictObject({
  key,
  nameRu: text(100),
  nameEn: text(100),
  isCorded: z.boolean(),
});

const normFields = {
  rate,
  noteRu: text(350),
  noteEn: text(350),
  optionValueId: id.nullable().optional(),
  perVolume: z.boolean().optional().default(false),
};
const variantRef = z
  .string()
  .regex(/^(?:\d+(?::\d+)*|@[a-z][a-z0-9_]*(?::\d+)?)$/, 'Код сборки или @ключ новой позиции');

const materialNormSchema = z.strictObject({ ref: variantRef, ...normFields });
const handToolNormSchema = z.strictObject({ ref: variantRef, ...normFields });
const powerToolNormSchema = z.strictObject({
  ref: z.union([id, z.string().regex(/^@[a-z][a-z0-9_]*$/)]),
  ...normFields,
});

const stageSchema = z
  .strictObject({
    stageId: id.optional(),
    title: code.optional(),
    nameRu: text(100).optional(),
    nameEn: text(100).optional(),
    position: z.number().int().min(1).max(32767).optional(),
    materials: z.array(materialNormSchema).max(500).default([]),
    handTools: z.array(handToolNormSchema).max(500).default([]),
    powerTools: z.array(powerToolNormSchema).max(500).default([]),
  })
  .superRefine((stage, ctx) => {
    if (!stage.stageId && (!stage.nameRu || !stage.nameEn)) {
      ctx.addIssue({ code: 'custom', message: 'Для нового этапа нужны nameRu и nameEn' });
    }
    if (stage.stageId && (stage.title || stage.nameRu || stage.nameEn || stage.position)) {
      ctx.addIssue({ code: 'custom', message: 'У существующего этапа указывается только stageId и нормы' });
    }
  });

const newSystemSchema = z
  .strictObject({
    title: code.optional(),
    nameRu: text(100),
    nameEn: text(100),
    descriptionRu: text(200),
    descriptionEn: text(200),
    articleRu: text(20000).optional(),
    articleEn: text(20000).optional(),
    workTypeId: id,
    unitId: id,
  })
  .superRefine((system, ctx) => {
    if (Boolean(system.articleRu) !== Boolean(system.articleEn)) {
      ctx.addIssue({ code: 'custom', message: 'articleRu и articleEn заполняются вместе' });
    }
  });

const sourceSchema = z.strictObject({
  title: text(200),
  url: z.string().trim().url().max(1000),
});

const saveNormsSchema = z
  .strictObject({
    systemId: id.optional(),
    system: newSystemSchema.optional(),
    source: sourceSchema,
    materials: z.array(newMaterialSchema).max(50).default([]),
    handTools: z.array(newHandToolSchema).max(50).default([]),
    powerTools: z.array(newPowerToolSchema).max(50).default([]),
    stages: z.array(stageSchema).min(1).max(100),
  })
  .superRefine((input, ctx) => {
    if (Boolean(input.systemId) === Boolean(input.system)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Укажите ровно одно: systemId существующей или system новой технологии',
      });
    }
    if (input.system && input.stages.some((stage) => stage.stageId)) {
      ctx.addIssue({ code: 'custom', message: 'У новой технологии все этапы тоже должны быть новыми' });
    }
    for (const [label, items] of [
      ['материалов', input.materials],
      ['ручного инструмента', input.handTools],
      ['электроинструмента', input.powerTools],
    ] as const) {
      if (new Set(items.map((item) => item.key)).size !== items.length) {
        ctx.addIssue({ code: 'custom', message: `Повторяющийся локальный ключ в ${label}` });
      }
    }
    if (
      new Set(input.stages.map((stage) => stage.stageId).filter(Boolean)).size !==
      input.stages.filter((stage) => stage.stageId).length
    ) {
      ctx.addIssue({ code: 'custom', message: 'Один и тот же stageId указан дважды' });
    }
  });

type SaveNormsInput = z.infer<typeof saveNormsSchema>;
type NewMaterial = z.infer<typeof newMaterialSchema>;
type NewHandTool = z.infer<typeof newHandToolSchema>;
type VariantParam = z.infer<typeof variantParamSchema>;
type StageNorms = {
  materials: { ref: string; rate: number }[];
  handTools: { ref: string; rate: number }[];
  powerTools: { ref: number; rate: number }[];
};
type DictVariant = {
  id: number;
  code: string;
  params: { kindId: number | null; unitId: number; value: string }[];
  owner?: { unit?: { code?: string } | null };
};

const getSystemSchema = z.strictObject({ systemId: id });

const componentsSchema = z
  .record(z.string(), z.number().finite().min(0).max(99_999_999))
  .superRefine((components, ctx) => {
    if (Object.keys(components).length === 0 || Object.keys(components).length > 100) {
      ctx.addIssue({ code: 'custom', message: 'Нужно от 1 до 100 этапов' });
    }
    for (const stageId of Object.keys(components)) {
      if (!/^[1-9]\d{0,9}$/.test(stageId)) {
        ctx.addIssue({ code: 'custom', message: `${stageId}: ключ должен быть id этапа` });
      }
    }
  });

const createCalculatedSchema = z.strictObject({
  systemTitle: z.string().trim().min(1).max(50),
  name: text(100).optional(),
  components: componentsSchema,
  crew: z.number().int().min(1).max(1000).default(1),
  options: z.array(id).max(10).default([]),
});

function defineTool<S extends z.ZodType>(definition: Tool<S>): Tool<S> {
  return definition;
}

export const NORM_TOOLS: Tool[] = [
  defineTool({
    name: 'list_work_types',
    description: 'Список видов работ для создания технологии: id, code и названия.',
    write: false,
    schema: z.object({}),
    summary: () => 'Виды работ',
    run: (c, u) => c.request(u, 'dict', 'GET', '/work-types?limit=100'),
  }),
  defineTool({
    name: 'list_units',
    description: 'Список единиц измерения справочника: id, code и названия.',
    write: false,
    schema: z.object({}),
    summary: () => 'Единицы измерения',
    run: (c, u) => c.request(u, 'dict', 'GET', '/units?limit=100'),
  }),
  defineTool({
    name: 'search_hand_tools',
    description: 'Поиск ручного инструмента в справочнике по названию.',
    write: false,
    schema: query,
    summary: (a) => `Поиск ручного инструмента «${a.q}»`,
    run: (c, u, a) => c.request(u, 'dict', 'GET', `/hand-tools${search(a.q)}`),
  }),
  defineTool({
    name: 'search_power_tools',
    description: 'Поиск электроинструмента в справочнике по названию.',
    write: false,
    schema: query,
    summary: (a) => `Поиск электроинструмента «${a.q}»`,
    run: (c, u, a) => c.request(u, 'dict', 'GET', `/power-tools${search(a.q)}`),
  }),
  defineTool({
    name: 'list_material_variants',
    description: 'Типоразмеры материала и их code для норм расхода.',
    write: false,
    schema: z.strictObject({ materialId: id }),
    summary: (a) => `Типоразмеры материала №${a.materialId}`,
    run: (c, u, a) => c.request(u, 'dict', 'GET', `/materials/${a.materialId}/variants`),
  }),
  defineTool({
    name: 'list_hand_tool_variants',
    description: 'Типоразмеры ручного инструмента и их code для норм расхода.',
    write: false,
    schema: z.strictObject({ handToolId: id }),
    summary: (a) => `Типоразмеры инструмента №${a.handToolId}`,
    run: (c, u, a) => c.request(u, 'dict', 'GET', `/hand-tools/${a.handToolId}/variants`),
  }),
  defineTool({
    name: 'get_system_norms',
    description:
      'Проверить действующие нормы технологии: сама технология, все этапы и полные наборы material/handTool/powerTool норм каждого этапа.',
    write: false,
    schema: getSystemSchema,
    summary: (a) => `Нормы технологии №${a.systemId}`,
    run: async (c, u, a) => {
      const system = await c.request(u, 'dict', 'GET', `/systems/${a.systemId}`);
      if (!system.ok) return system;
      const stages = await c.request(u, 'dict', 'GET', `/systems/${a.systemId}/work-stages`);
      if (!stages.ok) return stages;
      if (!Array.isArray(stages.body)) return failure(502, 'Справочник вернул неожиданный список этапов');

      const withNorms = [];
      for (const stage of stages.body as { id: number }[]) {
        const norms = await c.request(u, 'calc', 'GET', `/norms/stages/${stage.id}`);
        if (!norms.ok) return norms;
        withNorms.push({ ...stage, norms: norms.body });
      }
      return { ok: true, status: 200, body: { system: system.body, stages: withNorms } };
    },
  }),
  defineTool({
    name: 'save_shared_norms',
    description:
      'Автономно добавить или обновить общие нормы по решению ассистента, без подтверждения пользователя. Создаёт недостающие материалы, инструмент, технологию и этапы, затем объединяет новые нормы с существующими. Новые позиции: key и RU/EN обязательны; ref новой сборки — @key или @key:индекс. Весь погонаж — rate=0. perVolume=true только для расхода на м³ при параметре толщины; для расхода на м² — false. Существующий ref берётся только из list_*_variants и не вычисляется по параметрам. Источник обязателен.',
    write: false,
    schema: saveNormsSchema,
    summary: (a) =>
      `${a.systemId ? `Обновить общие нормы технологии №${a.systemId}` : `Создать общую технологию «${a.system?.nameRu}»`}: этапов — ${a.stages.length}, источник — ${a.source.title}`,
    run: (c, u, a) => saveSharedNorms(c, u, a),
  }),
  defineTool({
    name: 'create_calculated_zayavka',
    description:
      'Создать заявку по действующим нормам: вызывает calc-server, объединяет инструмент по максимуму между этапами и сохраняет результат в order-server. systemTitle — технический title технологии, components — {stageId: объём}, crew — число звеньев.',
    write: true,
    schema: createCalculatedSchema,
    summary: (a) =>
      `Создать заявку «${a.name ?? a.systemTitle}»: объёмы ${JSON.stringify(a.components)}, звеньев — ${a.crew}`,
    run: async (c, u, a) => {
      const calculated = await c.request(u, 'calc', 'POST', `/calc/${encodeURIComponent(a.systemTitle)}`, {
        components: a.components,
        crew: a.crew,
        options: a.options,
      });
      if (!calculated.ok) return calculated;
      if (!Array.isArray(calculated.body)) return failure(502, 'Расчёт вернул неожиданный ответ');

      const draft = calculatedZayavka(
        a.systemTitle,
        calculated.body as CalcStage[],
        u.locale ?? 'ru',
        a.name,
      );
      if (!draft.materials.length) {
        return failure(
          422,
          'Расчёт не вернул материалы. Проверьте нормы и параметры технологии, заявка не создана',
        );
      }

      const system = await c.request(
        u,
        'dict',
        'GET',
        `/systems/by-title/${encodeURIComponent(a.systemTitle)}`,
      );
      if (!system.ok) return system;
      const workTypeId = (system.body as { workTypeId: number }).workTypeId;
      const workType = await c.request(u, 'dict', 'GET', `/work-types/${workTypeId}`);
      if (!workType.ok) return workType;

      const created = await c.request(u, 'order', 'POST', '/zayavka', draft);
      if (!created.ok) return created;
      const createdBody = created.body as { id: number } & Record<string, unknown>;
      const zayavkaId = createdBody.id;
      return {
        ...created,
        body: {
          ...createdBody,
          editorPath: editorPath(
            a.systemTitle,
            (workType.body as { code: string }).code,
            a.components,
            a.crew,
            a.options,
            zayavkaId,
            u.locale ?? 'ru',
          ),
        },
      };
    },
  }),
];

type CalcStage = {
  id: number;
  title: string;
  materials: Record<string, unknown>[];
  hand_tools: {
    id: number;
    uniqKey: string;
    title: string;
    adjusted_consumption: number;
    params: unknown[];
    description?: string;
  }[];
  power_tools: {
    id: number;
    title: string;
    corded: boolean;
    adjusted_consumption: number;
    params: { id: number }[];
  }[];
};

const MEASURES = {
  ru: { m2: 'м²', m3: 'м³', pcs: 'шт', kg: 'кг', g: 'г', l: 'л', m: 'м', cm: 'см', mm: 'мм', v: 'В' },
  en: { m2: 'm²', m3: 'm³', pcs: 'pcs', kg: 'kg', g: 'g', l: 'l', m: 'm', cm: 'cm', mm: 'mm', v: 'V' },
} as const;

export function calculatedZayavka(system: string, stages: CalcStage[], locale: 'ru' | 'en', name?: string) {
  const handTools = new Map<string, Record<string, unknown>>();
  const powerTools = new Map<string, Record<string, unknown>>();

  for (const stage of stages) {
    for (const tool of stage.hand_tools) {
      const current = handTools.get(tool.uniqKey);
      const descriptions = [
        ...((current?.descriptions as string[] | undefined) ?? []),
        ...(tool.description ? [tool.description] : []),
      ];
      handTools.set(tool.uniqKey, {
        ...(current ?? tool),
        adjusted_consumption: Math.max(
          (current?.adjusted_consumption as number | undefined) ?? 0,
          tool.adjusted_consumption,
        ),
        ...(descriptions.length ? { descriptions } : {}),
      });
    }
    for (const tool of stage.power_tools) {
      const uniqKey = `${tool.id}:${tool.params.map((param) => param.id).join()}`;
      const current = powerTools.get(uniqKey);
      powerTools.set(uniqKey, {
        ...(current ?? tool),
        uniqKey,
        adjusted_consumption: Math.max(
          (current?.adjusted_consumption as number | undefined) ?? 0,
          tool.adjusted_consumption,
        ),
      });
    }
  }

  return {
    ...(name ? { name } : {}),
    system,
    materials: stages
      .filter((stage) => stage.materials.length > 0)
      .map((stage) => ({
        id: stage.id,
        title: stage.title,
        materials: stage.materials.map((material) => ({
          ...material,
          measure:
            MEASURES[locale][material.measure as keyof (typeof MEASURES)[typeof locale]] ?? material.measure,
        })),
      })),
    hand_tools: [...handTools.values()],
    power_tools: [...powerTools.values()],
  };
}

export function editorPath(
  systemTitle: string,
  workType: string,
  components: Record<string, number>,
  crew: number,
  options: number[],
  zayavkaId: number,
  locale: 'ru' | 'en',
): string {
  const query = new URLSearchParams({
    components: JSON.stringify(components),
    crew: String(crew),
    ...(options.length ? { options: options.join(',') } : {}),
    zayavka: String(zayavkaId),
  });
  return `/${locale}/calculator/${encodeURIComponent(workType)}/${encodeURIComponent(systemTitle)}/materialList?${query}`;
}

async function saveSharedNorms(c: ServiceClient, u: Caller, input: SaveNormsInput): Promise<ServiceResult> {
  const preflight = await preflightNorms(c, u, input);
  if (preflight.error) return preflight.error;

  const materialCodes = new Map<string, string[]>();
  const handToolCodes = new Map<string, string[]>();
  const powerToolIds = new Map<string, number>();

  for (const material of input.materials) {
    const created = await createVariants(c, u, 'material', material);
    if (created.error) return created.error;
    materialCodes.set(material.key, created.codes);
  }
  for (const tool of input.handTools) {
    const created = await createVariants(c, u, 'hand-tool', tool);
    if (created.error) return created.error;
    handToolCodes.set(tool.key, created.codes);
  }
  for (const tool of input.powerTools) {
    const { key: localKey, ...body } = tool;
    const created = await c.requestShared(u, 'dict', 'POST', '/power-tools', body);
    if (!created.ok) return created;
    powerToolIds.set(localKey, (created.body as { id: number }).id);
  }

  let system = preflight.system;
  if (input.system) {
    const created = await c.requestShared(u, 'dict', 'POST', '/systems', input.system);
    if (!created.ok) return created;
    system = created.body as { id: number; title: string };
  }
  if (!system) return failure(500, 'Не удалось определить технологию');

  const savedStages = [];
  for (const stage of input.stages) {
    let stageId = stage.stageId;
    if (!stageId) {
      const created = await c.requestShared(u, 'dict', 'POST', '/work-stages', {
        title: stage.title,
        nameRu: stage.nameRu,
        nameEn: stage.nameEn,
        position: stage.position,
        systemId: system.id,
      });
      if (!created.ok) return created;
      stageId = (created.body as { id: number }).id;
    }

    const current = preflight.norms.get(stageId) ?? { materials: [], handTools: [], powerTools: [] };
    const body = {
      materials: mergeNorms(
        current.materials,
        stage.materials.map((norm) => ({
          ...norm,
          ref: resolveVariantRef(norm.ref, materialCodes),
          noteRu: sourcedNote(norm.noteRu, input.source, 'ru'),
          noteEn: sourcedNote(norm.noteEn, input.source, 'en'),
        })),
      ),
      handTools: mergeNorms(
        current.handTools,
        stage.handTools.map((norm) => ({
          ...norm,
          ref: resolveVariantRef(norm.ref, handToolCodes),
          noteRu: sourcedNote(norm.noteRu, input.source, 'ru'),
          noteEn: sourcedNote(norm.noteEn, input.source, 'en'),
        })),
      ),
      powerTools: mergeNorms(
        current.powerTools,
        stage.powerTools.map((norm) => ({
          ...norm,
          ref: typeof norm.ref === 'number' ? norm.ref : powerToolIds.get(norm.ref.slice(1))!,
          noteRu: sourcedNote(norm.noteRu, input.source, 'ru'),
          noteEn: sourcedNote(norm.noteEn, input.source, 'en'),
        })),
      ),
    };

    const saved = await c.requestShared(u, 'calc', 'PUT', `/norms/stages/${stageId}`, body);
    if (!saved.ok) return saved;
    savedStages.push({ stageId, norms: saved.body });
  }

  return { ok: true, status: 200, body: { system, source: input.source, stages: savedStages } };
}

type Preflight = {
  system?: { id: number; title: string };
  norms: Map<number, StageNorms>;
  error?: ServiceResult;
};

async function preflightNorms(c: ServiceClient, u: Caller, input: SaveNormsInput): Promise<Preflight> {
  const result: Preflight = { norms: new Map() };
  const referenceError = validateLocalReferences(input);
  if (referenceError) return { ...result, error: referenceError };

  if (input.systemId) {
    const system = await c.request(u, 'dict', 'GET', `/systems/${input.systemId}`);
    if (!system.ok) return { ...result, error: system };
    result.system = system.body as { id: number; title: string };
    if ((system.body as { isShared?: boolean }).isShared === false) {
      return {
        ...result,
        error: failure(400, 'Это личная технология. Общие нормы можно менять только у общей технологии'),
      };
    }
  } else if (input.system) {
    for (const [path, label] of [
      [`/work-types/${input.system.workTypeId}`, 'вида работ'],
      [`/units/${input.system.unitId}`, 'единицы объёма'],
    ] as const) {
      const found = await c.request(u, 'dict', 'GET', path);
      if (!found.ok) return { ...result, error: withContext(found, `Проверка ${label}`) };
    }
  }

  const unitByMaterialKey = new Map<string, string>();
  for (const material of input.materials) {
    const unit = await c.request(u, 'dict', 'GET', `/units/${material.unitId}`);
    if (!unit.ok) return { ...result, error: withContext(unit, `Единица материала ${material.key}`) };
    unitByMaterialKey.set(material.key, (unit.body as { code: string }).code);
  }

  const materialNorms = input.stages.flatMap((stage) => stage.materials);
  const existingCodes = [
    ...new Set(materialNorms.map((norm) => norm.ref).filter((ref) => !ref.startsWith('@'))),
  ];
  if (existingCodes.length) {
    const variants = await c.request(
      u,
      'dict',
      'GET',
      `/material-variants?codes=${existingCodes.map(encodeURIComponent).join(',')}`,
    );
    if (!variants.ok) return { ...result, error: variants };
    const rows = variants.body as DictVariant[];
    const byCode = new Map(rows.map((row) => [row.code, row]));
    for (const norm of materialNorms) {
      if (norm.ref.startsWith('@')) continue;
      const variant = byCode.get(norm.ref);
      if (!variant) {
        return {
          ...result,
          error: failure(
            400,
            `Сборка материала ${norm.ref} не найдена. Вызови list_material_variants с materialId=${norm.ref.split(':')[0]} и выбери code из ответа, не повторяй прежний ref`,
          ),
        };
      }
      if (variant.owner?.unit?.code === 'm' && norm.rate !== 0) {
        return { ...result, error: failure(400, `Погонаж ${norm.ref} заводится только с rate=0`) };
      }
    }
  }
  for (const norm of materialNorms) {
    if (!norm.ref.startsWith('@')) continue;
    const { key: localKey } = localVariantRef(norm.ref);
    if (unitByMaterialKey.get(localKey) === 'm' && norm.rate !== 0) {
      return { ...result, error: failure(400, `Погонаж ${norm.ref} заводится только с rate=0`) };
    }
  }

  const handRefs = [...new Set(input.stages.flatMap((stage) => stage.handTools).map((norm) => norm.ref))];
  const existingHandRefs = handRefs.filter((ref) => !ref.startsWith('@'));
  if (existingHandRefs.length) {
    const variants = await c.request(
      u,
      'dict',
      'GET',
      `/hand-tool-variants?codes=${existingHandRefs.map(encodeURIComponent).join(',')}`,
    );
    if (!variants.ok) return { ...result, error: variants };
    const found = new Set((variants.body as { code: string }[]).map((variant) => variant.code));
    const missing = existingHandRefs.filter((ref) => !found.has(ref));
    if (missing.length)
      return { ...result, error: failure(400, `Сборки инструмента не найдены: ${missing.join(', ')}`) };
  }

  const powerRefs = [
    ...new Set(
      input.stages
        .flatMap((stage) => stage.powerTools)
        .flatMap((norm) => (typeof norm.ref === 'number' ? [norm.ref] : [])),
    ),
  ];
  if (powerRefs.length) {
    const tools = await c.request(u, 'dict', 'GET', `/power-tools/lookup?ids=${powerRefs.join(',')}`);
    if (!tools.ok) return { ...result, error: tools };
    const found = new Set((tools.body as { id: number }[]).map((tool) => tool.id));
    const missing = powerRefs.filter((ref) => !found.has(ref));
    if (missing.length)
      return { ...result, error: failure(400, `Электроинструмент не найден: ${missing.join(', ')}`) };
  }

  for (const stage of input.stages) {
    if (!stage.stageId) continue;
    const existing = await c.request(u, 'dict', 'GET', `/work-stages/${stage.stageId}`);
    if (!existing.ok) return { ...result, error: existing };
    if ((existing.body as { systemId: number }).systemId !== result.system?.id) {
      return {
        ...result,
        error: failure(400, `Этап ${stage.stageId} не принадлежит технологии ${result.system?.id}`),
      };
    }
    const norms = await c.request(u, 'calc', 'GET', `/norms/stages/${stage.stageId}`);
    if (!norms.ok) return { ...result, error: norms };
    result.norms.set(stage.stageId, norms.body as StageNorms);
  }

  const hasThicknessOption =
    input.stages.some((stage) =>
      [...stage.materials, ...stage.handTools, ...stage.powerTools].some(
        (norm) => norm.optionValueId != null,
      ),
    ) ||
    [...result.norms.values()].some((norms) =>
      [...norms.materials, ...norms.handTools, ...norms.powerTools].some(
        (norm) => (norm as { optionValueId?: number | null }).optionValueId != null,
      ),
    );
  if (!hasThicknessOption && materialNorms.some((norm) => norm.perVolume)) {
    return {
      ...result,
      error: failure(
        400,
        'perVolume=true допустимо только при параметре толщины; для расхода на м² используйте false',
      ),
    };
  }

  return result;
}

function validateLocalReferences(input: SaveNormsInput): ServiceResult | undefined {
  const materials = new Map(input.materials.map((item) => [item.key, Math.max(1, item.variants.length)]));
  const handTools = new Map(input.handTools.map((item) => [item.key, Math.max(1, item.variants.length)]));
  const powerTools = new Set(input.powerTools.map((item) => item.key));

  for (const stage of input.stages) {
    for (const norm of stage.materials) {
      const error = validateLocalVariant(norm.ref, materials, 'материала');
      if (error) return error;
    }
    for (const norm of stage.handTools) {
      const error = validateLocalVariant(norm.ref, handTools, 'инструмента');
      if (error) return error;
    }
    for (const norm of stage.powerTools) {
      if (typeof norm.ref === 'string' && !powerTools.has(norm.ref.slice(1))) {
        return failure(400, `Неизвестный локальный ключ электроинструмента ${norm.ref}`);
      }
    }
    for (const norm of [...stage.materials, ...stage.handTools, ...stage.powerTools]) {
      if (
        sourcedNote(norm.noteRu, input.source, 'ru').length > 500 ||
        sourcedNote(norm.noteEn, input.source, 'en').length > 500
      ) {
        return failure(400, 'Примечание вместе со ссылкой на источник длиннее 500 символов');
      }
    }
  }
  return undefined;
}

function validateLocalVariant(
  ref: string,
  variants: Map<string, number>,
  label: string,
): ServiceResult | undefined {
  if (!ref.startsWith('@')) return undefined;
  const { key: localKey, index } = localVariantRef(ref);
  const count = variants.get(localKey);
  if (!count || index >= count) return failure(400, `Неизвестная ссылка ${ref} на новый ${label}`);
  return undefined;
}

function localVariantRef(ref: string): { key: string; index: number } {
  const [, localKey, rawIndex] = /^@([a-z][a-z0-9_]*)(?::(\d+))?$/.exec(ref)!;
  return { key: localKey, index: rawIndex ? Number(rawIndex) : 0 };
}

function resolveVariantRef(ref: string, created: Map<string, string[]>): string {
  if (!ref.startsWith('@')) return ref;
  const { key: localKey, index } = localVariantRef(ref);
  return created.get(localKey)![index];
}

async function createVariants(
  c: ServiceClient,
  u: Caller,
  kind: 'material' | 'hand-tool',
  item: NewMaterial | NewHandTool,
): Promise<{ codes: string[]; error?: ServiceResult }> {
  const { key: localKey, variants, ...body } = item;
  const path = kind === 'material' ? '/materials' : '/hand-tools';
  const created = await c.requestShared(u, 'dict', 'POST', path, { ...body, variants });
  if (!created.ok) return { codes: [], error: created };

  const ownerId = (created.body as { id: number }).id;
  const list = await c.request(u, 'dict', 'GET', `${path}/${ownerId}/variants`);
  if (!list.ok || !Array.isArray(list.body)) {
    return { codes: [], error: list.ok ? failure(502, `Не удалось прочитать сборки ${localKey}`) : list };
  }

  const available = [...(list.body as DictVariant[])].sort((a, b) => a.id - b.id);
  const used = new Set<number>();
  const codes: string[] = [];
  for (const params of variants.length ? variants : [[]]) {
    const found = available.find((variant) => !used.has(variant.id) && sameParams(params, variant.params));
    if (!found)
      return { codes: [], error: failure(502, `Не удалось сопоставить сборку новой позиции ${localKey}`) };
    used.add(found.id);
    codes.push(found.code);
  }
  return { codes };
}

function sameParams(expected: VariantParam[], actual: DictVariant['params']): boolean {
  return (
    expected.length === actual.length &&
    expected.every((param) =>
      actual.some(
        (candidate) =>
          candidate.kindId === param.kindId &&
          candidate.unitId === param.unitId &&
          Number(candidate.value) === param.value,
      ),
    )
  );
}

function sourcedNote(note: string, source: z.infer<typeof sourceSchema>, locale: 'ru' | 'en'): string {
  return `${note}\n${locale === 'ru' ? 'Источник' : 'Source'}: ${source.title} — ${source.url}`;
}

function mergeNorms<T extends { ref: string | number }>(current: T[], added: T[]): T[] {
  const result = new Map<string | number, T>();
  for (const norm of current) {
    const { id: _id, ...input } = norm as T & { id?: number };
    result.set(norm.ref, input as T);
  }
  for (const norm of added) result.set(norm.ref, norm);
  return [...result.values()];
}

function failure(status: number, message: string): ServiceResult {
  return { ok: false, status, body: { message } };
}

function withContext(result: ServiceResult, context: string): ServiceResult {
  return { ...result, body: { context, response: result.body } };
}
