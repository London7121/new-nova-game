# AFTERWORLD / NOVA — ishlab chiqish qo‘llanmasi

Bu qo‘llanma loyihani istalgan kompyuterda noldan ishga tushirish, tekshirish va
ishni davom ettirish uchun. Texnik tafsilotlar inglizcha [README](../README.md)
va `docs/` dagi hujjatlarda.

## 1. Nima qayerda turadi

| Narsa                | Qayerda                                                                    | Git’dami?         |
| -------------------- | -------------------------------------------------------------------------- | ----------------- |
| Kod va hujjatlar     | GitHub: `https://github.com/London7121/new-nova-game` (`main` branch)      | Ha                |
| Baza tuzilmasi       | `apps/api/prisma/migrations/` (Prisma migratsiyalari)                      | Ha                |
| Maxfiy sozlamalar    | Loyiha ildizidagi `.env` fayli                                             | **Yo‘q** (maxfiy) |
| Bazadagi ma’lumotlar | Har bir kompyuterning o‘z Docker’idagi PostgreSQL (`postgres-data` volume) | **Yo‘q**          |
| Telegram bot         | **@Nova_new_game_bot**, tokeni @BotFather’da                               | **Yo‘q**          |

Muhim: `.env` va bazadagi ma’lumotlar git orqali boshqa kompyuterga o‘tmaydi.
Yangi kompyuterda `.env` ni qayta yaratasiz (3-bo‘lim), baza esa migratsiyalardan
bo‘sh holda quriladi. Ma’lumotlarni ko‘chirish kerak bo‘lsa, 7-bo‘limga qarang.

## 2. Loginlar, parollar va kalitlar

O‘yinning o‘zida login yoki parol yo‘q: o‘yinchilar faqat Telegram orqali
kiradi. Admin panel hali yo‘q (GDD bo‘yicha Sprint 8). Kerakli kalitlar:

| Kalit (`.env` da)    | Nima uchun                                   | Qayerdan olinadi                                                           |
| -------------------- | -------------------------------------------- | -------------------------------------------------------------------------- |
| `TELEGRAM_BOT_TOKEN` | Bot va API (kirishni tekshirish uchun)       | Telegram → @BotFather → `/mybots` → Nova game → **API Token**              |
| `AUTH_JWT_SECRET`    | API kirish tokenlarini imzolaydi             | O‘zingiz yaratasiz: `openssl rand -base64 48`                              |
| `POSTGRES_USER`      | Lokal baza foydalanuvchisi                   | Odatda `afterworld`                                                        |
| `POSTGRES_PASSWORD`  | Lokal baza paroli                            | O‘zingiz tanlaysiz; `DATABASE_URL` dagi parol bilan bir xil bo‘lishi shart |
| `WEB_APP_URL`        | Bot ochadigan Mini App manzili (faqat HTTPS) | Tunnel manzili (5-bo‘lim) yoki keyinchalik production domen                |

Qoidalar:

- Bu qiymatlarni hech qachon git’ga, chatga yoki skrinshotga qo‘ymang.
- Token oshkor bo‘lsa: @BotFather → `/mybots` → Nova game → **API Token** →
  **Revoke current token**, yangisini `.env` ga yozing.
- `AUTH_JWT_SECRET` har kompyuterda har xil bo‘lishi mumkin. O‘zgartirilsa, faqat
  o‘yinchilar qayta kiradi, ma’lumot yo‘qolmaydi.
- Lokal baza faqat `127.0.0.1` da ochiq, tashqaridan ulanib bo‘lmaydi.

## 3. Yangi kompyuterda noldan ishga tushirish

### 3.1. Kerakli dasturlar

