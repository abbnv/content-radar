# Формат данных радара

Рабочий корень — абсолютный `data_dir` из `~/.config/content-radar/config.json` (по умолчанию `~/.config/content-radar/data`). Писать UTF-8 и сохранять только редакционные данные. Версионные файлы `assets/templates/` служат примерами, не рабочим хранилищем.

## Sources и профиль

Источники читать только из `~/.config/content-radar/sources.json`. Каждая площадка содержит `skipped` и массив `sources`; использовать только элементы с `active: true`. Изменять их через `scripts/sources.ts`, не прямой правкой во время сбора. Персональные темы и scoring overrides читать из `profile.json`.

## Platform artifacts

- `current/<platform>.md`: рабочие candidate, watch, selected и deferred.
- `archive/YYYY/YYYY-MM-DD-<platform>.md`: неизменяемый снимок новых карточек конкретного запуска.
- `runs/<platform>/YYYY-MM-DD.md`: period, provider, coverage, received/reviewed, editorial counts, credits/cap и безопасные errors.
- `state/<platform>.json`: только IDs и время фактической оценки.
- `decisions/YYYY-MM.md`: append-only решения со всеми `source_urls`.
- `reviews/YYYY-MM.md`: общая месячная калибровка.

Во frontmatter писать `period_utc: START/END` и `coverage: requested_window|partial_requested_window`. Повторный запуск в тот же день добавлять отдельной секцией со временем.

## Карточки

В current и archive сначала сохранять сравнительную таблицу:

```md
| Editorial | Attention | Confidence | Тема материала | Почему цепляет | Форматы | Статус |
|---:|---:|---|---|---|---|---|
| 23/25 | 8/10 | C | Почему цена фильтрует клиентов | Рост цены может одновременно уменьшить объём и улучшить качество спроса | telegram-post, carousel | candidate |
```

После неё сохранять подробную карточку с `topic_id`, `essence`, `research_next`, `source_urls`, scoring breakdown, metadata и platform metrics. Не хранить полный сырой пост, HTML, API body, cursors, headers или media URLs.

При partial coverage сохранять все карточки и seen IDs фактически оценённых публикаций. Отсутствие данных от неполного источника не удаляет прежние IDs или рабочие карточки.

## Checkpoints

Каждый metered run до фильтрации заканчивать `scripts/checkpoint.ts save <platform>`. Для X после browser fallback выполнить `hybrid.ts merge ... | checkpoint.ts replace x`. Продолжать через `checkpoint.ts read <platform>` без повторного API-вызова. После атомарной записи artifacts удалить checkpoint; незавершённый хранить до 24 часов.

## Ответ пользователю

Для общей команды вывести X → Telegram → YouTube → Сайты; пропущенные площадки назвать без пустой таблицы. Нумерация начинается с 1 внутри каждой площадки.

```md
| № | Score | Тема | Суть | Почему цепляет |
|---:|---:|---|---|---|
| 1 | 24/25 | Как агенты выбирают SaaS | Агент может заменить продукт без обычного vendor comparison. | Компания способна проиграть клиента, не узнав об участии в выборе. |
```

Не добавлять Attention, Confidence, status, formats, author, URLs, research или breakdown в chat-таблицу. После таблиц попросить выбрать темы по номерам. Затем отдельной короткой строкой показать resolved period, coverage и aggregate credits.

## Decisions и monthly review

В `decisions/YYYY-MM.md` писать `decided_at`, `platform`, `topic_id`, `source_urls`, оценки, решение и комментарий. Изменение мнения — новая строка. Для monthly review использовать `assets/templates/monthly-review.md` и `references/monthly-review.md`; изменения scoring и sources только предлагать до подтверждения.
