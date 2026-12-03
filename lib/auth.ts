// Shared team password. The cookie holds an expiry time signed with APP_SECRET.
// Uses Web Crypto so it works in middleware and in server code.

export const COOKIE = 'po_session';
const DAYS = 30;

function secret(): string {
  return process.env.APP_SECRET || '';
}

async function sign(text: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret()),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function makeSession(): Promise<{ value: string; maxAge: number }> {
  const exp = Date.now() + DAYS * 86400000;
  return { value: `${exp}.${await sign(String(exp))}`, maxAge: DAYS * 86400 };
}

export async function validSession(value: string | undefined): Promise<boolean> {
  if (!value || !secret()) return false;
  const [exp, sig] = value.split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const expected = await sign(exp);
  if (expected.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

export function passwordMatches(input: string): boolean {
  const real = process.env.APP_PASSWORD || '';
  if (!real || input.length !== real.length) return false;
  let diff = 0;
  for (let i = 0; i < real.length; i++) diff |= real.charCodeAt(i) ^ input.charCodeAt(i);
  return diff === 0;
}
