# Purrttie Ops (V2)

One place for Purrttie's stock, packaging, orders from every channel, shipping and tracking.

- **Overview:** revenue, orders, units, average order, by any date range, against the previous period, with insights.
- **Orders:** website orders sync from Shopify on their own. Shopee MY, Shopee SG, Lazada and TikTok Shop orders are added by hand for now.
- **Logistics:** every parcel by status, with tracking links and alerts for late or stuck parcels.
- **Inventory:** products, packaging and bundles. Each sale takes out the product and its packaging automatically. Each product has a full history of where its stock came from and where it went.
- **Inbound:** purchases from suppliers, with forwarder tracking, received into stock.

Built with Next.js, hosted on Vercel (free Hobby plan), data in Supabase (free plan).

## Setup (about 20 minutes, once)

### 1. Database (Supabase)
1. Open your Supabase project, then **SQL Editor**, then **New query**.
2. Open `supabase/schema.sql` from this repo, copy everything, paste, press **Run**.
3. New query again. Copy everything from `supabase/seed.sql`, paste, **Run**. This loads your products, packaging, bundles and current stock from V1. Stock tracking starts from this moment.
4. Go to **Project Settings**, then **API** (or **API Keys**). You need the **Project URL** and the **service_role** secret key for step 3.

### 2. Shopify app (for purrttie.com orders)
1. In Shopify admin go to **Settings**, then **Apps**, then **Develop apps**, then **Build apps in Dev Dashboard**.
2. Create an app called `Purrttie Ops`. In its version settings give it the Admin API scopes `read_orders` and `read_fulfillments` (add `read_all_orders` if offered, for orders older than 60 days). Release the version.
3. Install the app on your store.
4. Open the app's **Settings** and copy the **Client ID** and **Client secret** for step 3.

### 3. Hosting (Vercel)
1. In Vercel: **Add New**, then **Project**, then import this GitHub repo. Leave the build settings as they are.
2. Before deploying, open **Environment Variables** and add:

| Name | Value |
|---|---|
| `SUPABASE_URL` | Project URL from Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role secret from Supabase |
| `APP_PASSWORD` | the password your team will type |
| `APP_SECRET` | any long random text, 40+ characters |
| `CRON_SECRET` | any other long random text |
| `SHOPIFY_STORE_DOMAIN` | `bbw0ww-fj.myshopify.com` |
| `SHOPIFY_CLIENT_ID` | from the Shopify Dev Dashboard |
| `SHOPIFY_CLIENT_SECRET` | from the Shopify Dev Dashboard |

3. **Deploy.** Open the link, enter the password, then go to **Settings** and press **Sync website orders now**.

Changing a variable later needs a redeploy: **Deployments**, then the three dots on the latest one, then **Redeploy**.

## How stock moves
- **An order** (synced or manual) takes out each item plus its packaging, from the rules on each product. Editing an order fixes the difference; cancelling or deleting puts it all back.
- **Bundles** are not stocked themselves. Selling one takes out its parts, and their packaging.
- **Website orders dated before setup** are kept for sales reports but do not change stock, because they were already in the V1 count.
- **Take out of stock** (on a product) covers creator samples, giveaways, expo sales and damage.
- **Count** sets stock to what is on the shelf, and records the difference.
- **Inbound** purchases add stock when marked received.
- **Returns** do not add stock back by themselves. Use Count once the item is checked.

## Website items that do not match
If a Shopify item's SKU is unknown, the order still comes in but that item does not change stock. Fix it once in **Settings**, under items not matched, and every order with that name updates. Older Shopify SKUs (`PURR-SPCW-08`, `PURR-MCHRB-08/09/010`, and the 2-in-1 combs with no SKU) are already matched.

## Later
- Shopee MY and SG: once the Shopee Open Platform app is approved, add a sync like `lib/shopify.ts`.
- TikTok Shop and Lazada: same pattern with their seller APIs.
- EasyParcel API: delivered status for website parcels when Shopify does not receive it.

## Developing
```
npm install
npm run dev
```
Put the same variables in a `.env.local` file. `npm run seed` rebuilds `supabase/seed.sql` from `scripts/v1-data.json`.
