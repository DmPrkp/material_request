# ionic-client

Ionic + Vue 3, mobile first. Порт `5173`, префикс `/`.
[Общие правила монорепозитория](../AGENT.md).

## Тесты и сборка

- `npx vitest run` (**не** `npm run test:unit` — это watch), `npx vue-tsc --noEmit`,
  `npm run build` (vue-tsc → vite; sitemap и HTML публичных страниц пишет плагин
  `seo-prerender.ts`). Линт нужен Node ≥ 18.
- Общий `run-tests.sh` и CI запускают тесты order-server и ionic-client.
- В `Dockerfile.prod` скачивание браузера Cypress отключено через `CYPRESS_INSTALL_BINARY=0`.

## Устройство клиента

- Локаль — часть URL. Новый индексируемый роут — ключ в `seoPages` (`src/router/constants.ts`):
  из них при сборке строятся `dist/<locale>/<путь>.html` со своими мета-тегами и h1
  (`seo-prerender.ts`), в рантайме head ставит `router/seo.ts`. Личное — в `NOINDEX_ROUTES`.
- Текст страницы технологии — в словаре, `systems.article_ru/en`, правится в админке («Тексты
  технологий», `ArticlesPage.vue`). Разметка своя: `## ` — заголовок, пустая строка — абзац;
  разбор продублирован (`dictionary-server/.../structure/article.ts` и клиентский
  `technology/article.ts`) — менять оба. Под калькулятором его рисует `TechnologyText.vue`, а в
  HTML страницы для робота — SSI: `seo-prerender.ts` оставляет `<!--# include virtual="/__article/…" -->`,
  nginx клиента берёт фрагмент из `GET systems/by-title/:title/article/:locale` (только общие
  технологии). Правка из админки доходит до робота без пересборки; лежит словарь — страница без
  текста. h1 технологии — title из `seoPages` по точному адресу, описание из словаря — строкой под ним.
- Sitemap: `/sitemap.xml` — индекс. `sitemap-pages.xml` клиент пишет при сборке из `seoPages`
  (без видов работ и технологий), `sitemap-technologies.xml` отдаёт dictionary-server
  (`modules/structure/sitemap.ts`, общие и не архивные) через главный nginx.
- На проде `dist` отдаёт nginx в образе клиента (`docker/nginx.conf`, порт 5173): `/assets/` —
  кеш навсегда, HTML — `no-cache`, под `/ru/` и `/en/` — `try_files $uri $uri.html /index.html`,
  вне локали — только файлы, иначе `index.html` с **404** (мусорные URL сканеров не «мягкий 404»).
  Разделы роутера nginx не перечисляет: неизвестный адрес внутри локали — роут `not-found`
  с noindex. Не `vite preview`.
- Корень `/` — на главную `/<локаль>/main`: на проде редирект 302 делает nginx клиента (кука
  `user_locale`, иначе `Accept-Language`), в dev — роутер. Куку пишет `setI18nLocale`
  (`plugins/i18n`) — localStorage серверу не виден. Главная — agent-first лендинг с основной
  ссылкой на чат; пререндерится целиком из `pages.landing` словарей в порядке `MainPage.vue`.
- Чат `/:locale/ai_halper` занимает всю рабочую область без нижней навигации. Слева — сворачиваемые
  темы, справа в шапке — общее меню разделов. Диалоги хранятся в ai-server и доступны с разных устройств;
  клиент загружает последние 20 сообщений активной темы и догружает старые по курсору при скролле.
  При выходе очищается только экран, серверные диалоги сохраняются. Голосовые сообщения хранятся текстом.
  Markdown-ссылки в ответах рисует `assistantContent.ts`: разрешены относительные пути приложения
  и http(s); заявки открываются на редактирование по `editorPath` из create_calculated_zayavka.
- Калькулятор живёт внутри «Заявок» (`/:locale/zayavka/calculator/...`); технологии и этапы
  берутся из словаря, на клиенте — только картинки и группы плитки (`constants/menu.ts`).
  Привязка «код технологии → файл» — `src/constants/systems/images.json` (оттуда `SYSTEM_IMAGES`).
- `BaseModel.get()` **глотает сетевую ошибку и возвращает `undefined`**. Пути — со слэша.
- Компоненты Ionic регистрируются глобально в `src/main.ts` — лишних импортов не добавлять.
- Авторизационный гвард выключен флагом `AUTH_ENABLED = false` (`src/constants/auth.ts`).
- Вход и регистрация — общая `AuthForm.vue` (её показывают страница `/auth` и модалка из шапки),
  поэтому переходы наружу событиями: `success` и `forgot`. Почта в регистрации необязательна,
  под полем подсказка. Восстановление, подтверждение и смена пароля — свои роуты
  `auth/forgot|verify|reset`, все три `requiresAuth: false` и в `NOINDEX_ROUTES`: по ссылке
  из письма приходят из почтового клиента, обычно не войдя.
- Тела ошибок до клиента не доходят — `BaseModel` бросает `HttpError` со статусом. Поэтому
  «адрес уже занят» ловится по `409` на подтверждении, а «ссылка устарела» — по `400`.
- Обратная связь — роут `feedback` (в `NOINDEX_ROUTES`), пункт последним в `menuItems`
  (`SideMenu.vue`) и виден всем. Вошедшему форма, гостю — адрес из `constants/contacts.ts`
  (там же, а не в `VITE_`-переменной: на проде у клиента нет `.env`). Страница смотрит на
  `authStore.isAuthenticated`, а не на `AUTH_ENABLED`: форме нужен настоящий токен.
- Почта в профиле (`ProfileModal.vue`, по аватару) — единственный способ добавить её тем, кто
  регистрировался раньше; там же видно, подтверждён адрес или нет, и кнопка переслать письмо.
- Текущая компания (`store/company.ts`) одна на приложение, помнится по пользователю.
- Тема: класс `dark` + кука, применяется в `main.ts`. Тёмная `md` не задаёт `--ion-color-step-*` —
  такие компоненты чинятся точечно в `theme/variables.css`.
- Шрифт Russo One с одним начертанием: `font-weight` не работает, наклон — `skewX`. Общие классы
  (`add_btn`, `slanted`, `bulk-bar`, `auth-warning`) — в `theme/variables.css`, копий стилей не плодить.
- Профиль — `ion-modal` по аватару, настройки и компании — боковой `ion-menu` (`SideMenu.vue`) справа в шапке; оба в `App.vue`, не роуты.
