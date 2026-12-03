import { LoginForm } from './LoginForm';

export const dynamic = 'force-dynamic';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <div className="login">
      <div className="card">
        <div className="brand">
          <span className="brand-mark">P</span> Purrttie Ops
        </div>
        <p className="muted small" style={{ margin: 0 }}>Enter the team password to open stock, orders and shipping.</p>
        <LoginForm next={next || '/'} />
      </div>
    </div>
  );
}
