# বেচাকেনা (BechaKena) — Backend

NestJS + TypeScript + Sequelize (PostgreSQL) API for the BechaKena platform:
e-commerce + shop accounting for neighbourhood shops through large markets.
Frontend lives in the separate `bechaKena_frontend` repository (Next.js).

## চালু করা (Run locally — development)

```bash
git checkout rana
pnpm install
cp .env.example .env   # DB_* ও JWT secret ঠিক করুন (নিচে দেখুন)
pnpm dev                # http://localhost:5000/api/v1/health
                       # Swagger: http://localhost:5000/api/docs
```

The health endpoint also reports the real database state:
`{ "status": "ok", "database": "up" | "down", ... }`. If PostgreSQL is not
running yet the API still starts and reports `"database": "down"` — create
the database named in `DB_NAME` and restart to get `"up"`.

## Production

```bash
pnpm install --prod --frozen-lockfile
pnpm build
NODE_ENV=production pnpm start   # node dist/main.js, port from .env
```

Development vs production behaviour (driven by `NODE_ENV` in `.env`):

| Behaviour | development | production |
| --- | --- | --- |
| Start command | `pnpm dev` (watch) | `pnpm build && pnpm start` |
| Swagger `/api/docs` | enabled | **disabled** |
| SQL logging | only if `DB_LOGGING=true` | always off |
| Schema sync | never auto-sync | never auto-sync (migrations only) |
| Env validation | defaults allowed for local work | strict: real `DB_PASSWORD`, 32+ char JWT secrets, non-localhost `CORS_ORIGINS` — server refuses to start otherwise |

## Environment (`.env`)

Everything the backend needs lives in `.env` — database name/password,
mail settings, JWT secrets, CORS origins. Copy `.env.example` to `.env`
and fill in real values; the real `.env` is gitignored and never committed.

Required in both dev and prod: `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`,
`DB_PASSWORD`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`.
Also available: `PORT` (default 5000), `NODE_ENV`, `CORS_ORIGINS`,
`DB_DIALECT`, `DB_LOGGING`, `MAIL_HOST`, `MAIL_PORT`, `MAIL_USER`,
`MAIL_PASSWORD`, `MAIL_FROM`, token expiry settings.

## কাঠামো (Structure — organised by kind)

Files are grouped by kind in their own folders, so each kind of file has
exactly one home and nothing is duplicated:

```
src/
  main.ts                  # bootstrap: helmet, CORS, validation, Swagger (dev only)
  app.module.ts            # root module + global guards/filter/interceptor
  config/                  # configuration only
    env.schema.ts          # env validation (zod) — server refuses bad env
  database/                # database layer only
    database.module.ts     # global Sequelize module
    database.config.ts     # .env -> Sequelize options (single place)
    models/                # ALL Sequelize models live here (index.ts registry)
  common/                  # global/shared code, used by every module
    constants/             # Role + StaffPermission (single source of truth)
    decorators/            # @Roles, @RequireStaffPermissions, @Public, @CurrentUser
    guards/                # RolesGuard, StaffPermissionsGuard
    filters/               # one error shape for the whole API
    interceptors/          # one success shape { success, data }
    dto/                   # shared DTOs (pagination)
    types/                 # shared types (AuthenticatedUser)
    utils/                 # ownership checks
  modules/                 # feature modules only, one folder per feature
    auth/                  # JWT strategy + global auth guard (OTP login comes here)
    health/                # GET /api/v1/health
