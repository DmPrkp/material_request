import { beforeEach, describe, expect, it } from "vitest";
import {
  clearYandexLogin,
  consumeYandexLogin,
  rememberYandexLogin,
} from "@/store/yandexOAuth";

const authorizationUrl =
  "https://oauth.yandex.ru/authorize?response_type=code&state=signed-state";

describe("Yandex OAuth browser session", () => {
  beforeEach(() => clearYandexLogin());

  it("returns to the saved internal page when state matches", () => {
    rememberYandexLogin(authorizationUrl, "/en/calculator/roof", "en");

    expect(consumeYandexLogin("signed-state")).toEqual({
      returnTo: "/en/calculator/roof",
    });
    expect(consumeYandexLogin("signed-state")).toBeNull();
  });

  it("rejects a different state and never returns to an external URL", () => {
    rememberYandexLogin(authorizationUrl, "https://example.com", "ru");
    expect(consumeYandexLogin("another-state")).toBeNull();

    rememberYandexLogin(authorizationUrl, "//example.com", "en");
    expect(consumeYandexLogin("signed-state")).toEqual({
      returnTo: "/en/zayavka",
    });
  });
});
