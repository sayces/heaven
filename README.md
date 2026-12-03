# Heaven — API и админка Seventeen

Публичный личный сайт и архив: статьи, стихи, несколько песен, профиль и
админ-панель с редактором страниц. Читать может любой, пишет и редактирует
только владелец.

Проект разделён на два репозитория:

| Репозиторий | Что внутри |
| --- | --- |
| `sayces/heaven` (этот) | Express API, админка, миграции, контракт OpenAPI, docs |
| `sayces/seventeen` | Публичный Astro-сайт: страницы, SEO, Метрика |

Сайт читает только `/api/v1/public/*`; админка — `/api/v1/auth/*` и
`/api/v1/admin/*`. Контракт живёт в [`docs/openapi.yaml`](docs/openapi.yaml);
ломающие изменения — только через `/api/v2` с обновлением обоих репозиториев.

Бэкенд — REST API на Node.js + Express 5, PostgreSQL, nginx. Публичная часть —
Astro в отдельном репозитории, админка — React + Vite с WYSIWYG-редактором
TipTap. Сайт живёт на домашнем сервере, а публичная точка входа —
`https://heaven.seventeen.ru` на VPS с HTTPS и туннелем NetBird: домашние
порты наружу не открываются.

## Статус

В этом репозитории пока учебный прототип: Express 5, ESM, TypeScript и
`UserModel` на массиве в памяти. Админка, PostgreSQL и медиа описаны в
техническом задании и ещё не реализованы. Публичный сайт будет в отдельном
репозитории `sayces/seventeen`.

| Документ | Что внутри |
| --- | --- |
| [`docs/SPEC.md`](docs/SPEC.md) | Техническое задание v2: архитектура, данные, API, медиа, Google Docs, хостинг, бэкапы, этапы |
| [`docs/PLAN.md`](docs/PLAN.md) | План разработки: этапы, задачи, критерии готовности, оценки, первые две недели |
| [`docs/openapi.yaml`](docs/openapi.yaml) | Контракт API v2 (OpenAPI 3.1) |
| [`src/app.docs.md`](src/app.docs.md) | Как устроен текущий прототип |
| [`AGENTS.md`](AGENTS.md) | Правила для агентов в этом репозитории |

## Что будет на сайте

| Раздел | Содержание |
| --- | --- |
| `/` | Главная: последние статьи, стихи, песни, профиль |
| `/about` | Профиль владельца |
| `/articles`, `/articles/:slug` | Статьи о жизни |
| `/poems`, `/poems/:slug` | Стихи |
| `/songs`, `/songs/:slug` | Песни: текст, аудио, обложка |
| `/search` | Поиск по опубликованному |
| `/admin` | Вход с паролем и 2FA, WYSIWYG-редактор, публикация, медиатека, импорт |

Публично доступны только опубликованные материалы: черновик отдаёт `404`,
чтобы не раскрывать его существование.

## Целевой стек

- **API:** Node.js 24 LTS, TypeScript, Express 5, слои
  `routes → controllers → services → repositories → db`.
- **БД:** PostgreSQL 17, Drizzle ORM, миграции Drizzle Kit.
- **Валидация:** Zod для тела, query и переменных окружения.
- **Публичный фронтенд:** Astro в репозитории `seventeen`; существующие
  React-компоненты из Vite подключаются через `@astrojs/react`. Статьи и
  стихи должны индексироваться.
- **Админка:** React + Vite SPA в этом репозитории, WYSIWYG на TipTap
  (ProseMirror), `X-Robots-Tag: noindex`.
- **Вход:** Argon2id + TOTP 2FA, серверные сессии в PostgreSQL, cookie `sid`.
  Админка доступна из любой сети.
- **Медиа:** локальный диск + nginx через `X-Accel-Redirect`, Range; аудио
  хранится в оригинале, для веба — MP3 192k через `ffmpeg`.
- **Google Docs:** приватный аккаунт, папка расшарена service account;
  Drive export HTML → `turndown` → Markdown, импорт создаёт только черновик.
- **Публичная точка:** `heaven.seventeen.ru`, VPS + nginx + Let's Encrypt,
  туннель NetBird к дому.
- **Аналитика:** Яндекс.Метрика только на публичных страницах.
- **Бэкап:** ежедневный `pg_dump` + еженедельный `restic` в S3-совместимый
  бакет.

