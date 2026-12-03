import 'server-only';

// purrttie.com runs on Shopify. Since January 2026 a store's own app gets a client ID and secret
// from the Shopify Dev Dashboard and swaps them for a short-lived access token (client credentials grant).

const API_VERSION = process.env.SHOPIFY_API_VERSION || '2026-07';

let cached: { token: string; expires: number; scope: string } | null = null;

export function shopifyReady(): boolean {
  return Boolean(process.env.SHOPIFY_STORE_DOMAIN && process.env.SHOPIFY_CLIENT_ID && process.env.SHOPIFY_CLIENT_SECRET);
}

function shop(): string {
  return (process.env.SHOPIFY_STORE_DOMAIN || '').replace(/^https?:\/\//, '').replace(/\/+$/, '');
}

async function token(): Promise<string> {
  if (cached && cached.expires > Date.now() + 60_000) return cached.token;
  const res = await fetch(`https://${shop()}/admin/oauth/access_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: process.env.SHOPIFY_CLIENT_ID!,
      client_secret: process.env.SHOPIFY_CLIENT_SECRET!,
    }),
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Shopify refused the app login (${res.status}). Check the client ID and secret, and that the app is installed on the store.`);
  }
  const body = (await res.json()) as { access_token: string; expires_in?: number; scope?: string };
  cached = { token: body.access_token, expires: Date.now() + (body.expires_in ?? 3600) * 1000, scope: body.scope || '' };
  return body.access_token;
}

async function gql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const res = await fetch(`https://${shop()}/admin/api/${API_VERSION}/graphql.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': await token() },
    body: JSON.stringify({ query, variables }),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Shopify API error ${res.status}`);
  const body = (await res.json()) as { data?: T; errors?: { message: string }[] };
  if (body.errors?.length) throw new Error('Shopify: ' + body.errors.map((e) => e.message).join('; '));
  return body.data as T;
}

const ORDERS_QUERY = `
query Orders($cursor: String, $query: String) {
  orders(first: 50, after: $cursor, query: $query, sortKey: UPDATED_AT) {
    pageInfo { hasNextPage endCursor }
    nodes {
      id
      name
      createdAt
      updatedAt
      cancelledAt
      test
      displayFulfillmentStatus
      currentTotalPriceSet { shopMoney { amount } }
      lineItems(first: 50) {
        nodes {
          sku
          title
          variantTitle
          currentQuantity
          originalUnitPriceSet { shopMoney { amount } }
        }
      }
      fulfillments(first: 10) {
        status
        displayStatus
        createdAt
        deliveredAt
        trackingInfo(first: 3) { number company url }
      }
    }
  }
}`;

type ShopifyOrder = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  cancelledAt: string | null;
  test: boolean;
  displayFulfillmentStatus: string;
  currentTotalPriceSet: { shopMoney: { amount: string } };
  lineItems: {
    nodes: {
      sku: string | null;
      title: string;
      variantTitle: string | null;
      currentQuantity: number;
      originalUnitPriceSet: { shopMoney: { amount: string } };
    }[];
  };
  fulfillments: {
    status: string;
    displayStatus: string | null;
    createdAt: string;
    deliveredAt: string | null;
    trackingInfo: { number: string | null; company: string | null; url: string | null }[];
  }[];
};

export type OrderPayload = Record<string, unknown>;

// Turn one Shopify order into the shape save_order() in the database expects.
function toPayload(o: ShopifyOrder): OrderPayload {
  const live = o.fulfillments.filter((f) => f.status !== 'CANCELLED');
  const withTracking = live.find((f) => f.trackingInfo?.some((t) => t.number)) || live[0];
  const t = withTracking?.trackingInfo?.find((x) => x.number) || withTracking?.trackingInfo?.[0];
  const delivered = live.find((f) => f.displayStatus === 'DELIVERED' || f.deliveredAt);

  let status = 'to_ship';
  if (o.cancelledAt) status = 'cancelled';
  else if (delivered) status = 'delivered';
  else if (live.length || ['FULFILLED', 'PARTIALLY_FULFILLED'].includes(o.displayFulfillmentStatus)) status = 'shipped';

  return {
    channel: 'website',
    external_id: o.id,
    order_ref: o.name,
    order_date: o.createdAt,
    total: Number(o.currentTotalPriceSet?.shopMoney?.amount || 0),
    status,
    source: 'sync',
    courier: t?.company || null,
    tracking_number: t?.number || null,
    tracking_url: t?.url || null,
    shipped_at: withTracking?.createdAt || null,
    delivered_at: delivered ? delivered.deliveredAt || null : null,
    items: o.lineItems.nodes.map((li) => ({
      sku: li.sku || '',
      title: `${li.title} / ${li.variantTitle || 'Default Title'}`,
      qty: li.currentQuantity,
      unit_price: Number(li.originalUnitPriceSet?.shopMoney?.amount || 0),
    })),
  };
}

// Which store the app is really talking to, and what it is allowed to read.
export async function shopCheck(): Promise<{ store: string; domain: string; scope: string }> {
  const data: { shop: { name: string; myshopifyDomain: string } } = await gql('query { shop { name myshopifyDomain } }', {});
  return { store: data.shop.name, domain: data.shop.myshopifyDomain, scope: cached?.scope || '' };
}

// Every non-test order changed since `since` (or all orders when since is null).
export async function fetchShopifyOrders(since: string | null): Promise<{ orders: OrderPayload[]; found: number; tests: number }> {
  const out: OrderPayload[] = [];
  let found = 0;
  let tests = 0;
  let cursor: string | null = null;
  const query = since ? `updated_at:>='${since}'` : null;
  for (let page = 0; page < 40; page++) {
    const data: { orders: { pageInfo: { hasNextPage: boolean; endCursor: string }; nodes: ShopifyOrder[] } } =
      await gql(ORDERS_QUERY, { cursor, query });
    for (const o of data.orders.nodes) {
      found++;
      if (o.test) tests++;
      else out.push(toPayload(o));
    }
    if (!data.orders.pageInfo.hasNextPage) break;
    cursor = data.orders.pageInfo.endCursor;
  }
  return { orders: out, found, tests };
}
