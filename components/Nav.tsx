'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icons } from '@/components/icons';

const ITEMS = [
  { href: '/', label: 'Overview', tab: 'Overview', icon: Icons.overview },
  { href: '/orders', label: 'Orders', tab: 'Orders', icon: Icons.orders },
  { href: '/logistics', label: 'Logistics', tab: 'Shipping', icon: Icons.truck },
  { href: '/inventory', label: 'Inventory', tab: 'Stock', icon: Icons.box },
  { href: '/inbound', label: 'Inbound', tab: 'Inbound', icon: Icons.inbound },
];

function active(path: string, href: string) {
  return href === '/' ? path === '/' : path === href || path.startsWith(href + '/');
}

export function SideNav() {
  const path = usePathname();
  return (
    <nav className="nav" aria-label="Main">
      {[...ITEMS, { href: '/settings', label: 'Settings', tab: 'Settings', icon: Icons.settings }].map((i) => (
        <Link key={i.href} href={i.href} aria-current={active(path, i.href) ? 'page' : undefined}>
          <i.icon />
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

export function TabBar() {
  const path = usePathname();
  return (
    <nav className="tabs" aria-label="Main">
      {ITEMS.map((i) => (
        <Link key={i.href} href={i.href} aria-current={active(path, i.href) ? 'page' : undefined}>
          <i.icon />
          {i.tab}
        </Link>
      ))}
    </nav>
  );
}

export function SettingsLink() {
  const path = usePathname();
  return (
    <Link href="/settings" className="btn small" aria-current={path.startsWith('/settings') ? 'page' : undefined} aria-label="Settings">
      <Icons.settings />
    </Link>
  );
}
