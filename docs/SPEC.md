# Техническое задание — Seventeen

**Статус:** черновик v2 · 2026-11-30
**Репозитории:** `sayces/heaven` (API + админка), `sayces/seventeen` (публичный сайт)
**Связанные документы:** [`docs/PLAN.md`](./PLAN.md), [`docs/openapi.yaml`](./openapi.yaml), [`README.md`](../README.md), [`src/app.docs.md`](../src/app.docs.md)

## 1. Назначение

Seventeen — **публичный личный сайт** и архив: статьи, стихи, несколько песен,
профиль, поиск и админ-панель с редактором страниц. Читать сайт может любой;
пишет и редактирует только владелец.

Проект разделён на два репозитория: **`seventeen`** — публичный Astro-сайт,
**`heaven`** — Express API, админка и контракт OpenAPI. Сайт читает только
`/api/v1/public/*`; админка — `/api/v1/auth/*` и `/api/v1/admin/*`.

Сайт живёт на домашнем сервере (PostgreSQL, Express, nginx), но имеет
публичную точку входа в интернете. Домашние порты наружу не открываются:
публичный VPS принимает HTTPS и проксирует запросы к дому через NetBird.

### 1.1. Цели v2

- Публичные страницы: главная, профиль, статьи, стихи, песни, поиск.
- Админ-панель: вход с паролем и 2FA, WYSIWYG-редактор страниц,
  публикация, история версий, медиатека, настройки сайта.
- Песни: до 20 штук, много форматов на входе, публичная музыкальная
  библиотека с проигрыванием в браузере.
- Импорт стихов и статей из Google Docs: получить документ, сохранить
  Markdown-снимок, создать черновик, синхронизировать вручную.
- SEO: человекопонятные URL, метатеги, Open Graph, sitemap, RSS, SSR/SSG.
- Публичный HTTPS на `heaven.seventeen.ru`, защита админки, резервное
  копирование, Яндекс.Метрика.
- Понятная эксплуатация: один домашний сервер, один VPS, Docker Compose.

### 1.2. Вне рамок v2

- Регистрация читателей, комментарии, лайки, подписки.
- Магазин, оплата, бронирование.
- Мобильное приложение.
- Мультиязычность интерфейса (контент может быть на разных языках).
- Совместное редактирование и роли кроме владельца.
- WAL-архивация и point-in-time recovery (объяснение — в приложении A).
- Собственный видеохостинг и транскодирование видео.

## 2. Текущее состояние

`heaven` — учебный прототип Express 5 с `UserModel` в памяти. Он остаётся
основой для API, но пользовательская модель заменяется на одного владельца,
а вместо массива появляются PostgreSQL, страницы, песни и медиа.

| Есть | Останется | Заменится |
| --- | --- | --- |
| Express 5, ESM, TypeScript | да | — |
| `@/*` → `src/*`, `tsx` в разработке | да | production-сборка |
| Router → Controller → Model | схема | Model → service + repository |
| `UserModel` в памяти | нет | PostgreSQL + Drizzle |
| `/api/users` | нет | `/api/v1/auth/*`, `/api/v1/admin/*` |
| Ручной CORS | частично | same-origin, CORS только для dev |
| Нет тестов, миграций, `.env` | нет | Vitest, Drizzle Kit, Zod |

## 3. Ключевые решения

| Решение | Выбор | Почему | Альтернатива |
| --- | --- | --- | --- |
| API | Express 5 + TypeScript | Уже есть, огромная экосистема; для личного сайта хватает | Fastify/NestJS — миграция не окупается |
| Архитектура | MVC + service + repository | Публикация, медиа и импорт — транзакции, им тесно в модели | Чистый MVC — слишком грубо |
| БД | PostgreSQL 17 | FTS, `pg_trgm`, уже спланирован LXC 500 | SQLite — проще, но хуже для поиска и роста |
| ORM | Drizzle + `pg` | SQL виден, лёгкий runtime, миграции | Prisma — тяжелее, прячет SQL |
| Валидация | Zod | Один источник типов для API, форм и env | ручные проверки |
| Публичный фронтенд | Astro + существующие Vite/React-компоненты | Статьи и стихи должны индексироваться; React-компоненты переиспользуются через `@astrojs/react` | Next.js — тоже хорошо, если нужен React везде; Vite SPA — плохо для SEO |
| Админка | React + Vite SPA, TipTap | Формы, WYSIWYG, загрузка файлов; SEO не нужен | Astro-острова — меньше кода, но менее привычно |
| Публичная точка | VPS + nginx + Let's Encrypt + NetBird | Нет открытых портов дома, стабильный российский IP | Cloudflare Tunnel — проще, но доступность в РФ нестабильна |
| Вход | Пароль + TOTP 2FA, админка доступна из любой сети | Владелец заходит с любого устройства; 2FA обязательна | VPN-only — неудобно; passkey — позже |
| Контент | WYSIWYG (TipTap) + Markdown-хранение + ревизии | Удобно писать, но данные остаются переносимыми | Чистый HTML — риск XSS и сложнее импорт |
| Песни | Отдельная сущность + медиа | У песни есть аудио, обложка, текст | Делать песню просто страницей — теряется структура |
| Аудио | Оригинал + ffmpeg → MP3 192k | Браузеры не играют все форматы одинаково | Только оригиналы — часть файлов не откроется |
| Google Docs | Приватный аккаунт, папка расшарена service account | Документы остаются приватными, доступ только на чтение | OAuth — refresh-токены в testing-режиме живут 7 дней; публичные ссылки — ненадёжно |
| Медиа | Локальный диск + nginx | 20 песен и картинки — мало; S3 не нужен для live | S3/CDN — позже, при росте трафика |
| Бэкап | `pg_dump` ежедневно + restic еженедельно → S3 | RPO 24 часа для текста, 7 дней для медиа | WAL/PITR — лишняя сложность для v2 |
| Аналитика | Яндекс.Метрика | Владелец уже пользуется; счётчик в настройках | Plausible — платно; без аналитики — нельзя понять аудиторию |
| Тесты | Vitest + Supertest + Playwright | ESM, быстро, E2E на вход с 2FA и публикацию | Jest — больше настройки |

> **Главная рекомендация.** Не делать публичный сайт на чистом Vite SPA:
> статьи и стихи плохо индексируются. Публичная часть — Astro, существующие
> React-компоненты подключаются как острова; админка остаётся Vite SPA, API —
> Express. Это три понятные части, а не один комбайн.

## 4. Архитектура

### 4.1. Компоненты

```mermaid
flowchart LR
    U["Читатель"] --> V["VPS<br/>nginx :443<br/>Let's Encrypt"]
    A["Владелец<br/>/admin"] --> V
    V -->|"NetBird"| H["Домашний nginx"]
    H -->|"/"| F["Astro SSR<br/>seventeen"]
    H -->|"/api/v1/public/"| P["Express API"]
    H -->|"/api/v1/admin/"| P
    P --> S["services"]
    S --> R["repositories"]
    R --> DB[("PostgreSQL 17")]
    P --> M[("media/<br/>диск")]
    G["Google Docs API"] --> I["import worker"]
    I --> S
    B["backup.timer<br/>pg_dump + restic"] --> DB
    B --> M
    B --> O[("S3-бакет")]
```