```

Rules that follow from this layout:

- Models go in `src/database/models/` and are registered once in
  `src/database/models/index.ts`; feature modules inject them with
  `SequelizeModule.forFeature([Model])` — models are never defined
  inside feature modules.
- Feature code goes in `src/modules/<feature>/` (controller, service,
  DTOs); anything shared goes in `src/common/` under its kind
  (types in `common/types/`, guards in `common/guards/`, and so on).
- Database conventions: snake_case table/column names, `created_at` /
  `updated_at` timestamps, soft delete (`deleted_at`), UUID primary keys
  for users/shops. Schema changes go through migrations
  (the app never calls `sequelize.sync()`).

Planned feature modules (created when each feature is built, not before):
`users`, `shops`, `markets`, `categories`, `products` (variants, wholesale,
stock, stock-out), `orders`, `ledger` (sale/expense/baki, disputes),
`creditors`, `payments` (bKash/Nagad), `notifications` (Socket.IO + FCM),
`chat`, `files`, `admin`, `audit`.

Other scripts: `pnpm run build`, `pnpm run start`, `pnpm test`,
`pnpm run lint`, `pnpm run typecheck`.

## নিরাপত্তা (Security foundation)

- Every route requires a valid JWT unless marked `@Public()`.
- `@Roles(...)` restricts by role; `@RequireStaffPermissions(...)` restricts
  staff accounts. Both are enforced server-side by global guards.
- Ownership: services must scope queries by the authenticated user and use
  `common/utils/ownership.ts` — a customer only sees their own data, a
  shopkeeper/staff only their own shop's data. Hiding UI is never enough.
- Global `ValidationPipe` (whitelist + forbid unknown fields), Helmet,
  CORS allow-list from `.env`, rate limiting (throttler).
- Ledger/payment entries will be append-only; corrections via reverse
  entries. No dummy/sample business data anywhere.

## Stack

NestJS 12, TypeScript 6, Sequelize 6 + sequelize-typescript + PostgreSQL,
Passport JWT, class-validator, Swagger/OpenAPI (development only).
API base path: `/api/v1`. Package manager: pnpm.

## Authentication API (httpOnly cookie)

Tokens are ONLY in httpOnly cookies (`access_token` 15m, `refresh_token`
30d, rotated + hashed in DB, revoked on logout) — never in response
bodies or localStorage. Base: `/api/v1`.

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/auth/register` | multipart; CUSTOMER/SHOPKEEPER/EMPLOYEE/ADMIN; business fields + required `businessImage` for SHOPKEEPER; employee -> OTP to business contact, then owner approval |
| POST | `/auth/login` | identifier (email/phone) + password + role |
| POST | `/auth/otp/send` | LOGIN OTP / employee register resend |
| POST | `/auth/otp/verify` | LOGIN sets cookies; employee REGISTER -> approval pending |
| POST | `/auth/forgot-password` | OTP to email/phone |
| POST | `/auth/reset-password` | OTP + new password; revokes refresh tokens |
| GET | `/auth/me` | session user from cookie |
| POST | `/auth/refresh` | rotate refresh cookie |
| POST | `/auth/logout` | revoke + clear cookies |
| GET | `/auth/google?role=` | Google OAuth 2.0 consent redirect (no Firebase) |
| GET | `/auth/google/callback` | sets cookies, redirects to `FRONTEND_URL/dashboard` |
| GET | `/employees/join-requests` | owner only, own business |
| POST | `/employees/join-requests/:id/approve` / `reject` | owner only |
| GET | `/notifications` | own notifications |
| PATCH | `/notifications/:id/read` | mark own notification read |
| GET | `/products` `/businesses` `/markets` (+`/:id`) | public, approved/active only, public fields |
| POST | `/products` `/businesses` | ব্যবসায়ী create (role + granular permission, own business) |
| POST | `/markets/requests` | ব্যবসায়ী market request (pending) |
| GET | `/markets/requests` + `/:id/approve|reject` | admin decides; approved market goes live |
| GET | `/categories` `/public/stats` `/roles` | public categories, real counts, login role list |
| POST | `/contact` | contact message stored + admin notified |
| GET | `/sidebar-menus` | dynamic sidebar for the logged-in user (role + per-user ticks) |
| `/admin/*` | users (create any/dynamic role, ban/reject/restore/assign), roles, permissions, sidebar-menus, categories, products/businesses/markets CRUD + status/restore, market businesses | admin-only, permission-checked, soft delete + audit log |

Dynamic roles/permissions/sidebar: role defaults + per-user tick
override, enforced server-side on every action. Banned/rejected
accounts cannot log in (`ACCOUNT_BANNED` / `ACCOUNT_REJECTED`).

Identity uniqueness is per role: unique(email, role), unique(phone, role).
Admin registration: production requires `ADMIN_REGISTER_SECRET`
(sent as `adminSecret`); `ALLOW_ADMIN_REGISTER=true` is local-check only.
Google: set `GOOGLE_CLIENT_ID/SECRET/CALLBACK_URL`; unset -> honest
redirect to frontend login with `error=google_not_configured`.
OTP: hashed, expiry/attempts/cooldown from env; email via `MAIL_*`,
SMS via `SMS_*` when a provider is chosen; development logs the code
to the server console only (never in a response).

### Database migration

```powershell
Copy-Item .env.example .env   # fill DB_*, JWT_*, FRONTEND_URL, Google
pnpm install
pnpm migrate                  # auth + catalog/admin tables (never sequelize.sync)
# On first boot the API seeds the 78 permissions, built-in roles,
# sidebar menus and default categories idempotently (missing keys
# only — admin edits/deletes are never overwritten).
pnpm dev                      # http://localhost:5000/api/docs (Swagger, dev)
pnpm migrate:undo             # undo last migration
```

Uploads are stored in `UPLOAD_DIR` (default `uploads/`, gitignored) and
served at `/uploads/...`; production should use object storage/CDN.
