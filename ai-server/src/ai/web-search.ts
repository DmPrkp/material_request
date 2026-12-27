import type { Locale } from './chat.dto';
import type { AiConfig } from './config';
import { AITunnelWebSearchProvider } from './aitunnel-web-search';

export type WebSearchSource = {
  url: string;
  title: string;
  content?: string;
};

export type WebSearchResult = {
  query: string;
  content: string;
  sources: WebSearchSource[];
};

/** Провайдер веб-поиска для ассистента; его API не попадает в сценарии и function-tools. */
export interface WebSearchProvider {
  search(query: string, locale: Locale): Promise<WebSearchResult>;
}

export const WEB_SEARCH_PROVIDER = Symbol('WEB_SEARCH_PROVIDER');

export function createWebSearchProvider(config: AiConfig): WebSearchProvider {
  switch (config.searchProvider) {
    case 'aitunnel':
      return new AITunnelWebSearchProvider(config);
    default:
      throw new Error(`Неизвестный AI_SEARCH_PROVIDER: ${config.searchProvider}`);
  }
}
