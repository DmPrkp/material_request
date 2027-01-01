import { sql } from 'drizzle-orm';
import {
  bigint,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';

/**
 * USER — всем при регистрации, ADMIN — только заведённому при старте (default-admin.service.ts)
 * или выданному руками. Роль в токене — для других сервисов; сам user-server ей не верит
 * и перечитывает из этой таблицы (auth.guard.ts).
 */
export const ROLES = ['USER', 'ADMIN'] as const;
export const role = pgEnum('role', ROLES);
export type Role = (typeof ROLES)[number];

/**
 * На id пользователя ссылаются без FK все остальные базы (created_by, owner_id, user_id,
 * Zayavka.user…): межбазовых ссылок в Postgres нет. Удалённый пользователь оставит там висячие id.
 *
 * login хранится в нижнем регистре (auth.dto.ts), поэтому уникальность — простым индексом,
 * без lower(). Ограничение длины — у регистрации; колонка шире, чтобы логин админа из
 * DEFAULT_ADMIN_LOGIN не упирался в правила формата.
 */
export const users = pgTable(
  'users',
  {
    id: integer('id').primaryKey().generatedByDefaultAsIdentity(),
    login: varchar('login', { length: 64 }).notNull().unique(),
    /** bcrypt-хеш, не пароль. Наружу — никогда: только через toPublicUser(). */
    password: text('password').notNull(),
    firstName: varchar('first_name', { length: 100 }).notNull(),
    lastName: varchar('last_name', { length: 100 }),
    /**
     * Необязательна: входят по логину, почта нужна только чтобы восстановить пароль.
     * Хранится в нижнем регистре (auth.dto.ts), 320 — предел адреса по RFC.
     */
    email: varchar('email', { length: 320 }),
    /** Пока null — адрес не подтверждён, и восстановление по нему не работает. */
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    /**
     * Telegram-id ранее связанного аккаунта. Вход через Telegram отключён, поле сохранено
     * для совместимости существующей базы. bigint в режиме number: id укладываются в 2^52.
     */
    telegramId: bigint('telegram_id', { mode: 'number' }).unique(),
    /** Внешний идентификатор нужен, чтобы каждый вход через Яндекс попадал в тот же аккаунт. */
    yandexId: varchar('yandex_id', { length: 64 }).unique(),
    role: role('role').notNull().default('USER'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    /**
     * Уникальность только среди подтверждённых. Полная дала бы захват адреса: чужой
     * неподтверждённый аккаунт занял бы почту навсегда, и настоящий владелец не смог бы
     * её указать. Отсутствие уникальности дало бы неоднозначный сброс — два аккаунта на
     * один адрес. Частичный индекс закрывает и то, и другое: кто подтвердил первым, того
     * и адрес, а второму на подтверждении прилетит 409 (PgConstraintFilter).
     */
    uniqueIndex('users_email_verified_key')
      .on(table.email)
      .where(sql`${table.emailVerifiedAt} is not null`),
  ],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

/**
 * Одноразовые ссылки: подтверждение адреса и сброс пароля.
 *
 * В базе только sha256 — как ключ ничьей заявки в order-server. Утёкший дамп не даёт
 * войти чужим аккаунтом: по хешу ссылку не собрать.
 */
export const TOKEN_TYPES = ['verify', 'reset'] as const;
export const tokenType = pgEnum('token_type', TOKEN_TYPES);
export type TokenType = (typeof TOKEN_TYPES)[number];

export const userTokens = pgTable(
  'user_tokens',
  {
    id: integer('id').primaryKey().generatedByDefaultAsIdentity(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: tokenType('type').notNull(),
    /** sha256 от значения из ссылки, hex — 64 символа. */
    tokenHash: varchar('token_hash', { length: 64 }).notNull().unique(),
    /**
     * Адрес, ради которого ссылку выпускали. Сверяется при подтверждении: если человек
     * успел сменить почту, старое письмо не должно подтверждать новый адрес.
     */
    email: varchar('email', { length: 320 }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    /** Проставляется при использовании: ссылка срабатывает один раз. */
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('user_tokens_user_id_idx').on(table.userId)],
);

export type UserToken = typeof userTokens.$inferSelect;
export type NewUserToken = typeof userTokens.$inferInsert;

/**
 * Обратная связь из приложения: что сломалось и что улучшить.
 *
 * Лежит в базе пользователей, а не отдельно, ради настоящего FK на автора: между базами
 * ссылок нет, и в чужой базе `user_id` был бы значением без всякой проверки. Писать может
 * только вошедший — гостю интерфейс показывает почту, а не форму.
 */
export const FEEDBACK_TOPICS = ['bug', 'idea'] as const;
export const feedbackTopic = pgEnum('feedback_topic', FEEDBACK_TOPICS);
export type FeedbackTopic = (typeof FEEDBACK_TOPICS)[number];

export const feedback = pgTable(
  'feedback',
  {
    id: integer('id').primaryKey().generatedByDefaultAsIdentity(),
    // cascade, как у user_tokens: обращения удалённого пользователя не должны висеть
    // с ссылкой в никуда. Ручки удаления пользователя сейчас нет — это про будущее.
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    topic: feedbackTopic('topic').notNull(),
    message: text('message').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  // Админка показывает новые сверху — индекс по времени, а не по автору.
  (table) => [index('feedback_created_at_idx').on(table.createdAt)],
);

export type Feedback = typeof feedback.$inferSelect;
export type NewFeedback = typeof feedback.$inferInsert;

/** Подписка одного браузера. Endpoint — секретная capability-ссылка push-сервиса. */
export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    id: integer('id').primaryKey().generatedByDefaultAsIdentity(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    endpoint: text('endpoint').notNull().unique(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    locale: varchar('locale', { length: 2 }).notNull().default('ru'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [index('push_subscriptions_user_id_idx').on(table.userId)],
);

export type PushSubscription = typeof pushSubscriptions.$inferSelect;
export type NewPushSubscription = typeof pushSubscriptions.$inferInsert;

export const notifications = pgTable(
  'notifications',
  {
    id: integer('id').primaryKey().generatedByDefaultAsIdentity(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 200 }).notNull(),
    message: text('message').notNull(),
    url: varchar('url', { length: 500 }).notNull(),
    // Действие из уведомления (например, решение по заявке на вступление): тип и id сущности.
    // Оба null — информационное уведомление без кнопок выбора.
    actionType: varchar('action_type', { length: 64 }),
    actionId: integer('action_id'),
    // Мягкое удаление: в историю (GET /notifications) попадают только строки с deletedAt IS NULL.
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('notifications_user_created_idx').on(table.userId, table.createdAt)],
);

export type Notification = typeof notifications.$inferSelect;
export type NewNotification = typeof notifications.$inferInsert;
