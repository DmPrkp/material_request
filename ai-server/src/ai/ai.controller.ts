import { Body, Controller, HttpCode, Post, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';

import { AuthGuard } from '~/auth/auth.guard';

import { MAX_AUDIO_BYTES, TranscribeService, type UploadedAudio } from './transcribe.service';

@Controller()
@UseGuards(AuthGuard)
export class AiController {
  constructor(private readonly transcribeService: TranscribeService) {}

  /**
   * Голос → текст: поле file (multipart) и необязательный language. Текст возвращаем в поле
   * ввода, а не шлём в чат сразу: распознавание ошибается, и записанное «удали заявку» не должно
   * уходить модели, пока человек не прочёл его глазами.
   */
  @Post('transcribe')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_AUDIO_BYTES } }))
  transcribe(@UploadedFile() file: UploadedAudio | undefined, @Body('language') language?: string) {
    return this.transcribeService.transcribe(file, language);
  }
}
