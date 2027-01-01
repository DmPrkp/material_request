# order-server

Заявки (`data` — jsonb) и выгрузка в ods. Порт `4100`, префикс `/order/api/v1`, хранилище — Drizzle.
[Общие правила монорепозитория](../AGENT.md).

Автор из `X-User-Id`; без входа заявка ничья, правится по ключу `X-Zayavka-Key`
(в базе только sha256), после входа `claim` забирает её; ничьи старше 30 дней удаляются.
`DELETE /zayavka/:id` — мягкое удаление (`deleted_at`, права те же, что на правку): строка
остаётся в базе, но скрыта из `getAll`/`lookup`/`get` и недоступна для `put`/`claim`.
`data` в jsonb, но **наружу строкой** — контракт с клиентом со времён Prisma.

Тесты — Vitest: `npm run test`, `npx vitest run <файл>`, `-t "имя"`. Сервис заявок
гоняет настоящий SQL на PGlite — CI без базы. Общий `run-tests.sh` и CI запускают тесты
order-server и ionic-client.
