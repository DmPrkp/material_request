import { describe, expect, it } from 'vitest';

import { internalNotificationSchema } from '~/internal/internal.dto';
import { actionsFor } from './actions';

const base = { userIds: [5], title: 'Заявка', message: 'Текст' };

describe('actionsFor', () => {
  it('даёт все четыре действия заявке на вступление с url', () => {
    expect(actionsFor({ url: '/ru/companies', actionType: 'company_join_request' })).toEqual([
      'approve',
      'reject',
      'open',
      'dismiss',
    ]);
  });

  it('не добавляет open без url и даёт информационным уведомлениям только open/dismiss', () => {
    expect(actionsFor({ actionType: 'company_join_request' })).toEqual(['approve', 'reject', 'dismiss']);
    expect(actionsFor({ url: '/ru/zayavka' })).toEqual(['open', 'dismiss']);
    expect(actionsFor({})).toEqual(['dismiss']);
  });
});

describe('internalNotificationSchema', () => {
  it('принимает dismiss-only без url и дедуплицирует userIds', () => {
    expect(
      internalNotificationSchema.parse({ ...base, userIds: [5, 5], dedupeKey: 'event:1' }),
    ).toMatchObject({
      userIds: [5],
      dedupeKey: 'event:1',
    });
  });

  it('проверяет url, actionType и пару actionType/actionId', () => {
    expect(internalNotificationSchema.safeParse({ ...base, url: 'https://evil.test' }).success).toBe(false);
    expect(internalNotificationSchema.safeParse({ ...base, url: '//evil.test' }).success).toBe(false);
    expect(
      internalNotificationSchema.safeParse({ ...base, actionType: 'unknown', actionId: 1 }).success,
    ).toBe(false);
    expect(
      internalNotificationSchema.safeParse({ ...base, actionType: 'company_join_request' }).success,
    ).toBe(false);
    expect(
      internalNotificationSchema.safeParse({
        ...base,
        actionType: 'company_join_request',
        actionId: 12,
      }).success,
    ).toBe(true);
  });
});
