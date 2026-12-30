import { sql } from 'drizzle-orm';
import { bigint, boolean, index, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import type { ChatMessage, PendingAction, ToolCall } from '~/ai/chat.dto';

export const assistantConversations = pgTable(
  'assistant_conversations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: integer('user_id').notNull(),
    title: text('title').notNull().default(''),
    deleted: boolean('deleted').notNull().default(false),
    pending: jsonb('pending')
      .$type<PendingAction[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('assistant_conversations_user_updated_idx').on(table.userId, table.updatedAt)],
);

export const assistantMessages = pgTable(
  'assistant_messages',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => assistantConversations.id, { onDelete: 'cascade' }),
    role: text('role').$type<ChatMessage['role']>().notNull(),
    content: text('content'),
    toolCalls: jsonb('tool_calls').$type<ToolCall[]>(),
    toolCallId: text('tool_call_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('assistant_messages_conversation_id_idx').on(table.conversationId, table.id),
    index('assistant_messages_conversation_created_idx').on(table.conversationId, table.createdAt, table.id),
  ],
);

export type ConversationRow = typeof assistantConversations.$inferSelect;
export type ConversationMessageRow = typeof assistantMessages.$inferSelect;
