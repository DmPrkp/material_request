import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';

/**
 * Роли участника в компании: владение, управление, проверка, хранение.
 * Порядок здесь — порядок выдачи наружу (roles.ts сортирует по нему).
 */
export const COMPANY_ROLES = ['own', 'manage', 'review', 'store'] as const;
export const companyRole = pgEnum('company_role', COMPANY_ROLES);
export type CompanyRole = (typeof COMPANY_ROLES)[number];

/**
 * Компания. Владельца на самой компании нет: владеет тот, у кого роль own в
 * company_members, — иначе у «кто владеет» было бы два источника правды.
 */
export const companies = pgTable('companies', {
  id: integer('id').primaryKey().generatedByDefaultAsIdentity(),
  name: varchar('name', { length: 200 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

/**
 * Участник компании и его роли.
 *
 * user_id — sub из токена user-server, без FK: пользователи в другой базе. Членство
 * живёт здесь, а не в user-server, чтобы создание компании с владельцем и любая правка
 * ролей были одной транзакцией одного сервиса, без саги.
 *
 * Роли — массивом на строке участника, а не строкой на роль: участник — сущность
 * (с датой вступления), и «убрать из компании» — это удалить одну строку.
 */
export const companyMembers = pgTable(
  'company_members',
  {
    companyId: integer('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    userId: integer('user_id').notNull(),
    roles: companyRole('roles').array().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    primaryKey({ columns: [t.companyId, t.userId] }),
    // Участник без ролей — это уже не участник: убирают его DELETE, а не пустым набором.
    check('company_members_roles_present', sql`cardinality(${t.roles}) > 0`),
    // Список «мои компании» ищет по пользователю.
    index('company_members_user_idx').on(t.userId),
  ],
);

export type Company = typeof companies.$inferSelect;
export type CompanyMember = typeof companyMembers.$inferSelect;

export const COMPANY_JOIN_REQUEST_STATUSES = ['pending', 'approved', 'rejected', 'cancelled'] as const;
export const companyJoinRequestStatus = pgEnum('company_join_request_status', COMPANY_JOIN_REQUEST_STATUSES);
export type CompanyJoinRequestStatus = (typeof COMPANY_JOIN_REQUEST_STATUSES)[number];

/**
 * Кто принимает заявки на вступление в компанию. Нет строк по компании — принимают все
 * владельцы (`own`), поэтому список по умолчанию не расходится с владельцами при их смене.
 * Составной FK на company_members гарантирует, что принимающий — участник компании,
 * и сам снимает его с этой роли, когда он покидает компанию (или удалён из неё).
 */
export const companyJoinApprovers = pgTable(
  'company_join_approvers',
  {
    companyId: integer('company_id').notNull(),
    userId: integer('user_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.companyId, t.userId] }),
    foreignKey({
      name: 'company_join_approvers_member_fk',
      columns: [t.companyId, t.userId],
      foreignColumns: [companyMembers.companyId, companyMembers.userId],
    }).onDelete('cascade'),
    index('company_join_approvers_user_idx').on(t.userId),
  ],
);

/**
 * Заявка на вступление. approverId — выбранный заявителем принимающий (null — любой из
 * текущих принимающих компании, уведомляются все). FK на approverId нет намеренно: состав
 * принимающих меняется, а заявка должна пережить правку списка (сервис переназначает её).
 * Частичный UNIQUE по (company_id, user_id) для pending — одна активная заявка на компанию.
 */
export const companyJoinRequests = pgTable(
  'company_join_requests',
  {
    id: integer('id').primaryKey().generatedByDefaultAsIdentity(),
    companyId: integer('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    userId: integer('user_id').notNull(),
    approverId: integer('approver_id'),
    status: companyJoinRequestStatus('status').notNull().default('pending'),
    decidedBy: integer('decided_by'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex('company_join_requests_pending_idx')
      .on(t.companyId, t.userId)
      .where(sql`${t.status} = 'pending'`),
    index('company_join_requests_company_status_idx').on(t.companyId, t.status),
    index('company_join_requests_user_idx').on(t.userId),
  ],
);

export type CompanyJoinApprover = typeof companyJoinApprovers.$inferSelect;
export type CompanyJoinRequest = typeof companyJoinRequests.$inferSelect;
