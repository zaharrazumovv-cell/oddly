# Уникум (ODDLY)

Русскоязычная игра на редкость ответов: дуэли, комнаты друзей и ежедневный выпуск.

## Стек
Next.js App Router, TypeScript strict, Tailwind CSS, Supabase PostgreSQL/Auth/Realtime, Vercel, Vitest.

## Локальный запуск
1. Node.js 22.x.
2. Скопировать `.env.example` в `.env.local` и заполнить Supabase credentials.
3. `npm install`
4. `npm run dev`
5. Проверки: `npm run typecheck`, `npm test`, `npm run build`.

## База данных
Используется существующий Supabase-проект Wishwell, ref `fyrrjkwkyzpgjeongzjx`. Миграция `20261212000100_oddly_core.sql` создаёт игровые таблицы `oddly_*`, включает RLS и закрывает прямой доступ клиентским ролям. Миграция `20261212000300_archive_wishwell.sql` перемещает прежние `needs`, `need_updates`, `audit_logs` и `profiles` в закрытую схему `wishwell_legacy` без удаления строк. Это обратимый cutover, а не DROP.

**Миграция в репозитории ещё не означает её применение в облачной БД.** Supabase API в этой сессии завершал запросы схемы по таймауту, поэтому применение обеих миграций и архивирование таблиц ещё не подтверждены. Повторить `list_migrations`, проверить схему и применить миграции после восстановления соединения.

## Секреты
`SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `CRON_SECRET` и `SESSION_SECRET` — только server-side. `SESSION_SECRET` должен содержать не менее 32 случайных символов. Не добавлять их в `NEXT_PUBLIC_*`.

## Текущие ограничения
Миграция и архитектурная база подготовлены, но удалённая БД пока не проверена/не обновлена. В Vercel заданы Supabase URL, publishable key, `SESSION_SECRET`; deployment protection отключена, Node.js 22 и регион функций FRA1. `SUPABASE_SERVICE_ROLE_KEY` пока не настроен: серверные API не смогут обращаться к закрытым таблицам до его добавления. Полноценный matchmaking, real-time присутствие и восстановление, daily publishing, Google/email Auth, админка, Gemini fallback, E2E и нагрузочный тест остаются следующими этапами. API отправки хода сейчас использует локальный пул ответов: неизвестные ответы безопасно уходят в pending-review и не выбивают игрока, пока Gemini-проверка не подключена. Начальная редкость — редакторская оценка, а не фактическое распределение ответов. Тест 50 одновременных матчей не запускался.
