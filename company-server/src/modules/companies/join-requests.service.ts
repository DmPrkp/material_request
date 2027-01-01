import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, inArray, isNotNull, isNull, notInArray, or, sql } from 'drizzle-orm';

import type { AuthUser } from '~/auth/auth-user';
import { DB, type Database } from '~/db/db.module';
import {
  type CompanyJoinRequest,
  companyJoinApprovers,
  companyJoinRequests,
  companyMembers,
  companies,
} from '~/db/schema';
import type { JoinApproversDto, JoinCompanyDto } from './companies.dto';
import { NotificationClient } from './notification.client';
import { type Actor, canDecideJoinRequest, canManageJoinApprovers } from './roles';
import { UserServerClient } from './user-server.client';

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];
type DbOrTx = Database | Tx;
type Locale = 'ru' | 'en';

export type JoinApproversView = { userIds: number[]; isDefault: boolean };
export type JoinRequestView = CompanyJoinRequest & { companyName: string };

const NOTICE_LIMIT = 50;

export function localeFromHeader(header: string | undefined): Locale {
  return header?.trim().toLowerCase().startsWith('en') ? 'en' : 'ru';
}

@Injectable()
export class JoinRequestsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly userServer: UserServerClient,
    private readonly notifications: NotificationClient,
  ) {}

  /** Список принимающих виден любому вошедшему: заявителю нужно выбрать человека до вступления. */
  async approvers(companyId: number): Promise<JoinApproversView> {
    await this.companyOr404(this.db, companyId);
    const sets = await this.approverSets(this.db, [companyId]);
    return sets.get(companyId) ?? { userIds: [], isDefault: true };
  }

  /** Настройка списка принимающих владельцем. Пустой userIds — вернуться к умолчанию (владельцам). */
  async setApprovers(companyId: number, dto: JoinApproversDto, user: AuthUser): Promise<JoinApproversView> {
    return this.db.transaction(async (tx) => {
      const { company, actor } = await this.actorFor(tx, companyId, user, true);
      if (!company) throw notFound(companyId);
      if (!canManageJoinApprovers(actor)) {
        throw new ForbiddenException('Настраивать принимающих заявки может владелец компании');
      }

      if (dto.userIds.length) {
        const rows = await tx
          .select({ userId: companyMembers.userId })
          .from(companyMembers)
          .where(and(eq(companyMembers.companyId, companyId), inArray(companyMembers.userId, dto.userIds)));
        if (rows.length !== dto.userIds.length) {
          throw new BadRequestException('Принимающие заявки должны быть участниками компании');
        }
      }

      await tx.delete(companyJoinApprovers).where(eq(companyJoinApprovers.companyId, companyId));
      if (dto.userIds.length) {
        await tx.insert(companyJoinApprovers).values(dto.userIds.map((userId) => ({ companyId, userId })));
      }

      const sets = await this.approverSets(tx, [companyId]);
      const effective = sets.get(companyId)?.userIds ?? [];

      // Убранных из списка адресатов снимаем с незакрытых заявок: их увидят все текущие принимающие.
      await tx
        .update(companyJoinRequests)
        .set({
          approverId: null,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(companyJoinRequests.companyId, companyId),
            eq(companyJoinRequests.status, 'pending'),
            isNotNull(companyJoinRequests.approverId),
            effective.length ? notInArray(companyJoinRequests.approverId, effective) : undefined,
          ),
        );

      return sets.get(companyId) ?? { userIds: [], isDefault: true };
    });
  }

  /**
   * Подача заявки вместо мгновенного вступления: членство появится только при approve.
   * Уведомление шлём после коммита транзакции, чтобы push не держал строку компании под замком.
   */
  async requestJoin(
    companyId: number,
    dto: JoinCompanyDto,
    user: AuthUser,
    locale: Locale,
  ): Promise<CompanyJoinRequest> {
    const { request, companyName, recipients } = await this.db.transaction(async (tx) => {
      const [company] = await tx
        .select()
        .from(companies)
        .where(eq(companies.id, companyId))
        .limit(1)
        .for('update');
      if (!company) throw notFound(companyId);

      const [member] = await tx
        .select({ userId: companyMembers.userId })
        .from(companyMembers)
        .where(and(eq(companyMembers.companyId, companyId), eq(companyMembers.userId, user.id)))
        .limit(1);
      if (member) throw new ConflictException('Вы уже участник этой компании');

      const [existing] = await tx
        .select({ id: companyJoinRequests.id })
        .from(companyJoinRequests)
        .where(
          and(
            eq(companyJoinRequests.companyId, companyId),
            eq(companyJoinRequests.userId, user.id),
            eq(companyJoinRequests.status, 'pending'),
          ),
        )
        .limit(1);
      if (existing) throw new ConflictException('Заявка на вступление в эту компанию уже отправлена');

      const sets = await this.approverSets(tx, [companyId]);
      const effective = sets.get(companyId)?.userIds ?? [];
      if (!effective.length) throw new ConflictException('В компании нет владельца, принимающего заявки');

      if (dto.approverId !== undefined && !effective.includes(dto.approverId)) {
        throw new BadRequestException('Этот пользователь не принимает заявки в данной компании');
      }

      const [created] = await tx
        .insert(companyJoinRequests)
        .values({
          companyId,
          userId: user.id,
          approverId: dto.approverId ?? null,
        })
        .returning();

      return {
        request: created,
        companyName: company.name,
        recipients: created.approverId === null ? effective : [created.approverId],
      };
    });

    const applicant = (await this.userServer.namesOf([user.id])).find((u) => u.id === user.id);
    const label = applicant
      ? [applicant.firstName, applicant.lastName].filter(Boolean).join(' ')
      : locale === 'en'
        ? `user #${user.id}`
        : `пользователь #${user.id}`;

    await this.notifications.notify(recipients, {
      title: locale === 'en' ? 'Join request' : 'Заявка на вступление',
      message:
        locale === 'en'
          ? `${label} wants to join the company “${companyName}”.`
          : `${label} хочет добавиться в компанию «${companyName}».`,
      url: `/${locale}/companies`,
      // По этим полям клиент покажет выбор «Принять»/«Отклонить» прямо в карточке уведомления.
      actionType: 'company_join_request',
      actionId: request.id,
      dedupeKey: `company-join-request:${request.id}:requested`,
    });

    return request;
  }

  /** Незакрытые заявки, которые спрашивающий вправе решать. */
  async incoming(user: AuthUser): Promise<JoinRequestView[]> {
    const membership =
      user.role === 'ADMIN'
        ? []
        : await this.db
            .select({ companyId: companyMembers.companyId })
            .from(companyMembers)
            .where(eq(companyMembers.userId, user.id));
    const companyIds = user.role === 'ADMIN' ? null : membership.map((m) => m.companyId);
    if (companyIds !== null && !companyIds.length) return [];

    const rows = await this.db
      .select({ request: companyJoinRequests, companyName: companies.name })
      .from(companyJoinRequests)
      .innerJoin(companies, eq(companies.id, companyJoinRequests.companyId))
      .where(
        and(
          eq(companyJoinRequests.status, 'pending'),
          companyIds ? inArray(companyJoinRequests.companyId, companyIds) : undefined,
          user.role === 'ADMIN'
            ? undefined
            : or(isNull(companyJoinRequests.approverId), eq(companyJoinRequests.approverId, user.id)),
        ),
      )
      .orderBy(desc(companyJoinRequests.createdAt), desc(companyJoinRequests.id))
      .limit(NOTICE_LIMIT);

    if (!rows.length) return [];
    const sets = await this.approverSets(this.db, [...new Set(rows.map((r) => r.request.companyId))]);
    return rows
      .filter(({ request }) => {
        const actor: Actor = {
          user,
          roles: [],
        };
        const effective = sets.get(request.companyId)?.userIds ?? [];
        return canDecideJoinRequest(actor, effective, request.approverId);
      })
      .map(({ request, companyName }) => ({ ...request, companyName }));
  }

  /** Мои поданные заявки (любые статусы) с названиями компаний. */
  async mine(user: AuthUser): Promise<JoinRequestView[]> {
    const rows = await this.db
      .select({ request: companyJoinRequests, companyName: companies.name })
      .from(companyJoinRequests)
      .innerJoin(companies, eq(companies.id, companyJoinRequests.companyId))
      .where(eq(companyJoinRequests.userId, user.id))
      .orderBy(desc(companyJoinRequests.createdAt), desc(companyJoinRequests.id))
      .limit(NOTICE_LIMIT);
    return rows.map(({ request, companyName }) => ({ ...request, companyName }));
  }

  async approve(requestId: number, user: AuthUser, locale: Locale): Promise<CompanyJoinRequest> {
    return this.decide(requestId, 'approved', user, locale);
  }

  async reject(requestId: number, user: AuthUser, locale: Locale): Promise<CompanyJoinRequest> {
    return this.decide(requestId, 'rejected', user, locale);
  }

  async cancel(requestId: number, user: AuthUser): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [request] = await tx
        .select()
        .from(companyJoinRequests)
        .where(eq(companyJoinRequests.id, requestId))
        .limit(1)
        .for('update');
      if (!request || request.userId !== user.id) throw notFound(requestId);
      if (request.status !== 'pending') throw new ConflictException('Заявка уже закрыта');

      await tx
        .update(companyJoinRequests)
        .set({ status: 'cancelled', updatedAt: new Date() })
        .where(eq(companyJoinRequests.id, requestId));
    });
  }

  private async decide(
    requestId: number,
    status: 'approved' | 'rejected',
    user: AuthUser,
    locale: Locale,
  ): Promise<CompanyJoinRequest> {
    const { updated, companyName } = await this.db.transaction(async (tx) => {
      const [request] = await tx
        .select()
        .from(companyJoinRequests)
        .where(eq(companyJoinRequests.id, requestId))
        .limit(1)
        .for('update');
      if (!request) throw notFound(requestId);
      if (request.status !== 'pending') throw new ConflictException('Заявка уже обработана');

      const { company, actor } = await this.actorFor(tx, request.companyId, user, false);
      if (!company) throw notFound(request.companyId);

      const sets = await this.approverSets(tx, [request.companyId]);
      const effective = sets.get(request.companyId)?.userIds ?? [];
      if (!canDecideJoinRequest(actor, effective, request.approverId)) {
        throw new ForbiddenException('Вы не можете решать эту заявку');
      }

      if (status === 'approved') {
        await tx
          .insert(companyMembers)
          .values({ companyId: request.companyId, userId: request.userId, roles: ['review'] })
          .onConflictDoNothing();
      }

      const now = new Date();
      const [saved] = await tx
        .update(companyJoinRequests)
        .set({ status, decidedBy: user.id, decidedAt: now, updatedAt: now })
        .where(eq(companyJoinRequests.id, requestId))
        .returning();

      return { updated: saved, companyName: company.name };
    });

    await this.notifications.notify([updated.userId], {
      title:
        locale === 'en'
          ? status === 'approved'
            ? 'Join request approved'
            : 'Join request rejected'
          : status === 'approved'
            ? 'Заявка принята'
            : 'Заявка отклонена',
      message:
        locale === 'en'
          ? `Your request to join “${companyName}” was ${status === 'approved' ? 'approved' : 'rejected'}.`
          : `Ваша заявка на вступление в компанию «${companyName}» ${
              status === 'approved' ? 'принята' : 'отклонена'
            }.`,
      url: `/${locale}/companies`,
      dedupeKey: `company-join-request:${updated.id}:decided:${status}`,
    });

    return updated;
  }

  /** Эффективные принимающие сразу для нескольких компаний: свой список или владельцы по умолчанию. */
  private async approverSets(
    db: DbOrTx,
    companyIds: readonly number[],
  ): Promise<Map<number, JoinApproversView>> {
    const ids = [...new Set(companyIds)];
    const result = new Map<number, JoinApproversView>();
    if (!ids.length) return result;

    const [customRows, ownerRows] = await Promise.all([
      db
        .select({ companyId: companyJoinApprovers.companyId, userId: companyJoinApprovers.userId })
        .from(companyJoinApprovers)
        .where(inArray(companyJoinApprovers.companyId, ids)),
      db
        .select({ companyId: companyMembers.companyId, userId: companyMembers.userId })
        .from(companyMembers)
        .where(
          and(
            inArray(companyMembers.companyId, ids),
            sql`${companyMembers.roles} @> ARRAY['own']::company_role[]`,
          ),
        ),
    ]);

    for (const companyId of ids) {
      const custom = customRows
        .filter((r) => r.companyId === companyId)
        .map((r) => r.userId)
        .sort((a, b) => a - b);
      const owners = ownerRows
        .filter((r) => r.companyId === companyId)
        .map((r) => r.userId)
        .sort((a, b) => a - b);
      result.set(
        companyId,
        custom.length ? { userIds: custom, isDefault: false } : { userIds: owners, isDefault: true },
      );
    }
    return result;
  }

  private async companyOr404(db: DbOrTx, companyId: number): Promise<void> {
    const [company] = await db
      .select({ id: companies.id })
      .from(companies)
      .where(eq(companies.id, companyId))
      .limit(1);
    if (!company) throw notFound(companyId);
  }

  private async actorFor(
    tx: Tx,
    companyId: number,
    user: AuthUser,
    lock: boolean,
  ): Promise<{ company: { id: number; name: string } | undefined; actor: Actor }> {
    const query = tx.select().from(companies).where(eq(companies.id, companyId)).limit(1);
    const [company] = lock ? await query.for('update') : await query;
    if (!company) return { company: undefined, actor: { user, roles: [] } };

    const [row] = await tx
      .select({ roles: companyMembers.roles })
      .from(companyMembers)
      .where(and(eq(companyMembers.companyId, companyId), eq(companyMembers.userId, user.id)))
      .limit(1);
    return { company, actor: { user, roles: row?.roles ?? [] } };
  }
}

function notFound(id: number): NotFoundException {
  return new NotFoundException(`Запись ${id} не найдена`);
}
