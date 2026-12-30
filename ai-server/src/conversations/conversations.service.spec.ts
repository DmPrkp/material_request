import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AuthUser } from '~/auth/auth-user';
import type { ConversationMessageRow, ConversationRow } from '~/db/schema';

import { conversationChatSchema, messagesQuerySchema } from './conversations.dto';
import { ConversationsService } from './conversations.service';

const user: AuthUser = { id: 7, role: 'USER' };
const conversationId = '5b3d8f52-72a4-4b53-bd07-c0a54bb14b32';

function row(id: number, role: 'user' | 'assistant' | 'tool' = 'user'): ConversationMessageRow {
  return {
    id,
    conversationId,
    role,
    content: `message ${id}`,
    toolCalls: null,
    toolCallId: null,
    createdAt: new Date(),
  };
}

function conversation(pending: ConversationRow['pending'] = []): ConversationRow {
  return {
    id: conversationId,
    userId: user.id,
    title: '',
    deleted: false,
    pending,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

function selectRows(rows: ConversationMessageRow[]) {
  return {
    from: () => ({
      where: () => ({
        orderBy: () => Promise.resolve(rows),
      }),
    }),
  };
}

describe('ConversationsService', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('передаёт серверный контекст и history-tools, сохраняет ход', async () => {
    const inserted: unknown[] = [];
    const updated: unknown[] = [];
    const tx = {
      insert: () => ({
        values: (values: unknown) => {
          inserted.push(values);
          return Promise.resolve();
        },
      }),
      update: () => ({
        set: (values: unknown) => {
          updated.push(values);
          return { where: () => Promise.resolve() };
        },
      }),
    };
    const db = { transaction: (callback: (value: typeof tx) => unknown) => callback(tx) };
    const chatService = {
      chat: vi.fn().mockResolvedValue({
        messages: [{ role: 'assistant', content: 'Ответ' }],
        status: 'done',
        pending: [],
      }),
    };
    const service = new ConversationsService(db as never, chatService as never);
    vi.spyOn(service as never, 'owned').mockResolvedValue(conversation());
    vi.spyOn(service as never, 'contextRows').mockResolvedValue([row(10, 'assistant')]);
    const page = vi.spyOn(service as never, 'page').mockResolvedValue({ items: [], nextBefore: null });

    await service.chat(conversationId, user, { message: 'Новый вопрос' });

    const [calledUser, dto, tools] = chatService.chat.mock.calls[0];
    expect(calledUser).toEqual(user);
    expect(dto.messages).toEqual([
      { role: 'assistant', content: 'message 10' },
      { role: 'user', content: 'Новый вопрос' },
    ]);
    expect(tools.map((tool: { name: string }) => tool.name)).toEqual([
      'get_older_messages',
      'search_conversation_history',
    ]);

    await tools[0].run({}, user, {});
    await tools[1].run({}, user, { q: 'склад' });
    expect(page).toHaveBeenCalledWith(conversationId, 20, 10);
    expect(page).toHaveBeenCalledWith(conversationId, 20, undefined, 'склад');
    expect(inserted[0]).toMatchObject([
      { role: 'user', content: 'Новый вопрос' },
      { role: 'assistant', content: 'Ответ' },
    ]);
    expect(updated[0]).toMatchObject({ title: 'Новый вопрос', pending: [] });
  });

  it('добавляет старую цепочку pending к контексту последнего часа', async () => {
    const pendingCall = {
      id: 'call-1',
      type: 'function' as const,
      function: { name: 'create_warehouse', arguments: '{}' },
    };
    const oldAssistant = { ...row(1, 'assistant'), content: null, toolCalls: [pendingCall] };
    const oldTool = { ...row(2, 'tool'), toolCallId: 'call-1' };
    const recent = row(3);
    const db = {
      select: vi
        .fn()
        .mockReturnValueOnce(selectRows([recent]))
        .mockReturnValueOnce(selectRows([oldAssistant, oldTool, recent])),
    };
    const service = new ConversationsService(db as never, {} as never);
    const pending = [{ id: 'call-1', name: 'create_warehouse', args: {}, summary: 'Создать' }];

    const rows = await service['contextRows'](conversation(pending));

    expect(rows.map((item) => item.id)).toEqual([1, 2, 3]);
  });

  it('мягко удаляет тему и возвращает deleted клиенту', async () => {
    const set = vi.fn().mockReturnValue({
      where: () => ({ returning: () => Promise.resolve([{ ...conversation(), deleted: true }]) }),
    });
    const db = { update: () => ({ set }) };
    const service = new ConversationsService(db as never, {} as never);

    const removed = await service.remove(conversationId, user);

    expect(set).toHaveBeenCalledWith({ deleted: true, updatedAt: expect.any(Date) });
    expect(removed.deleted).toBe(true);
  });

  it('возвращает страницу в хронологии и курсор следующей', async () => {
    const query = {
      where: () => ({
        orderBy: () => ({
          limit: () => Promise.resolve([row(3), row(2), row(1)]),
        }),
      }),
    };
    const db = { select: () => ({ from: () => query }) };
    const service = new ConversationsService(db as never, {} as never);

    const page = await service['page'](conversationId, 2);

    expect(page.items.map((item) => item.content)).toEqual(['message 2', 'message 3']);
    expect(page.items.map((item) => item.id)).toEqual([2, 3]);
    expect(page.nextBefore).toBe(2);
  });
});

describe('схемы conversations', () => {
  it('по умолчанию отдаёт 20 сообщений и ограничивает страницу', () => {
    expect(messagesQuerySchema.parse({})).toEqual({ limit: 20 });
    expect(messagesQuerySchema.safeParse({ limit: 51 }).success).toBe(false);
  });

  it('принимает новый текст без истории клиента', () => {
    expect(conversationChatSchema.parse({ message: 'Привет' })).toEqual({ message: 'Привет' });
    expect(conversationChatSchema.safeParse({ message: 'x', messages: [] }).success).toBe(false);
  });
});
