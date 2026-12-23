# warehouse-server

Склады, их содержимое и инструмент «на руках». Порт `4400`, префикс `/warehouse/api/v1`,
хранилище — Drizzle. Подробности в `warehouse-server/README.md`.
[Общие правила монорепозитория](../AGENT.md).

Назначать на склад и выдавать «на руки» может own/manage компании склада и только её участникам
(состав warehouse-server спрашивает у company-server). «Руки» — склад с `holder_user_id`, в список
не попадают. Роли компании `own|manage|review|store` живут в `company_members`, последнего
владельца не снять.
