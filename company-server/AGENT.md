# company-server

Компании и роли участников. Порт `4500`, префикс `/company/api/v1`, хранилище — Drizzle.
Подробности в `company-server/README.md`. [Общие правила монорепозитория](../AGENT.md).

Роли компании `own|manage|review|store` живут в `company_members`, последнего владельца не снять.
Вступление в найденную по названию компанию — по заявке: `POST /companies/:id/join`
(`{ approverId? }`) создаёт `company_join_requests` со статусом `pending`, членство выдаёт
только `approve` с ролью `review`. Принимающие хранятся в `company_join_approvers` (только
участники компании, FK каскадно снимает вышедших); пустой список (умолчание) — все владельцы
(`own`). Вступающий может выбрать одного из принимающих (`approverId`) или отправить всем
(`approverId = null`); адресованную заявку решает только выбранный человек (и админ). Настройка
списка — `PUT /companies/:id/join-approvers` (владелец; пустой `userIds` возвращает умолчание).
Push и запись в историю шлёт notification-server через внутренний `/internal/notifications`
(`NotificationClient`, мимо nginx, отказ доставки не откатывает заявку). Имена пользователей
для уведомлений берутся через user-server `/internal/user-names` (`UserServerClient`).
Назначать на склад может own/manage компании склада и только её участников; выдавать «на руки»
может тот, кто ведёт содержимое склада (включая назначенного), получатель — участник компании;
состав warehouse-server спрашивает у company-server.
