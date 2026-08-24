# Формат данных радара

Все пути относительны к Obsidian Vault из `vault_path` в `~/.config/content-radar/config.json`. Писать UTF-8 и сохранять только редакционные данные. Файлы в `assets/templates/` — bootstrap-шаблоны, а не рабочее хранилище.

## Sources

`radar/sources/x.md`, `telegram.md`, `youtube.md` и `radar/sources/site.md` внутри Vault имеют одинаковую схему:

```md
| handle | link | active |
|---|---|---:|
| example | https://x.com/example | true |
```

Для Telegram использовать `https://t.me/example`, для YouTube — `https://www.youtube.com/@example`, для Site — URL главной страницы или рубрики вроде `https://example.com/news`. В API передавать только нормализованный handle активных строк; для Site `link` открывается напрямую через ego-browser.

## Current

Каждая платформа имеет независимый `radar/current/<platform>.md`. Сохранять ручные `owner`, `status`, `editor_note`; rejected удалять после завершённого разбора. Новые runs используют `editorial-potential-v2`; исторические scoring versions не пересчитывать.

```md
| Editorial | Attention | Confidence | Тема материала | Почему цепляет | Форматы | Статус |
|---:|---:|---|---|---|---|---|
| 24/25 | 7/10 | B | Как агенты становятся новым покупателем SaaS | Решение о замене продукта может произойти без участия человека | telegram-post, carousel, thread | candidate |

> [!idea] x-YYYYMMDD-agent-buyer — Как агенты становятся новым покупателем SaaS
> **Суть:** Два-три предложения с конкретной фактурой, достаточной для понимания темы без открытия источников.
> **Research:** Одно главное следующее действие.
> **Источники:** [primary](https://x.com/example/status/123)
> **Breakdown:** interestingness 5; discussion_energy 5; audience_match 5; content_fuel 5; payoff 4.
> **Metadata:** @example · market-signal · editorial · owner — · editor_note —.
> **Metrics:** platform-specific metrics.
```

Компактная таблица нужна только для сравнения. После неё обязательна одна `[!idea]` callout-карточка на каждую строку. `Суть` — 2–3 коротких предложения, а не сырой пост: назвать участников, события, examples и numbers; непроверенное атрибутировать автору. `Почему цепляет` в таблице — одна фраза про конкретный конфликт, эмоцию, противоречие или узнаваемость. `Форматы` брать из `telegram-post`, `carousel`, `thread`, `reel`. `Research` — одно действие; дополнительные вопросы хранить в карточке после него.

Telegram в `Metrics` добавляет `views/reactions`; YouTube — `views/likes/comments/duration` и basis `title + description`; X — доступные reactions и coverage provider; Site — prominence и явно доступные shares/comments. `source_urls` содержит основной и все дополнительные исходники; никогда не заменять их одной ссылкой на профиль или листинг.

## Archive

Писать platform archives `radar/archive/YYYY/YYYY-MM-DD-<platform>.md`. Это неизменяемые снимки новых карточек обработанного запуска, не копия всего current. Повторный запуск в тот же день добавлять отдельной секцией со временем.

Если часть источников завершилась ошибкой или неполным browser fallback, всё равно писать снимок всех новых карточек из фактически отскоренных публикаций. Tweets из `partial_browser` включать в карточки; пустоту считать неизвестной и не выдавать partial coverage за complete. В frontmatter использовать `coverage: partial_weekly_window`, а под таблицей перечислить ошибочные/неполные источники с безопасными status/reason, pages или browser scrolls, received и credits.

```md
---
created_at: 2026-08-13T12:00:00+02:00
platform: telegram
coverage: weekly_window
period_utc: 2026-08-06T10:00:00Z/2026-08-13T10:00:00Z
scoring_version: editorial-potential-v2+telegram-attention-v1
---

| Editorial | Attention | Confidence | Тема материала | Почему цепляет | Форматы | Статус |
|---:|---:|---|---|---|---|---|
| 23/25 | 8/10 | C | Почему цена работает как фильтр клиентов | Более высокая цена может одновременно снижать объём и улучшать качество спроса | telegram-post, carousel | candidate |

> [!idea] tg-YYYYMMDD-price-filter — Почему цена работает как фильтр клиентов
> **Суть:** Канал описывает конкретное изменение цены и реакцию аудитории. Причинная связь пока является интерпретацией автора.
> **Research:** Найти данные до и после изменения.
> **Источники:** [primary](https://t.me/channel/123)
> **Breakdown:** interestingness 5; discussion_energy 4; audience_match 5; content_fuel 5; payoff 4.
> **Metadata:** @channel · opinion · editorial.
> **Metrics:** 12000 views; 340 reactions.
```

