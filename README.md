# AVYREN Store — deployment starter

A Next.js storefront starter for AVYREN. It contains a responsive Drop 001 catalogue, client-side shopping bag, server-side Razorpay order creation/signature verification, a Razorpay webhook route, and a Supabase order schema.

**This is a staging starter, not a finished production ecommerce system.** Account, admin and order-tracking pages are placeholders. The current checkout does not yet collect a delivery address, customer account identity, shipping choice or tax/invoice details. Keep `CHECKOUT_ENABLED=false` and do not accept live payments until those workflows, order support, stock and fulfilment have been implemented and tested.

## Requirements

- macOS on Apple Silicon or Intel
- Node.js 22 LTS (Node 20.9+ is the Next.js minimum)
- npm
- A Supabase project dedicated to AVYREN
- GitHub account for source control
- Vercel account for hosting
- Razorpay account for payment testing and, later, live payments

## 1. Install and run locally

```bash
node -v
npm -v
npm install
cp .env.example .env.local
```

Edit `.env.local` locally. Do not paste credentials into chat, commit them, or add them to a `NEXT_PUBLIC_` variable unless the key is explicitly a public/publishable key.

```bash
npm run dev
```

Open http://localhost:3000.

Check production compilation:

```bash
npm run typecheck
npm run build
```

## 2. Supabase setup

Create a separate Supabase project named `avyren-store` (do not reuse a project for another app). Choose the closest available India region, such as Mumbai, for an India-first store.

In Supabase Dashboard:
1. Open **SQL Editor**.
2. Open `supabase/schema.sql` from this project, copy its full contents, paste into SQL Editor and run it once.
3. Open **Project Settings → API** (or **Connect**) and copy the Project URL.
4. Open **API Keys** and create/copy a publishable key if needed later, plus a server-only secret key. The current order API uses the server-only secret key.
5. Put the Project URL in `NEXT_PUBLIC_SUPABASE_URL` and the secret key in `SUPABASE_SECRET_KEY` in `.env.local`.

Never expose `SUPABASE_SECRET_KEY` in browser code or a `NEXT_PUBLIC_` variable. The `orders` table has RLS enabled and no public write policy; server routes use the secret key. Review policies before adding customer-facing database access.

## 3. Razorpay test setup

1. Create a Razorpay account and complete the onboarding/KYC steps requested in the Razorpay Dashboard.
2. Start in **Test Mode**. Generate a Test Key ID and Test Key Secret.
3. Put them in `.env.local` as `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
4. Keep `CHECKOUT_ENABLED=false` until the store has delivery-address capture and fulfilment workflows. For controlled local test-mode checkout only, set `CHECKOUT_ENABLED=true` after the test keys are configured.
5. After deployment, create a webhook pointing to `https://YOUR_DOMAIN/api/razorpay/webhook`. Subscribe to `payment.captured` and `payment.failed`, generate a webhook secret, and put it in `RAZORPAY_WEBHOOK_SECRET` locally and in Vercel.
6. Test payments and verify webhook delivery. Only after business onboarding and the production launch checklist are complete should you switch to Live Mode keys.

The server verifies the Razorpay Checkout signature. Do not fulfil an order based only on a browser success message; use verified server-side payment status and webhook events.

## 4. GitHub

Create a **private** GitHub repository named `avyren-store`. From this project folder:

```bash
git init
git add .
git commit -m "Initial AVYREN storefront"
git branch -M main
git remote add origin https://github.com/YOUR_GITHUB_USERNAME/avyren-store.git
git push -u origin main
```

The `.gitignore` excludes `.env.local`, `.env*` (except `.env.example`), `node_modules` and build output. Check `git status` before pushing; never commit secrets.

## 5. Vercel deployment

For a commercial clothing store, use a Vercel plan that permits commercial use (Vercel's Hobby plan is for personal, non-commercial use; Pro is the appropriate starting plan).

1. Connect GitHub to Vercel.
2. Import the private `avyren-store` repository.
3. Framework preset: **Next.js**. Root directory: `.` if you initialized Git inside `avyren_store`.
4. Add the environment variables listed below in **Project → Settings → Environment Variables**.
5. Deploy. Vercel will create a preview/production URL and automatically redeploy on pushes to `main`.

Required Vercel variables:

- `NEXT_PUBLIC_SITE_URL` — your final HTTPS domain (or Vercel URL during staging)
- `NEXT_PUBLIC_SUPABASE_URL` — Supabase Project URL
- `SUPABASE_SECRET_KEY` — Supabase server-only secret key
- `RAZORPAY_KEY_ID` — use Test Key ID while staging
- `RAZORPAY_KEY_SECRET` — use Test Key Secret while staging
- `RAZORPAY_WEBHOOK_SECRET` — webhook secret configured in Razorpay
- `CHECKOUT_ENABLED` — keep `false` until checkout is fully implemented; for staging test payments only, set `true` with Test Mode keys

Use Vercel's environment scopes carefully. Keep test keys in Preview/staging. Do not put live Razorpay keys into Preview deployments.

## 6. Before accepting real orders

This starter still needs all of the following:
- Delivery address and customer contact capture, validation and storage
- Customer authentication and safe order history/lookup
- Admin authentication and role-based authorization (the current `/admin` page is only a placeholder)
- Real product photos, final fabric/fit/size chart, actual stock and database-backed pricing
- Shipping fees, shipping provider/fulfilment, dispatch and tracking workflow
- Cancellation, refund, return/exchange and customer-support processes
- Tax/invoice configuration and appropriate business/legal policies
- Email/SMS order confirmation and privacy/terms/return policy pages
- Payment, webhook, RLS, authorization, abuse/rate-limit and refund testing

Do not enable live checkout until these are implemented and reviewed. This repository is an implementation starting point, not a promise that these features are complete.
