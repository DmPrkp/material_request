import type { Request } from 'express';

export type AuthUser = {
  id: number;
  role: 'USER' | 'ADMIN';
};

export type AuthenticatedRequest = Request & { user?: AuthUser };

export function userFromHeaders(request: Request): AuthUser | undefined {
  const id = Number(request.headers['x-user-id']);
  const role = request.headers['x-user-role'];
  if (!Number.isInteger(id) || id <= 0) return undefined;
  if (role !== 'USER' && role !== 'ADMIN') return undefined;
  return { id, role };
}