### 4.2. Три части и два репозитория

| Часть | Репозиторий | Где работает | Отвечает за |
| --- | --- | --- | --- |
| Публичный сайт | `seventeen` | VPS или домашний nginx, Astro SSR | Страницы, SEO, sitemap, RSS |
| Админка | `heaven` | `/admin`, React SPA | Вход, редактор, публикация, медиа, импорт |
| API | `heaven` | домашний Express | Данные, права, медиа, Google Docs, бэкапы |

Публичный сайт и админка — разные bundle и разные репозитории. Админка не
попадает в sitemap и не индексируется (`X-Robots-Tag: noindex`). Контракт
живёт в `heaven/docs/openapi.yaml`; сайт обновляется в том же релизном окне,
что и API.

### 4.3. Слои API

| Слой | Где | Ответственность | Не должен |
| --- | --- | --- | --- |
| Маршрут | `src/routes/` | Путь, метод, middleware, контроллер | Бизнес-логика |
| Middleware | `src/middlewares/` | Сессия, 2FA, валидация, лимиты, ошибки | Ходить в БД за доменом |
| Контроллер | `src/controllers/` | Разобрать запрос, вызвать сервис, статус и JSON | SQL и файловая система |
| Сервис | `src/services/` | Правила, транзакции, публикация, импорт | HTTP-ответ |
| Репозиторий | `src/repositories/` | SQL через Drizzle, маппинг | Решать, можно ли публиковать |
| Схема БД | `src/db/schema/` | Таблицы, связи, индексы | Запросы |
| Библиотеки | `src/lib/` | Медиа, ffmpeg, Markdown, Google, пароли | Зависеть от `req`/`res` |
| Конфиг | `src/config/` | `.env` через Zod | Читать `process.env` по коду |

Правило зависимостей: `routes → controllers → services → repositories → db`.
`lib` может использовать кто угодно, но сам не импортирует слои приложения.

### 4.4. Целевая структура

API и админка — в `heaven`:

```text
src/
├── app.ts                 # сборка Express-приложения, без listen
├── server.ts              # listen, graceful shutdown
├── config/env.ts          # zod-схема окружения
├── db/
│   ├── client.ts
│   ├── migrate.ts
│   └── schema/            # users, pages, songs, media, google, settings
├── routes/
│   ├── public.routes.ts   # /api/v1/public
│   ├── auth.routes.ts     # /api/v1/auth
│   ├── admin.routes.ts    # /api/v1/admin
│   └── health.routes.ts
├── controllers/
├── services/
│   ├── page.service.ts
│   ├── song.service.ts
│   ├── media.service.ts
│   ├── google-docs.service.ts
│   └── settings.service.ts
├── repositories/
├── middlewares/
│   ├── auth.ts
│   ├── require2fa.ts
│   ├── validate.ts
│   ├── error.ts
│   └── rateLimit.ts
├── lib/
│   ├── markdown.ts        # marked + sanitize-html
│   ├── audio.ts           # ffmpeg, probe
│   ├── image.ts           # sharp
│   ├── google.ts          # Drive export, turndown
│   ├── password.ts        # argon2id
│   └── totp.ts
└── types/

admin/                     # Vite + React SPA, кладётся в /admin
├── src/pages/
├── src/components/
└── src/lib/
```

Публичный сайт — отдельный репозиторий `seventeen`:

```text
seventeen/
├── src/pages/             # /, /articles, /poems, /songs, /search
├── src/layouts/
├── src/components/
├── src/lib/api.ts         # клиент /api/v1/public/*
├── Dockerfile
└── astro.config.mjs
```

### 4.5. Почему не всё в Next.js

Next.js может отдать и сайт, и API, но вы уже начали Express и хотите MVC.
Разделение даёт понятные границы: API можно тестировать отдельно, админку
менять без пересборки публичного сайта, а `seventeen` деплоится независимо.
Если позже захочется один фреймворк, API можно перенести, но это не требуется
для v2.

### 4.6. Frontend: Astro и существующий Vite-код

- `seventeen` — отдельный репозиторий с публичным Astro-сайтом: страницы,
  layout, sitemap, RSS.
- `admin/` — в репозитории `heaven`: Vite + React SPA, формы, TipTap,
  загрузка файлов; собирается в `/admin`.
- Существующие React-компоненты из Vite-проекта переиспользуются в Astro
  через `@astrojs/react`. Astro сам построен на Vite, поэтому плагины и
  алиасы в целом совместимы.
- Общими остаются контракт API и небольшие утилиты; тяжёлый UI-код не
  тащится из админки в публичный bundle.
- В v2 выбран **SSR** (`@astrojs/node`): не нужно пересобирать сайт при
  каждой публикации. Nginx кэширует HTML 60 секунд; при <100 страницах
  этого достаточно. Переход на SSG возможен без смены API.

## 5. Функциональные требования

### 5.1. Публичный сайт

Страницы:

| URL | Что |
| --- | --- |
| `/` | Главная: последние статьи, стихи, песни, профиль |
| `/about` | Профиль владельца |
| `/articles` | Список статей |
| `/articles/:slug` | Статья |
| `/poems` | Список стихов |
| `/poems/:slug` | Стихотворение |
| `/songs` | Список песен |
| `/songs/:slug` | Песня: текст, аудио, обложка |
| `/search?q=` | Поиск по опубликованному |
| `/sitemap.xml` | Sitemap |
| `/robots.txt` | Robots |
| `/rss.xml` | RSS статей и стихов |

Правила:

- Публично доступны только `published` страницы и песни. Черновик отдаёт
  `404`, а не `403`: не раскрываем существование.
- Публичный API не требует входа и не возвращает черновики, заметки,
  служебные поля и оригиналы аудио.
- Публичные страницы кэшируются на VPS/nginx на 60 секунд; при публикации
  кэш сбрасывается.
- SEO: уникальный `title`, `description`, canonical, Open Graph, Twitter
  Card, JSON-LD (`Article`/`CreativeWork`), sitemap, RSS.
- Публичный сайт — Astro SSR: HTML генерируется на запросе, nginx кэширует
  его 60 секунд. Пересборка при публикации не нужна; для <100 страниц
  скорость достаточная.
- 404 и 500 — человеческие страницы, не JSON.

### 5.2. Админ-панель

Вход:

- Email + пароль, затем TOTP-код (Google Authenticator, Aegis, 1Password).
- Пароль — Argon2id; TOTP-секрет — зашифрован в БД; recovery-коды —
  хэшированы, показываются один раз.
- Сессия — серверная, cookie `sid` (`HttpOnly`, `Secure`, `SameSite=Lax`),
  30 дней, продление при активности.
- Rate limit: 5 попыток входа за 15 минут на IP, затем блокировка с
  `Retry-After`.
- Выход уничтожает сессию; смена пароля — через CLI или админку с повторным
  паролем.
- `/admin` и `/api/v1/admin/*` доступны из любой сети: владелец входит со
  своего устройства по паролю и TOTP. VPN не требуется; опционально можно
  включить allowlist по IP, но это не замена 2FA.

Разделы:

| Раздел | Возможности |
| --- | --- |
| Дашборд | Черновики, последние публикации, размер медиа, статус бэкапа |
| Страницы | Список, фильтр по типу/статусу, создание, редактирование |
| Редактор | WYSIWYG, изображения, ссылки, slug, аннотация, обложка, теги, SEO |
| Ревизии | История, просмотр, восстановление |
| Песни | Метаданные, текст, аудио, обложка, публикация |
| Медиатека | Загрузка, alt/caption, замена, удаление |
| Google Docs | Импорт, список источников, синхронизация, конфликты |
| Настройки | Название сайта, профиль, соцсети, SEO, счётчик Метрики |
| Бэкапы | Последние запуски, ошибки, ручной запуск — только CLI |

Редактор:

- WYSIWYG на **TipTap** (ProseMirror): заголовки, списки, цитаты, ссылки,
  изображения, таблицы, код, разделители. Панель инструментов и горячие
  клавиши; отдельный предпросмотр не нужен — редактор и есть предпросмотр.
- Каноническое хранение — **Markdown** (`bodyMarkdown`), который TipTap
  сериализует через `tiptap-markdown`. Это сохраняет переносимость, ревизии
  и импорт из Google Docs; HTML генерируется на сервере при отдаче.
- Вставка из Google Docs/Word очищается: снимаются inline-стили, шрифты и
  цвета, остаются семантические теги. Загрузка картинки из буфера создаёт
  медиа-запись.
- Автосохранение черновика раз в 30 секунд; явное «Сохранить» и
  «Опубликовать».
- Публикация создаёт ревизию и ставит `publishedAt`; повторная публикация
  создаёт новую ревизию.
- Восстановление ревизии создаёт новый черновик с её содержимым, а не
  перезаписывает историю.
- Slug генерируется из заголовка (транслитерация для русского), editable;
  уникален в пределах типа.
- Удаление — мягкое (`deletedAt`), восстановление — из админки.

### 5.3. Песни и аудио

- Не более 20 песен; это не стриминговый сервис, а публичная музыкальная
  библиотека личной коллекции.
- Поддерживаемые форматы на входе: `mp3`, `m4a`/`aac`, `ogg`/`opus`, `wav`,
  `flac`, `aiff`. Оригинал сохраняется.
- Для веба генерируется MP3 192 kbps (универсально) и, опционально, Opus
  96 kbps. Публично отдаётся веб-версия; оригинал доступен только админу.
- `ffmpeg` запускается в фоне (очередь с concurrency 1). Статус:
  `processing` → `ready` / `failed`; при рестарте `processing` перезапускается.
- Метаданные: длительность, битрейт, sample rate, каналы, размер, SHA-256.
- Обложка — изображение, `sharp` делает миниатюры.
- Текст песни хранится отдельно; история версий — как у страниц, но проще:
  `lyrics_versions` с номером и снимком.
- Публичная страница песни: обложка, название, исполнитель, год, текст,
  `<audio>` с веб-версией и скачивание MP3. Оригиналы FLAC/WAV в v2 публично
  не отдаются; если понадобится — отдельный флаг песни.

### 5.4. Google Docs

Задача: стихи и статьи удобно писать в Google Docs, а на сайте получать
готовую страницу.

- Доступ: **приватный Google-аккаунт**. Создаётся папка `Seventeen`, в неё
  складываются документы; папка расшаривается на email сервисного аккаунта
  с правом «Читатель». Документы остаются приватными, публичных ссылок нет.
  Включены Docs API и Drive API, scope — только чтение.
- Импорт: админ вставляет ссылку или ID документа, выбирает тип
  (`poem`/`article`) и подтверждает.
- Сервер: Drive API `files.export` в HTML → `turndown` в Markdown; заголовок
  и ссылки сохраняются; HTML санитизируется.
- Создаётся **черновик** страницы; публикация — только вручную.
- Повторная синхронизация: если документ изменился (`modifiedTime` /
  `revisionId`), создаётся новая ревизия черновика; опубликованная версия
  не меняется без подтверждения.
- Конфликт: если страница правилась в админке после импорта, показать diff и
  предложить «взять из Google» / «оставить локально».
- Изображения из документа: в v2 импортируются как ссылки; скачивание и
  перезаливка в медиатеку — v2.1.
- Секреты: JSON service account в `.env`/секрете, не в Git.
- Google Drive владельца — источник документов и его личная копия, но **не**
  бэкап приложения. Бэкап БД и медиа делает restic; опционально его можно
  отправить в Drive через `rclone`, но это отдельная настройка.
- Ограничения: Google API может быть недоступен из РФ; импорт — ручная
  операция, ошибка не ломает сайт.

### 5.5. Поиск

- PostgreSQL FTS: `websearch_to_tsquery('simple', q)` + `ts_rank_cd`.
- Для коротких запросов и опечаток — `pg_trgm`/`ILIKE`.
- Поиск по страницам (title, excerpt, body) и песням (title, lyrics).
- Публичный поиск — только `published`; админский — всё, с фильтром.
- Сниппеты — `ts_headline`, Markdown-разметка удаляется.

### 5.6. Медиа

- Изображения: `jpeg`, `png`, `webp`, `avif`, `gif`; до 20 МБ.
- Аудио: до 200 МБ на файл (FLAC/WAV бывают большими); до 20 песен.
- Видео в v2 нет.
- Изображения: оригинал + 320 px thumb + 1280 px preview (WebP).
- Публичные медиа: `Cache-Control: public, max-age=31536000, immutable`,
  Range, ETag.
- Черновые медиа: только админ, `private, no-store`.
- Осиротевшие файлы удаляются еженедельным GC.

### 5.7. Профиль и настройки

- Профиль — страница `kind=page`, slug `about`, либо блок в `site_settings`.
  Рекомендуется страница: её можно редактировать как обычный текст.
- `site_settings`: название сайта, описание, аватар, соцсети, SEO по
  умолчанию, контактный email (если нужен), номер счётчика Яндекс.Метрики.
- Яндекс.Метрика: счётчик вставляется только на публичных страницах, не в
  админке. ID хранится в настройках, не в коде. CSP разрешает только
  `mc.yandex.ru` и `yandex.ru`; включена политика конфиденциальности
  (`/privacy`) и уведомление о cookie.
- Настройки читаются публичным `GET /public/site`; `analyticsId` отдаётся,
  только если счётчик включён.

### 5.8. Критерии приёмки v2

- [ ] `https://heaven.seventeen.ru` открывается по HTTPS с телефона и ноутбука.
- [ ] Черновик не виден публично: прямой URL отдаёт `404`.
- [ ] Владелец входит с паролем и TOTP из любой сети; без 2FA админка
      недоступна.
- [ ] Статья создаётся в WYSIWYG, публикуется, открывается по URL; ревизия
      восстанавливается.
- [ ] Импорт Google Docs создаёт черновик; повторный импорт не перезаписывает
      опубликованную страницу без подтверждения.
- [ ] Загрузка FLAC/WAV/M4A/Mp3 → веб-версия играет в Chrome/Safari/Firefox.
- [ ] Аудио отдаётся с `Accept-Ranges: bytes`, `206` на Range.
- [ ] Sitemap, robots, RSS и meta-теги отдают корректные URL.
- [ ] Яндекс.Метрика считает визиты; админка не попадает в статистику.
- [ ] `pg_dump` ежедневно, restic еженедельно; восстановление проверено.
- [ ] `npm run typecheck`, `npm test`, `npm run build` проходят в CI.