## Unified decisions

`radar/decisions/YYYY-MM.md` — единый append-only журнал всех платформ:

```md
| decided_at | platform | topic_id | author | type | source_nature | source_urls | editorial | attention | confidence | decision | comment |
|---|---|---|---|---|---|---|---:|---:|---|---|---|
| 2026-08-13T18:00:00+02:00 | telegram | tg-20260813-pricing-frame | @channel | opinion | editorial | [primary](https://t.me/channel/123) | 23/25 | 8/10 | C | selected | развить в карусель |
```

Не хранить полный текст поста. Не перезаписывать старое решение: изменение мнения — новая строка. `source_urls` обязателен и является входом будущего research handoff. Старые decision logs с колонкой `content` читать как legacy Editorial score своей `scoring_version`; не переименовывать исторические колонки задним числом.

## Run logs

Писать `radar/runs/<platform>/YYYY-MM-DD.md`. Фиксировать UTC window, provider и coverage каждого source, pages или browser scrolls, received/new/reviewed, editorial counts, credits/cap, archive, state и безопасные error codes. Для X использовать статусы `complete_socialfetch`, `complete_browser`, `partial_browser`, `empty_browser`, `error_both`; для Site — `complete_browser`, `partial_browser`, `empty_browser`, `error_browser`. Частично собранные и отскоренные публикации учитывать в reviewed. YouTube log обязательно фиксирует `sortBy=latest`, `includeExtras=true`, отсутствие Shorts/transcripts. Не писать ключи, headers, cursors, raw body, raw HTML или полный текст публикаций. Старые X-логи в `radar/runs/YYYY-MM-DD.md` считать legacy.

## Checkpoints и resume

Каждый metered run перед любыми фильтрами и скорингом заканчивать командой `scripts/checkpoint.ts save <platform>`. Она принимает нормализованный JSON через stdin, атомарно сохраняет его в `~/.config/content-radar/checkpoints/<platform>/` с правами `600` и возвращает только короткую receipt без корпуса публикаций. Для X это безопасный SocialFetch staging: после browser fallback команда `scripts/x/hybrid.ts merge ... | scripts/checkpoint.ts replace x` атомарно заменяет его единым hybrid checkpoint.

Для Site браузерный сбор бесплатный: подтверждение credits не требуется. После закрытия ego-browser task space нормализованный manifest сохранять через `scripts/checkpoint.ts save site`; отдельный browser manifest удалять только после успешной receipt.

Продолжать обработку командой `scripts/checkpoint.ts read <platform>`. Если downstream-шаг завершился ошибкой, использовать этот checkpoint повторно и не повторять API-вызов. После успешной записи current/archive/run/state удалить checkpoint командой `scripts/checkpoint.ts delete <platform>`. Незавершённый checkpoint хранится 24 часа; `scripts/checkpoint.ts prune` удаляет просроченные файлы. В run log фиксировать только `checkpoint: created|resumed|deleted|expired`, без пути и содержимого.

```md
# Telegram radar run — 2026-08-13

## 12:00 +02:00

- Channels: 3 requested, 3 complete
- Pages: 4 fetched
- Posts: 45 received, 31 new, 29 reviewed, 2 media-only skipped
- Editorial: 4 candidate, 2 watch, 23 discarded, 1 topic merged
- Credits: 4 charged; cap 20; 1 credit per successful page
- Coverage: complete rolling seven-day window
```

## State

`radar/.state/x.json` использует tweet ID, Telegram — `<lowercase_handle>:<postId>`, YouTube — глобальный video ID, Site — hash нормализованного canonical URL. Хранить только время фактической оценки, чистить записи старше 30 дней и писать атомарно после editorial artifacts.

