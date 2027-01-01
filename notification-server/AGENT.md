# notification-server

Уведомления и Web Push для PWA. Порт `4950`, префикс `/notification/api/v1`, база `notification` (Drizzle).
[Общие правила монорепозитория](../AGENT.md).

- **Авторизация** — как у остальных сервисов мимо user-server: nginx проверяет JWT и передаёт
  `X-User-Id`/`X-User-Role`. Глобальный `AuthGuard` проверяет заголовки; `@Public()` только у
  `GET /health`, публичного `GET /notifications/public-key` и внутреннего `POST /internal/notifications`.
  На проде порт только `expose`. Внутренний путь nginx закрывает `return 404`.
- **Таблицы** — `push_subscriptions`, `notifications`, `delivery_jobs` (локальный FK на историю).
  `user_id` — значение без FK на `user.users`, как в других базах. Endpoint и ключи push в админке
  не показываются. `dedupe_key` (partial unique с `user_id`) ищет повторный внутренний запрос.
- **Постановка в очередь** — `POST /internal/notifications` (`@Public()` внутри сети compose) в одной
  транзакции создаёт строки истории и `delivery_jobs` по снимкам текущих подписок и возвращает
  `202 { queued }`. FCM из HTTP-обработчика не вызывается, ответ заявителю не ждёт push-сервис.
- **Worker** — `DeliveryWorker` раз в секунду захватывает batch через `FOR UPDATE SKIP LOCKED`
  (включая `processing` старше 5 минут после падения процесса). `sent` — доставлено push-сервису,
  `404/410` — `discarded` + удаление подписки, прочие ошибки — retry через 30 с с удвоением (потолок
  15 мин), после 5 попыток — `failed`. На каждый HTTP-вызов push-сервиса стоит timeout 10 с, чтобы
  мёртвый endpoint не держал задачу в `processing` бесконечно. Скрытое (`deleted_at`) уведомление push не получает.
- **Действия в карточке** — сервис вычисляет `actions` через `actionsFor()` и сохраняет JSONB:
  `approve`, `reject`, `open` (только при `url`), всегда `dismiss` в конце. Производитель `actions`
  не задаёт. Сейчас `actionType` только `company_join_request` (парой с `actionId`), поэтому у заявки
  на вступление с `url` все четыре действия. Исполнение approve/reject делает клиент через API
  `company-server`; сам сервис бизнес-команды не выполняет.
- **Идемпотентность производителей** — передавайте стабильный `dedupeKey` бизнес-события, например
  `company-join-request:<id>:requested`. Внешний push и запись статуса в БД не транзакционны, поэтому
  редкая повторная доставка после падения процесса сразу после принятия FCM возможна.
- **VAPID** — `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` получает только этот сервис.
  Пару не менять без необходимости переподписать браузеры. Локальный Docker должен иметь исходящий
  HTTPS-доступ к push-сервису браузера (FCM для Chrome), иначе задачи уйдут в retry по сетевому коду.
- **Внешний путь клиента** — `/notification/api/v1/notifications...`; старый
  `/user/api/v1/notifications` nginx временно переписывает сюда же для старых вкладок.
