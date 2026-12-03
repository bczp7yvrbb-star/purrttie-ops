import { NextResponse } from 'next/server';
import { syncShopify } from '@/lib/sync';
import { dbReady } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Vercel calls this once a day (see vercel.json) with the CRON_SECRET, so orders stay current
// even on days nobody opens the app.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Not allowed' }, { status: 401 });
  }
  if (!dbReady()) return NextResponse.json({ ok: false, error: 'Database not connected' }, { status: 503 });
  return NextResponse.json(await syncShopify(true));
}
