import BaseModel from "./BaseModel";
import type { Company, CompanyMember, CompanyPage } from "@/types/dto";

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

  /** При самостоятельном присоединении сервис выдаёт базовую роль review. */
  static join(id: number) {
    return this.post<Company>({ params: `/companies/${id}/join` });
  }
}