## 6. Модель данных

### 6.1. Связи

```mermaid
erDiagram
    users ||--o{ pages : "author"
    users ||--o{ sessions : "owns"
    pages ||--o{ page_revisions : "has"
    pages ||--o{ page_tags : "tagged"
    tags ||--o{ page_tags : "labels"
    songs ||--o{ song_tags : "tagged"
    tags ||--o{ song_tags : "labels"
    songs ||--o{ lyrics_versions : "has"
    songs ||--o{ media_assets : "attaches"
    pages ||--o{ media_assets : "cover"
    google_docs_sources ||--o| pages : "imports"
    users ||--o{ backup_runs : "triggers"
```

### 6.2. Таблицы

Идентификаторы — `uuid` с `gen_random_uuid()`. Время — `timestamptz` UTC.
`created_at`/`updated_at` есть у `users`, `pages`, `songs`, `artists`,
`tags`, `media_assets`; у ревизий — `created_at`; у `backup_runs` —
`started_at`/`finished_at`.

**`users`**

| Колонка | Тип | Ограничение |
| --- | --- | --- |
| `id` | uuid | PK |
| `email` | text | NOT NULL, UNIQUE (lower) |
| `password_hash` | text | NOT NULL, Argon2id |
| `display_name` | text | NOT NULL |
| `role` | text | NOT NULL, `owner` |
| `totp_secret_enc` | text | NULL, зашифрован |
| `totp_enabled` | boolean | NOT NULL, default false |
| `recovery_codes_hash` | text[] | NULL, хэши |
| timestamps | timestamptz | NOT NULL |

**`pages`**

| Колонка | Тип | Ограничение |
| --- | --- | --- |
| `id` | uuid | PK |
| `kind` | text | NOT NULL, `article` / `poem` / `page` |
| `slug` | text | NOT NULL, `[a-z0-9-]`, уникален в `(kind)` |
| `title` | text | NOT NULL, 1–200 |
| `excerpt` | text | NULL, до 500 |
| `body_md` | text | NOT NULL, Markdown |
| `body_text` | text | NOT NULL, plain text для поиска |
| `status` | text | `draft` / `published` / `archived` |
| `published_at` | timestamptz | NULL |
| `author_id` | uuid | FK → `users.id` |
| `cover_media_id` | uuid | FK → `media_assets.id` ON DELETE SET NULL |
| `seo_title` | text | NULL |
| `seo_description` | text | NULL |
| `og_image_media_id` | uuid | FK → `media_assets.id` ON DELETE SET NULL |
| `version` | integer | NOT NULL, default 1 |
| `deleted_at` | timestamptz | NULL |
| timestamps | timestamptz | NOT NULL |

Индексы:

- unique `(kind, slug)` partial `WHERE deleted_at IS NULL`.
- `(status, published_at DESC)` partial `WHERE status = 'published'`.
- GIN `search_vector` по `title`, `excerpt`, `body_text`.
- GIN `gin_trgm_ops` по `title`, `body_text`.
- `(author_id)`, `(deleted_at)`.

`search_vector`:

```sql
to_tsvector('simple',
  coalesce(title, '') || ' ' ||
  coalesce(excerpt, '') || ' ' ||
  coalesce(body_text, ''))
```

**`page_revisions`**

| Колонка | Тип | Ограничение |
| --- | --- | --- |
| `id` | uuid | PK |
| `page_id` | uuid | FK → `pages.id` ON DELETE CASCADE |
| `version_no` | integer | NOT NULL, `> 0` |
| `title` | text | NOT NULL |
| `body_md` | text | NOT NULL |
| `note` | text | NULL |
| `created_at` | timestamptz | NOT NULL |

Уникальность `(page_id, version_no)`; индекс `(page_id, version_no DESC)`.

**`songs`**

| Колонка | Тип | Ограничение |
| --- | --- | --- |
| `id` | uuid | PK |
| `slug` | text | NOT NULL, UNIQUE, `[a-z0-9-]` |
| `title` | text | NOT NULL |
| `artist_id` | uuid | FK → `artists.id` ON DELETE SET NULL |
| `album` | text | NULL |
| `release_year` | smallint | NULL, 1900–2100 |
| `language` | text | NOT NULL, default `ru` |
| `status` | text | `draft` / `published` / `archived` |
| `description` | text | NULL |
| `lyrics` | text | NOT NULL, default `''` |
| `cover_media_id` | uuid | FK → `media_assets.id` ON DELETE SET NULL |
| `published_at` | timestamptz | NULL |
| `version` | integer | NOT NULL, default 1 |
| `deleted_at` | timestamptz | NULL |
| timestamps | timestamptz | NOT NULL |

Индексы: `(status, published_at DESC)`, GIN `search_vector` по `title` и
`lyrics`, `(artist_id)`, `(deleted_at)`.

**`lyrics_versions`** — как в v1: `song_id`, `version_no`, `body`, `note`,
`created_at`; unique `(song_id, version_no)`.

**`artists` / `tags` / `page_tags` / `song_tags`**

- `artists`: `id`, `name`, `sort_name`, `notes`, timestamps; unique
  `lower(name)`.
- `tags`: `id`, `name` (lower), `color`, timestamps; unique `lower(name)`.
- `page_tags`/`song_tags`: составной PK, FK cascade.

**`media_assets`**

| Колонка | Тип | Ограничение |
| --- | --- | --- |
| `id` | uuid | PK |
| `kind` | text | `audio` / `image` / `document` |
| `status` | text | `processing` / `ready` / `failed` |
| `page_id` | uuid | FK → `pages.id` ON DELETE SET NULL |
| `song_id` | uuid | FK → `songs.id` ON DELETE SET NULL |
| `original_name` | text | NOT NULL |
| `storage_key` | text | NOT NULL, UNIQUE, оригинал |
| `web_key` | text | NULL, веб-версия аудио |
| `thumbnail_key` | text | NULL |
| `preview_key` | text | NULL |
| `mime_type` | text | NOT NULL |
| `size_bytes` | bigint | NOT NULL |
| `sha256` | char(64) | NOT NULL |
| `width`/`height` | integer | NULL |
| `duration_ms` | integer | NULL |
| `bitrate` | integer | NULL |
| `sample_rate` | integer | NULL |
| `channels` | smallint | NULL |
| `alt_text` | text | NULL |
| `caption` | text | NULL |
| `credit` | text | NULL |
| `is_primary` | boolean | default false |
| `created_at`/`updated_at` | timestamptz | NOT NULL |

Индексы: `(page_id)`, `(song_id)`, `(sha256)`, `(kind, status)`.

**`google_docs_sources`**

| Колонка | Тип | Ограничение |
| --- | --- | --- |
| `id` | uuid | PK |
| `page_id` | uuid | FK → `pages.id` ON DELETE SET NULL |
| `doc_id` | text | NOT NULL, UNIQUE |
| `doc_url` | text | NOT NULL |
| `title` | text | NULL |
| `last_modified` | timestamptz | NULL |
| `last_synced_at` | timestamptz | NULL |
| `status` | text | `ok` / `error` |
| `error` | text | NULL |
| timestamps | timestamptz | NOT NULL |

**`site_settings`**

