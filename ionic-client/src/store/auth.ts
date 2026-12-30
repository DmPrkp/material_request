import { defineStore } from "pinia";
import AuthModel from "@/models/AuthModel";
import UserModel from "@/models/UserModel";
import BaseModel from "@/models/BaseModel";
import { unsubscribePushLocally } from "@/plugins/pushNotifications";
import type { AuthResponse, RegisterPayload, UserProfile } from "@/types/dto";
import {
  isTokenExpired,
  refreshDueAt,
  shouldRefresh,
  tokenExpiresAt,
} from "./authToken";

const TOKEN_STORAGE_KEY = "mr-auth-token";

const normalizeScheme = (value?: string) => {
  if (!value) {
    return "Bearer";
  }

  const trimmed = value.trim();
  if (
    ["none", "off", "false", "disabled", "no"].includes(trimmed.toLowerCase())
  ) {
    return "";
  }

  return trimmed;
};

const AUTH_HEADER_SCHEME = normalizeScheme(
  import.meta.env.VITE_USER_API_AUTH_SCHEME,
);

const TOKEN_KEYS = [
  "accessToken",
  "access_token",
  "token",
  "jwt",
  "id_token",
  "sessionToken",
  "session_token",
  "bearer",
];

const USER_IDENTIFIER_KEYS = ["id", "userId", "user_id", "uuid", "uid"];
const USER_EMAIL_KEYS = ["email", "mail"];
const USER_USERNAME_KEYS = ["username", "login", "name"];
const USER_CREATED_KEYS = ["createdAt", "created_at", "created_on", "created"];
const USER_UPDATED_KEYS = ["updatedAt", "updated_at", "updated_on", "updated"];

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  return typeof value === "object" && value !== null && !Array.isArray(value);
};

const findStringByKeys = (
  source: unknown,
  keys: string[],
): string | undefined => {
  if (Array.isArray(source)) {
    for (const item of source) {
      const value = findStringByKeys(item, keys);
      if (value) {
        return value;
      }
    }
    return undefined;
  }

  if (!isPlainObject(source)) {
    return undefined;
  }

  for (const key of keys) {
    const candidate = source[key];
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim();
    }
  }

  for (const value of Object.values(source)) {
    const nested = findStringByKeys(value, keys);
    if (nested) {
      return nested;
    }
  }

  return undefined;
};

const normalizeDate = (value: unknown): string | undefined => {
  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return date.toISOString();
    }
  }

  if (typeof value === "string" && value.trim()) {
    return value.trim();
  }

  return undefined;
};

const findUserCandidate = (
  source: unknown,
  visited = new WeakSet<object>(),
): Record<string, unknown> | undefined => {
  if (Array.isArray(source)) {
    for (const item of source) {
      const candidate = findUserCandidate(item, visited);
      if (candidate) {
        return candidate;
      }
    }
    return undefined;
  }

  if (!isPlainObject(source)) {
    return undefined;
  }

  if (visited.has(source)) {
    return undefined;
  }

  visited.add(source);

  const hasIdentifier = USER_IDENTIFIER_KEYS.some((key) => key in source);
  const hasContact =
    USER_EMAIL_KEYS.some((key) => key in source) ||
    USER_USERNAME_KEYS.some((key) => key in source);

  if (hasIdentifier || hasContact) {
    return source;
  }

  for (const value of Object.values(source)) {
    const nested = findUserCandidate(value, visited);
    if (nested) {
      return nested;
    }
  }

  return undefined;
};

