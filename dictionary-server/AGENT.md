# dictionary-server

Справочник позиций, сборок и технологий. Порт `4300`, префикс `/dict/api/v1`, хранилище — Drizzle.
Перед правками читать `dictionary-server/README.md`. [Общие правила монорепозитория](../AGENT.md).

- Контроллеры — из фабрики `createDictionaryController()` поверх `CrudService`. У наследника
  **обязателен свой декоратор класса**, иначе нет `design:paramtypes` и Nest не заинжектит сервис.
- `authored: true` закрывает запись гвардом и ставит `created_by` из токена. Своё/общее
  (`is_shared`, `ownership.ts`): правка чужого общего не трогает оригинал, а создаёт копию
  (`PATCH` отвечает копией с новым id).
- Пары `xRu`/`xEn` уходят одним полем на языке `Accept-Language` (`LocalizeInterceptor`);
  клиент их сам не выбирает. Форме правки нужны оба — `?translations=all`.
- `DELETE` мягкое, `?hard=true` — физическое; списки: `?page&limit&q&state`.
- Сиды — именованные шаги с отметкой в `seed_history`: правка применённого шага до базы не
  доедет, только `down -v`. `id` в сидах явные — на них ссылаются из чужих баз.
- Разбор текста технологии продублирован в `modules/structure/article.ts` и клиентском
  `technology/article.ts` — менять оба. `sitemap-technologies.xml` отдаёт
  `modules/structure/sitemap.ts` (общие и не архивные технологии) через главный nginx.
  SSI-фрагмент для HTML страницы технологии отдаёт `GET systems/by-title/:title/article/:locale`
  (только общие технологии).
