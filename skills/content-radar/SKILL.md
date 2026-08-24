---
name: content-radar
description: >-
  Собирать ручной редакционный радар Content Radar по X, публичным Telegram-каналам,
  обычным YouTube-видео и новостным сайтам, отдельно или вместе. Использовать по командам
  «собери радар», «собери X-радар», «собери Telegram-радар», «собери YouTube-радар»,
  «собери Сайт-радар», «собери месячную рефлексию радара» и при передаче выбранных тем в ресёрч.
---

# Content Radar

Собирать кандидатов для человеческого редакционного решения, не готовый контент и не автоматическую публикацию.

## Порядок работы

1. Определить scope команды: `X`, `Telegram`, `YouTube`, `Site` или все платформы. Прочитать `~/.config/content-radar/config.json`, `.env` и файлы выбранных платформ из Obsidian Vault по `vault_path`. Рабочий список сайтов находится только в `<vault_path>/radar/sources/site.md`. Для общей команды пропустить платформу без active sources и явно сообщить об этом; для отдельной команды считать это блокером.
2. Полностью прочитать `references/output-format.md`, общие `references/editorial-scoring.md` и `references/editorial-feedback.md`. Для выбранной платформы прочитать её `<platform>-rules.md` и `<platform>-scoring.md`.
3. Брать только строки `active: true` из `<vault_path>/radar/sources/<platform>.md`. Для API-платформ использовать нормализованный `handle`, а `link` — только для навигации; для Site открывать настроенный `link` напрямую через ego-browser. При первом запуске копировать нужный шаблон из `assets/templates/` в Vault только при отсутствии целевого файла и никогда не использовать template как рабочий список источников.
4. Для metered-платформ X, Telegram и YouTube сначала запускать `scripts/<platform>/fetch.ts --dry-run <handle...>`. Показать отдельные caps, minimum first-page credits, достаточность бюджета и общий максимальный расход. При недостаточном cap остановиться до сети. Только после явного подтверждения выполнить каждый metered run с его точным `--confirm-credits <N>`. Платный поток обязан идти в порядке `fetch.ts | normalize.ts | checkpoint.ts save <platform>`: атомарно сохранить нормализованный checkpoint до любого jq, фильтра, скоринга или другого downstream-преобразования. Не повторять metered запрос автоматически.
5. Для Site прочитать `references/site-rules.md` и `references/site-scoring.md`. Показать бесплатный dry run: число active сайтов и верхние лимиты 30 ссылок, 15 статей и 90 секунд на сайт. Не запрашивать `confirm-credits`. Собрать приватный manifest через ego-browser, закрыть task space и выполнить `checkpoint.ts save site`; скорить статьи из `complete_browser` и `partial_browser`, а `empty_browser` и `error_browser` оставить явными coverage statuses.
6. Для X после SocialFetch staging прочитать `references/x-browser-fallback.md`. Командой `hybrid.ts route` направить в ego-browser все аккаунты со статусами `not_found`, `error` или `capped`; любой reason предыдущего статуса, включая `ambiguous_empty_page`, считается основанием для fallback. Ограничить каждый аккаунт 20 scrolls или 60 секундами, затем объединить результаты по tweet ID через `hybrid.ts merge` и атомарно выполнить `checkpoint.ts replace x`. Скорить tweets из `complete_socialfetch`, `complete_browser` и `partial_browser`; частичный браузерный результат полезен и не требует 100% полноты. `empty_browser` и `error_both` оставить явными ошибками coverage.
7. После готового checkpoint читать данные через `checkpoint.ts read <platform>` и обрабатывать каждый источник независимо. Если downstream-шаг, сессия или вывод упали, возобновить работу из checkpoint и не повторять платный API-запрос. Исключить уже просмотренные ID, применить общий Editorial Potential v2 из `editorial-scoring.md`, platform Attention и Confidence, объединить повторы и сохранить все первичные `source_urls`. Для каждой candidate/watch сформулировать `material_topic`, самодостаточную `essence`, конкретную `why_it_hooks`, `format_potential` и одно `research_next`. Ошибка или неполнота одного источника не отменяет скоринг пригодных публикаций из полного или частичного результата. Для YouTube основываться только на title + description с `includeExtras=true`: не транскрибировать, не загружать Shorts и не выдавать содержание видео за просмотренное.
8. Обновлять независимо по платформам и источникам: `current/<platform>.md`, `archive/YYYY/YYYY-MM-DD-<platform>.md`, `runs/<platform>/YYYY-MM-DD.md` и `.state/<platform>.json`. При partial coverage записать карточки и seen ID всех фактически отскоренных публикаций, включая `partial_browser`. Для неполного автора не удалять прежние seen ID или рабочие карточки из-за отсутствия данных; для источника без пригодных публикаций ничего не продвигать. В archive и run log явно отметить partial coverage и ошибки. Успешную вторую платформу завершать независимо.
9. В ответе GPT на общую команду вывести сначала таблицу X, затем таблицу Telegram, затем таблицу YouTube, затем таблицу Сайты; на отдельную команду — только выбранную платформу. Перед каждой таблицей написать, сколько найдено подходящих материалов. Использовать только колонки `№ | Score | Тема | Суть | Почему цепляет`: `Score` равен Editorial Potential, нумерация начинается с 1 внутри каждой платформы. Не показывать в этих таблицах Attention, Confidence, Статус, Форматы, source URLs, breakdown или Obsidian callouts — они остаются в platform artifacts Vault. После таблиц попросить выбрать темы по номерам, например `X: 1, 4; Telegram: 2; YouTube: 3; Сайты: 2`. Сортировать по Editorial Potential, затем `interestingness`, `discussion_energy` и Attention. Неполное покрытие и расход показать после выбора отдельным кратким техническим блоком, не смешивая их с темами.
10. После успешной атомарной записи editorial artifacts удалить checkpoint через `checkpoint.ts delete <platform>`. При незавершённом разборе оставить его для resume; `checkpoint.ts prune` удаляет checkpoints старше 24 часов. После разбора дописать единый `radar/decisions/YYYY-MM.md` с `platform` и `source_urls`. Оставить в platform current только `candidate`, `watch`, `selected`, `deferred`; rejected хранить в decisions и archive. Не менять оценки из-за выбора редактора.
11. По запросу месячной рефлексии прочитать `references/monthly-review.md` и собрать единый `radar/reviews/YYYY-MM.md` по всем платформам. Предлагать калибровку и ротацию, но не менять scoring или `active` без подтверждения человека.

