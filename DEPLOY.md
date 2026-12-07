# Деплой на GitHub Pages

Приложение статическое, поэтому GitHub Pages подходит без изменений кода.

## Текущий адрес

- Репозиторий: https://github.com/PashaCool/dailey
- Сайт: https://pashacool.github.io/dailey/
- Ветка: `main`, папка `/ (root)`, Source: **Deploy from a branch**

## Обновить приложение

```bash
git add .
git commit -m "описание изменений"
git push
```

Pages пересоберётся сам за 1-2 минуты. Если изменения не видны — обновите страницу с очисткой кеша.

## Новый репозиторий с нуля

1. Создайте репозиторий на github.com, например `care-calendar`.
2. Публичный репозиторий — GitHub Pages бесплатен. Для приватного нужен платный план GitHub Pro; если приватность важна, лучше Cloudflare Pages.
3. Запушьте код:

```bash
git init
git add .
git commit -m "календарь: первая версия"
git branch -M main
git remote add origin https://github.com/ВАШ_ЛОГИН/care-calendar.git
git push -u origin main
```

4. Settings → Pages → Source: **Deploy from a branch** → Branch: **main**, folder **/ (root)** → Save.
5. Через 1-2 минуты сайт будет доступен:

```
https://ВАШ_ЛОГИН.github.io/care-calendar/
```

Открывать нужно именно с завершающим слэшем. Все пути в приложении относительные, поэтому работа под подпапкой поддерживается.

## Подключить к Telegram

1. Если бота ещё нет — у `@BotFather`: `/newbot`, получите токен.
2. Настройте кнопку меню:
   - `/mybots` → выберите бота;
   - **Bot Settings** → **Menu Button** → **Configure menu button**;
   - URL: `https://pashacool.github.io/dailey/`;
   - Текст кнопки: например, `Календарь`.
3. Откройте бота в Telegram и нажмите кнопку — приложение откроется на весь экран.

Альтернатива для прямой ссылки на Mini App: у `@BotFather` команда `/newapp`.

## Важно

- Telegram требует **HTTPS** — GitHub Pages его даёт автоматически.
- `localhost` в Telegram не откроется: телефон не может достучаться до вашей машины.
- Данные сейчас хранятся в `localStorage` конкретного браузера/устройства. Для синхронизации между двумя телефонами нужен облачный бэкенд — это следующий шаг.
