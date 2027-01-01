/**
 * Правка заявки: свою — по id автора из заявки и профиля, ничью (без входа) — по
 * ключу правки этого браузера. Все остальные, открывшие заявку по ссылке, только смотрят.
 */
export function canEditZayavka(
  zayavkaUser: number | null | undefined,
  currentUserId: string | number | null | undefined,
  hasEditKey: boolean,
): boolean {
  if (zayavkaUser === null || zayavkaUser === undefined) return hasEditKey;
  if (currentUserId === null || currentUserId === undefined) return false;
  return Number(currentUserId) === zayavkaUser;
}
