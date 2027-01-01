import { type ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';

import { AuthGuard } from './auth.guard';

function contextFor(headers: Record<string, string> = {}): ExecutionContext {
  return {
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
    switchToHttp: () => ({ getRequest: () => ({ headers }) }),
  } as unknown as ExecutionContext;
}

describe('AuthGuard', () => {
  it('пускает с корректными заголовками nginx и отклоняет анонима', () => {
    const guard = new AuthGuard(new Reflector());
    expect(guard.canActivate(contextFor({ 'x-user-id': '7', 'x-user-role': 'USER' }))).toBe(true);
    expect(() => guard.canActivate(contextFor())).toThrow(UnauthorizedException);
  });

  it('пускает @Public без пользователя', () => {
    const reflector = new Reflector();
    const get = reflector.getAllAndOverride.bind(reflector);
    reflector.getAllAndOverride = (...args: Parameters<typeof get>) => {
      if (args[0] === 'isPublic') return true;
      return get(...args);
    };
    expect(new AuthGuard(reflector).canActivate(contextFor())).toBe(true);
  });
});