Почему Express, а не Fastify/NestJS; почему Astro, а не SPA; почему
PostgreSQL, а не SQLite — в разделах 3–4 [`docs/SPEC.md`](docs/SPEC.md).

## Архитектура

```text
Интернет → heaven.seventeen.ru :443 (VPS, nginx, Let's Encrypt)
             ↓ NetBird
           домашний nginx
             ├── /            → Astro SSR (seventeen) → /api/v1/public/*
             ├── /admin/      → React SPA (heaven, TipTap)
             ├── /api/        → Express :5000 (heaven) → services → repositories → PostgreSQL
             └── /protected-media/ (internal) → media/ на диске

backup.timer → pg_dump (daily) + restic (weekly) → S3-совместимый бакет
```

Медиа не проходит через Node: API проверяет доступ и отдаёт
`X-Accel-Redirect`, файл отправляет nginx с поддержкой Range.

## Хранилище простыми словами

- **PostgreSQL** — тексты, связи, пользователи, настройки.
- **Локальный диск** — аудио и картинки; nginx отдаёт их быстро.
- **S3-бакет** — «сейф вне дома»: туда `restic` кладёт зашифрованные копии.
  Это не папка с mp3, а объектное хранилище по HTTP API.

**RPO** (Recovery Point Objective) — сколько последних правок допустимо
потерять. Для текста — 24 часа (ежедневный `pg_dump`), для медиа — 7 дней
(еженедельный `restic`). **WAL** — журнал изменений PostgreSQL; он позволяет
восстановиться на любую секунду, но для личного сайта в v2 не нужен.
Подробнее — раздел 10 и приложение A в [`docs/SPEC.md`](docs/SPEC.md).

## Текущий прототип

```bash
npm install
npm start
```

Сервер слушает `http://localhost:5000`.

```bash
curl localhost:5000/ping
# pong

curl localhost:5000/api/users
# [{"id":"1","name":"sasha","password":"1111"}]
```

Маршруты прототипа:

| Метод | Путь |
| --- | --- |
| `GET` | `/ping` |
| `GET` | `/api` |
| `POST` | `/api/users/create` |
| `GET` | `/api/users` |
| `GET` | `/api/users/:id` |
| `PUT` | `/api/users/:id` |
| `DELETE` | `/api/users/:id` |

Проверка типов и контракта:

```bash
npx tsc --noEmit
npx --yes @redocly/cli lint docs/openapi.yaml
```

Тестов, сборки и линта в прототипе пока нет; они появятся на этапах 1–9 из
[`docs/PLAN.md`](docs/PLAN.md). Не запускайте `node src/app.ts` напрямую:
алиас `@/*` разрешает `tsx`.

## Быстрый старт целевой версии

Появится после этапов 1–7; команды ниже — план, а не текущее состояние.

```bash
git clone git@github.com:sayces/heaven.git
git clone git@github.com:sayces/seventeen.git
cd heaven
cp .env.example .env
# заполнить DATABASE_URL, SESSION_SECRET, GOOGLE_SERVICE_ACCOUNT_JSON
docker compose up -d --build
curl -k https://heaven.seventeen.ru/health/ready
```

Compose собирает `web` из `../seventeen`, поэтому репозитории лежат рядом:
локально `~/Documents/heaven` и `~/Documents/seventeen`, на сервере
`/opt/heaven` и `/opt/seventeen`.

## Этапы

| Этап | Содержание |
| --- | --- |
| 0 | ТЗ, OpenAPI, README, заметка в Obsidian — **готово** |
| 1 | Конфиг, PostgreSQL, миграции, владелец, сессии, 2FA, ошибки, health |
| 2 | Страницы, ревизии, публикация, публичный API |
| 3 | Админка и WYSIWYG (TipTap) |
| 4 | Песни, тексты, медиа, `ffmpeg`, Range |
| 5 | Google Docs: приватная папка, импорт, синхронизация, конфликты |
| 6 | Публичный сайт в репозитории `seventeen` |
| 7 | VPS, NetBird, nginx, TLS, деплой двух репозиториев |
| 8 | Бэкапы, CI, мониторинг |
| 9 | Закалка и запуск |

Подробные задачи и критерии готовности — в [`docs/PLAN.md`](docs/PLAN.md).

## Лицензия

MIT.
