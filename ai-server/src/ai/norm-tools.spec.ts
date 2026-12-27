import { describe, expect, it, vi } from 'vitest';

import { calculatedZayavka, NORM_TOOLS } from './norm-tools';
import type { ServiceClient } from './service-client';

const admin = { id: 1, role: 'ADMIN' as const, locale: 'ru' as const };
const ok = (body: unknown, status = 200) => ({ ok: true, status, body });
const tool = (name: string) => NORM_TOOLS.find((item) => item.name === name)!;
const client = (request: ReturnType<typeof vi.fn>) =>
  ({ request, requestShared: request }) as unknown as ServiceClient;

describe('get_system_norms', () => {
  it('читает технологию, этапы и нормы каждого этапа', async () => {
    const request = vi.fn((_u, service, _method, path: string) => {
      if (path === '/systems/8') return Promise.resolve(ok({ id: 8, title: 'laminate' }));
      if (path === '/systems/8/work-stages') return Promise.resolve(ok([{ id: 53 }, { id: 54 }]));
      return Promise.resolve(ok({ stageId: Number(path.split('/').at(-1)), service }));
    });

    const result = await tool('get_system_norms').run(client(request), admin, {
      systemId: 8,
    });

    expect(result.body).toEqual({
      system: { id: 8, title: 'laminate' },
      stages: [
        { id: 53, norms: { stageId: 53, service: 'calc' } },
        { id: 54, norms: { stageId: 54, service: 'calc' } },
      ],
    });
  });
});

