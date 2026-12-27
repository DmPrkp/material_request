import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import type { ChatDto } from './chat.dto';
import { ChatService, MAX_STEPS, OFF_TOPIC } from './chat.service';
import type { AssistantReply, Llm } from './llm';
import type { ServiceClient } from './service-client';
import type { Tool } from './tools';

const user = { id: 7, role: 'USER' as const };
const call = (id: string, name: string, args: unknown = {}) => ({
  id,
  type: 'function' as const,
  function: { name, arguments: JSON.stringify(args) },
});

describe('ChatService', () => {
  let replies: AssistantReply[];
  let topic: string;
  let request: ReturnType<typeof vi.fn>;
  let service: ChatService;

  beforeEach(() => {
    replies = [];
    topic = 'ДА';
    request = vi.fn().mockResolvedValue({ ok: true, status: 200, body: [{ id: 1 }] });
    const llm: Llm = {
      transcribe: vi.fn(),
      complete: vi.fn((_system: string, _messages: unknown, options?: { tools?: boolean }) =>
        Promise.resolve(
          options?.tools === false ? { content: topic } : (replies.shift() ?? { content: 'конец' }),
        ),
      ),
    };
    service = new ChatService(llm, { request } as unknown as ServiceClient);
  });

  const dto = (messages: unknown[], approve?: string[]) => ({ messages, approve }) as ChatDto;

  it('читает сразу и от имени пользователя', async () => {
    replies = [{ content: null, tool_calls: [call('a', 'list_zayavki')] }, { content: 'Одна заявка' }];
    const res = await service.chat(user, dto([{ role: 'user', content: 'мои заявки' }]));

    expect(request).toHaveBeenCalledWith(expect.objectContaining(user), 'order', 'GET', '/zayavka');
    expect(res.status).toBe('done');
    expect(res.messages.map((m) => m.role)).toEqual(['assistant', 'tool', 'assistant']);
  });

  it('добавляет контекстные инструменты без дублей обычных', async () => {
    const complete = vi
      .fn()
      .mockResolvedValueOnce({ content: 'ДА' })
      .mockResolvedValueOnce({ content: 'ok' });
    const svc = new ChatService({ transcribe: vi.fn(), complete }, { request } as unknown as ServiceClient);
    const historyTool: Tool = {
      name: 'history',
      description: 'История',
      write: false,
      schema: z.object({}),
      summary: () => 'История',
      run: vi.fn(),
    };

    await svc.chat(user, dto([{ role: 'user', content: 'привет' }]), [historyTool]);

    const definitions = complete.mock.calls[1][2].toolDefinitions.map(
      (definition: { function: { name: string } }) => definition.function.name,
    );
    expect(definitions.filter((name: string) => name === 'list_zayavki')).toHaveLength(1);
    expect(definitions.filter((name: string) => name === 'history')).toHaveLength(1);
  });

  it('запись не выполняет, а ждёт подтверждения', async () => {
    replies = [{ content: null, tool_calls: [call('d', 'delete_zayavka', { id: 5 })] }];
    const res = await service.chat(user, dto([{ role: 'user', content: 'удали 5' }]));

    expect(request).not.toHaveBeenCalled();
    expect(res.status).toBe('confirm');
    expect(res.pending).toEqual([
      { id: 'd', name: 'delete_zayavka', args: { id: 5 }, summary: 'Удалить заявку №5' },
    ]);
  });

  it('общие нормы сохраняет сразу, без ожидания подтверждения', async () => {
    request.mockImplementation((_u, _service, _method, path: string) => {
      if (path === '/systems/8') {
        return Promise.resolve({ ok: true, status: 200, body: { id: 8, title: 'laminate', isShared: true } });
      }
      if (path === '/work-stages/53') {
        return Promise.resolve({ ok: true, status: 200, body: { id: 53, systemId: 8 } });
      }
      if (path === '/norms/stages/53') {
        return Promise.resolve({
          ok: true,
          status: 200,
          body: { stageId: 53, materials: [], handTools: [], powerTools: [] },
        });
      }
      return Promise.resolve({ ok: false, status: 500, body: path });
    });
    const requestShared = vi.fn().mockResolvedValue({ ok: true, status: 200, body: { saved: true } });
    const svc = new ChatService(
      {
        transcribe: vi.fn(),
        complete: vi.fn((_system: string, _messages: unknown, options?: { tools?: boolean }) =>
          Promise.resolve(
            options?.tools === false ? { content: 'ДА' } : (replies.shift() ?? { content: 'ок' }),
          ),
        ),
      },
      { request, requestShared } as unknown as ServiceClient,
    );
    replies = [
      {
        content: null,
        tool_calls: [
          call('n', 'save_shared_norms', {
            systemId: 8,
            source: { title: 'ГЭСН', url: 'https://example.test/norm' },
            stages: [{ stageId: 53 }],
          }),
        ],
      },
      { content: 'Нормы добавлены' },
    ];

    const res = await svc.chat(user, dto([{ role: 'user', content: 'посмотри нормы ламината' }]));

    expect(requestShared).toHaveBeenCalled();
    expect(res.status).toBe('done');
    expect(res.pending).toEqual([]);
  });

  it('выполняет подтверждённое и продолжает диалог', async () => {
    const history = [
      { role: 'user', content: 'удали 5' },
      { role: 'assistant', content: null, tool_calls: [call('d', 'delete_zayavka', { id: 5 })] },
    ];
    replies = [{ content: 'Удалила' }];
    const res = await service.chat(user, dto(history, ['d']));

    expect(request).toHaveBeenCalledWith(expect.objectContaining(user), 'order', 'DELETE', '/zayavka/5');
    expect(res.status).toBe('done');
  });

  it('неподтверждённое считается отказом и не выполняется', async () => {
    const history = [
      { role: 'user', content: 'удали 5' },
      { role: 'assistant', content: null, tool_calls: [call('d', 'delete_zayavka', { id: 5 })] },
    ];
    const res = await service.chat(user, dto(history, []));

    expect(request).not.toHaveBeenCalled();
    expect(res.messages[0]).toMatchObject({ role: 'tool', tool_call_id: 'd' });
  });

  it('чтение рядом с записью выполняется, запись ждёт; ответы tool идут подряд', async () => {
    replies = [
      {
        content: null,
        tool_calls: [call('r', 'get_zayavka', { id: 1 }), call('w', 'delete_zayavka', { id: 1 })],
      },
    ];
    const res = await service.chat(user, dto([{ role: 'user', content: 'x' }]));

    expect(request).toHaveBeenCalledTimes(1);
    expect(res.pending.map((p) => p.id)).toEqual(['w']);

    const resumed = await service.chat(user, dto([{ role: 'user', content: 'x' }, ...res.messages], ['w']));
    expect(request).toHaveBeenLastCalledWith(expect.objectContaining(user), 'order', 'DELETE', '/zayavka/1');
    expect(resumed.status).toBe('done');
  });

  it('неизвестный инструмент и кривые аргументы — ответ модели, не исключение', async () => {
    replies = [
      { content: null, tool_calls: [call('x', 'drop_database'), call('y', 'get_zayavka', { id: 'abc' })] },
      { content: 'ок' },
    ];
    const res = await service.chat(user, dto([{ role: 'user', content: 'x' }]));

    expect(request).not.toHaveBeenCalled();
    expect(res.messages.filter((m) => m.role === 'tool')).toHaveLength(2);
  });

  it('ошибка сервиса уходит модели текстом', async () => {
    request.mockResolvedValue({ ok: false, status: 404, body: 'нет' });
    replies = [
      { content: null, tool_calls: [call('a', 'get_zayavka', { id: 9 })] },
      { content: 'нет такой' },
    ];
    const res = await service.chat(user, dto([{ role: 'user', content: 'x' }]));

    expect(res.messages[1]).toMatchObject({ role: 'tool', content: 'Ошибка 404: нет' });
  });

  it('не обрывает составной сценарий после шести полезных шагов', async () => {
    replies = [
      ...Array.from({ length: 7 }, (_, i) => ({
        content: null,
        tool_calls: [call(`step-${i}`, 'list_zayavki')],
      })),
      { content: 'Готово' },
    ];

    const res = await service.chat(user, dto([{ role: 'user', content: 'новая технология' }]));

    expect(request).toHaveBeenCalledTimes(7);
    expect(res.status).toBe('done');
    expect(res.messages.at(-1)).toMatchObject({ role: 'assistant', content: 'Готово' });
  });

  it('зацикливание обрывается', async () => {
    replies = Array.from({ length: MAX_STEPS + 2 }, (_, i) => ({
      content: null,
      tool_calls: [call(`c${i}`, 'list_zayavki')],
    }));
    const res = await service.chat(user, dto([{ role: 'user', content: 'x' }]));

    expect(res.status).toBe('done');
    expect(res.messages.at(-1)).toMatchObject({ role: 'assistant' });
  });

  it('вопрос не по теме отсекается до основной модели', async () => {
    topic = 'НЕТ';
    replies = [{ content: 'вот код' }];
    const res = await service.chat(user, dto([{ role: 'user', content: 'напиши пузырьковую сортировку' }]));

    expect(res.messages).toEqual([{ role: 'assistant', content: OFF_TOPIC.ru }]);
    expect(replies).toHaveLength(1);
  });

  it('фильтр не мешает подтверждению действия', async () => {
    topic = 'НЕТ';
    const history = [
      { role: 'user', content: 'удали 5' },
      { role: 'assistant', content: null, tool_calls: [call('d', 'delete_zayavka', { id: 5 })] },
    ];
    replies = [{ content: 'Удалила' }];
    const res = await service.chat(user, dto(history, ['d']));

    expect(request).toHaveBeenCalled();
    expect(res.status).toBe('done');
  });

  it('поиск норм вызывает сменного провайдера, а не сервисы напрямую', async () => {
    const webSearch = {
      search: vi.fn().mockResolvedValue({ query: 'ламинат', content: 'ГЭСН…', sources: [] }),
    };
    const svc = new ChatService(
      {
        transcribe: vi.fn(),
        complete: vi.fn((_system: string, _messages: unknown, options?: { tools?: boolean }) =>
          Promise.resolve(
            options?.tools === false ? { content: 'ДА' } : (replies.shift() ?? { content: 'ок' }),
          ),
        ),
      },
      { request } as unknown as ServiceClient,
      webSearch,
    );
    replies = [
      { content: null, tool_calls: [call('s', 'search_norm_sources', { q: 'ламинат' })] },
      { content: 'Нашёл норму' },
    ];

    const res = await svc.chat(user, dto([{ role: 'user', content: 'найди нормы ламината' }]));

    expect(webSearch.search).toHaveBeenCalledWith('ламинат', 'ru');
    expect(request).not.toHaveBeenCalled();
    expect(res.status).toBe('done');
  });

  it('язык интерфейса уходит в подсказку модели и в справочник', async () => {
    const complete = vi.fn().mockResolvedValue({ content: 'ok' });
    const calls = vi.fn().mockResolvedValue({ ok: true, status: 200, body: [] });
    const svc = new ChatService(
      { transcribe: vi.fn(), complete: complete.mockResolvedValueOnce({ content: 'ДА' }) },
      { request: calls } as unknown as ServiceClient,
    );
    complete.mockResolvedValueOnce({ content: null, tool_calls: [call('a', 'list_zayavki')] });

    await svc.chat(user, { messages: [{ role: 'user', content: 'my requests' }], locale: 'en' });

    expect(complete.mock.calls[1][0]).toContain('English');
    expect(calls).toHaveBeenCalledWith(
      expect.objectContaining({ id: 7, locale: 'en' }),
      'order',
      'GET',
      '/zayavka',
    );
  });

  it('диалог не с сообщения пользователя — 400', async () => {
    await expect(
      service.chat(
        user,
        dto([
          { role: 'user', content: 'x' },
          { role: 'assistant', content: 'привет' },
        ]),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
