# Pristine Laundry

Website, customer accounts, admin and staff tools for Pristine Laundry, Oja Ife, Ile-Ife.

## Run it on your computer

1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env` (the defaults work for development).
3. Run:

```
npm install
npm run dev
```

Open http://localhost:3000. The first start takes about a minute because it creates the database.

In development a real PostgreSQL database runs inside this folder (`data/pg`), so you do not need to install anything else. Delete `data/pg` to start again with an empty database.

Sign in as the owner with `OWNER_EMAIL` and `OWNER_PASSWORD` from `.env`.

## Useful commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the website, API and database |
| `npm test` | Run the tests (prices, booking rules, order steps, permissions) |
| `npm run lint` | Check the code for type errors |
| `npm run db:studio` | Open a simple viewer for the database (while `npm run dev` is running) |
| `npm run build` | Build the website for production |

## Going live

- Create a PostgreSQL database (Railway, Render, Neon or Supabase all work).
- Set these on the server: `NODE_ENV=production`, `USE_EMBEDDED_POSTGRES=false`, `DATABASE_URL=<your database>`, `OWNER_EMAIL`, `OWNER_PASSWORD` (a strong one).
- Railway: `railway.json` is ready. It builds, then runs `npm start`, which applies database changes automatically.

## Payments

How an order gets paid:

1. Staff move the order to "Weighing and checking", then set the final price on the order page.
2. If the price is the same as the booking, the order goes straight to "Waiting for payment". If not, the customer is asked to agree first.
3. The customer pays online (Paystack), by bank transfer, or with cash.
   - Online: counts only after our server checks with Paystack (and through Paystack's signed webhook).
   - Bank transfer: the customer tells us they sent it; staff press "Money received" only after seeing it in the bank.
   - Cash: staff record it on the order page.
4. When the order is fully paid it moves on by itself, and a receipt is ready.

Refunds: staff ask for one from the order page; only the owner can approve it (Admin, Refunds).

To switch on online payment, put your Paystack secret key in `.env` as `PAYSTACK_SECRET_KEY` (use the `sk_test_...` key while testing) and restart. In the Paystack dashboard, set the webhook URL to `https://<your site>/api/v1/webhooks/paystack`. Set `APP_URL` to your site address on the live server.

Bank account details for transfers are set in Admin, Settings.

## Pickups, deliveries and riders

- A confirmed pickup booking creates a pickup job for its day and time. An order with delivery gets a delivery job when it reaches "Ready".
- Admin, Pickups / Deliveries: give each job to a rider, or move it to another day. Admin, Calendar shows the next 7 days.
- Riders open **My jobs** on their phone: Accept, Start trip, then "I have picked up the clothes" or "Delivered" (with the name of the person who received them). "There is a problem" sends the order back and tells the shop.
- While a trip is going on, the rider's phone shares its location. The customer sees "on the way" with a map on their order page. Nothing is shared outside a trip.
- The map uses OpenStreetMap (free). Add `VITE_GOOGLE_MAPS_EMBED_KEY` to use Google Maps instead.

## Updates for customers

Every important step sends the customer an update in their account (the bell). Staff get updates too (new booking to check, transfer to check, rider problems). To also send customer updates by email, set `RESEND_API_KEY` and `EMAIL_FROM`.

## End-to-end tests

With `npm run dev` running in another window: `npm run test:e2e`. It runs the money test and the pickup-to-delivery test against your dev database (test accounts end in `@pristine.test`).

## How it is built

- `src/` the website (React, Tailwind)
- `server/` the API (Express) and database code (Prisma)
- `shared/` rules used by both: prices, booking approval, order steps, roles
- `prisma/schema.prisma` the database tables; `prisma/migrations/` the changes applied to it

Money is always stored in kobo (whole numbers). Order history and the audit log cannot be edited or deleted, not even in the database.