const normalizeUserProfile = (payload: unknown): UserProfile | null => {
  if (!payload) {
    return null;
  }

  const candidate = findUserCandidate(payload);
  if (!candidate) {
    return null;
  }

  const identifier =
    candidate.id ??
    candidate.userId ??
    candidate.user_id ??
    candidate.uuid ??
    candidate.uid;

  if (typeof identifier !== "string" && typeof identifier !== "number") {
    return null;
  }

  const email = findStringByKeys(candidate, USER_EMAIL_KEYS);
  const username = findStringByKeys(candidate, USER_USERNAME_KEYS);
  const createdAt = normalizeDate(
    USER_CREATED_KEYS.map((key) => candidate[key]).find(
      (value) => value !== undefined,
    ),
  );
  const updatedAt = normalizeDate(
    USER_UPDATED_KEYS.map((key) => candidate[key]).find(
      (value) => value !== undefined,
    ),
  );

  const optionalString = (value: unknown) =>
    typeof value === "string" && value.trim() ? value.trim() : undefined;

  // Отдельно от email: адрес может быть, а подтверждения не быть — по неподтверждённому
  // восстановление пароля не работает, и настройки должны это показать.
  const emailVerifiedAt =
    normalizeDate(candidate.emailVerifiedAt ?? candidate.email_verified_at) ??
    null;

  return {
    id: identifier,
    email,
    emailVerifiedAt,
    username,
    firstName: optionalString(candidate.firstName),
    lastName: optionalString(candidate.lastName),
    role: optionalString(candidate.role),
    createdAt,
    updatedAt,
  };
};

const extractToken = (payload: unknown): string | undefined => {
  if (!payload) {
    return undefined;
  }

  return findStringByKeys(payload, TOKEN_KEYS);
};

/** Таймер выхода в момент, когда токен протухнет: кнопки записи пропадают вовремя. */
let expiryTimer: ReturnType<typeof setTimeout> | undefined;
/** setTimeout не держит задержки длиннее ~24.8 суток — дальше перезапустится при входе. */
const MAX_TIMER_DELAY = 2 ** 31 - 1;
/** Таймер суточного продления токена (см. authToken.ts). */
let refreshTimer: ReturnType<typeof setTimeout> | undefined;
/** Продление в полёте: таймер, возврат на вкладку и старт не должны слать три запроса. */
let refreshing: Promise<void> | undefined;
/** Продление не удалось без 401 (нет сети) — пробуем снова через столько. */
const REFRESH_RETRY_DELAY = 15 * 60 * 1000;

class MissingTokenError extends Error {
  constructor() {
    super("Пустой ответ от сервера");
    this.name = "MissingTokenError";
  }
}

interface AuthState {
  token: string | null;
  user: UserProfile | null;
  status: "idle" | "loading" | "error";
  error: string | null;
}

