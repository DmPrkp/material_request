# company-server

Компании и роли участников. Порт `4500`, префикс `/company/api/v1`, хранилище — Drizzle.
Подробности в `company-server/README.md`. [Общие правила монорепозитория](../AGENT.md).

Роли компании `own|manage|review|store` живут в `company_members`, последнего владельца не снять.
Назначать на склад и выдавать «на руки» может own/manage компании склада и только её участникам;
состав warehouse-server спрашивает у company-server.
