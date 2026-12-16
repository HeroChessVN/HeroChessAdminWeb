import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { adminNavItems } from '../components/layout/Sidebar';
import { hasPermission } from '../lib/permissions';

export function DashboardPage() {
  const { permissions } = useAuth();
  const tasks = adminNavItems.filter(item => item.to !== '/' && hasPermission(permissions, item.domain));

  return <nav aria-label="Tác vụ quản trị">
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {tasks.map(({ to, label, icon: Icon }) => <li key={to}>
        <Link to={to} className="flex items-center gap-3 rounded-xl border border-border bg-panel p-4 text-sm font-semibold hover:border-gold-500">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-gold-500/15 text-gold-500"><Icon size={19} /></span>
          <span className="flex-1">{label}</span>
          <ArrowRight size={16} className="text-ink-muted" aria-hidden />
        </Link>
      </li>)}
    </ul>
  </nav>;
}