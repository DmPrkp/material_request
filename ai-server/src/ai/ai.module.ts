import { Module } from '@nestjs/common';

import { AiController } from './ai.controller';
import { ChatService } from './chat.service';
import { AI_CONFIG, aiConfigFromEnv } from './config';
import { LLM, OpenAiLlm } from './llm';
import { TranscribeService } from './transcribe.service';
import { ServiceClient } from './service-client';
import { createWebSearchProvider, WEB_SEARCH_PROVIDER } from './web-search';

@Module({
  controllers: [AiController],
  providers: [
    ChatService,
    TranscribeService,
    ServiceClient,
    { provide: AI_CONFIG, useFactory: () => aiConfigFromEnv() },
    {
      provide: WEB_SEARCH_PROVIDER,
      useFactory: createWebSearchProvider,
      inject: [AI_CONFIG],
    },
    { provide: LLM, useClass: OpenAiLlm },
  ],
  exports: [ChatService],
})
export class AiModule {}
