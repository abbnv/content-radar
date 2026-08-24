# Attention для X

Сначала применить общий Editorial Potential из `editorial-scoring.md`. Ниже оценивать только X Attention — заметность реакции, не интересность, качество или истинность темы.

## Attention Signal — 0–10

| Критерий | 0 | 3 | 5 |
|---|---|---|---|
| `momentum` | обычная реакция/старый пост | свежая заметная реакция | аномальная скорость или масштаб относительно baseline автора |
| `engagement_quality` | пассивные views/likes | заметны saves, replies или quotes | сохранения и содержательная дискуссия показывают сильный интерес |

Смотреть на возраст, views, likes, reposts, replies, quotes и bookmarks. Для triage допустим ориентир `likes + 2×reposts + 1.5×replies + 2×quotes + 0.5×bookmarks`, но не выдавать его за универсальный benchmark. Не выдумывать follower count или baseline.

Если baseline автора неизвестен, явно отметить это и не ставить `momentum: 5` только из-за большой абсолютной цифры.
