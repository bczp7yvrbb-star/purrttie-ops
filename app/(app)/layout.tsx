import Link from 'next/link';
import { SideNav, TabBar, SettingsLink } from '@/components/Nav';
import { SyncOnOpen } from '@/components/Sync';
import { dbReady } from '@/lib/db';
import { logout } from '@/app/actions';

export const dynamic = 'force-dynamic';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const ready = dbReady();
  return (
    <div className="shell">
      <aside className="side">
        <Link href="/" className="brand">
          <span className="brand-mark">P</span> Purrttie Ops
        </Link>
        <SideNav />
        <div className="side-foot">
          <form action={logout}>
            <button className="btn small" type="submit">Sign out</button>
          </form>
        </div>
      </aside>
      <div>
        <div className="mobile-head">
          <Link href="/" className="brand">
            <span className="brand-mark">P</span> Purrttie Ops
          </Link>
          <SettingsLink />
        </div>
        <main className="main">
          {ready ? (
            <>
              <SyncOnOpen />
              {children}
            </>
          ) : (
            <div className="card">
              <h1>Almost there</h1>
              <p className="muted">
                The app is running, but it is not connected to the database yet. In Vercel, open this project, go to
                Settings, then Environment Variables, and add <span className="mono">SUPABASE_URL</span> and{' '}
                <span className="mono">SUPABASE_SERVICE_ROLE_KEY</span>. Then redeploy.
              </p>
            </div>
          )}
        </main>
      </div>
      <TabBar />
    </div>
  );
}
