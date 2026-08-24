# Правила Site-радара

Собирать статьи с active Site sources из `~/.config/content-radar/sources.json` через внешний `ego-browser`. Источником служит точный URL главной страницы или рубрики; не обходить весь домен.

## Период и пределы

Использовать resolved UTC `start/end` текущего запуска. На сайт действуют верхние пределы: 30 candidate links, 15 открытых статей и 90 секунд. Остановиться раньше, если достигнут cutoff или явный конец свежей выдачи.

Переиспользовать один browser task space в рамках run и закрывать его после сохранения результата. Не перехватывать user takeover и не обходить CAPTCHA, login wall или paywall.

## Coverage

- `complete_browser`: cutoff пройден или найден явный конец свежей выдачи;
- `partial_browser`: получена хотя бы одна пригодная статья, но достигнут лимит или произошла локальная ошибка;
- `empty_browser`: листинг проверен, материалов в периоде нет;
- `error_browser`: до пригодного корпуса встретилась блокировка, недоступность или неразличимая структура.

Статьи из `partial_browser` обязательно скорить. Ошибка отдельной статьи не отменяет пригодные статьи того же сайта.

## Manifest и checkpoint

Внутри browser run сохранить нормализованный manifest в уникальный файл под `~/.config/content-radar/checkpoints/browser-site/` с directory mode `700` и file mode `600`. Вернуть только receipt, не полный корпус. Manifest содержит `provider: ego-browser`, общий `period`, coverage каждого source и нормализованные статьи с canonical URL, title, publishedAt/dateBasis, author, bodyText и доступными metrics.

После закрытия task space выполнить `scripts/checkpoint.ts save site < private-manifest.json`. Удалить отдельный browser manifest только после успешной receipt. Downstream читать через `checkpoint.ts read site`; после записи результатов удалить checkpoint.
