# Правила Сайт-радара Content Radar

Собирать статьи с активных новостных сайтов через `ego-browser`. Источником служит URL главной страницы или рубрики из `<vault_path>/radar/sources/site.md`; не пытаться автоматически обходить весь домен.

## Хранение источников

`vault_path` брать из `~/.config/content-radar/config.json`. Единственный рабочий источник списка сайтов — файл Obsidian Vault `<vault_path>/radar/sources/site.md`.

При первом запуске скопировать `assets/templates/accounts-site.md` в этот путь только при отсутствии целевого файла. Не читать активные источники из skill directory, не синхронизировать Vault обратно в template и не перезаписывать существующий файл Vault.

## Браузерный проход

Следовать skill `ego-browser`: запускать `ego-browser nodejs <<'EOF'`, переиспользовать один task space в рамках run и закрывать его отдельным финальным heredoc после подтверждённого сохранения результата.

Для каждого источника:

1. Открыть настроенный `link`, определить UTC cutoff ровно за семь суток до момента запуска и собрать не более 30 потенциальных ссылок на статьи.
2. Оставлять внутренние editorial links. Исключать навигацию, теги без материала, рекламу, sponsored widgets, login/account, privacy/terms, search, media assets и внешние домены. Допускать отдельный издательский поддомен, только если ссылка явно ведёт на статью этого же издания.
3. Открыть не более 15 статей и ограничить весь проход одного сайта 90 секундами. Проверять elapsed time до и после навигации и ожиданий.
4. Для каждой статьи извлечь canonical URL, title, автора/издание, `published_at`, основной видимый текст и только явно показанные публичные metrics. Предпочитать `link[rel=canonical]`, `article:published_time`, JSON-LD `datePublished`, `<time datetime>` и затем видимую дату рядом с заголовком.
5. Не считать материал свежим, если дата отсутствует, обозначает только обновление без исходной даты или остаётся неоднозначной. Записать его в coverage как пропущенный с безопасным reason, но не добавлять в `articles`.
6. Дедуплицировать по нормализованному canonical URL. Не сохранять raw HTML, cookies, headers, body responses, screenshot или полный DOM.

## Coverage

- `complete_browser`: семидневное окно пройдено или найден явный конец свежей выдачи.
- `partial_browser`: хотя бы одна пригодная статья собрана, но достигнут лимит ссылок, статей или времени, сломалась отдельная страница либо дальнейший проход невозможен. Статьи из `partial_browser` обязательно скорить.
- `empty_browser`: листинг нормально открылся и проверен, но свежих пригодных статей нет.
- `error_browser`: до получения пригодного корпуса встретились CAPTCHA, login wall, listing-level paywall, user takeover, недоступность или структура без различимых ссылок на статьи.

Paywall или ошибка отдельной статьи не отменяет пригодные статьи того же сайта. User takeover — hard stop по правилам `ego-browser`: не перехватывать управление автоматически. Ошибка одного источника не блокирует остальные.

## Приватный checkpoint

Внутри browser heredoc записать нормализованный manifest в уникальный файл под `~/.config/content-radar/checkpoints/browser-site/`: каталог mode `700`, файл mode `600`. Через `cliLog` вернуть только receipt с путём и числами источников/статей, не полный корпус.

```json
{
  "provider": "ego-browser",
  "platform": "site",
  "period": { "start": "ISO", "end": "ISO" },
  "coverage": [
    {
      "handle": "example-news",
      "link": "https://example.com/news",
      "status": "partial_browser",
      "reason": "article_limit",
      "links_found": 30,
      "articles_opened": 15,
      "elapsed_ms": 85000,
      "accepted": 12,
      "skipped_ambiguous_date": 1
    }
  ],
  "articles": [
    {
      "id": "canonical-url-hash",
      "source": "example-news",
      "url": "https://example.com/news/story",
      "title": "Story title",
      "author": "Author or publication",
      "published_at": "ISO",
      "date_basis": "jsonld:datePublished",
      "text": "Visible article text",
      "metrics": {}
    }
  ]
}
```

После закрытия task space сохранить manifest командой `scripts/checkpoint.ts save site < private-manifest.json` и удалить отдельный browser manifest только после успешной receipt. Downstream продолжать через `checkpoint.ts read site`; после атомарной записи current/archive/run/state удалить checkpoint через `checkpoint.ts delete site`.

## Редакционный отбор

Применять общий Editorial Potential из `editorial-scoring.md`. `Суть` должна передавать факты и тезисы прочитанного текста, но непроверенные заявления атрибутировать изданию или герою. Для candidate/watch сохранять canonical URL в `source_urls`; близкие статьи разных изданий можно объединить в одну тему, сохранив все использованные ссылки.