1. **Git**.
2. **Node.js 24** — [nvm](https://github.com/nvm-sh/nvm) orqali tavsiya etiladi.
   Loyiha papkasida `nvm install` va `nvm use` `.nvmrc` dagi versiyani oladi.
3. **pnpm 12** — Node bilan keladi: `corepack enable`.
4. **Docker** (Compose v2 bilan): Docker Desktop, OrbStack yoki Colima.
   Mac’da root huquqisiz Colima ishlatilgan; kompyuter qayta yoqilgach
   `colima start` kerak.

### 3.2. Kodni olish va sozlash

```bash
git clone https://github.com/London7121/new-nova-game.git nova
cd nova
nvm install && nvm use
corepack enable
pnpm install
cp .env.example .env
```

`.env` ni oching va to‘ldiring:

- `TELEGRAM_BOT_TOKEN=` — @BotFather’dagi token.
- `AUTH_JWT_SECRET=` — `openssl rand -base64 48` natijasi.
- `POSTGRES_PASSWORD=` va `DATABASE_URL` ichidagi parol — bir xil qiymat.
- Agar 3000-port band bo‘lsa (masalan, boshqa loyiha ishlayotgan bo‘lsa),
  `API_PORT=3100` qiling. Mini App proksisi portni shu yerdan o‘qiydi.

### 3.3. Baza va ilovalarni ishga tushirish

```bash
pnpm infra:up                                  # PostgreSQL 17 + Redis 8 (Docker)
pnpm --filter @afterworld/api run db:deploy    # migratsiyalarni bazaga qo‘llash
pnpm dev                                       # API, Mini App va bot
```

Ishga tushgach:

- API holati: `http://localhost:<API_PORT>/api/v1/health` — `"status":"ok"`
  bo‘lishi kerak.
- API hujjati (Swagger): `http://localhost:<API_PORT>/api/docs`.
- Mini App: `http://localhost:5173` (oddiy brauzerda "Telegram ichida oching"
  degan yozuv chiqadi — bu to‘g‘ri, kirish faqat Telegram orqali).

### 3.4. Bitta bot — bitta kompyuter

Bot bir vaqtning o‘zida faqat **bitta** joyda ishlay oladi. Ikki kompyuterda
bir xil token bilan `pnpm dev` ishlasa, Telegram ikkinchisiga `409 Conflict`
qaytaradi. Boshqa kompyuterga o‘tishdan oldin birinchisida `pnpm dev` ni
to‘xtating (`Ctrl+C`).

## 4. Tekshirish

### 4.1. Avtomatik tekshiruvlar

```bash
pnpm run format:check     # kod formati
pnpm run lint             # ESLint
pnpm run typecheck        # TypeScript
pnpm run test             # unit testlar (baza kerak emas)
pnpm run test:integration # API testlari haqiqiy PostgreSQL va Redis bilan
pnpm run build            # hammasi build bo‘ladimi
```

Integratsiya testlari asosiy bazaga tegmaydi: ular `afterworld_test` bazasida va
Redis’ning 15-bazasida ishlaydi. Hammasini birdan: `infrastructure/scripts/check.sh`.
GitHub’ga push qilinganda xuddi shu tekshiruvlar CI’da avtomatik ishlaydi.

### 4.2. Bazani ko‘rish

Terminal orqali:

```bash
docker exec -it afterworld-postgres-1 psql -U afterworld -d afterworld
```

Foydali so‘rovlar:

```sql
\dt                                                     -- jadvallar ro‘yxati
SELECT u.first_name, p.display_name, u.language, u.status, u.created_at
  FROM users u JOIN player_profiles p ON p.user_id = u.id;  -- o‘yinchilar
SELECT action, entity_type, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 20;
SELECT user_id, created_at, revoked_at, revoked_reason FROM auth_sessions;  -- sessiyalar
SELECT region_x, region_y, archetype, state, discovered_at
  FROM world_regions ORDER BY discovered_at;               -- kashf etilgan hududlar
SELECT r.region_x, r.region_y, p.display_name, d.discovered_at
  FROM discoveries d JOIN world_regions r ON r.id = d.region_id
  JOIN player_profiles p ON p.user_id = d.discovered_by_user_id;  -- kim kashf etgan
SELECT resource_code, quantity FROM inventories;            -- resurslar
SELECT reason_code, resource_code, delta, balance_after, created_at
  FROM resource_ledger ORDER BY created_at DESC LIMIT 20;  -- resurs harakatlari
SELECT d.code, b.status, b.created_at FROM buildings b
  JOIN building_definitions d ON d.id = b.definition_id;   -- binolar
SELECT event_type, occurred_at FROM world_history ORDER BY occurred_at DESC;  -- Dunyo Xotirasi
\q                                                      -- chiqish
```

Brauzerda jadval ko‘rinishida (Prisma Studio):

```bash
pnpm --filter @afterworld/api exec prisma studio
```

| Baza              | Nima uchun                       |
| ----------------- | -------------------------------- |
| `afterworld`      | Ishlab chiqish (siz o‘ynaydigan) |
| `afterworld_test` | Faqat avtomatik testlar uchun    |

Ulanish ma’lumotlari: host `localhost`, port `5432`, foydalanuvchi
`afterworld`, parol — `.env` dagi `POSTGRES_PASSWORD`. Redis: `localhost:6379`
(paroli yo‘q, faqat lokal).

### 4.3. Telegram’da qo‘lda tekshirish

1. Tunnelni oching va `WEB_APP_URL` ni yangilang (5-bo‘lim).
2. `pnpm dev` ni qayta ishga tushiring (bot menyu tugmasini yangi manzilga
   o‘rnatadi).
3. Telegram’da @Nova_new_game_bot → `/start` yoki **NOVA** tugmasi.
4. Kutilgan natija: NOVA bilan tanishuv → nom tanlash → Profil.
5. **Dunyo** tabi: markazda (0, 0) yashil hudud, atrofida «?» belgili tumanli
   hududlar. Xaritani barmoq bilan suring, +/− bilan kattalashtiring, ⌂ bilan
   markazga qayting. Tumanli hududni bosing → **Kashf etish** → hudud ochiladi
   va uning yonidagi yangi tumanli hududlar paydo bo‘ladi (5 ENERGY turadi).
6. **Yaratish** tabi: 5×5 yeringiz, o‘rtada ◆ kon. Konni bosing → **Yig‘ish**
   (30 soniya, +20 MATTER). Bo‘sh katakni bosing → **Wayfinder Beacon** →
   **Qurish** (1 daqiqa). Beacon yongach u xaritada sariq nuqta bo‘lib ko‘rinadi.
   Yuqorida ◆ MATTER va ⚡ ENERGY miqdori turadi.

## 5. Telegram uchun HTTPS tunnel

Telegram Mini App’ni faqat HTTPS orqali ochadi, shuning uchun lokal kompyuterni
tunnel orqali ochish kerak. Mini App `/api` ni o‘zi proksi qiladi, bitta tunnel
yetarli.

**Pinggy** (hisobsiz, 443-port; shu tarmoqda ishlaydigani):

```bash
ssh -p 443 -R0:localhost:5173 a.pinggy.io
```

Chiqqan `https://….pinggy-free.link` manzilini `.env` dagi `WEB_APP_URL` ga
yozing va `pnpm dev` ni qayta ishga tushiring. Bepul tunnel 60 daqiqa ishlaydi,
keyin manzil o‘zgaradi. Birinchi ochilishda Pinggy ogohlantirish sahifasi
chiqadi: **Enter site** ni bosing, keyin Mini App’ni yopib, bot orqali qayta oching.

**Cloudflare** (`cloudflared tunnel --url http://localhost:5173`) ham ishlaydi,
lekin 7844-portni talab qiladi; bu tarmoqda u port yopiq edi.

Tunnel ishlab turganda kompyuteringizdagi dev server internetdan ochiq bo‘ladi.
Sinov tugagach tunnelni to‘xtating (`Ctrl+C`).

## 6. Kundalik ish tartibi

```bash
git pull                                       # boshqa kompyuterdagi o‘zgarishlar
pnpm install                                   # yangi paketlar bo‘lsa
pnpm infra:up
pnpm --filter @afterworld/api run db:deploy    # yangi migratsiyalar bo‘lsa
pnpm dev
# ... ish ...
git add -A && git commit -m "..." && git push  # boshqa kompyuterga o‘tkazish uchun
```

Baza tuzilmasini o‘zgartirganda: `pnpm db:migrate` yangi migratsiya yaratadi.
Migratsiya fayllarini albatta commit qiling.

## 7. Bazadagi ma’lumotlarni boshqa kompyuterga ko‘chirish (ixtiyoriy)

Odatda kerak emas: dev bazada faqat sinov ma’lumotlari bor. Kerak bo‘lsa:

```bash
# Eski kompyuterda
docker exec afterworld-postgres-1 pg_dump -U afterworld -d afterworld -Fc > nova.dump
# nova.dump faylini xavfsiz yo‘l bilan ko‘chiring (git’ga qo‘ymang: unda o‘yinchilar ma’lumoti bor)

# Yangi kompyuterda (pnpm infra:up dan keyin)
docker exec -i afterworld-postgres-1 pg_restore -U afterworld -d afterworld --clean --if-exists < nova.dump
```

## 8. Loyiha holati va hujjatlar

| Sprint | Mazmuni                                                | Holat                            |
| ------ | ------------------------------------------------------ | -------------------------------- |
| 0      | Monorepo, Docker, CI, health check, bot qobig‘i        | Tayyor                           |
| 1      | Telegram orqali kirish, sessiyalar, profil, onboarding | Tayyor, Telegram’da sinalgan     |
| 2      | Dunyo generatori, regionlar, xarita                    | Tayyor, Telegram’da sinalgan     |
| 3      | Inventar, ledger, binolar, qurilish, ishlab chiqarish  | Tayyor, Telegram’da sinash kerak |

- [AFTERWORLD_GDD_v1.0.md](AFTERWORLD_GDD_v1.0.md) — o‘yin dizayni (asosiy hujjat).
- [DECISIONS.md](DECISIONS.md) — texnik va mahsulot qarorlari.
- [API.md](API.md), [DATABASE.md](DATABASE.md) — API va baza.
- [WORLD_GENERATION.md](WORLD_GENERATION.md) — dunyo generatori va kashfiyot qoidalari.
- [ECONOMY.md](ECONOMY.md) — resurslar, ishlab chiqarish va binolar.
