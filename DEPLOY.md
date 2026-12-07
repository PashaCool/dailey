# Деплой на GitHub Pages

Приложение статическое, поэтому GitHub Pages подходит без изменений кода.

## 1. Создать репозиторий на GitHub

- Зайдите на github.com и создайте репозиторий, например `muzh-v-kurse`.
- Публичный репозиторий — GitHub Pages бесплатен. Для приватного нужен платный план GitHub Pro; если приватность важна, лучше Cloudflare Pages.

## 2. Запушить код

В папке проекта:

```bash
git init
git add .
git commit -m "МУЖ В КУРСЕ: первая версия"
git branch -M main
git remote add origin https://github.com/ВАШ_ЛОГИН/muzh-v-kurse.git
git push -u origin main
```

Если git просит имя и почту:

```bash
git config user.name "Ваше Имя"
git config user.email "you@example.com"
```

## 3. Включить GitHub Pages

- В репозитории: Settings → Pages.
- Source: **Deploy from a branch**.
- Branch: **main**, folder: **/ (root)** → Save.
- Через 1–2 минуты сайт будет доступен:

```
https://ВАШ_ЛОГИН.github.io/muzh-v-kurse/
```

Открывать нужно именно с завершающим слэшем. Все пути в приложении относительные, поэтому работа под подпапкой `/muzh-v-kurse/` поддерживается.

## 4. Подключить к Telegram

1. Если бота ещё нет — у `@BotFather`: `/newbot`, получите токен.
2. Настройте кнопку меню:
   - `/mybots` → выберите бота;
   - **Bot Settings** → **Menu Button** → **Configure menu button**;
   - URL: `https://ВАШ_ЛОГИН.github.io/muzh-v-kurse/`;
   - Текст кнопки: например, `Календарь`.
3. Откройте бота в Telegram и нажмите кнопку — приложение откроется на весь экран.

Альтернатива для прямой ссылки на Mini App: у `@BotFather` команда `/newapp`.

## Важно

- Telegram требует **HTTPS** — GitHub Pages его даёт автоматически.
- `localhost` в Telegram не откроется: телефон не может достучаться до вашей машины.
- Данные сейчас хранятся в `localStorage` конкретного браузера/устройства. Для синхронизации между двумя телефонами нужен облачный бэкенд — это следующий шаг.
- После обновления кода просто сделайте `git push` в `main`, Pages пересоберётся сам.
