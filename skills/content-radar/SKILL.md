---
name: content-radar
description: >-
  Собирать персональный редакционный радар по X, публичным Telegram-каналам,
  обычным YouTube-видео и новостным сайтам за заданный период. Использовать по
  командам «собери радар», «собери радар за N дней», «собери радар с даты по дату»,
  platform-specific командам, месячной рефлексии и при выборе тем для research.
---

# Content Radar

Собирать кандидатов для человеческого редакционного решения. Не писать готовый контент и не публиковать автоматически.

## Перед запуском

1. Проверить `~/.config/content-radar/config.json`, `profile.json`, `sources.json` и `.env`. Если настройка не завершена, предложить `$content-radar-setup` и не импровизировать локальные файлы вручную.
2. Определить период. Если пользователь его не указал, спросить: `За какой период собрать радар? По умолчанию — последние 7 дней.` Не начинать сетевой сбор до ответа. Преобразовать естественный язык в конкретные UTC `start/end`; для rolling window использовать `--days N`. Интервал больше 30 дней запускать только после отдельного подтверждения и передавать точный `--confirm-long-period N`.
3. Определить scope: `X`, `Telegram`, `YouTube`, `Site` или все платформы. Читать только active sources из `sources.json`. Площадку с `skipped: true` или без active sources пропустить в общей команде и явно назвать; для отдельной команды предложить `$content-radar-sources`.
4. Полностью прочитать `references/output-format.md`, `references/editorial-scoring.md` и `references/editorial-feedback.md`. Для выбранной платформы прочитать её `<platform>-rules.md` и `<platform>-scoring.md`.

## Сбор

1. Для metered-платформ X, Telegram и YouTube сначала выполнить `scripts/<platform>/fetch.ts --dry-run` с теми же period arguments и active handles, которые будут использованы в платном запуске. Показать период, caps, minimum first-page credits, достаточность бюджета и максимальный расход.
2. При недостаточном cap остановиться до сети. После явного подтверждения выполнить каждый платный run один раз с точными `--confirm-credits <N>` и period arguments. Поток обязан идти `fetch.ts | normalize.ts | checkpoint.ts save <platform>` до фильтрации и скоринга. Не повторять metered request автоматически.
3. Для Site прочитать `references/site-rules.md` и `references/site-scoring.md`. Показать бесплатный dry-run с resolved `start/end`, числом active сайтов и верхними лимитами 30 ссылок, 15 статей и 90 секунд на сайт. Сохранить manifest через `checkpoint.ts save site`; не запрашивать credits.
4. Для X после SocialFetch staging прочитать `references/x-browser-fallback.md`. Направить `not_found`, `error` и `capped` в установленный внешний `ego-browser`, применяя тот же UTC cutoff. Объединить по tweet ID через `hybrid.ts merge` и атомарно выполнить `checkpoint.ts replace x`.
5. Читать готовые данные только через `checkpoint.ts read <platform>`. После сбоя downstream возобновлять из checkpoint без повторного платного API-вызова.

## Персональный скоринг

1. Читать `topics` и пользовательские `scoring.positive_signals`, `exclusions`, `custom_rules` из `profile.json`.
2. Сначала оценивать соответствие интересующим пользователя темам, затем применять общий Editorial Potential из `references/editorial-scoring.md`, platform Attention и Confidence. Пользовательские правила уточняют `audience_match` и стоп-фильтры, но популярность остаётся только Attention.
3. Исключить seen IDs, объединить повторы и сохранить все первичные `source_urls`. Для каждой candidate/watch сформулировать `material_topic`, самодостаточную `essence`, конкретную `why_it_hooks`, `format_potential` и одно `research_next`.
4. Ошибка одного источника не отменяет скоринг пригодных публикаций. Для YouTube основываться только на title + description с `includeExtras=true`: не транскрибировать, не загружать Shorts и не выдавать содержание видео за просмотренное.

## Результаты

1. Писать независимо по платформам под `data_dir` из `config.json`: `current/<platform>.md`, `archive/YYYY/YYYY-MM-DD-<platform>.md`, `runs/<platform>/YYYY-MM-DD.md` и `state/<platform>.json`. Использовать resolved period в frontmatter и run log.
2. В ответе вывести платформы в порядке X → Telegram → YouTube → Сайты. Для каждой использовать только `№ | Score | Тема | Суть | Почему цепляет`, затем попросить выбрать номера. Неполное покрытие и credits показать отдельным кратким техническим блоком.
3. После успешной атомарной записи удалить checkpoint. При незавершённом разборе оставить его для resume. Решения дописывать в `decisions/YYYY-MM.md`; rejected хранить в decisions и archive, не в current.
4. Для месячной рефлексии прочитать `references/monthly-review.md` и писать `reviews/YYYY-MM.md`. Не менять scoring или active sources без подтверждения человека.

## Безопасность

- Никогда не записывать ключи в skill, Git, результаты, логи, state или ошибки. Секрет хранится только в `~/.config/content-radar/.env` с правами `600`.
- Передавать ключ только через `x-api-key` на зафиксированные HTTPS endpoints SocialFetch; config не может перенаправлять секрет.
- Хранить в state только ID и время оценки, удаляя записи старше 30 дней. Нормализованный корпус допустим только в приватном checkpoint с правами `600` и TTL 24 часа.
- Не повторять вслепую timeout, HTTP 502 или неизвестный результат: запрос мог списать credits.
- При partial coverage продвигать state только для фактически оценённых IDs и не очищать прежние данные неполного источника.
- Не создавать БД, Notion, cron, веб-интерфейс, расписание или автоматическую публикацию.
