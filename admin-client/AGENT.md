# admin-client

Фронтенд админки разработчика: Vue 3 + AG Grid + PrimeVue, desktop. Порт `8090`.
[Общие правила монорепозитория](../AGENT.md).

- **PrimeVue закреплён на 4.5** — с 5-й версии коммерческая лицензия.
- «Обращения» в меню — не отдельной строкой сверху, как файловые разделы, а **внутри группы
  «Пользователи»**: `SECTIONS` в `admin-client/src/components/TableMenu.vue`.
- «Тексты технологий» (`ArticlesPage.vue`) редактируют `systems.article_ru/en` в словаре.