```json
{
  "version": 1,
  "seen": {
    "channel:123": "2026-08-13T12:00:00+02:00"
  }
}
```

Media-only пост без доступного текста не добавлять в state, потому что он не был содержательно оценён.

При partial coverage добавлять seen ID только фактически оценённых публикаций, включая пригодные tweets из `partial_browser`. Отсутствие данных от ошибочного, capped, неоднозначного или неполного источника не является причиной удалять его прежние ID или рабочие карточки; обычная глобальная очистка state старше 30 дней при этом сохраняется. Если рабочая карточка объединяет несколько источников и хотя бы один из них не полностью покрыт, не удалять карточку из-за отсутствия новых данных этого запуска.

## Ответ агента

Ответ GPT — интерфейс первичного редакторского отбора, а не копия Vault. Для общей команды вывести четыре раздела в порядке X → Telegram → YouTube → Сайты; для platform-specific команды — только запрошенный раздел. Не объединять платформы: нумерация в каждом разделе начинается с 1.

Перед каждой таблицей одной фразой сообщить результат:

- `В X нашёл N материалов, которые могут подойти. Ниже — темы для контента; выбери их по номерам.`
- `В Telegram нашёл N материалов, которые могут подойти. Ниже — темы для контента; выбери их по номерам.`
- `В YouTube нашёл N материалов, которые могут подойти. Ниже — темы для контента; выбери их по номерам.`
- `На сайтах нашёл N материалов, которые могут подойти. Ниже — темы для контента; выбери их по номерам.`

Затем вывести одинаковую таблицу:

```md
### X

В X нашёл 12 материалов, которые могут подойти. Ниже — темы для контента; выбери их по номерам.

| № | Score | Тема | Суть | Почему цепляет |
|---:|---:|---|---|---|
| 1 | 24/25 | Как агенты становятся новым покупателем SaaS | Агент может выбрать замену продукта или собрать её внутри workflow, не вовлекая человека в обычный vendor comparison. | SaaS способен проиграть клиента, даже не узнав, что участвовал в выборе. |
```

В chat-таблице показывать только `№ | Score | Тема | Суть | Почему цепляет`. Не добавлять Attention, Confidence, Статус, Форматы, type, author, source URLs, research, breakdown или `[!idea]` callouts: они уже сохранены в current/archive и перегружают выбор. `Score` — итоговый Editorial Potential из 25. `Суть` — одно-два коротких самодостаточных предложения с конкретной фактурой; `Почему цепляет` — одна короткая фраза о конфликте, эмоции, противоречии или узнаваемости. Для YouTube не выходить за title/description и не приписывать видео непроверенное содержание.

Показывать все новые candidate/watch; ориентир 20–30 тем — не квота. Сортировать по Editorial, затем `interestingness`, `discussion_energy`, Attention. Если подходящих тем нет, написать `В <platform> не нашёл материалов для отбора в этом запуске` и не рисовать пустую таблицу.

После всех таблиц написать: `Выбери темы по номерам, например: X: 1, 4; Telegram: 2; YouTube: 3; Сайты: 2.` Для platform-specific запуска оставить только соответствующий пример. Ответ пользователя по номерам сопоставлять с `topic_id` текущего ответа и использовать при записи feedback/decisions; номер не является постоянным ID и не переносится между запусками.

Ошибки отдельных источников не отменяют таблицы: скорить и показывать candidate/watch из всех фактически собранных пригодных публикаций, включая `partial_browser`. После просьбы выбрать темы дать короткий технический блок, чтобы он не мешал редакторскому выбору:

```md
Сбор: X — 21/22 источника полностью, @example partial_browser (stagnant_timeline); 46 credits. Telegram — полное покрытие; 8 credits. YouTube — полное покрытие; 5 credits. Сайты — 8/9 полностью, example-news partial_browser; бесплатно.
```

Показывать aggregate credits, а не угадывать расход по источнику. Если ошибок нет, достаточно coverage и списанных credits одной строкой. Не смешивать ошибки API с редакционным статусом материалов.

## Monthly review

`radar/reviews/YYYY-MM.md` объединяет решения, но показывает scoring calibration и source rotation с колонкой `platform`. Использовать `assets/templates/monthly-review.md` и `references/monthly-review.md`.
