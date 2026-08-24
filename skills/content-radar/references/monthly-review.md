# Месячная рефлексия радара

Создавать единый `radar/reviews/YYYY-MM.md`. Читать sources, platform run logs, unified decisions и archives X/Telegram/YouTube/Site. Старые `radar/runs/YYYY-MM-DD.md` учитывать как legacy X logs.

## Scoring calibration

Для каждой пары `platform + scoring_version` показать selected/rejected/deferred по type, source_nature, Editorial Potential bands, Attention bands и Confidence. Затем найти cross-platform паттерны: какие идеи редактор выбирает независимо от площадки и где platform Attention переоценивает или недооценивает тему. Legacy `content` читать только внутри его старой scoring version.

Предложить 3–7 изменений только с конкретными topic_id и `source_urls`. Не смешивать platform Attention как одну объективную шкалу: X, Telegram, YouTube и Site имеют диапазон 0–10, но разные входные метрики.

## Source rotation

Для каждого active источника показать:

- `platform`, `runs`, `reviewed`, `themes`, `selected`, `deferred`, `rejected`;
- `selection_rate = selected / max(selected + rejected, 1)`;
- `selected_yield = selected / max(reviewed, 1)`;
- медианные Editorial Potential и Attention его тем;
- `keep`, `watch`, `rotate-out candidate` или `insufficient data` с причиной.

Считать primary author/channel из decision/archive. Дополнительные источники темы не дублируют selected, но остаются в `source_urls`. Не сравнивать источники только по проценту и не ранжировать абсолютные views между платформами или каналами разного размера.

## Guardrails

- `insufficient data`: меньше 3 успешных запусков или 10 reviewed;
- `keep`: повторяющиеся selected либо редкая явно сильная тема;
- `watch`: выборка достаточна, но вклад слабый или нестабильный;
- `rotate-out candidate`: минимум 3 запуска и 20 reviewed, ноль selected, нет deferred и повторяется шум/низкий Editorial Potential.

Это предложения, не автоматика. Не менять `active`, строки sources или scoring без подтверждения человека. Рекомендации по замене давать отдельно внутри X, Telegram, YouTube и Site.

## Будущие performance-метрики

Пока target — решение редактора. Позже связать selected topic через `topic_id` и `source_urls` с форматом, views, saves, shares, subscriptions, leads и revenue. Не переписывать исторический editorial choice результатами публикации.
