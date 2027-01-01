import BaseModel from "./BaseModel";
import type {
  Company,
  CompanyJoinApprovers,
  CompanyJoinRequest,
  CompanyJoinRequestView,
  CompanyMember,
  CompanyPage,
} from "@/types/dto";

/** Больше, чем компаний у одного человека, быть не должно; страниц в настройках нет. */
const COMPANIES_LIMIT = 200;
const AVAILABLE_COMPANIES_LIMIT = 50;

export default class CompanyModel extends BaseModel {
  static apiVersion = "/company/api/v1";

  /** Компании, где пользователь участник. undefined — не достучались (get глотает ошибку). */
  static async listMine(): Promise<Company[] | undefined> {
    const page = await this.get<CompanyPage>(
      `/companies?limit=${COMPANIES_LIMIT}`,
    );
    return page?.items;
  }

  /** Компании, к которым пользователь ещё не присоединился. Поиск — по подстроке названия. */
  static async searchAvailable(name: string): Promise<Company[] | undefined> {
    const params = new URLSearchParams({
      limit: String(AVAILABLE_COMPANIES_LIMIT),
    });
    if (name) params.set("q", name);
    const page = await this.get<CompanyPage>(`/companies/available?${params}`);
    return page?.items;
  }

  /** Участники компании (видит любой участник). undefined — не достучались. */
  static members(id: number) {
    return this.get<CompanyMember[]>(`/companies/${id}/members`);
  }

  /** Создатель сразу владелец (own) — это делает сервис. */
  static create(name: string) {
    return this.post<Company>({ params: "/companies", body: { name } });
  }

  /**
   * Подать заявку на вступление (не мгновенное вступление). approverId — выбранный
   * принимающий; без него уведомляются все принимающие компании.
   */
  static join(id: number, approverId?: number) {
    return this.post<CompanyJoinRequest>({
      params: `/companies/${id}/join`,
      body: approverId ? { approverId } : {},
    });
  }

  static joinApprovers(id: number) {
    return this.get<CompanyJoinApprovers>(`/companies/${id}/join-approvers`);
  }

  /** userIds: [] сбрасывает список на умолчание (владельцы компании). */
  static setJoinApprovers(id: number, userIds: number[]) {
    return this.put<CompanyJoinApprovers>({
      params: `/companies/${id}/join-approvers`,
      body: { userIds },
    });
  }

  static incomingJoinRequests() {
    return this.get<CompanyJoinRequestView[]>("/join-requests/incoming");
  }

  static myJoinRequests() {
    return this.get<CompanyJoinRequestView[]>("/join-requests/mine");
  }

  static approveJoinRequest(requestId: number) {
    return this.post<CompanyJoinRequest>({
      params: `/join-requests/${requestId}/approve`,
      body: {},
    });
  }

  static rejectJoinRequest(requestId: number) {
    return this.post<CompanyJoinRequest>({
      params: `/join-requests/${requestId}/reject`,
      body: {},
    });
  }

  static cancelJoinRequest(requestId: number) {
    return this.delete<void>({ params: `/join-requests/${requestId}` });
  }
}