describe('save_shared_norms', () => {
  const source = { title: 'ГЭСН 11-01-034-04', url: 'https://example.test/gesn' };
  const noteRu = 'Запас на подрезку';
  const noteEn = 'Cutting allowance';

  it('обычному пользователю разрешает запись через доверенный вызов', async () => {
    const request = vi.fn((_u, _service, _method, path: string) => {
      if (path === '/systems/8') return Promise.resolve(ok({ id: 8, title: 'laminate', isShared: true }));
      if (path === '/work-stages/53') return Promise.resolve(ok({ id: 53, systemId: 8 }));
      if (path === '/norms/stages/53') {
        return Promise.resolve(ok({ stageId: 53, materials: [], handTools: [], powerTools: [] }));
      }
      return Promise.resolve({ ok: false, status: 500, body: path });
    });
    const requestShared = vi.fn().mockResolvedValue(ok({ saved: true }));
    const input = tool('save_shared_norms').schema.parse({
      systemId: 8,
      source,
      stages: [{ stageId: 53 }],
    });

    const result = await tool('save_shared_norms').run(
      { request, requestShared } as unknown as ServiceClient,
      { id: 2, role: 'USER' },
      input,
    );

    expect(result.ok).toBe(true);
    expect(requestShared).toHaveBeenCalledWith(
      expect.objectContaining({ id: 2, role: 'USER' }),
      'calc',
      'PUT',
      '/norms/stages/53',
      { materials: [], handTools: [], powerTools: [] },
    );
  });

  it('отклоняет ненулевой погонаж до любых записей', async () => {
    const request = vi.fn((_u, _service, _method, path: string) => {
      if (path === '/systems/1') return Promise.resolve(ok({ id: 1, title: 'EIFS' }));
      if (path === '/material-variants?codes=11') {
        return Promise.resolve(ok([{ id: 1, code: '11', params: [], owner: { unit: { code: 'm' } } }]));
      }
      return Promise.resolve({ ok: false, status: 500, body: path });
    });
    const input = tool('save_shared_norms').schema.parse({
      systemId: 1,
      source,
      stages: [
        {
          stageId: 2,
          materials: [{ ref: '11', rate: 0.5, noteRu, noteEn }],
        },
      ],
    });

    const result = await tool('save_shared_norms').run(client(request), admin, input);

    expect(result).toMatchObject({ ok: false, status: 400 });
    expect(request.mock.calls.filter((call) => call[2] === 'POST' || call[2] === 'PUT')).toHaveLength(0);
  });

  it('сохраняет прежние нормы этапа при добавлении новых', async () => {
    const request = vi.fn((_u, _service, method, path: string) => {
      if (path === '/systems/1') return Promise.resolve(ok({ id: 1, title: 'EIFS' }));
      if (path === '/material-variants?codes=6') {
        return Promise.resolve(ok([{ id: 6, code: '6', params: [], owner: { unit: { code: 'l' } } }]));
      }
      if (path === '/work-stages/2') return Promise.resolve(ok({ id: 2, systemId: 1 }));
      if (method === 'GET' && path === '/norms/stages/2') {
        return Promise.resolve(
          ok({
            stageId: 2,
            materials: [{ id: 10, ref: '11', rate: 0, noteRu: null, noteEn: null }],
            handTools: [],
            powerTools: [],
          }),
        );
      }
      if (method === 'PUT' && path === '/norms/stages/2') return Promise.resolve(ok({ saved: true }));
      return Promise.resolve({ ok: false, status: 500, body: path });
    });
    const input = tool('save_shared_norms').schema.parse({
      systemId: 1,
      source,
      stages: [{ stageId: 2, materials: [{ ref: '6', rate: 0.2, noteRu, noteEn }] }],
    });

    const result = await tool('save_shared_norms').run(client(request), admin, input);

    expect(result.ok).toBe(true);
    const put = request.mock.calls.find((call) => call[2] === 'PUT')!;
    expect(put[4].materials).toEqual([
      { ref: '11', rate: 0, noteRu: null, noteEn: null },
      {
        ref: '6',
        rate: 0.2,
        noteRu: `${noteRu}\nИсточник: ${source.title} — ${source.url}`,
        noteEn: `${noteEn}\nSource: ${source.title} — ${source.url}`,
        perVolume: false,
      },
    ]);
  });

  it('при неверном коде указывает, какой список сборок перечитать', async () => {
    const request = vi.fn((_u, _service, _method, path: string) => {
      if (path === '/systems/1') return Promise.resolve(ok({ id: 1, title: 'roof' }));
      if (path === '/material-variants?codes=50%3A510') return Promise.resolve(ok([]));
      return Promise.resolve({ ok: false, status: 500, body: path });
    });
    const input = tool('save_shared_norms').schema.parse({
      systemId: 1,
      source,
      stages: [{ stageId: 2, materials: [{ ref: '50:510', rate: 1, noteRu, noteEn }] }],
    });

    const result = await tool('save_shared_norms').run(client(request), admin, input);

    expect(result).toMatchObject({ ok: false, status: 400 });
    expect(result.body).toMatchObject({
      message: expect.stringContaining('list_material_variants с materialId=50'),
    });
  });

  it('отклоняет perVolume без параметра толщины до записи', async () => {
    const request = vi.fn((_u, _service, method, path: string) => {
      if (path === '/systems/1') return Promise.resolve(ok({ id: 1, title: 'EIFS' }));
      if (path === '/material-variants?codes=6') {
        return Promise.resolve(ok([{ id: 6, code: '6', params: [], owner: { unit: { code: 'l' } } }]));
      }
      if (path === '/work-stages/2') return Promise.resolve(ok({ id: 2, systemId: 1 }));
      if (method === 'GET' && path === '/norms/stages/2') {
        return Promise.resolve(ok({ stageId: 2, materials: [], handTools: [], powerTools: [] }));
      }
      return Promise.resolve({ ok: false, status: 500, body: path });
    });
    const input = tool('save_shared_norms').schema.parse({
      systemId: 1,
      source,
      stages: [{ stageId: 2, materials: [{ ref: '6', rate: 1.16, noteRu, noteEn, perVolume: true }] }],
    });

    const result = await tool('save_shared_norms').run(client(request), admin, input);

    expect(result).toMatchObject({ ok: false, status: 400 });
    expect(request.mock.calls.filter((call) => call[2] === 'POST' || call[2] === 'PUT')).toHaveLength(0);
  });

  it('создаёт технологию, позиции и нормы по локальным ссылкам', async () => {
    let nextStageId = 53;
    const request = vi.fn((_u, _service, method, path: string, body?: { nameEn?: string }) => {
      if (method === 'GET' && (path === '/work-types/3' || path === '/units/7')) {
        return Promise.resolve(
          ok({ id: Number(path.split('/').at(-1)), code: path === '/units/7' ? 'm2' : 'interior' }),
        );
      }
      if (method === 'POST' && path === '/materials') {
        return Promise.resolve(ok({ id: body?.nameEn === 'Laminate' ? 143 : 144 }, 201));
      }
      if (method === 'GET' && path === '/materials/143/variants') {
        return Promise.resolve(ok([{ id: 1030, code: '143', params: [] }]));
      }
      if (method === 'GET' && path === '/materials/144/variants') {
        return Promise.resolve(ok([{ id: 1040, code: '144', params: [] }]));
      }
      if (method === 'POST' && path === '/hand-tools') return Promise.resolve(ok({ id: 41 }, 201));
      if (method === 'GET' && path === '/hand-tools/41/variants') {
        return Promise.resolve(ok([{ id: 410, code: '41', params: [] }]));
      }
      if (method === 'POST' && path === '/power-tools') return Promise.resolve(ok({ id: 27 }, 201));
      if (method === 'POST' && path === '/systems')
        return Promise.resolve(ok({ id: 8, title: 'laminate' }, 201));
      if (method === 'POST' && path === '/work-stages')
        return Promise.resolve(ok({ id: nextStageId++ }, 201));
      if (method === 'PUT' && path.startsWith('/norms/stages/')) return Promise.resolve(ok({ saved: true }));
      return Promise.resolve({ ok: false, status: 500, body: { method, path } });
    });
    const input = tool('save_shared_norms').schema.parse({
      system: {
        title: 'laminate',
        nameRu: 'Укладка ламината',
        nameEn: 'Laminate installation',
        descriptionRu: 'Подложка и замковая укладка ламината',
        descriptionEn: 'Underlay and click-lock laminate installation',
        workTypeId: 3,
        unitId: 7,
      },
      source,
      materials: [
        {
          key: 'laminate',
          nameRu: 'Ламинат',
          nameEn: 'Laminate',
          descriptionRu: 'Замковое напольное покрытие',
          descriptionEn: 'Click-lock floor covering',
          unitId: 7,
        },
        {
          key: 'underlay',
          nameRu: 'Подложка',
          nameEn: 'Underlay',
          descriptionRu: 'Подложка под ламинат',
          descriptionEn: 'Laminate underlay',
          unitId: 7,
        },
      ],
      handTools: [{ key: 'knife', nameRu: 'Нож строительный', nameEn: 'Box cutter' }],
      powerTools: [{ key: 'jigsaw', nameRu: 'Лобзик', nameEn: 'Jigsaw', isCorded: true }],
      stages: [
        {
          title: 'underlay',
          nameRu: 'Устройство подложки',
          nameEn: 'Underlay installation',
          materials: [{ ref: '@underlay', rate: 1.05, noteRu, noteEn }],
          handTools: [{ ref: '@knife', rate: 1, noteRu: 'Раскрой подложки', noteEn: 'Cutting the underlay' }],
        },
        {
          title: 'laying',
          nameRu: 'Укладка ламината',
          nameEn: 'Laminate installation',
          materials: [{ ref: '@laminate', rate: 1.025, noteRu, noteEn }],
          powerTools: [{ ref: '@jigsaw', rate: 1, noteRu: 'Раскрой досок', noteEn: 'Cutting boards' }],
        },
      ],
    });

    const result = await tool('save_shared_norms').run(client(request), admin, input);

    expect(result.ok).toBe(true);
    const puts = request.mock.calls.filter((call) => call[2] === 'PUT');
    expect(puts).toHaveLength(2);
    expect(puts[0][4].materials[0]).toMatchObject({ ref: '144', rate: 1.05 });
    expect(puts[0][4].handTools[0]).toMatchObject({ ref: '41', rate: 1 });
    expect(puts[1][4].materials[0]).toMatchObject({ ref: '143', rate: 1.025 });
    expect(puts[1][4].powerTools[0]).toMatchObject({ ref: 27, rate: 1 });
    expect(result.body).toMatchObject({ system: { id: 8, title: 'laminate' }, source });
  });
});

