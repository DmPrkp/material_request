import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { LOCALES, MAX_CONTENT } from '~/ai/chat.dto';

export const messagesQuerySchema = z.object({
  before: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export class MessagesQueryDto extends createZodDto(messagesQuerySchema) {}

export const conversationChatSchema = z.strictObject({
  message: z.string().trim().min(1).max(MAX_CONTENT).optional(),
  approve: z.array(z.string()).max(10).optional(),
  locale: z.enum(LOCALES).optional(),
});
export class ConversationChatDto extends createZodDto(conversationChatSchema) {}
