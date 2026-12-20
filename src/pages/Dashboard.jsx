import { useQuery } from '@tanstack/react-query';
import { api, rupees } from '../api.js';
import { ORDER_STATUSES, statusClass } from '../constants.js';
import { PageSkeleton } from '../components/Skeleton.jsx';

export default function Dashboard({ go }) {
  // refreshed every 30 s, but only while this browser tab is visible; tab switches show the last numbers at once
  const { data: s, isPending, error } = useQuery({
    queryKey: ['stats'], queryFn: api.stats, refetchInterval: 30_000, staleTime: 15_000,
  });

  if (isPending) return error ? <p className="error">{error.message}</p> : <PageSkeleton />;
  const max = Math.max(1, ...s.last7.map(d => d.revenue));

  return (
    <>
      <h1 className="page-title">Dashboard</h1>
      <div className="cards">
        <div className="stat"><span>Today's orders</span><b>{s.today_orders}</b></div>
        <div className="stat"><span>Today's revenue</span><b>{rupees(s.today_revenue)}</b></div>
        <button className="stat link" onClick={() => go('orders')}>
          <span>Open orders</span><b>{s.pending_orders}</b>
        </button>
        <div className="stat"><span>All-time revenue</span><b>{rupees(s.total_revenue)}</b><small>{s.total_orders} {s.total_orders === 1 ? 'order' : 'orders'}</small></div>
      </div>

      <div className="two-col">
        <section className="panel">
          <h2>Last 7 days</h2>
          <div className="bars" aria-label="Revenue for the last 7 days">
            {s.last7.map(d => (
              <div className="bar-col" key={d.date} title={`${d.date}: ${rupees(d.revenue)} · ${d.orders} orders`}>
                <span className="bar-val">{d.revenue ? rupees(d.revenue) : ''}</span>
                <div className="bar" style={{ height: `${Math.max(3, (d.revenue / max) * 100)}%` }} />
                <span className="bar-label">{new Date(d.date + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short' })}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="panel">
          <h2>Orders by status</h2>
          <div className="chips">
            {ORDER_STATUSES.map(st => (
              <span key={st} className={`badge ${statusClass(st)}`}>{st}: <b>{s.by_status[st] || 0}</b></span>
            ))}
          </div>
          <h2 style={{ marginTop: 22 }}>Best sellers</h2>
          {s.top_dishes.length ? (
            <ol className="top">
              {s.top_dishes.map(d => <li key={d.name}><span>{d.name}</span><b>{d.qty} sold</b></li>)}
            </ol>
          ) : <p className="muted">No orders yet.</p>}
        </section>
      </div>

      {s.revenue_by_category?.length > 0 && (
        <section className="panel" style={{ marginTop: 12 }}>
          <h2>Revenue by category</h2>
          <ol className="top">
            {s.revenue_by_category.map(c => <li key={c.category}><span>{c.category}</span><b>{rupees(c.revenue)}</b></li>)}
          </ol>
        </section>
      )}
    </>
  );
}
