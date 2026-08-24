# Content Radar

Content Radar — самостоятельный Codex-плагин для ручного редакционного радара по X, публичным Telegram-каналам, YouTube и сайтам. Он хранит источники, настройки и результаты локально, оценивает материалы по темам конкретного пользователя и не зависит от Obsidian.

В плагине три скилла:

- `$content-radar-setup` — пошаговая первоначальная настройка;
- `$content-radar-sources` — показать, добавить, убрать, включить, отключить или проверить источники;
- `$content-radar` — собрать радар за выбранный период.

## Требования

- Codex с поддержкой плагинов;
- Node.js 20+ и `npx` для запуска TypeScript-скриптов;
- внешний [ego (lite)](https://lite.ego.app/download) и команда `ego-browser` для сайтов и browser fallback;
- ключ [Social Fetch](https://www.socialfetch.dev/) для X, публичного Telegram и YouTube.

Сейчас ego (lite) официально доступен для macOS. Сам browser не входит в репозиторий Content Radar.

## Установка плагина

Подключите публичный marketplace и установите плагин:

```bash
codex plugin marketplace add abbnv/content-radar --ref main
codex plugin add content-radar@content-radar
```

После установки откройте новую задачу Codex, чтобы новые скиллы появились в контексте.

## Первоначальная настройка

Запустите:

```text
Use $content-radar-setup to configure Content Radar step by step.
```

Скилл последовательно:

1. проверит `ego-browser` и даст ссылку на установку, если команды нет;
2. объяснит, где получить Social Fetch key, и предложит безопасный скрытый ввод в терминале;
3. спросит: «На какие темы вам интересно получать контент?»;
4. запросит источники отдельно для X, Telegram, YouTube и сайтов — каждую площадку можно пропустить ответом «Пропустить»;
5. выполнит локальную диагностику, валидацию источников и бесплатные dry-run проверки;
6. предложит персональные правила скоринга и сохранит их только после подтверждения;
7. спросит период первого запуска: по умолчанию последние 7 дней, также можно указать число дней или даты начала и конца.

Интервалы больше 30 дней требуют отдельного подтверждения из-за возможного роста расхода credits.

Настройки сохраняются в `~/.config/content-radar/`. API key находится только в `.env` с правами `600`; команды `show` и `check` его не печатают.

## Основные запросы

```text
Use $content-radar to собери радар за последние 7 дней.
Use $content-radar to собери радар за 14 дней.
Use $content-radar to собери радар с 2026-08-01 по 2026-08-20.
Use $content-radar-sources to покажи мои источники.
Use $content-radar-sources to добавь @example в X.
Use $content-radar-sources to убери этот Telegram-канал.
Use $content-radar-sources to предложи источники по моим темам.
```

Добавление предложенных источников всегда требует подтверждения пользователя.

## Обновление

```bash
codex plugin marketplace upgrade content-radar
codex plugin add content-radar@content-radar
```

Затем откройте новую задачу Codex.

## Разработка и тесты

```bash
git clone https://github.com/abbnv/content-radar.git
cd content-radar
npm install
npm test
```

Plugin bundle находится в `plugins/content-radar/`, а marketplace-манифест — в `.agents/plugins/marketplace.json`. Версионируемые правила, шаблоны и runtime-скрипты находятся внутри плагина; пользовательские источники, профиль, секрет и результаты в Git не попадают.

## Лицензия

[MIT](LICENSE)
