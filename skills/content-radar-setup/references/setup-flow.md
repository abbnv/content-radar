# Пошаговая настройка Content Radar

Команды ниже запускать из установленного plugin directory, разрешив путь к соседнему `skills/content-radar/`. Не предполагать конкретный домашний каталог или путь автора плагина.

## 1. ego-browser

Проверить внешнюю команду:

```bash
command -v ego-browser
```

Если команды нет, объяснить, что browser не включён в плагин: не копировать его внутрь Content Radar. Открыть `https://lite.ego.app/`, установить ego lite для текущей ОС и попросить пользователя завершить first-run onboarding в приложении. Onboarding обычно регистрирует CLI в `~/.local/bin`.

Если команда всё ещё не найдена, проверить:

```bash
export PATH="$HOME/.local/bin:$PATH"
command -v ego-browser
```

После подтверждения пользователя выполнить минимальный тест:

```bash
ego-browser nodejs <<'EOF'
cliLog('ego-browser ready')
EOF
```

Продолжать только после строки `ego-browser ready`.

## 2. SOCIALFETCH_API_KEY

Объяснить: один SocialFetch key используется для X, публичного Telegram и YouTube. Не просить ключ в чат и не включать его в tool call, process arguments или logs.

Сначала инициализировать локальные файлы с placeholder, когда их ещё нет:

```bash
npx tsx skills/content-radar/scripts/config.ts init --topics "временно" --api-key replace_me
```

Затем попросить пользователя выполнить в своём терминале скрытый ввод:

```bash
read -s "SOCIALFETCH_API_KEY?SocialFetch API key: "; echo
umask 077
printf 'SOCIALFETCH_API_KEY=%s\n' "$SOCIALFETCH_API_KEY" > "$HOME/.config/content-radar/.env"
unset SOCIALFETCH_API_KEY
chmod 600 "$HOME/.config/content-radar/.env"
```

Не читать и не печатать значение обратно.

## 3. На какие темы вам интересно получать контент?

Задать ровно этот простой обязательный вопрос:

`На какие темы вам интересно получать контент? Можно ответить обычным текстом и перечислить несколько направлений.`

Сохранить ответ целиком в `profile.json.topics`. Не достраивать демографию, должности, географию или бизнес-модель, которых пользователь не называл.

## 4. X sources

Спросить:

`Пришлите ссылки на профили X или @handles. Можно несколько одним сообщением. Если аккаунтов в X нет, напишите «Пропустить».`

Для `Пропустить` выполнить `sources.ts skip x`. Иначе для каждого подтверждённого источника выполнить `sources.ts add x <source>`.

## 5. Telegram sources

Спросить:

`Пришлите ссылки t.me или названия публичных Telegram-каналов. Если источников в Telegram нет, напишите «Пропустить».`

Для `Пропустить` выполнить `sources.ts skip telegram`; иначе добавить каждый источник через `sources.ts add telegram <source>`.

## 6. YouTube sources

Спросить:

`Пришлите ссылки на YouTube-каналы или @handles. Если каналов в YouTube нет, напишите «Пропустить».`

Для `Пропустить` выполнить `sources.ts skip youtube`; иначе использовать `sources.ts add youtube <source>`.

## 7. Site sources

Спросить:

`Пришлите ссылки на главные страницы или нужные рубрики сайтов. Если сайтов нет, напишите «Пропустить».`

Для `Пропустить` выполнить `sources.ts skip site`; иначе использовать `sources.ts add site <url>`.

После четырёх площадок показать нормализованный список через `sources.ts list` и дать исправить ошибки до тестов.

## 8. config.ts check

Выполнить локальную диагностику:

```bash
npx tsx skills/content-radar/scripts/config.ts check
```

Она проверяет внешний browser, локальные файлы и наличие непустого key, но не делает network request и не раскрывает secret.

## 9. sources.ts validate

Выполнить:

```bash
npx tsx skills/content-radar/scripts/sources.ts validate
```

Каждая площадка должна иметь active source или явный `skipped: true`. Затем выполнить бесплатные SocialFetch dry-runs для площадок с active sources. Показать credit caps. Минимальный metered test разрешён только после точного подтверждения пользователя и выполняется один раз.

## 10. scoring

На основе ответа `topics` предложить короткий черновик:

- сильное прямое попадание в topics;
- допустимые смежные темы;
- очевидные исключения только из слов пользователя;
- дополнительные custom rules, если пользователь их назвал.

Показать черновик простыми фразами и спросить, принять ли его или изменить. После подтверждения сохранить `topics`, `positive_signals`, `exclusions` и `custom_rules` атомарно:

```bash
npx tsx skills/content-radar/scripts/profile.ts set \
  --topics "<ответ пользователя>" \
  --positive-signals-json '["<signal>"]' \
  --exclusions-json '["<exclusion>"]' \
  --custom-rules-json '["<rule>"]'
```

Передавать валидные JSON arrays; если список пуст, использовать `[]`. Не менять scoring молча.

## 11. За какой период

Спросить:

`За какой период собрать первый радар? По умолчанию — последние 7 дней. Можно указать количество дней или даты начала и конца.`

Преобразовать ответ в `--days N` либо `--start ISO --end ISO`. Для интервала больше 30 дней отдельно объяснить возможный рост credits и запросить подтверждение `--confirm-long-period N`.

Показать итог без секретов и предложить первый запуск.
