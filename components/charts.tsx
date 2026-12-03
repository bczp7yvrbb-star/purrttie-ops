import { rm } from '@/lib/format';
import { dayTick } from '@/lib/analytics';

// Area line chart: this period (teal, filled) against the previous period (grey, dashed).
export function TrendChart({ days, current, previous, money = true }: { days: string[]; current: number[]; previous: number[]; money?: boolean }) {
  const W = 640;
  const H = 210;
  const padL = 8;
  const padR = 8;
  const padT = 16;
  const padB = 26;
  const max = Math.max(1, ...current, ...previous);
  const n = Math.max(1, days.length - 1);
  const x = (i: number) => padL + (i / n) * (W - padL - padR);
  const y = (v: number) => padT + (1 - v / max) * (H - padT - padB);
  const path = (vals: number[]) => vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const area = `${path(current)} L${x(current.length - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`;
  const last = current.length - 1;
  const peakIdx = current.indexOf(Math.max(...current));
  const ticks = days.length > 2 ? [0, Math.floor(last / 2), last] : days.map((_, i) => i);
  const fmt = (v: number) => (money ? rm(v, 0) : String(Math.round(v)));
  const empty = current.every((v) => v === 0) && previous.every((v) => v === 0);

  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Daily ${money ? 'revenue' : 'units'}: peak ${fmt(Math.max(...current))}`}>
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <line key={f} x1={padL} x2={W - padR} y1={y(max * f)} y2={y(max * f)} stroke="var(--line)" strokeDasharray="2 4" />
        ))}
        <line x1={padL} x2={W - padR} y1={y(0)} y2={y(0)} stroke="var(--line)" />
        <text className="axis" x={W - padR} y={y(max) - 4} textAnchor="end">{fmt(max)}</text>
        {!empty && previous.some((v) => v > 0) && (
          <path d={path(previous)} fill="none" stroke="var(--faint)" strokeWidth="1.5" strokeDasharray="4 4" />
        )}
        {!empty && <path d={area} fill="var(--accent)" opacity="0.12" />}
        {!empty && <path d={path(current)} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" />}
        {!empty && current.length > 0 && <circle cx={x(last)} cy={y(current[last])} r="4.5" fill="var(--accent)" stroke="#fff" strokeWidth="2" />}
        {!empty && current[peakIdx] > 0 && peakIdx !== last && x(peakIdx) < W - 90 && (
          <text className="axis" x={x(peakIdx)} y={y(current[peakIdx]) - 8} textAnchor="middle" style={{ fill: 'var(--accent)' }}>
            {fmt(current[peakIdx])}
          </text>
        )}
        {ticks.map((i) => (
          <text key={i} className="axis" x={x(i)} y={H - 6} textAnchor={i === 0 ? 'start' : i === last ? 'end' : 'middle'}>
            {dayTick(days[i])}
          </text>
        ))}
        {empty && (
          <text x={W / 2} y={H / 2} textAnchor="middle" style={{ fill: 'var(--muted)', fontSize: 14 }}>
            No sales in this period
          </text>
        )}
      </svg>
    </div>
  );
}

export function Bars({ rows, money = true }: { rows: { label: string; value: number; sub?: string }[]; money?: boolean }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <div className="empty">Nothing to show for this period.</div>;
  return (
    <div className="bars">
      {rows.map((r) => (
        <div className="bar-row" key={r.label}>
          <span className="small" style={{ fontWeight: 600 }}>{r.label}</span>
          <div className="bar-track" aria-hidden="true">
            <div className="bar-fill" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
          <span className="mono small" style={{ textAlign: 'right' }}>
            {money ? rm(r.value, 0) : r.value}
            {r.sub && <span className="muted tiny" style={{ display: 'block' }}>{r.sub}</span>}
          </span>
        </div>
      ))}
    </div>
  );
}

export function Ring({ value, total, label, sub }: { value: number; total: number; label: string; sub: string }) {
  const pct = total ? value / total : 0;
  const r = 40;
  const c = 2 * Math.PI * r;
  const tone = pct >= 0.9 ? 'var(--good)' : pct >= 0.6 ? 'var(--accent)' : 'var(--warn)';
  return (
    <div className="ring">
      <svg viewBox="0 0 100 100" role="img" aria-label={`${label}: ${Math.round(pct * 100)}%`}>
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--bg)" strokeWidth="10" />
        <circle
          cx="50" cy="50" r={r} fill="none" stroke={tone} strokeWidth="10" strokeLinecap="round"
          strokeDasharray={`${(c * pct).toFixed(1)} ${c.toFixed(1)}`} transform="rotate(-90 50 50)"
        />
        <text x="50" y="56" textAnchor="middle" style={{ fontFamily: 'var(--mono)', fontSize: 20, fill: 'var(--ink)' }}>
          {`${Math.round(pct * 100)}%`}
        </text>
      </svg>
      <div>
        <div style={{ fontWeight: 700 }}>{label}</div>
        <div className="muted small">{sub}</div>
      </div>
    </div>
  );
}
