# Browser fallback для X

Использовать ego-browser только после одного подтверждённого SocialFetch-run. Не повторять metered запрос ради исправления coverage.

## Маршрутизация

Передать в fallback все handles, для которых primary coverage имеет `not_found`, `error` или `capped`, независимо от reason. Это включает `ambiguous_empty_page`, `ambiguous_timeline_order`, `temporarily_unavailable`, timeout и network failure. Источники со статусом `complete` браузером не открывать.

Получить маршрут из приватного staging checkpoint:

```sh
scripts/checkpoint.ts read x | scripts/x/hybrid.ts route
```

## Проход по аккаунту

Следовать skill `ego-browser`: работать через `ego-browser nodejs <<'EOF'`, переиспользовать один task space в рамках run и закрыть его отдельным финальным heredoc после подтверждённого результата.

Для каждого handle:

1. Открыть `https://x.com/<handle>` и дождаться timeline.
2. Извлекать из `article` tweet ID, canonical status URL, author, `time[datetime]`, видимый текст и доступные reply/repost/like/view metrics. Replies и посты других авторов не принимать в основной корпус.
3. Дедуплицировать накопленное по tweet ID после каждого шага.
4. Скроллить максимум 20 раз или 60 секунд на аккаунт — что наступит раньше. Проверять elapsed time до и после ожидания/скролла.
5. Остановиться как `complete_browser`, если найден неприкреплённый пост старше UTC cutoff или явный конец timeline. `pinned` tweet можно принять, если он попадает в окно, но pinned tweet не устанавливает cutoff и не доказывает полноту окна.
6. При лимите времени/скроллов или нефатальном сбое сохранить все уже найденные пригодные tweets как `partial_browser`; они подлежат скорингу.

Logout, login wall, challenge/captcha, rate limit, отсутствующий tweet DOM и **user takeover** не считать пустой лентой. Если пригодные tweets уже собраны — это `partial_browser`; если нет — `error_both`. Профиль, который нормально загрузился, но не дал пригодных публикаций, получает `empty_browser`.

## Приватный manifest

Не печатать полный корпус в чат или run log. Внутри ego-browser heredoc записать manifest через Node `fs` в уникальный файл под `~/.config/content-radar/checkpoints/browser-x/`, создать каталог с mode `700`, файл с mode `600`, а через `cliLog` вернуть только receipt с путём, числом аккаунтов и tweets. Manifest имеет форму:

```json
{
  "provider": "ego-browser",
  "period": { "start": "ISO", "end": "ISO" },
  "coverage": [
    {
      "handle": "example",
      "status": "partial_browser",
      "reason": "scroll_limit",
      "scrolls": 20,
      "elapsed_ms": 42000,
      "received": 12,
      "accepted": 9
    }
  ],
  "tweets": []
}
```

Каждый tweet должен соответствовать нормализованной SocialFetch-схеме: `id`, `author`, `url`, `published_at`, `text`, `metrics`, `thread_context`. Затем собрать и атомарно повысить checkpoint:

```sh
scripts/checkpoint.ts read x \
  | scripts/x/hybrid.ts merge <private-browser-manifest.json> \
  | scripts/checkpoint.ts replace x
```

`replace` сначала записывает hybrid checkpoint, затем удаляет старый SocialFetch staging. После успешного merge удалить отдельный browser manifest. При сбое оставить staging для безопасного resume без повторного SocialFetch.
