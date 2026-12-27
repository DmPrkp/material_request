import { ServiceUnavailableException } from '@nestjs/common';
import OpenAI from 'openai';

import type { Locale } from './chat.dto';
import type { AiConfig } from './config';
import type { WebSearchProvider, WebSearchResult, WebSearchSource } from './web-search';

const SEARCH_SYSTEM = `Ты ищешь источники норм расхода строительных материалов и инструмента.
Обязательно используй веб-поиск. Приоритет: действующие ГЭСН/ФЕР и официальные технические
документы производителя. Указывай точный идентификатор нормы, её измеритель, исходные значения
и ссылки. Не выдумывай числа и не используй форумы или магазины как нормативный источник.`;

type Citation = {
  type?: string;
  url_citation?: { url?: string; title?: string; content?: string };
};

/** Адаптер серверного поиска AITUNNEL к provider-neutral WebSearchProvider. */
export class AITunnelWebSearchProvider implements WebSearchProvider {
  private client?: OpenAI;

  constructor(private readonly config: AiConfig) {}

  async search(query: string, locale: Locale): Promise<WebSearchResult> {
    const completion = await this.openai().chat.completions.create({
      model: this.config.model,
      messages: [
        { role: 'system', content: SEARCH_SYSTEM },
        {
          role: 'user',
          content: `${query}\nЯзык ответа: ${locale === 'en' ? 'English' : 'русский'}.`,
        },
      ],
      tools: [
        {
          type: 'aitunnel:web_search',
          parameters: {
            max_results: 5,
            max_total_results: 10,
            max_uses: 3,
            max_characters: 4000,
          },
        },
      ] as unknown as OpenAI.ChatCompletionTool[],
    });

    const message = completion.choices[0]?.message;
    if (!message) throw new Error('Поисковый провайдер вернул пустой ответ');

    return {
      query,
      content: message.content ?? '',
      sources: sources((message as typeof message & { annotations?: Citation[] }).annotations),
    };
  }

  private openai(): OpenAI {
    if (!this.config.token) throw new ServiceUnavailableException('Веб-поиск не настроен: нет AI_TOKEN');
    this.client ??= new OpenAI({ apiKey: this.config.token, baseURL: this.config.baseUrl });
    return this.client;
  }
}

function sources(annotations: Citation[] | undefined): WebSearchSource[] {
  const result: WebSearchSource[] = [];
  const seen = new Set<string>();

  for (const annotation of annotations ?? []) {
    const citation = annotation.url_citation;
    if (!citation?.url || seen.has(citation.url)) continue;
    seen.add(citation.url);
    result.push({
      url: citation.url,
      title: citation.title ?? citation.url,
      ...(citation.content ? { content: citation.content } : {}),
    });
  }

  return result;
}