describe('create_calculated_zayavka', () => {
  const stages = [
    {
      id: 1,
      title: 'Пустой этап',
      materials: [],
      hand_tools: [
        {
          id: 1,
          uniqKey: '1:4',
          title: 'Рулетка',
          adjusted_consumption: 1,
          params: [],
          description: 'Разметка',
        },
      ],
      power_tools: [],
    },
    {
      id: 2,
      title: 'Укладка',
      materials: [
        {
          id: 143,
          uniqKey: '143',
          title: 'Ламинат',
          consumption: 1.025,
          volume: 20,
          measure: 'm2',
          params: [],
        },
      ],
      hand_tools: [
        {
          id: 1,
          uniqKey: '1:4',
          title: 'Рулетка',
          adjusted_consumption: 2,
          params: [],
          description: 'Проверка',
        },
      ],
      power_tools: [
        { id: 27, title: 'Лобзик', corded: true, adjusted_consumption: 1, params: [] },
        { id: 27, title: 'Лобзик', corded: true, adjusted_consumption: 2, params: [] },
      ],
    },
  ];

  it('собирает заявку с локализованными единицами и максимумом инструмента', () => {
    expect(calculatedZayavka('laminate', stages, 'ru')).toEqual({
      system: 'laminate',
      materials: [
        {
          id: 2,
          title: 'Укладка',
          materials: [expect.objectContaining({ measure: 'м²', consumption: 1.025, volume: 20 })],
        },
      ],
      hand_tools: [
        expect.objectContaining({
          uniqKey: '1:4',
          adjusted_consumption: 2,
          descriptions: ['Разметка', 'Проверка'],
        }),
      ],
      power_tools: [expect.objectContaining({ uniqKey: '27:', adjusted_consumption: 2 })],
    });
  });

  it('вызывает расчёт, сохраняет заявку и возвращает ссылку на редактирование', async () => {
    const request = vi.fn((_u, service, method, path: string) => {
      if (service === 'calc') return Promise.resolve(ok(stages));
      if (path === '/systems/by-title/laminate') return Promise.resolve(ok({ workTypeId: 3 }));
      if (path === '/work-types/3') return Promise.resolve(ok({ code: 'interior' }));
      return Promise.resolve(ok({ id: 99, method }));
    });
    const input = tool('create_calculated_zayavka').schema.parse({
      systemTitle: 'laminate',
      components: { 2: 20 },
      crew: 2,
    });

    const result = await tool('create_calculated_zayavka').run(client(request), admin, input);

    expect(request.mock.calls[0].slice(1, 4)).toEqual(['calc', 'POST', '/calc/laminate']);
    expect(request.mock.calls[0][4]).toEqual({ components: { 2: 20 }, crew: 2, options: [] });
    expect(request.mock.calls[3].slice(1, 4)).toEqual(['order', 'POST', '/zayavka']);
    expect(result.body).toEqual({
      id: 99,
      method: 'POST',
      editorPath:
        '/ru/calculator/interior/laminate/materialList?components=%7B%222%22%3A20%7D&crew=2&zayavka=99',
    });
  });

  it('не сохраняет заявку, если расчёт не вернул материалы', async () => {
    const request = vi.fn().mockResolvedValue(ok([{ ...stages[1], materials: [] }]));
    const input = tool('create_calculated_zayavka').schema.parse({
      systemTitle: 'standing_seam_roof',
      components: { 53: 10 },
    });

    const result = await tool('create_calculated_zayavka').run(client(request), admin, input);

    expect(result).toMatchObject({ ok: false, status: 422 });
    expect(request.mock.calls.filter((call) => call[1] === 'order')).toHaveLength(0);
  });
});
