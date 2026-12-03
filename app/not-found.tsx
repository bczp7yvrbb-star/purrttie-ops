import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="login">
      <div className="card">
        <h1>Not found</h1>
        <p className="muted small" style={{ margin: 0 }}>This page or item does not exist, or it was deleted.</p>
        <Link href="/" className="btn primary">Back to overview</Link>
      </div>
    </div>
  );
}
