import { z } from 'zod';

import type { ServiceResult } from '~/ai/service-client';
import { tool, type Tool } from '~/ai/tools';

export type HistoryProvider = {
  older: (before?: number) => Promise<ServiceResult>;
  search: (query: string, before?: number) => Promise<ServiceResult>;
};

export function historyTools(provider: HistoryProvider): Tool[] {
  return [
    tool({
      name: 'get_older_messages',
      description:
        'Прочитать 20 более старых сообщений текущей темы. Сначала без before, затем с nextBefore из предыдущего ответа. Использовать, если контекста последнего часа недостаточно.',
      write: false,
      schema: z.object({ before: z.number().int().positive().optional() }),
      summary: () => 'Предыдущие сообщения темы',
      run: (_client, _user, args) => provider.older(args.before),
    }),
    tool({
      name: 'search_conversation_history',
      description:
        'Найти до 20 сообщений по ключевым словам во всей текущей теме, в том числе старше часа. q — подстрока без учёта регистра; для продолжения передать nextBefore.',
      write: false,
      schema: z.object({
        q: z.string().trim().min(1).max(100),
        before: z.number().int().positive().optional(),
      }),
      summary: (args) => `Поиск в истории: ${args.q}`,
      run: (_client, _user, args) => provider.search(args.q, args.before),
    }),
  ];
}
