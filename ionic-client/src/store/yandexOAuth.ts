const STATE_KEY = "mr-yandex-oauth-state";
const RETURN_KEY = "mr-yandex-oauth-return";
const LOCALE_KEY = "mr-yandex-oauth-locale";

export function rememberYandexLogin(
  authorizationUrl: string,
  returnTo: string,
  locale: string,
) {
  const state = new URL(authorizationUrl).searchParams.get("state");
  if (!state) throw new Error("Yandex OAuth state is missing");

  sessionStorage.setItem(STATE_KEY, state);
  sessionStorage.setItem(RETURN_KEY, returnTo);
  sessionStorage.setItem(LOCALE_KEY, locale);
}

export function consumeYandexLogin(state: string) {
  const expectedState = sessionStorage.getItem(STATE_KEY);
  if (!expectedState || expectedState !== state) {
    clearYandexLogin();
    return null;
  }

  const locale = sessionStorage.getItem(LOCALE_KEY) === "en" ? "en" : "ru";
  const fallback = `/${locale}/zayavka`;
  const savedReturn = sessionStorage.getItem(RETURN_KEY);
  const returnTo =
    savedReturn?.startsWith("/") && !savedReturn.startsWith("//")
      ? savedReturn
      : fallback;
  clearYandexLogin();
  return { returnTo };
}

export function clearYandexLogin() {
  sessionStorage.removeItem(STATE_KEY);
  sessionStorage.removeItem(RETURN_KEY);
  sessionStorage.removeItem(LOCALE_KEY);
}
