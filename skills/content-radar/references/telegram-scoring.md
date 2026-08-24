# Attention для Telegram

Editorial Potential, type и Confidence брать из `editorial-scoring.md`. Telegram меняет только Attention: использовать public views и reactions из одного снимка API.

## Attention Signal — 0–10

| Критерий | 0 | 3 | 5 |
|---|---|---|---|
| `reach_momentum` | views отсутствуют или обычны | заметно выше сопоставимых постов канала | явный time-adjusted outlier относительно baseline канала |
| `reaction_signal` | реакции отсутствуют/обычны | повышены объём или reactions/views | аномальны и объём, и rate; реакция устойчива после учёта возраста |

Для каждого поста фиксировать `views`, сумму reactions и `reaction_rate = reactions_total / views`, если views больше нуля. Сравнивать внутри одного канала и, насколько возможно, среди постов похожего возраста. Для грубой поправки допустимы views/hour и reactions/hour, но не использовать первые 60 минут как стабильный baseline.

Если в доступной выборке меньше пяти постов канала с валидными views, отметить `baseline_insufficient`. Тогда raw reach помогает triage, но одного большого числа недостаточно для `reach_momentum: 5`.

Emoji показывают резонанс, а не содержательную дискуссию. Не приписывать конкретный смысл неоднозначным реакциям и не считать разнообразие emoji доказательством качества. Telegram endpoint не возвращает комментарии, поэтому `reaction_signal` нельзя описывать как discussion quality.

## Примеры

- 40K views и 800 reactions при обычных 8–12K и 80–150 у этого канала: `reach_momentum 5`, `reaction_signal 5`.
- 60K views, но почти все соседние посты канала имеют 50–70K и reactions rate обычный: примерно `3 + 2`, не вирусный outlier.
- 5K views и 200 reactions у небольшого канала при медиане 2K/20: высокий Attention возможен, даже если абсолютные views ниже крупного канала.
- 100K views без baseline и с 20 reactions: максимум умеренный momentum с явным пробелом; Editorial Potential оценивать независимо.
