# JO Courier

Delivery management for companies with their own vans: dispatch, route optimisation, a driver app,
live customer tracking, analytics — and multi-company (SaaS) subscriptions with a third-party API.

Built with Next.js 14, Prisma + PostgreSQL, Tailwind. Maps use OpenStreetMap (no API key);
postcodes are looked up with postcodes.io (free, no key).

## Who uses what

| Who | Where | What they do |
| --- | --- | --- |
| Platform owner (you) | `/platform` | See every company, MRR, usage; change plans, extend trials, pause accounts |
| Company admin | `/admin/*` | Overview, Live Map, Dispatch, Routes, Drivers, Vehicles, Settings (plan, API keys) |
| Driver | `/driver/dashboard` on their phone | Next stop, navigation, call/text customer, photo + signature proof |
| Customer | `/track` | Live status, stops before them, arrival window, van on the map, proof, rating |
| Other businesses | `/signup` | Start a 14-day free trial of their own workspace |
| Shops / systems | `/api/v1/orders` | Push orders and read status with an API key |

## Run it locally

```bash
cp .env.example .env            # then edit JWT_SECRET
docker compose up -d db         # PostgreSQL
npm install
npx prisma db push              # create / update tables
npm run db:seed                 # your company, owner login, demo driver + orders
npm run dev                     # http://localhost:3000
```

`npm run db:seed` is safe to run again after every update: it never deletes anything and moves data
created before multi-company support into your own company.

Logins after seeding: `admin@jocourier.co.uk / admin123` (platform owner + JO Courier admin) and
`driver1@jocourier.co.uk / driver123`. **Change these before going live** (Settings → My account).
Older installs: `npm run db:rename-logins` moves `@dxpcourier.co.uk` logins to `@jocourier.co.uk`.

## Updating an existing install

```bash
git pull
npm install
npx prisma db push
npm run db:seed
npm run dev
```

## Plans and payments

Plans, prices and limits live in `src/lib/plans.ts`. Without Stripe, change a company's plan from `/platform`.
To take card payments, fill the `STRIPE_*` values in `.env` (see `.env.example`) and add a webhook in Stripe
pointing at `https://YOUR-DOMAIN/api/billing/webhook` with these events: `checkout.session.completed`,
`customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`.

## Third-party API

Company admins create keys in **Settings → API & integrations** (Pro and Business plans).

```bash
curl -X POST https://YOUR-DOMAIN/api/v1/orders \
  -H "Authorization: Bearer fd_live_…" -H "Content-Type: application/json" \
  -d '{"reference":"WEB-1001","customerName":"John Smith","deliveryAddress":"14 High Street, Aylesbury","postcode":"HP20 1SQ"}'
```

`GET /api/v1/orders/:trackingNumber`, `GET /api/v1/orders?updatedSince=…`, `DELETE /api/v1/orders/:trackingNumber` (pending only).

## Production notes

- Set `JWT_SECRET`, `NEXT_PUBLIC_APP_URL` and `TZ=Europe/London`.
- Live location and the camera need **HTTPS** on phones.
- Delivery photos are stored in `public/uploads` (a Docker volume in `docker-compose.yml`) and served through `/api/files`.
