# Attention для YouTube

Editorial Potential и Confidence брать из `editorial-scoring.md`. YouTube Attention оценивает распространение и объём реакции, а не интересность или истинность темы.

## Attention Signal — 0–10

| Критерий | 0 | 3 | 5 |
|---|---|---|---|
| `view_velocity` | обычные/неизвестные views с учётом возраста | заметно выше сопоставимых видео канала | явный time-adjusted outlier относительно baseline канала |
| `engagement_signal` | likes/comments отсутствуют или обычны | повышен like_rate либо comment_rate | оба показателя аномальны относительно baseline и выборка достаточна |

Рассчитывать:

- `age_hours = max((run_at - published_at) / 1h, 1)`;
- `views_per_hour = views / age_hours`;
- `like_rate = likes / views`;
- `comment_rate = comments / views`.

Сравнивать только с обычными видео того же канала и похожего возраста. Не сравнивать абсолютные views крупных и небольших каналов. Duration сохранять как контекст, но не использовать как автоматический плюс или минус.

Если в доступной выборке меньше пяти сопоставимых видео с views, отмечать `baseline_insufficient`. Тогда абсолютные views и rates помогают triage, но `view_velocity: 5` не ставить без другого известного baseline. Если likes или comments скрыты, оставлять rate `null` и не трактовать отсутствие метрики как нулевую реакцию.

Comment rate показывает объём обсуждения, но без загрузки comments не говорит о его содержательности. Не описывать высокий comment count как качественную дискуссию.

## Примеры

- 50K views за 24 часа при обычных 8–12K за такой срок, одновременно повышены like_rate и comment_rate: `5 + 5`.
- 200K views, но канал обычно получает 180–250K с такими же rates: примерно `2–3 + 2–3`.
- 12K views у небольшого канала против медианы 2K и сильный comment_rate: высокий Attention возможен, несмотря на небольшую абсолютную цифру.
- 100K views без channel baseline и скрытых likes/comments: умеренный Attention с `baseline_insufficient`, не автоматические 10/10.
