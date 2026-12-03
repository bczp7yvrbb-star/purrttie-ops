import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;

export function dbReady(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

// Server-side only. The service role key never reaches the browser.
export function db(): SupabaseClient {
  if (!dbReady()) throw new Error('Supabase is not connected. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Vercel.');
  if (!client) {
    client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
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
