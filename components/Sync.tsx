'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

// Quietly pulls new website orders when the app opens (the server skips it if synced in the last 10 minutes).
export function SyncOnOpen() {
  const router = useRouter();
  useEffect(() => {
    let gone = false;
    fetch('/api/sync', { method: 'POST' })
      .then((r) => r.json())
      .then((r) => {
        if (!gone && r?.ok && !r.skipped && r.count > 0) router.refresh();
      })
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [router]);
  return null;
}

export function SyncNowButton() {
  const router = useRouter();
  const [state, setState] = useState<{ busy: boolean; msg?: string; bad?: boolean }>({ busy: false });
  async function run() {
    setState({ busy: true });
    try {
      const r = await fetch('/api/sync?full=1', { method: 'POST' }).then((x) => x.json());
      if (r.ok) {
        const where = r.store ? ` Store: ${r.store} (${r.domain}).` : '';
        const seen = typeof r.found === 'number' ? ` Shopify returned ${r.found} order${r.found === 1 ? '' : 's'}${r.tests ? `, ${r.tests} of them test orders` : ''}.` : '';
        const access = r.scope ? ` Access: ${r.scope}.` : '';
        setState({ busy: false, bad: r.count === 0, msg: `Done. ${r.count} website order${r.count === 1 ? '' : 's'} saved.${seen}${where}${access}` });
      }
      else setState({ busy: false, bad: true, msg: r.error || r.skipped || 'Sync failed.' });
      router.refresh();
    } catch {
      setState({ busy: false, bad: true, msg: 'Could not reach the server. Check your connection.' });
    }
  }
  return (
    <div className="form">
      <div>
        <button type="button" className="btn primary" onClick={run} disabled={state.busy}>
          {state.busy ? 'Syncing…' : 'Sync website orders now'}
        </button>
      </div>
      {state.msg && <div className={`msg ${state.bad ? 'error' : 'ok'}`} role="status">{state.msg}</div>}
    </div>
  );
}
