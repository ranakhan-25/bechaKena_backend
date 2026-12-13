# বেচাকেনা (BechaKena) — Backend

NestJS + TypeScript + Prisma (PostgreSQL) API for the BechaKena platform:
e-commerce + shop accounting for neighbourhood shops through large markets.
Frontend lives in the separate `bechaKena_frontend` repository (Next.js).

## চালু করা (Run locally)

```bash
git checkout rana
pnpm install
cp .env.example .env   # DATABASE_URL ও JWT secret ঠিক করুন
pnpm run start:dev      # http://localhost:5000/api/v1/health
                       # Swagger: http://localhost:5000/api/docs
```

Other scripts: `pnpm run build`, `pnpm run start`, `pnpm test`,
`pnpm run lint`, `pnpm run typecheck`, `pnpm run prisma:validate`,
`pnpm run prisma:migrate`.

## কাঠামো (Structure)

```
src/
  main.ts                  # bootstrap: helmet, CORS, validation, JWT guard, Swagger
  app.module.ts            # root module + global guards/filter/interceptor
  config/
    env.schema.ts          # env validation (zod) — server refuses bad env
  common/                  # global/shared code, used by every module
    constants/roles.ts     # Role + StaffPermission (single source of truth)
    decorators/            # @Roles, @RequireStaffPermissions, @Public, @CurrentUser
    guards/                # RolesGuard, StaffPermissionsGuard
    filters/               # one error shape for the whole API
    interceptors/          # one success shape { success, data }
    dto/                   # shared DTOs (pagination)
    types/                 # AuthenticatedUser
    utils/ownership.ts     # shop/customer ownership checks
  modules/
    auth/                  # JWT strategy + global auth guard (OTP login comes here)
    health/                # GET /api/v1/health
prisma/
  schema.prisma            # DB conventions documented at the top of the file
prisma.config.ts
```

Planned feature modules (created when each feature is built, not before):
`users`, `shops`, `markets`, `categories`, `products` (variants, wholesale,
stock, stock-out), `orders`, `ledger` (sale/expense/baki, disputes),
`creditors`, `payments` (bKash/Nagad), `notifications` (Socket.IO + FCM),
`chat`, `files`, `admin`, `audit`. Each module owns its controller, service
and DTOs; anything shared goes in `src/common/` so no code is written twice.

## নিরাপত্তা (Security foundation)

- Every route requires a valid JWT unless marked `@Public()`.
- `@Roles(...)` restricts by role; `@RequireStaffPermissions(...)` restricts
  staff accounts. Both are enforced server-side by global guards.
- Ownership: services must scope queries by the authenticated user and use
  `common/utils/ownership.ts` — a customer only sees their own data, a
  shopkeeper/staff only their own shop's data. Hiding UI is never enough.
- Global `ValidationPipe` (whitelist + forbid unknown fields), Helmet,
  CORS allow-list, rate limiting (throttler).
- Ledger/payment entries will be append-only; corrections via reverse
  entries. No dummy/sample business data anywhere.

## Stack

NestJS 12, TypeScript 6, Prisma 7 + PostgreSQL, Passport JWT,
class-validator, Swagger/OpenAPI. API base path: `/api/v1`.