export const useAuthStore = defineStore("auth", {
  state: (): AuthState => ({
    token: null,
    user: null,
    status: "idle",
    error: null,
  }),
  getters: {
    isAuthenticated: (state) => Boolean(state.token),
  },
  actions: {
    setToken(token: string | null) {
      // Протухший не храним: иначе интерфейс считает человека вошедшим,
      // а словарь на каждое сохранение отвечает 401.
      const valid = token && !isTokenExpired(token) ? token : null;

      this.token = valid;
      if (valid) {
        localStorage.setItem(TOKEN_STORAGE_KEY, valid);
      } else {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
      }
      BaseModel.setAuthToken(valid ?? undefined, AUTH_HEADER_SCHEME);

      clearTimeout(expiryTimer);
      const expiresAt = valid ? tokenExpiresAt(valid) : undefined;
      if (expiresAt !== undefined) {
        const delay = Math.min(expiresAt - Date.now(), MAX_TIMER_DELAY);
        expiryTimer = setTimeout(() => this.logout(), delay);
      }

      // Срок продления уже прошёл (вернулись через два дня) — задержка 0, продлим сразу.
      clearTimeout(refreshTimer);
      const refreshAt = valid ? refreshDueAt(valid) : undefined;
      if (refreshAt !== undefined) {
        const delay = Math.min(
          Math.max(refreshAt - Date.now(), 0),
          MAX_TIMER_DELAY,
        );
        refreshTimer = setTimeout(() => void this.refreshToken(), delay);
      }
    },
    /** Меняет токен на свежий, если пора; параллельные вызовы ждут один запрос. */
    async refreshToken() {
      const token = this.token;
      if (!token || !shouldRefresh(token)) return;

      if (!refreshing) {
        refreshing = (async () => {
          try {
            const response = await AuthModel.refresh();
            // Пока ждали ответа, человек вышел или вошёл заново — чужой ответ не применяем.
            if (this.token === token) this.applyAuthResponse(response);
          } catch (error) {
            // 401 уже вывел из аккаунта BaseModel.onUnauthorized; прочее (нет сети) — повторим.
            if (this.token === token) {
              clearTimeout(refreshTimer);
              refreshTimer = setTimeout(
                () => void this.refreshToken(),
                REFRESH_RETRY_DELAY,
              );
            }
            console.error("Не удалось продлить вход", error);
          } finally {
            refreshing = undefined;
          }
        })();
      }
      return refreshing;
    },
    setUser(user: UserProfile | null) {
      this.user = user;
    },
    clearError() {
      this.error = null;
    },
    async login(login: string, password: string) {
      this.status = "loading";
      this.clearError();
      try {
        const response = await AuthModel.login(login, password);
        this.applyAuthResponse(response);
        await this.fetchProfile();
      } catch (error) {
        this.status = "error";
        this.error =
          error instanceof Error
            ? error.message
            : "Не удалось войти. Попробуйте снова.";
        throw error;
      } finally {
        if (this.status !== "error") {
          this.status = "idle";
        }
      }
    },
    async loginYandex(code: string, state: string) {
      this.status = "loading";
      this.clearError();
      try {
        const response = await AuthModel.loginYandex(code, state);
        this.applyAuthResponse(response);
        await this.fetchProfile();
      } catch (error) {
        this.status = "error";
        this.error =
          error instanceof Error
            ? error.message
            : "Не удалось войти через Яндекс. Попробуйте снова.";
        throw error;
      } finally {
        if (this.status !== "error") {
          this.status = "idle";
        }
      }
    },
    async register(payload: RegisterPayload) {
      this.status = "loading";
      this.clearError();
      try {
        const response = await AuthModel.register(payload);
        try {
          this.applyAuthResponse(response);
        } catch (error) {
          if (error instanceof MissingTokenError) {
            const loginResponse = await AuthModel.login(
              payload.login,
              payload.password,
            );
            this.applyAuthResponse(loginResponse);
          } else {
            throw error;
          }
        }
        await this.fetchProfile();
      } catch (error) {
        this.status = "error";
        this.error =
          error instanceof Error
            ? error.message
            : "Не удалось зарегистрироваться. Попробуйте снова.";
        throw error;
      } finally {
        if (this.status !== "error") {
          this.status = "idle";
        }
      }
    },
    async fetchProfile() {
      if (!this.token) return;
      try {
        const profile = await AuthModel.profile();
        const normalizedProfile = normalizeUserProfile(profile);
        if (normalizedProfile) {
          this.setUser(normalizedProfile);
        }
        return normalizedProfile ?? null;
      } catch (error) {
        console.error("Не удалось получить профиль пользователя", error);
        return null;
      }
    },
    /**
     * Смена своей почты. Новый адрес всегда приезжает неподтверждённым, сервер сам шлёт
     * письмо — поэтому профиль перечитываем, чтобы интерфейс сразу показал «не подтверждён».
     */
    async updateEmail(email: string | null, locale: string) {
      this.clearError();
      const profile = await UserModel.updateMe({ email, locale });
      const normalized = normalizeUserProfile(profile);
      if (normalized) this.setUser(normalized);
      return normalized;
    },
    /** Переслать письмо с подтверждением на адрес из профиля. */
    requestEmailVerification(locale: string) {
      return AuthModel.requestEmailVerification(locale);
    },
    initialize() {
      // Сервер отверг токен (протух раньше exp или подписан старым секретом) — выходим.
      BaseModel.onUnauthorized = () => {
        if (this.token) this.logout();
      };

      // Таймеры спят вместе с ноутбуком и в фоновой вкладке: вернулись — проверяем, не пора ли.
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") void this.refreshToken();
      });

      const storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
      if (storedToken) {
        this.setToken(storedToken);
      }
    },
    logout() {
      void unsubscribePushLocally().catch((error) => {
        console.error("Не удалось отключить push-подписку", error);
      });
      this.setToken(null);
      this.setUser(null);
      this.status = "idle";
      this.error = null;
    },
    applyAuthResponse(response: AuthResponse) {
      const token = extractToken(response);
      if (!token) {
        throw new MissingTokenError();
      }

      this.setToken(token);

      const userSources = [
        response.user,
        response.profile,
        isPlainObject(response.data) ? response.data : undefined,
        response,
      ];

      for (const source of userSources) {
        const normalized = normalizeUserProfile(source);
        if (normalized) {
          this.setUser(normalized);
          break;
        }
      }
    },
  },
});
