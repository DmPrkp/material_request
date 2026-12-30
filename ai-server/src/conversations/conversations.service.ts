import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, gte, lt, sql, type SQL } from 'drizzle-orm';

import { ChatService } from '~/ai/chat.service';
import type { ChatMessage, ChatResponse } from '~/ai/chat.dto';
import type { AuthUser } from '~/auth/auth-user';
import { DB, type Database } from '~/db/db.module';
import {
  assistantConversations,
  assistantMessages,
  type ConversationMessageRow,
  type ConversationRow,
} from '~/db/schema';

import type { ConversationChatDto, MessagesQueryDto } from './conversations.dto';
import { historyTools } from './history-tools';

const SESSION_MS = 60 * 60 * 1000;
const HISTORY_PAGE_SIZE = 20;

@Injectable()
export class ConversationsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly chatService: ChatService,
  ) {}

  async create(user: AuthUser): Promise<ConversationRow> {
    const [conversation] = await this.db
      .insert(assistantConversations)
      .values({ userId: user.id })
      .returning();
    return conversation;
  }

  list(user: AuthUser): Promise<ConversationRow[]> {
    return this.db
      .select()
      .from(assistantConversations)
      .where(and(eq(assistantConversations.userId, user.id), eq(assistantConversations.deleted, false)))
      .orderBy(desc(assistantConversations.updatedAt));
  }

  async remove(conversationId: string, user: AuthUser): Promise<ConversationRow> {
    const [conversation] = await this.db
      .update(assistantConversations)
      .set({ deleted: true, updatedAt: new Date() })
      .where(
        and(
          eq(assistantConversations.id, conversationId),
          eq(assistantConversations.userId, user.id),
          eq(assistantConversations.deleted, false),
        ),
      )
      .returning();
    if (!conversation) throw new NotFoundException('Тема не найдена');
    return conversation;
  }

  async messages(conversationId: string, user: AuthUser, query: MessagesQueryDto) {
    await this.owned(conversationId, user);
    return this.page(conversationId, query.limit, query.before);
  }

  async chat(conversationId: string, user: AuthUser, dto: ConversationChatDto): Promise<ChatResponse> {
    const hasMessage = dto.message !== undefined;
    const hasApproval = dto.approve !== undefined;
    if (hasMessage === hasApproval) {
      throw new BadRequestException('Передайте либо message, либо approve');
    }

    const conversation = await this.owned(conversationId, user);
    if (hasMessage && conversation.pending.length) {
      throw new BadRequestException('Сначала решите ожидающее подтверждения действие');
    }
    if (hasApproval && !conversation.pending.length) {
      throw new BadRequestException('Нет действия, ожидающего подтверждения');
    }

    const rows = await this.contextRows(conversation);
    const oldestId = rows[0]?.id;
    const history = rows.map(toChatMessage);
    const message: ChatMessage | undefined = hasMessage ? { role: 'user', content: dto.message! } : undefined;
    if (message) history.push(message);

    const response = await this.chatService.chat(
      user,
      { messages: history, approve: dto.approve, locale: dto.locale },
      historyTools({
        older: async (before) => ({
          ok: true,
          status: 200,
          body: await this.page(conversationId, HISTORY_PAGE_SIZE, before ?? oldestId),
        }),
        search: async (query, before) => ({
          ok: true,
          status: 200,
          body: await this.page(conversationId, HISTORY_PAGE_SIZE, before, query),
        }),
      }),
    );

    const added = [...(message ? [message] : []), ...response.messages];
    const now = new Date();
    await this.db.transaction(async (tx) => {
      if (added.length) {
        await tx.insert(assistantMessages).values(added.map((item) => messageValues(conversationId, item)));
      }
      await tx
        .update(assistantConversations)
        .set({
          title: conversation.title || dto.message?.slice(0, 60) || conversation.title,
          pending: response.pending,
          updatedAt: now,
        })
        .where(eq(assistantConversations.id, conversationId));
    });
    return response;
  }

  private async owned(conversationId: string, user: AuthUser): Promise<ConversationRow> {
    const [conversation] = await this.db
      .select()
      .from(assistantConversations)
      .where(
        and(
          eq(assistantConversations.id, conversationId),
          eq(assistantConversations.userId, user.id),
          eq(assistantConversations.deleted, false),
        ),
      )
      .limit(1);
    if (!conversation) throw new NotFoundException('Тема не найдена');
    return conversation;
  }

  private async contextRows(conversation: ConversationRow): Promise<ConversationMessageRow[]> {
    const recent = await this.db
      .select()
      .from(assistantMessages)
      .where(
        and(
          eq(assistantMessages.conversationId, conversation.id),
          gte(assistantMessages.createdAt, new Date(Date.now() - SESSION_MS)),
        ),
      )
      .orderBy(asc(assistantMessages.createdAt), asc(assistantMessages.id));
    if (!conversation.pending.length) return recent;

    // Подтверждение может прийти и через неделю: его цепочка обязана попасть в контекст.
    const all = await this.db
      .select()
      .from(assistantMessages)
      .where(eq(assistantMessages.conversationId, conversation.id))
      .orderBy(asc(assistantMessages.id));
    const pendingIds = new Set(conversation.pending.map((action) => action.id));
    let start = -1;
    for (let i = all.length - 1; i >= 0; i--) {
      const row = all[i];
      if (row.role === 'assistant' && row.toolCalls?.some((call) => pendingIds.has(call.id))) {
        start = i;
        break;
      }
    }
    if (start < 0) return recent;

    const merged = new Map([...recent, ...all.slice(start)].map((row) => [row.id, row]));
    return [...merged.values()].sort((a, b) => a.id - b.id);
  }

  private async page(conversationId: string, limit: number, before?: number, query?: string) {
    const conditions: SQL[] = [eq(assistantMessages.conversationId, conversationId)];
    if (before !== undefined) conditions.push(lt(assistantMessages.id, before));
    if (query) {
      conditions.push(sql`strpos(lower(coalesce(${assistantMessages.content}, '')), lower(${query})) > 0`);
    }
    const rows = await this.db
      .select()
      .from(assistantMessages)
      .where(and(...conditions))
      .orderBy(desc(assistantMessages.id))
      .limit(limit + 1);
    const hasMore = rows.length > limit;
    const items = rows.slice(0, limit).reverse();
    return {
      items: items.map((item) => ({ id: item.id, ...toChatMessage(item) })),
      nextBefore: hasMore ? (items[0]?.id ?? null) : null,
    };
  }
}

export function toChatMessage(row: ConversationMessageRow): ChatMessage {
  if (row.role === 'user') return { role: 'user', content: row.content ?? '' };
  if (row.role === 'tool') {
    return { role: 'tool', tool_call_id: row.toolCallId ?? '', content: row.content ?? '' };
  }
  return {
    role: 'assistant',
    content: row.content,
    ...(row.toolCalls ? { tool_calls: row.toolCalls } : {}),
  };
}

function messageValues(conversationId: string, message: ChatMessage) {
  return {
    conversationId,
    role: message.role,
    content: message.content,
    toolCalls: message.role === 'assistant' ? (message.tool_calls ?? null) : null,
    toolCallId: message.role === 'tool' ? message.tool_call_id : null,
  };
}
