import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;

// Accept the URL however it was pasted: quotes, a leading "SUPABASE_URL=", no https://, /rest/v1/ on the end,
// or just the project ID.
export function projectUrl(): string {
  let v = (process.env.SUPABASE_URL || '').trim();
  v = v.replace(/^SUPABASE_URL\s*=\s*/i, '').replace(/^['"`]+|['"`]+$/g, '').trim();
  if (/^[a-z0-9]{15,30}$/.test(v)) v = `https://${v}.supabase.co`;
  if (v && !/^https?:\/\//i.test(v)) v = `https://${v}`;
  v = v.replace(/\/+$/, '').replace(/\/rest\/v1$/i, '').replace(/\/+$/, '');
  return v;
}

function cleanKey(): string {
  return (process.env.SUPABASE_SERVICE_ROLE_KEY || '')
    .trim()
    .replace(/^SUPABASE_SERVICE_ROLE_KEY\s*=\s*/i, '')
    .replace(/^['"`]+|['"`]+$/g, '')
    .trim();
}

export function dbReady(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

// Server-side only. The service role key never reaches the browser.
export function db(): SupabaseClient {
  if (!dbReady()) throw new Error('Supabase is not connected. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Vercel.');
  if (!client) {
    client = createClient(projectUrl(), cleanKey(), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

export async function getSetting(key: string): Promise<string | null> {
  const { data } = await db().from('settings').select('value').eq('key', key).maybeSingle();
  return data?.value ?? null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  await db().from('settings').upsert({ key, value });
}

// One cheap query to confirm the database is reachable and set up. Returns a plain-language problem, or null when fine.
export async function dbProblem(): Promise<string | null> {
  try {
    const { error } = await db().from('products').select('id', { head: true, count: 'exact' }).limit(1);
    if (!error) return null;
    const m = `${error.message || ''} ${(error as { code?: string }).code || ''}`;
    if (/permission denied/i.test(m)) {
      return 'The database blocked the app (permission denied). Run supabase/grants.sql in the Supabase SQL Editor, then reload this page.';
    }
    if (/does not exist|PGRST205|schema cache/i.test(m)) {
      return 'The tables are missing. Run supabase/schema.sql and then supabase/seed.sql in the Supabase SQL Editor, then reload.';
    }
    if (/Invalid API key|JWT|apikey|401|No API key/i.test(m)) {
      return 'Supabase rejected the key. In Vercel, check SUPABASE_SERVICE_ROLE_KEY is the secret key (starts with sb_secret_), then redeploy.';
    }
    return `Database error: ${error.message || m}`;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/fetch failed|ENOTFOUND|getaddrinfo|Invalid URL|supabaseUrl/i.test(msg)) {
      const got = projectUrl().slice(0, 60) || '(empty)';
      return `Cannot reach Supabase. The app received SUPABASE_URL as "${got}". In Vercel, set it to exactly https://<your project id>.supabase.co, then redeploy.`;
    }
    return `Database error: ${msg}`;
  }
}