`key` text PK, `value` jsonb NOT NULL, `updated_at` timestamptz. Ключи:
`site`, `profile`, `social`, `seo`, `analytics`.

**`sessions`** — `sid` PK, `sess` jsonb, `expire` timestamptz (connect-pg-simple).

**`backup_runs`** — как в v1: `kind`, `status`, `started_at`, `finished_at`,
`size_bytes`, `snapshot_id`, `error`.

### 6.3. Миграции

- Схема в `src/db/schema/`, миграции в `drizzle/`.
- `drizzle-kit generate` создаёт SQL; в dev применяет `drizzle-kit migrate`,
  в production — `src/db/migrate.ts` через runtime-мигратор.
- Только вперёд; перед production-миграцией — `pg_dump`.
- На чистой БД миграции применяются одной командой.

## 7. API

### 7.1. Соглашения

- Публичное: `/api/v1/public/*`, без входа, только опубликованное.
- Админское: `/api/v1/admin/*`, cookie + 2FA.
- Вход: `/api/v1/auth/*`.
- Здоровье: `/health/*` без версии.
- JSON, `camelCase`, ISO 8601 UTC, UUID.
- Пагинация `limit` (1–100, default 20) + `offset`; ответ содержит `total`.
- Ошибки — RFC 9457 `application/problem+json`.
- `ETag`/`If-Match` для страниц и песен (`"v<version>"`).
- Публичные GET кэшируются: `Cache-Control: public, max-age=60,
  stale-while-revalidate=300`; медиа — `immutable`.
- Ломающие изменения — `/api/v2`.

### 7.2. Публичные маршруты

| Метод | Путь | Назначение |
| --- | --- | --- |
| `GET` | `/api/v1/public/site` | Настройки сайта и профиль |
| `GET` | `/api/v1/public/pages` | Список страниц (`kind`, `tag`, `q`, `limit`, `offset`) |
| `GET` | `/api/v1/public/pages/:kind/:slug` | Страница |
| `GET` | `/api/v1/public/songs` | Список песен |
| `GET` | `/api/v1/public/songs/:slug` | Песня |
| `GET` | `/api/v1/public/search` | Поиск |
| `GET` | `/api/v1/public/media/:id/content` | Публичный файл, Range |
| `HEAD` | `/api/v1/public/media/:id/content` | Заголовки файла |
| `GET` | `/api/v1/public/media/:id/thumbnail` | Миниатюра |
| `GET` | `/health/live` | Живость |
| `GET` | `/health/ready` | Готовность |

### 7.3. Админские маршруты

| Метод | Путь | Назначение |
| --- | --- | --- |
| `POST` | `/api/v1/auth/login` | Пароль; при 2FA — pending-сессия |
| `POST` | `/api/v1/auth/2fa/verify` | Код TOTP, завершение входа |
| `POST` | `/api/v1/auth/logout` | Выход |
| `GET` | `/api/v1/auth/me` | Текущий владелец |
| `POST` | `/api/v1/admin/auth/2fa/setup` | Секрет и QR |
| `POST` | `/api/v1/admin/auth/2fa/enable` | Подтвердить код |
| `POST` | `/api/v1/admin/auth/2fa/disable` | Пароль + код |
| `GET` | `/api/v1/admin/dashboard` | Сводка |
| `GET` | `/api/v1/admin/pages` | Список, включая черновики |
| `POST` | `/api/v1/admin/pages` | Создать |
| `GET` | `/api/v1/admin/pages/:id` | Полная страница |
| `PATCH` | `/api/v1/admin/pages/:id` | Изменить |
| `DELETE` | `/api/v1/admin/pages/:id` | Мягко удалить |
| `POST` | `/api/v1/admin/pages/:id/publish` | Опубликовать |
| `POST` | `/api/v1/admin/pages/:id/unpublish` | Снять с публикации |
| `GET` | `/api/v1/admin/pages/:id/revisions` | История |
| `POST` | `/api/v1/admin/pages/:id/revisions/:versionId/restore` | Восстановить |
| `GET` | `/api/v1/admin/songs` | Список |
| `POST` | `/api/v1/admin/songs` | Создать |
| `GET` | `/api/v1/admin/songs/:id` | Полная песня |
| `PATCH` | `/api/v1/admin/songs/:id` | Изменить |
| `DELETE` | `/api/v1/admin/songs/:id` | Мягко удалить |
| `POST` | `/api/v1/admin/songs/:id/publish` | Опубликовать |
| `GET` | `/api/v1/admin/songs/:id/lyrics/versions` | Версии текста |
| `POST` | `/api/v1/admin/songs/:id/lyrics/versions` | Новая версия |
| `GET` | `/api/v1/admin/songs/:id/media` | Медиа песни |
| `POST` | `/api/v1/admin/songs/:id/media` | Загрузить аудио/обложку |
| `GET` | `/api/v1/admin/media` | Медиатека |
| `GET` | `/api/v1/admin/media/:id` | Метаданные |
| `PATCH` | `/api/v1/admin/media/:id` | alt/caption/credit |
| `DELETE` | `/api/v1/admin/media/:id` | Удалить |
| `GET` | `/api/v1/admin/artists` | Исполнители |
| `POST` | `/api/v1/admin/artists` | Создать |
| `GET` | `/api/v1/admin/tags` | Теги |
| `POST` | `/api/v1/admin/tags` | Создать |
| `GET` | `/api/v1/admin/google-docs` | Источники |
| `POST` | `/api/v1/admin/google-docs` | Импорт по URL/ID |
| `POST` | `/api/v1/admin/google-docs/:id/sync` | Синхронизировать |
| `DELETE` | `/api/v1/admin/google-docs/:id` | Отвязать |
| `GET` | `/api/v1/admin/settings` | Настройки |
| `PATCH` | `/api/v1/admin/settings` | Изменить |
| `GET` | `/api/v1/admin/backups` | Статус бэкапов |

### 7.4. Примеры

**Публичная страница**

```http
GET /api/v1/public/pages/poem/nochnoy-efir HTTP/1.1
```

```json
{
  "id": "8a7b6c5d-...",
  "kind": "poem",
  "slug": "nochnoy-efir",
  "title": "Ночной эфир",
  "excerpt": "Короткий фрагмент...",
  "bodyHtml": "<p>Первая строка<br>Вторая строка</p>",
  "cover": null,
  "tags": [{ "id": "...", "name": "ночь" }],
  "publishedAt": "2026-11-23T10:00:00Z",
  "readingMinutes": 1
}
```

**Вход с 2FA**

```http
POST /api/v1/auth/login
Content-Type: application/json

{ "email": "sasha@example.com", "password": "..." }
```

```json
{ "requires2fa": true, "user": null }
```

```http
POST /api/v1/auth/2fa/verify
Content-Type: application/json

{ "code": "123456" }
```

```json
{ "requires2fa": false, "user": { "id": "...", "email": "...", "displayName": "Sasha" } }
```

**Импорт Google Docs**

```http
POST /api/v1/admin/google-docs
Content-Type: application/json

{
  "docUrl": "https://docs.google.com/document/d/.../edit",
  "kind": "poem"
}
```

```json
{
  "id": "...",
  "docId": "...",
  "pageId": "...",
  "status": "ok",
  "message": "Черновик создан"
}
```

