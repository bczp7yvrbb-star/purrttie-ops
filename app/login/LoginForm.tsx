'use client';

import { useActionState } from 'react';
import { login } from '@/app/actions';

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action} className="form">
      <input type="hidden" name="next" value={next} />
      <label className="field" htmlFor="password">
        Password
        <input id="password" name="password" type="password" autoComplete="current-password" required autoFocus />
      </label>
      {state?.error && <div className="msg error" role="alert">{state.error}</div>}
      <button className="btn primary" type="submit" disabled={pending}>
        {pending ? 'Checking…' : 'Open'}
      </button>
    </form>
  );
}