## Безопасность

- Никогда не записывать ключи в skill, vault, Git, логи, state или ошибки. Хранить настройки только в `~/.config/content-radar/`.
- Передавать ключ только через `x-api-key` на точные HTTPS endpoints SocialFetch из templates; не разрешать config перенаправлять секрет.
- Хранить в state только ID и время просмотра, удаляя записи старше 30 дней. Не хранить сырой API body, cursors или временные media URLs. Полный нормализованный корпус разрешён только как приватный checkpoint в `~/.config/content-radar/checkpoints/` с правами `600` и TTL 24 часа; не копировать его в vault, Git или логи.
- Не повторять вслепую timeout, HTTP 502 или неизвестный результат: запрос мог списать кредиты. Сначала проверить usage и показать coverage/error.
- Использовать ровно семь суток до момента запуска. При partial coverage продвигать state только для фактически оценённых ID, включая tweets из `partial_browser`; не очищать прежние данные неполных или ошибочных источников из-за отсутствия публикаций в текущем результате.
- Метрики популярности формируют только Attention, не Editorial Potential или Confidence. Не сравнивать абсолютные views разных авторов без baseline.
- Не создавать БД, Notion, cron, веб-интерфейс, расписание или автоматическую публикацию.

## Расширение

Добавлять площадку отдельным connector workflow, rules/Attention и platform artifacts. Сохранять общими Editorial Potential, Confidence, editorial types, decisions и месячную рефлексию.