Полный контракт — в [`docs/openapi.yaml`](./openapi.yaml).

### 7.5. Коды ошибок

| Код | Когда |
| --- | --- |
| `400` | Битый JSON/query |
| `401` | Нет сессии или истекла |
| `403` | Нет 2FA, неверный Origin |
| `404` | Нет ресурса или он не опубликован |
| `409` | Конфликт версий/слагов |
| `412` | `If-Match` не совпал |
| `413` | Файл больше лимита |
| `415` | Неподдерживаемый MIME |
| `422` | Ошибка валидации |
| `429` | Rate limit |
| `502`/`504` | Google Docs/ffmpeg/внешний сервис |
| `500` | Внутренняя ошибка |

## 8. Медиа и аудио

### 8.1. Раскладка

На хосте `/opt/seventeen/media`, в контейнере `/srv/seventeen/media`:

```text
media/
├── originals/ab/cd/<sha256>.<ext>
├── web/ab/cd/<sha256>.mp3
├── images/ab/cd/<sha256>_320.webp
├── images/ab/cd/<sha256>_1280.webp
└── tmp/
```

`storage_key` строится только из SHA-256 и разрешённого расширения;
оригинальное имя в путь не попадает.

### 8.2. Загрузка

1. `multer` пишет во временный каталог.
2. Считается SHA-256, проверяется размер и MIME по magic bytes.
3. Изображение: `sharp` читает размеры, делает WebP-производные, убирает
   EXIF.
4. Аудио: `ffprobe` читает метаданные; `ffmpeg` делает MP3 192k (и Opus,
   если включено).
5. Файл атомарно переносится в `originals/`; производные — в `web/`.
6. В транзакции создаётся `media_assets`; при ошибке файлы удаляются.
7. Статус `processing` → `ready`; при сбое — `failed` + `error`.

Очередь — in-process (`p-queue`, concurrency 1). Для 20 песен этого
достаточно; Redis/BullMQ не нужен.

### 8.3. Раздача

- Публичное медиа: `GET /api/v1/public/media/:id/content` проверяет, что
  родительская страница/песня опубликована, и отдаёт `X-Accel-Redirect`.
- Приватное медиа: только админ, `Cache-Control: private, no-store`.
- nginx `internal` location, `alias`, Range, `sendfile`.
- Оригинал аудио публично не отдаётся; веб-версия — да.

### 8.4. Лимиты и очистка

- Аудио 200 МБ, изображения 20 МБ, JSON 1 МБ.
- 20 загрузок в час на IP для админа.
- GC осиротевших файлов — еженедельно.
- Дубликаты по SHA-256 переиспользуют файл; запись медиа отдельная.

## 9. Публичный хостинг

### 9.1. Схема

```text
Интернет → VPS (nginx :443, Let's Encrypt)
             ↓ NetBird (шифрованный оверлей)
           Домашний nginx :80 (только NetBird IP)
             ├── Astro SSR (seventeen)
             └── Express API :5000 (heaven)
```

- VPS: 1 vCPU, 1 ГБ RAM, 10–20 ГБ SSD достаточно для nginx и TLS.
- Домашний сервер: Proxmox LXC/VM или Mac; PostgreSQL, API, медиа.
- NetBird: VPS и дом в одной сети; ACL разрешает VPS → домашний nginx:80
  и больше ничего.
- Домашние порты 80/443/5432/5000 наружу не открываются.
- VPS — единственная публичная точка; TLS-termination на VPS.
- Если NetBird недоступен, альтернатива — WireGuard; если и он не подходит,
  Cloudflare Tunnel (проверить доступность в РФ).

### 9.2. Домен и TLS

- Домен: **`heaven.seventeen.ru`**, DNS A → VPS. `www.heaven.seventeen.ru`
  редиректит на apex; canonical — apex.
- Let's Encrypt через `certbot` (HTTP-01) или DNS-01.
- TLS 1.2/1.3, HSTS после стабильного HTTPS (`max-age=300` → 31536000).
- Автообновление сертификата; мониторинг срока.
- Админка — на том же домене, путь `/admin`; отдельный `admin.`-hostname не
  нужен. Доступ из любой сети, защита — пароль + 2FA и rate limit.
- `lang="ru"` у публичных страниц; контент и интерфейс — на русском.

### 9.3. nginx на VPS

```nginx
server {
    listen 80;
    server_name heaven.seventeen.ru;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    http2 on;
    server_name heaven.seventeen.ru;

    ssl_certificate     /etc/letsencrypt/live/heaven.seventeen.ru/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/heaven.seventeen.ru/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;

    client_max_body_size 200m;

    location / {
        proxy_pass http://home-nginx:80;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 300s;
    }
}
```

`home-nginx` — NetBird-имя домашнего nginx. Публичный трафик идёт только
через VPS; домашний nginx слушает NetBird-интерфейс.

### 9.4. Домашний nginx

```nginx
server {
    listen 80;
    server_name _;

    location /api/ {
        proxy_pass http://api:5000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto https;
    }

    location /admin/ {
        alias /srv/heaven/admin/;
        try_files $uri $uri/ /admin/index.html;
        add_header X-Robots-Tag "noindex, nofollow";
    }

    location /protected-media/ {
        internal;
        alias /srv/seventeen/media/;
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    location / {
        proxy_pass http://web:4321;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto https;
    }
}
```

`web` — Astro SSR-контейнер из репозитория `seventeen`; админка — статика из
`heaven`, собранная в `/srv/heaven/admin/`. У админки отдельный `location` с
`try_files` для SPA-роутов и `noindex`.

### 9.5. Кэширование

- Публичные HTML/JSON: `Cache-Control: public, max-age=60,
  stale-while-revalidate=300`.
- Медиа: `immutable`, год.
- Админка/API: `no-store`.
- Сброс кэша при публикации: `nginx -s reload` не нужен; использовать
  версионирование URL или `proxy_cache_purge`, если включён кэш.
- Для старта кэш можно не включать: 20 песен и <100 страниц.

### 9.6. SEO и метаданные

- Astro генерирует `sitemap.xml`, `robots.txt`, `rss.xml`.
- Каждая страница: `<title>`, `meta description`, canonical, OG, Twitter.
- JSON-LD: `Article` для статей, `CreativeWork`/`Poem` для стихов,
  `MusicRecording` для песен.
- `hreflang` не нужен, если контент на одном языке; иначе — позже.
- 404/500 — HTML, не JSON.
- Админка: `X-Robots-Tag: noindex, nofollow`.

### 9.7. Деплой

- Публичный сайт: репозиторий `seventeen`, SSR-контейнер `web`; обновление —
  `git -C /opt/seventeen pull` + пересборка контейнера. Пересборка при
  публикации не нужна.
- Админка: `admin/dist` из `heaven` попадает в nginx-образ и отдаётся из
  `/admin`.
- API: Docker Compose на домашнем сервере; миграции one-shot.
- Порядок: миграции → API → сайт → nginx; сайт не стартует, пока API не готов.
- VPS: nginx, certbot, netbird, fail2ban, UFW.
- Секреты: `.env` на домашнем сервере; VPS не хранит БД-пароли.
- Перед деплоем: `redocly lint` и сборка `seventeen` против текущего
  контракта.

## 10. Хранилище и бэкапы — простыми словами

