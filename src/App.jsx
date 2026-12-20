import { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LuChefHat, LuKeyRound, LuLayoutDashboard, LuLogOut, LuReceipt, LuSettings, LuUsers, LuUtensils } from 'react-icons/lu';
import { api, getToken } from './api.js';
import { can } from './constants.js';
import useOrderAlerts from './hooks/useOrderAlerts.js';
import { ToastProvider, useToast } from './components/Toast.jsx';
import { PageSkeleton } from './components/Skeleton.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Orders from './pages/Orders.jsx';
import Dishes from './pages/Dishes.jsx';
import Settings from './pages/Settings.jsx';
import Staff, { PasswordModal } from './pages/Staff.jsx';

// `needs` is the permission the server asks for; staff without it do not see the page.
const PAGES = [
  { id: 'dashboard', label: 'Dashboard', Icon: LuLayoutDashboard, View: Dashboard, needs: 'dashboard:read' },
  { id: 'orders', label: 'Orders', Icon: LuReceipt, View: Orders, needs: 'orders:read' },
  { id: 'dishes', label: 'Menu', Icon: LuUtensils, View: Dishes, needs: 'dishes:read' },
  { id: 'settings', label: 'Website', Icon: LuSettings, View: Settings, needs: 'settings:write' },
  { id: 'staff', label: 'Staff', Icon: LuUsers, View: Staff, needs: 'staff:manage' },
];
const hashId = () => location.hash.replace('#/', '');

function Shell({ onLogout }) {
  const qc = useQueryClient();
  const notify = useToast();
  const [hash, setHash] = useState(hashId());
  const [showPassword, setShowPassword] = useState(false);
  const me = useQuery({ queryKey: ['me'], queryFn: api.me, staleTime: 60_000 });
  const brand = useQuery({ queryKey: ['brand'], queryFn: api.brand, staleTime: 5 * 60_000 });
  const perms = me.data?.permissions;

  useEffect(() => {
    const onHash = () => setHash(hashId());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // right after sign-in, fetch what the first tabs need so they open instantly
  useEffect(() => {
    if (!perms) return;
    if (can(perms, 'orders:read')) qc.prefetchQuery({ queryKey: ['orders', '', '', 0], queryFn: () => api.orders({ limit: 20, offset: 0 }) });
    if (can(perms, 'dishes:read')) {
      qc.prefetchQuery({ queryKey: ['dishes', false], queryFn: () => api.dishes(false) });
      qc.prefetchQuery({ queryKey: ['categories'], queryFn: api.categories });
    }
  }, [perms, qc]);

  const onNewOrder = useCallback(() => {
    notify('New order received');
    qc.invalidateQueries({ queryKey: ['orders'] });
    qc.invalidateQueries({ queryKey: ['stats'] });
  }, [notify, qc]);
  const summary = useOrderAlerts({ enabled: can(perms, 'orders:read'), onNewOrder });

  const visible = PAGES.filter(p => can(perms, p.needs));
  const current = visible.find(p => p.id === hash) || visible[0];
  const go = id => { location.hash = '#/' + id; };
  const name = brand.data?.name || 'Admin';

  useEffect(() => { document.title = brand.data?.name ? `${brand.data.name} · Admin` : 'Admin'; }, [brand.data]);

  return (
    <div className="shell">
      <aside className="side">
        <div className="brand"><span className="mark"><LuChefHat /></span><div><b>{name}</b><small>Admin</small></div></div>
        <nav>
          {visible.map(({ id, label, Icon }) => (
            <button key={id} className={id === current?.id ? 'active' : ''} onClick={() => go(id)}>
              <Icon aria-hidden="true" />{label}
              {id === 'orders' && summary?.new_orders > 0 && <span className="nav-badge" aria-label={`${summary.new_orders} new orders`}>{summary.new_orders}</span>}
            </button>
          ))}
        </nav>
        <div className="whoami">{me.data?.username && <b>{me.data.username}</b>}<small>{me.data?.role}</small></div>
        <button className="logout" onClick={() => setShowPassword(true)}><LuKeyRound aria-hidden="true" />Password</button>
        <button className="logout" onClick={onLogout}><LuLogOut aria-hidden="true" />Sign out</button>
      </aside>
      <main className="content">{current ? <current.View go={go} permissions={perms} /> : <PageSkeleton />}</main>
      {showPassword && <PasswordModal onClose={() => setShowPassword(false)} />}
    </div>
  );
}

export default function App() {
  const qc = useQueryClient();
  const [authed, setAuthed] = useState(!!getToken());

  useEffect(() => {
    const out = () => { qc.clear(); setAuthed(false); };
    window.addEventListener('rasoi-logout', out);
    return () => window.removeEventListener('rasoi-logout', out);
  }, [qc]);

  const logout = async () => { await api.logout(); qc.clear(); setAuthed(false); };

  return (
    <ToastProvider>
      {authed ? <Shell onLogout={logout} /> : <Login onLogin={() => setAuthed(true)} />}
    </ToastProvider>
  );
}
