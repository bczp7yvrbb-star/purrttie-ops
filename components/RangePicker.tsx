import Link from 'next/link';
import type { Range } from '@/lib/data';
import { myDay } from '@/lib/format';

const PRESETS = [
  { key: 'today', label: 'Today' },
  { key: '7d', label: '7 days' },
  { key: '30d', label: '30 days' },
  { key: 'month', label: 'This month' },
  { key: 'lastmonth', label: 'Last month' },
  { key: '90d', label: '90 days' },
  { key: 'all', label: 'All time' },
];

export function RangePicker({ range, path }: { range: Range; path: string }) {
  return (
    <div className="form" style={{ gap: 10 }}>
      <div className="chips" role="group" aria-label="Date range">
        {PRESETS.map((p) => (
          <Link key={p.key} href={`${path}?r=${p.key}`} className="chip" aria-current={range.key === p.key ? 'true' : undefined} scroll={false}>
            {p.label}
          </Link>
        ))}
      </div>
      <form method="get" action={path} className="inline-form">
        <label className="field" htmlFor="from">
          From
          <input id="from" name="from" type="date" defaultValue={range.days[0]} />
        </label>
        <label className="field" htmlFor="to">
          To
          <input id="to" name="to" type="date" defaultValue={myDay(new Date(new Date(range.to).getTime() - 1))} />
        </label>
        <button className="btn" type="submit">Apply dates</button>
      </form>
    </div>
  );
}