### 10.1. Где что лежит

| Слой | Что | Зачем |
| --- | --- | --- |
| PostgreSQL | Тексты, метаданные, пользователи, настройки | Быстрый поиск и связи |
| Локальный диск | Аудио, изображения | nginx отдаёт файлы без Node |
| S3-бакет | Шифрованный бэкап | Копия вне дома |

**S3-совместимое хранилище** — это «облачная папка» для файлов, доступная по
HTTP API. Она не заменяет диск и не даёт обычный путь `/media/song.mp3`;
файлы лежат объектами. Для бэкапа туда кладут не отдельные mp3, а пакеты
`restic`.

**Почему не хранить медиа сразу в S3?** Для 20 песен и личного сайта это
лишняя зависимость: локальный диск быстрее, дешевле и проще. S3 — только
копия. Если сайт вырастет и трафик станет большим, медиа можно перенести в
S3/CDN отдельным этапом.

### 10.2. RPO и RTO

- **RPO (Recovery Point Objective)** — сколько данных вы согласны потерять.
  Бэкап раз в сутки → RPO 24 часа. Бэкап раз в час → RPO 1 час.
- **RTO (Recovery Time Objective)** — за сколько вы восстановитесь.
  Для этого проекта — 1–2 часа.

Для Seventeen: **RPO 24 часа для текста** (ежедневный `pg_dump`) и **7 дней
для медиа** (еженедельный restic). Правки статей за день терять неприятно, но
допустимо; медиа меняется редко, и 20 песен можно перезалить. Если позже
понадобится чаще — достаточно поменять расписание cron, схема не меняется.

### 10.3. WAL — что это и почему не сейчас

**WAL (Write-Ahead Log)** — журнал, куда PostgreSQL пишет каждое изменение
до записи в основные файлы. Если архивировать WAL, можно восстановить базу
на любую секунду (point-in-time recovery). Это мощно, но требует
`pgBackRest`/WAL-G, отдельного хранилища и дисциплины.

Для личного сайта это лишнее: ежедневный `pg_dump` даёт RPO 24 часа и
восстанавливается одной командой. WAL можно добавить позже, если появится
много правок или несколько авторов.

### 10.4. Расписание

| Что | Инструмент | Частота | Retention |
| --- | --- | --- | --- |
| PostgreSQL | `pg_dump -Fc` | ежедневно | 14 daily / 8 weekly / 6 monthly |
| Медиа и конфиги | `restic backup /opt/seventeen` | еженедельно | 8 weekly / 6 monthly |
| Проверка | `restic check --read-data-subset=5%` | еженедельно | — |
| Восстановление | ручной drill | раз в квартал | — |

```bash
set -euo pipefail

export RESTIC_REPOSITORY="s3:storage.yandexcloud.net/seventeen-backup"
export RESTIC_PASSWORD_FILE="/root/.config/restic/seventeen.pass"

# Каждый день.
pg_dump -Fc -Z 6 -f "/var/backups/seventeen/db/seventeen-$(date +%F).dump"

# Раз в неделю, после дампа.
restic backup /var/backups/seventeen/db /opt/seventeen --tag seventeen
restic forget --keep-daily 14 --keep-weekly 8 --keep-monthly 6 --prune

# Только после успешного restic backup.
find /var/backups/seventeen/db -name '*.dump' -mtime +14 -delete
```

### 10.5. Провайдер

| Провайдер | Плюсы | Минусы |
| --- | --- | --- |
| Yandex Object Storage | RUB-биллинг, доступность в РФ, S3 API | не бесплатный, проверить квоты |
| Backblaze B2 | дешёвое хранение, S3 API | оплата в USD, задержки из РФ |
| Cloudflare R2 | нет платы за egress, S3 API | аккаунт/оплата, меньше регионов |
| Google Drive через `rclone` | бесплатные 15 ГБ, аккаунт уже есть | не S3, OAuth-токен и квоты API, медленнее и менее надёжно |

Рекомендация: **Yandex Object Storage**; бакет приватный, restic шифрует
на клиенте. Если не хочется платить, restic умеет писать в Google Drive через
`rclone` — 15 ГБ бесплатного места хватает, но это компромисс по
надёжности. Версионирование бакета — только с lifecycle для
noncurrent-версий, иначе `restic prune` будет копить удалённые пакеты.

### 10.6. Восстановление

```bash
# 1. Файлы
restic restore latest --target /restore

# 2. Чистая БД (пример для внешнего PostgreSQL)
createdb -h 192.168.0.50 -U seventeen seventeen_restore
pg_restore -h 192.168.0.50 -U seventeen -d seventeen_restore \
  /restore/var/backups/seventeen/db/seventeen-2026-11-23-10.dump

# 3. Проверка
psql -h 192.168.0.50 -U seventeen -d seventeen_restore \
  -c "select count(*) from pages; select count(*) from songs;"
```

Критерий: количество страниц/песен/медиа совпадает; случайный mp3 играет;
`sha256` совпадает. Пароль restic — в менеджере паролей и офлайн-копии;
потеря пароля = потеря бэкапа.

## 11. Безопасность

- Публичная поверхность: только 80/443 на VPS. Домашние порты закрыты.
- Админка доступна из интернета, поэтому 2FA обязательна: Argon2id + TOTP,
  recovery-коды, rate limit 5/15 мин, fail2ban на VPS, блокировка после
  серии неудач. Опциональный IP allowlist — дополнение, не замена 2FA.
- Сессии: `HttpOnly`, `Secure`, `SameSite=Lax`; regenerate при входе;
  уничтожение при выходе; срок 30 дней.
- CSRF: `SameSite=Lax` + проверка `Origin` для `POST/PATCH/DELETE`.
- CORS: same-origin; dev — только `localhost:5173`/`3000`.
- Контент: TipTap отдаёт Markdown; сервер рендерит его в HTML через
  `marked` + `sanitize-html`. Raw HTML в Markdown запрещён; HTML из Google
  Docs санитизируется.
- Загрузки: magic bytes, allowlist, лимиты, случайные имена, отдельный
  каталог, `X-Content-Type-Options: nosniff`.
- Google Docs: service account только на чтение; URL/ID проверяется;
  HTML санитизируется; изображения не исполняются.
- SQL — только параметризованные запросы/Drizzle.
- Rate limit: логин 5/15 мин/IP; API 300/мин/IP; загрузка 20/час/IP.
- Заголовки: `helmet`, HSTS, CSP для публичного сайта (Astro SSR),
  `Referrer-Policy`, `Permissions-Policy`.
- Секреты: `.env`/Docker secrets, не в Git, не в логах; `pino` redact.
- PostgreSQL: только LAN/NetBird, `scram-sha-256`, отдельная роль.
- Бэкапы: restic encryption; приватный бакет; отдельные ключи.
- Обновления: `npm audit`, Dependabot/Renovate, фиксированные теги образов.
- Мониторинг: fail2ban на VPS, UFW, обновления, TLS expiry.
- Приватность: нет публичной регистрации и комментариев; логи с IP хранить
  недолго. Яндекс.Метрика включена только на публичных страницах; есть
  `/privacy` и уведомление о cookie; CSP разрешает только домены Метрики.

## 12. Наблюдаемость и эксплуатация

