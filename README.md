# Уникум (ODDLY)

Русскоязычная игра на редкость ответов: дуэли, комнаты друзей и ежедневный выпуск.

## Стек
Next.js App Router, TypeScript strict, Tailwind CSS, Supabase PostgreSQL/Auth/Realtime, Vercel, Vitest.

## Локальный запуск
1. Node.js 20.9+.
2. Скопировать `.env.example` в `.env.local` и заполнить Supabase credentials.
3. `npm install`
4. `npm run dev`
5. Проверки: `npm run typecheck`, `npm test`, `npm run build`.

## База данных
Используется существующий Supabase-проект Wishwell, ref `fyrrjkwkyzpgjeongzjx`. Миграция `supabase/migrations/20261212000100_oddly_core.sql` создаёт таблицы `oddly_*`, включает RLS и закрывает прямой доступ клиентским ролям. Старые таблицы Wishwell пока сохранены, чтобы cutover был обратимым.

**Миграция в репозитории ещё не означает её применение в облачной БД.** В ходе работ Supabase API завершал запросы схемы по таймауту. Необходимо повторно проверить таблицы и применить миграцию после восстановления соединения.

## Секреты
`SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY` и `CRON_SECRET` — только server-side. Не добавлять их в `NEXT_PUBLIC_*`.

## Текущие ограничения
Миграция и архитектурная база подготовлены, но удалённая БД пока не проверена/не обновлена. Matchmaking, реальные realtime-комнаты, daily publishing, полноценная авторизация, админка, Gemini fallback и E2E остаются следующими этапами. Начальная редкость — редакторская оценка, а не фактическое распределение ответов. Тест 50 одновременных матчей не запускался.
