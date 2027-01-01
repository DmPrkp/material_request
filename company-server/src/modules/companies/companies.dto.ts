import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { COMPANY_ROLES } from '~/db/schema';
import { normalizeRoles } from './roles';

// Участников, id и дат в теле нет: создатель — из заголовков nginx, остальное ведёт сервис.
// strict — чтобы попытка прислать лишнее поле падала 400, а не молча отбрасывалась.
const companyFields = z.strictObject({
  name: z.string().trim().min(1).max(200),
});

export const createCompanySchema = companyFields;
export const updateCompanySchema = companyFields.partial();

/**
 * Роли участника — набор целиком: PUT заменяет прежний. Пустой набор не принимается —
 * убрать участника можно только DELETE, чтобы «снять все роли» не значило «выгнать» молча.
 */
export const memberRolesSchema = z.strictObject({
  roles: z.array(z.enum(COMPANY_ROLES)).min(1).transform(normalizeRoles),
});

export const joinCompanySchema = z.strictObject({
  // Не передан — заявка уходит всем принимающим, решить может любой из них.
  approverId: z.number().int().positive().optional(),
});

/**
 * Принимающие заявки — список целиком. Пустой массив сбрасывает настройку: снова принимают
 * владельцы компании. Повторы схлопываются, состав проверяется сервисом по участникам.
 */
export const joinApproversSchema = z.strictObject({
  userIds: z
    .array(z.number().int().positive())
    .max(200)
    .transform((ids) => [...new Set(ids)]),
});

export class CreateCompanyDto extends createZodDto(createCompanySchema) {}
export class UpdateCompanyDto extends createZodDto(updateCompanySchema) {}
export class MemberRolesDto extends createZodDto(memberRolesSchema) {}
export class JoinCompanyDto extends createZodDto(joinCompanySchema) {}
export class JoinApproversDto extends createZodDto(joinApproversSchema) {}
