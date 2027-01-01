/** Роли участника компании — зеркало company-server/src/db/schema.ts (COMPANY_ROLES). */
export type CompanyRole = "own" | "manage" | "review" | "store";

/** Компания глазами спрашивающего: roles — его роли в ней. */
export type Company = {
  id: number;
  name: string;
  roles: CompanyRole[];
  createdAt: string;
  updatedAt: string;
};

/** Участник компании: имени здесь нет — оно у user-server (UserModel.names). */
export type CompanyMember = {
  userId: number;
  roles: CompanyRole[];
  createdAt: string;
};

export type CompanyJoinRequestStatus =
  "pending" | "approved" | "rejected" | "cancelled";

/** Заявка на вступление: членство появляется только после approve принимающим. */
export type CompanyJoinRequest = {
  id: number;
  companyId: number;
  userId: number;
  /** null — заявка отправлена всем принимающим компании. */
  approverId: number | null;
  status: CompanyJoinRequestStatus;
  decidedBy: number | null;
  decidedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CompanyJoinRequestView = CompanyJoinRequest & {
  companyName: string;
};

export type CompanyJoinApprovers = {
  userIds: number[];
  /** true — явный список не задан, принимают текущие владельцы. */
  isDefault: boolean;
};

export type CompanyPage = {
  items: Company[];
  total: number;
  page: number;
  limit: number;
  pages: number;
};
