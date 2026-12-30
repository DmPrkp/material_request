import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const endpointSchema = z.string().url().max(4096);

export const createSubscriptionSchema = z.strictObject({
  endpoint: endpointSchema,
  keys: z.strictObject({
    p256dh: z.string().min(1).max(512),
    auth: z.string().min(1).max(512),
  }),
  locale: z.enum(['ru', 'en']).default('ru'),
});

export const removeSubscriptionSchema = z.strictObject({
  endpoint: endpointSchema,
});

export class CreateSubscriptionDto extends createZodDto(createSubscriptionSchema) {}
export class RemoveSubscriptionDto extends createZodDto(removeSubscriptionSchema) {}