- Логи: `pino` JSON, requestId, метод, путь, статус, длительность; redact
  cookie/authorization/password.
- Health: `/health/live`, `/health/ready` (БД + медиа-каталог).
- Бэкапы: `backup_runs`, алерт «последний success старше 2 часов» для БД и
  «старше 26 часов» для медиа.
- VPS: uptime-монитор (UptimeRobot/healthchecks), TLS expiry, диск.
- Домашний сервер: диск, температура, питание; UPS по возможности.
- Google Docs: ошибки импорта в логах и в админке; не ретраить бесконечно.
- ffmpeg: очередь, `failed` с причиной, ручной retry.
- Обновления: окно раз в месяц; перед миграцией — дамп.

## 13. Тестирование и CI

| Уровень | Инструмент | Что проверяет |
| --- | --- | --- |
| Типы | `tsc --noEmit` | Компиляция, импорты |
| Линт/формат | Biome | Стиль, неиспользуемые импорты |
| Юнит | Vitest | Markdown, slug, пароли, TOTP, ffmpeg-обёртка |
| Интеграция | Vitest + Supertest + PostgreSQL | Публичные/админские маршруты, права, публикация |
| Медиа | ffmpeg fixture | mp3/flac/wav → web, Range |
| Google Docs | mock Drive API | импорт, конфликт, ошибка |
| Контракт | Redocly + validator | OpenAPI и ответы |
| E2E | Playwright | Вход с 2FA → статья → публикация → публичный URL (оба репозитория) |

CI разделён:

- `heaven`: `npm ci`, `typecheck`, `lint`, `test`, `redocly lint`, сборка
  `admin`, `docker build`.
- `seventeen`: `npm ci`, `typecheck`, `lint`, `build`, проверка ссылок.
- Contract smoke и E2E: job, который делает checkout обоих репозиториев,
  поднимает API + БД и собирает сайт против текущего контракта.

Тестовая БД `seventeen_test`; миграции перед прогоном. Google API и ffmpeg в
CI — на моках/фикстурах, не в реальном облаке.

## 14. Производительность и пределы

- Ожидаемо: <100 страниц, <20 песен, <5 ГБ медиа, десятки читателей в день.
- VPS проксирует; домашний сервер отдаёт HTML/API/медиа.
- Аудио 20 песен × 5–10 МБ — небольшая нагрузка; узкое место — домашний
  upload, а не CPU.
- Astro SSR + nginx-кэш; TTFB с VPS — десятки миллисекунд.
- Изображения — WebP-производные; аудио — MP3 192k.
- PostgreSQL: GIN + триграммы; при <100 страницах поиск мгновенный.
- Если медиа начнёт грузить канал — вынести в S3/CDN, не менять API.

## 15. Этапы внедрения

Рабочая детализация — 10 этапов в [`PLAN.md`](./PLAN.md); таблица ниже —
укрупнённая группировка для приёмки.

| Этап | Что | Приёмка |
| --- | --- | --- |
| 0. Контракт | SPEC, OpenAPI, README, vault | Документы согласованы |
| 1. Фундамент | env, Drizzle, миграции, users, сессии, 2FA, ошибки, health | Вход с 2FA, `401/403` |
| 2. Страницы | pages, revisions, WYSIWYG (TipTap), публикация, публичный API | Статья → публикация → URL |
| 3. Песни | songs, lyrics, media, ffmpeg, Range | FLAC → MP3 играет |
| 4. Google Docs | приватная папка + service account, импорт, sync, конфликты | Документ → черновик |
| 5. Публичный edge | VPS, NetBird, nginx, TLS, Astro SSR в `seventeen`, Метрика, SEO | HTTPS из интернета |
| 6. Бэкапы/качество | pg_dump daily, restic weekly, CI, мониторинг | Restore drill, алерты |

## 16. Открытые вопросы

1. **VPS.** Какой российский провайдер: Timeweb, Reg.ru, Selectel или другой?
   Домен уже выбран — `heaven.seventeen.ru`.
2. **Бэкап.** Yandex Object Storage (надёжнее, RUB) или Google Drive через
   `rclone` (бесплатно, но медленнее)? Рекомендация — Object Storage.
3. **Контакты.** Нужна ли форма обратной связи? В v2 нет; можно добавить
   позже.
4. **Оригиналы аудио.** Оставляем их приватными или позже разрешить
   скачивание FLAC/WAV по флагу песни?

## Приложение A. RPO, RTO и WAL без терминов

- **Бэкап** — копия данных, из которой можно восстановиться.
- **RPO** — «сколько последних правок я готов потерять». Сутки → бэкап раз в
  сутки. Неделя → раз в неделю.
- **RTO** — «сколько времени я готов ждать восстановления». Час-два.
- **WAL** — журнал изменений PostgreSQL. Позволяет восстановиться на любую
  секунду, но требует отдельной настройки. Для личного сайта не обязателен.
- **restic** — программа, которая шифрует, сжимает и дедуплицирует бэкап.
- **S3** — облачное объектное хранилище; не папка, а набор объектов по API.
- **Restic snapshot** — снимок состояния на момент времени; можно
  восстановить целиком или отдельный файл.

## Приложение B. Хранилище без терминов

1. **PostgreSQL** — «мозг»: тексты, связи, пользователи.
2. **Диск** — «склад»: mp3, картинки. nginx отдаёт их быстро.
3. **S3-бакет** — «сейф вне дома»: туда restic кладёт зашифрованные копии.
4. **Локальный бэкап-диск** — вторая копия, если облако недоступно.
5. **Nextcloud** не обязателен; если уже есть, может быть локальной копией,
   но не заменяет restic.

## Приложение C. Переменные окружения

```dotenv
NODE_ENV=production
PORT=5000
DATABASE_URL=postgresql://seventeen:***@db:5432/seventeen
SESSION_SECRET=change-me-32-bytes-minimum
COOKIE_SECURE=true
CORS_ORIGINS=https://heaven.seventeen.ru
MEDIA_ROOT=/srv/seventeen/media
MEDIA_MAX_AUDIO_BYTES=209715200
MEDIA_MAX_IMAGE_BYTES=20971520
PUBLIC_BASE_URL=https://heaven.seventeen.ru
GOOGLE_SERVICE_ACCOUNT_JSON=/run/secrets/google-service-account.json
GOOGLE_DRIVE_FOLDER_ID=
TOTP_ISSUER=Seventeen
LOG_LEVEL=info
TRUST_PROXY=1
```

## Приложение D. Словарь

- **REST** — HTTP API: ресурсы, методы, статусы.
- **MVC** — Model–View–Controller; View в JSON API — это ответ.
- **Service layer** — бизнес-правила и транзакции.
- **Repository** — доступ к данным, скрывает SQL.
- **SSG/SSR** — генерация HTML на сборке/запросе; важно для SEO.
- **FTS** — полнотекстовый поиск PostgreSQL.
- **`pg_trgm`** — триграммы для опечаток.
- **X-Accel-Redirect** — Node просит nginx отдать файл.
- **Range** — HTTP-запрос части файла; перемотка аудио.
- **TOTP** — одноразовые коды в приложении-аутентификаторе.
- **RPO/RTO** — допустимая потеря данных / время восстановления.
- **restic** — шифрованный дедуплицирующий бэкап.
