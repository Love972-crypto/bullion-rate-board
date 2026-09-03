import {
  Download,
  History,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useState } from 'react';
import { useAuth } from '../lib/auth';

const navItems = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/admin/rates', label: 'Rates', icon: IndianRupee },
  { to: '/admin/history', label: 'History', icon: History },
  { to: '/admin/rate-locks', label: 'Locks', icon: ShieldCheck },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
  { to: '/admin/audit', label: 'Audit', icon: Download },
  { to: '/display', label: 'Display', icon: Monitor },
];

export function AdminLayout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const location = useLocation();

  const sidebar = (
    <aside className="flex h-full w-64 flex-col border-r border-slate-200 bg-white">
      <div className="border-b border-slate-200 px-5 py-4">
        <div className="text-lg font-bold text-slate-950">Bullion Board</div>
        <div className="text-xs text-slate-500">{user?.username ?? 'Admin'}</div>
      </div>
      <nav className="flex-1 space-y-1 p-3">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium ${
                  isActive ? 'bg-slate-950 text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
                }`
              }
            >
              <Icon size={18} />
              {item.label}
            </NavLink>
          );
        })}
      </nav>
      <button className="m-3 flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100" onClick={logout}>
        <LogOut size={18} />
        Logout
      </button>
    </aside>
  );

  const title = navItems.find((item) => location.pathname.startsWith(item.to))?.label ?? 'Admin';

  return (
    <div className="min-h-screen bg-slate-100">
      <div className="hidden fixed inset-y-0 left-0 z-30 lg:block">{sidebar}</div>
      {open ? <div className="fixed inset-0 z-40 bg-slate-950/30 lg:hidden" onClick={() => setOpen(false)} /> : null}
      <div className={`fixed inset-y-0 left-0 z-50 transition lg:hidden ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        {sidebar}
      </div>
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 lg:ml-64">
        <button className="rounded-md p-2 hover:bg-slate-100 lg:hidden" onClick={() => setOpen((value) => !value)}>
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
        <h1 className="text-base font-semibold text-slate-950">{title}</h1>
        <div className="text-xs text-slate-500">{user?.must_change_password ? 'Password change recommended' : user?.role}</div>
      </header>
      <main className="p-4 lg:ml-64 lg:p-6">
        <Outlet />
      </main>
    </div>
  );
}
