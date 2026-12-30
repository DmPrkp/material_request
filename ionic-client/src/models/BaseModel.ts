/**
 * Ответ не 2xx. message по-прежнему statusText — старые вызовы его и показывают, —
 * а status нужен тем, кто различает «войдите заново» (401) и «уже есть» (409):
 * по HTTP/2 statusText вообще пустой.
 */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    statusText: string,
  ) {
    super(statusText);
    this.name = "HttpError";
  }
}

export default class BaseModel {
  static baseURL: string;

  static apiVersion = "/";

  static baseOpts: RequestInit = {
    headers: {
      "Content-Type": "application/json",
    },
  };

  /**
   * Сервер не принял наш токен: протух или подписан другим секретом. Ставит стор
   * авторизации — он выходит из аккаунта, и интерфейс перестаёт показывать кнопки
   * записи, на которые сервер всё равно ответит 401.
   */
  static onUnauthorized?: () => void;

  /** Только если токен вообще отправляли: 401 на вход с неверным паролем — не про это. */
  private static notifyUnauthorized(status: number) {
    const headers = this.baseOpts.headers as Record<string, string> | undefined;
    if (status === 401 && headers?.["Authorization"]) {
      BaseModel.onUnauthorized?.();
    }
  }

  static setAuthToken(token?: string, scheme = "Bearer") {
    const headers = (this.baseOpts.headers || {}) as Record<string, string>;

    if (token) {
      const trimmedScheme = scheme?.trim();
      headers["Authorization"] = trimmedScheme
        ? `${trimmedScheme} ${token}`.trim()
        : token;
    } else {
      delete headers["Authorization"];
    }

    this.baseOpts.headers = headers;
  }

  /**
   * Язык ответов: словарь отдаёт одно name/description на этом языке (или русское,
   * если перевода нет). Ставит setI18nLocale — единая точка смены языка.
   */
  static setLocale(locale: string) {
    const headers = (this.baseOpts.headers || {}) as Record<string, string>;
    headers["Accept-Language"] = locale;
    this.baseOpts.headers = headers;
  }

  /**
   * Протокол берём у страницы, а не из VITE_PROTOCOL: `.env` клиента лежит в
   * .gitignore, а на прод уезжает `git archive HEAD` — переменной там нет, и в
   * сборку подставлялась строка «undefined». Наружу это вылезало как
   * `undefined://zayavka.app/user/api/v1/auth/login` и падало на fetch.
   * Прописать `http` в коммит тоже нельзя: прод на https, и запрос зарубила бы
   * блокировка смешанного содержимого. Клиент и API всё равно за одним nginx.
   */
  static setBaseUrl(url?: string | undefined) {
    const port = import.meta.env.VITE_PORT
      ? `:${import.meta.env.VITE_PORT}`
      : "";
    this.baseURL = url || `${location.protocol}//${location.hostname}${port}`;
  }

  private static buildUrl(params: string, queries: string[] = []) {
    const isAbsolute = /^https?:\/\//i.test(params);
    const hasQuery = params.includes("?");
    const querySuffix = queries.length
      ? `${hasQuery ? "&" : "?"}${queries.join("&")}`
      : "";

    if (isAbsolute) {
      return `${params}${querySuffix}`;
    }

    const base = `${this.baseURL}${this.apiVersion}${params}`;
    if (!queries.length) {
      return base;
    }

    return `${base}${hasQuery ? "&" : "?"}${queries.join("&")}`;
  }

  static async get<R>(params: string): Promise<R | undefined> {
    try {
      const url = this.buildUrl(params);
      // Заголовки нужны и GET-у: без Authorization закрытые эндпоинты (профиль) отвечали 401.
      const response = await fetch(url, { headers: this.baseOpts.headers });
      if (!response.ok) {
        this.notifyUnauthorized(response.status);
        throw new Error(response.statusText);
      }
      return await response.json();
    } catch (error) {
      console.error(error);
    }
  }

  static async post<R>({
    params,
    queries = [],
    body,
    opts,
  }: {
    params: string;
    body?: Record<string, unknown>;
    queries?: string[];
    opts?: RequestInit;
  }): Promise<R> {
    const query = this.buildUrl(params, queries);

    const options = Object.assign(
      {
        method: "POST",
        body: body ? JSON.stringify(body) : undefined,
      },
      this.baseOpts,
      opts,
    );

    const response = await fetch(query, options);

    if (!response.ok) {
      this.notifyUnauthorized(response.status);
      throw new HttpError(response.status, response.statusText);
    }

    // 204 — тела нет, и response.json() на нём падает (групповое удаление на складе).
    if (response.status === 204) return undefined as R;
    return response.json();
  }

  static async patch<R>({
    params,
    body,
    opts,
  }: {
    params: string;
    body?: Record<string, unknown>;
    opts?: RequestInit;
  }): Promise<R> {
    const options = Object.assign(
      {
        method: "PATCH",
        body: body ? JSON.stringify(body) : undefined,
      },
      this.baseOpts,
      opts,
    );

    const response = await fetch(this.buildUrl(params), options);

    if (!response.ok) {
      this.notifyUnauthorized(response.status);
      throw new HttpError(response.status, response.statusText);
    }

    return response.json();
  }

  static async put<R>({
    params,
    queries = [],
    body,
    opts,
  }: {
    params: string;
    body?: Record<string, unknown>;
    queries?: string[];
    opts?: RequestInit;
  }): Promise<R> {
    const query = this.buildUrl(params, queries);

    const options = Object.assign(
      {
        method: "PUT",
        body: body ? JSON.stringify(body) : undefined,
      },
      this.baseOpts,
      opts,
    );

    const response = await fetch(query, options);

    if (!response.ok) {
      this.notifyUnauthorized(response.status);
      // HttpError — наследник Error с тем же message: старым вызовам всё равно.
      throw new HttpError(response.status, response.statusText);
    }

    return await response.json();
  }

  /** DELETE: одни ручки отвечают 204, другие возвращают удалённый объект. */
  static async delete<R = void>({
    params,
    opts,
  }: {
    params: string;
    opts?: RequestInit;
  }): Promise<R> {
    const options = Object.assign({ method: "DELETE" }, this.baseOpts, opts);
    const response = await fetch(this.buildUrl(params), options);

    if (!response.ok) {
      this.notifyUnauthorized(response.status);
      throw new HttpError(response.status, response.statusText);
    }
    const text = await response.text();
    return (text ? JSON.parse(text) : undefined) as R;
  }

  static async downloadFile({
    params,
    queries = [],
    body,
    opts,
  }: {
    params: string;
    body?: Record<string, unknown>;
    queries?: string[];
    opts?: RequestInit;
  }): Promise<void> {
    const queryString = queries.length ? `?${queries.join("&")}` : "";
    const query = `${this.baseURL}${this.apiVersion}${params}${queryString}`;

    const options = Object.assign(
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: body ? JSON.stringify(body) : undefined,
      },
      this.baseOpts,
      opts,
    );

    const response = await fetch(query, options);

    if (!response.ok) {
      throw new Error(response.statusText);
    }

    const blob = await response.blob();

    // Get file name from `Content-Disposition` header if provided
    const contentDisposition = response.headers.get("Content-Disposition");
    const fileName =
      contentDisposition?.match(/filename="(.+)"/)?.[1] ||
      "downloaded_file.xlsx";

    // Create a link element to trigger download
    const link = document.createElement("a");
    const url = window.URL.createObjectURL(blob);

    link.href = url;
    link.download = fileName;
    link.click();

    // Clean up the object URL after the download
    window.URL.revokeObjectURL(url);
  }
}
