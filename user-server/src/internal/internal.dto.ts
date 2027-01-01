import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const internalNotificationSchema = z
  .strictObject({
    userIds: z
      .array(z.number().int().positive())
      .min(1)
      .max(100)
      .transform((ids) => [...new Set(ids)]),
    title: z.string().trim().min(1).max(200),
    message: z.string().trim().min(1).max(2000),
    url: z
      .string()
      .min(1)
      .max(500)
      .refine((url) => url.startsWith('/') && !url.startsWith('//'), {
        message: 'Ссылка уведомления должна быть внутренней',
      })
      .optional(),
    actionType: z.string().trim().min(1).max(64).nullable().optional(),
    actionId: z.number().int().positive().nullable().optional(),
    dedupeKey: z.string().trim().min(1).max(128).optional(),
  })
  .superRefine((value, ctx) => {
    if ((value.actionType == null) !== (value.actionId == null)) {
      ctx.addIssue({
        code: 'custom',
        path: ['actionType'],
        message: 'actionType и actionId передаются только вместе',
      });
    }
  });

export class InternalNotificationDto extends createZodDto(internalNotificationSchema) {}
