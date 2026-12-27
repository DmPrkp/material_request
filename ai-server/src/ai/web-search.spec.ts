import { beforeEach, describe, expect, it, vi } from 'vitest';

import { aiConfigFromEnv } from './config';
import { createWebSearchProvider } from './web-search';

const { create } = vi.hoisted(() => ({ create: vi.fn() }));

vi.mock('openai', () => ({
  default: class {
    chat = { completions: { create } };
  },
}));

describe('WebSearchProvider', () => {
  beforeEach(() => create.mockReset());

  it('выбирает адаптер настройкой и возвращает независимый от него результат', async () => {
    create.mockResolvedValue({
      choices: [
        {
          message: {
            content: 'ГЭСН 11-01-034-04: ламинат 102,5 м² на 100 м².',
            annotations: [
              {
                type: 'url_citation',
                url_citation: {
                  url: 'https://example.test/norm',
                  title: 'ГЭСН 11-01-034-04',
                  content: 'Ламинат — 102,5 м²',
                },
              },
            ],
          },
        },
      ],
    });
    const provider = createWebSearchProvider(
      aiConfigFromEnv({ AI_TOKEN: 'token', AI_SEARCH_PROVIDER: 'aitunnel' }),
    );

    const result = await provider.search('норма расхода ламината', 'ru');

    expect(result).toEqual({
      query: 'норма расхода ламината',
      content: 'ГЭСН 11-01-034-04: ламинат 102,5 м² на 100 м².',
      sources: [
        {
          url: 'https://example.test/norm',
          title: 'ГЭСН 11-01-034-04',
          content: 'Ламинат — 102,5 м²',
        },
      ],
    });
    expect(create.mock.calls[0][0].tools).toEqual([expect.objectContaining({ type: 'aitunnel:web_search' })]);
  });

  it('неизвестный провайдер отклоняется при настройке', () => {
    expect(() => createWebSearchProvider(aiConfigFromEnv({ AI_SEARCH_PROVIDER: 'unknown' }))).toThrow(
      'Неизвестный AI_SEARCH_PROVIDER',
    );
  });
});
