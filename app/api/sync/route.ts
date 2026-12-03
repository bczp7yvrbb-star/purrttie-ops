import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { syncShopify } from '@/lib/sync';
import { dbReady } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Called by the app when a page opens (only syncs if the last sync is over 10 minutes old)
// and by the Sync now button (?force=1). Requires the team login (checked in middleware).
export async function POST(req: Request) {
  if (!dbReady()) return NextResponse.json({ ok: false, error: 'Database not connected' }, { status: 503 });
  const force = new URL(req.url).searchParams.get('force') === '1';
  const result = await syncShopify(force);
  if (result.ok && !result.skipped && result.count > 0) revalidatePath('/', 'layout');
  return NextResponse.json(result);
}
