import { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LuBike, LuChevronLeft, LuChevronRight, LuRefreshCw, LuTrash2 } from 'react-icons/lu';
import { api, fmtDate, rupees } from '../api.js';
import { FINAL_STATUSES, ORDER_STATUSES, OUT_FOR_DELIVERY, PAYMENT_STATUSES, can, statusClass } from '../constants.js';
import Modal from '../components/Modal.jsx';
import { TableSkeleton } from '../components/Skeleton.jsx';
import { useToast } from '../components/Toast.jsx';

const PAGE = 20;

function useDebounced(value, ms) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

function InlineStatus({ order, permissions, onChanged }) {
  const notify = useToast();
  const canWrite = can(permissions, 'orders:write');
  const mutation = useMutation({
    mutationFn: status => api.updateOrder(order.id, { status }),
    onSuccess: () => { notify('Order status updated'); onChanged(); },
    onError: e => notify(e.message, 'error'),
  });

  if (!order.allowed_next?.length) {
    return <span className={`badge ${statusClass(order.status)}`}>{order.status}</span>;
  }

  // Home-delivery orders only: the server offers 'Out for delivery' for them (never for pickups), so a one-tap button is safe.
  const canGoOut = canWrite && order.is_delivery && order.allowed_next.includes(OUT_FOR_DELIVERY);

  return (
    <span className="status-cell" onClick={e => e.stopPropagation()}>
      <select
        className="inline-status"
        value={order.status}
        disabled={!canWrite || mutation.isPending}
        aria-label={`Update status for order ${order.code}`}
        onChange={e => mutation.mutate(e.target.value)}
      >
        <option value={order.status}>{order.status}</option>
        {order.allowed_next.map(status => <option key={status} value={status}>{status}</option>)}
      </select>
      {canGoOut && (
        <button type="button" className="btn sm out-btn" disabled={mutation.isPending}
          onClick={() => mutation.mutate(OUT_FOR_DELIVERY)}>
          <LuBike aria-hidden="true" />Out for delivery
        </button>
      )}
    </span>
  );
}

function OrderModal({ order, permissions, onClose, onChanged }) {
  const notify = useToast();
  const canPay = can(permissions, 'orders:payment');
  const canArchive = can(permissions, 'orders:archive') && FINAL_STATUSES.includes(order.status);
  const [f, setF] = useState({
    status: order.status, payment_status: order.payment_status,
    rider_name: order.rider_name, rider_phone: order.rider_phone, eta: order.eta,
  });
  const set = k => e => setF(x => ({ ...x, [k]: e.target.value }));

  const save = useMutation({
    mutationFn: body => api.updateOrder(order.id, body),
    onSuccess: () => { notify('Order updated'); onChanged(); onClose(); },
    onError: e => notify(e.message, 'error'),
  });
  const remove = useMutation({
    mutationFn: () => api.deleteOrder(order.id),
    onSuccess: () => { notify('Order removed from the list'); onChanged(); onClose(); },
    onError: e => notify(e.message, 'error'),
  });

  const submit = () => {
    const body = Object.fromEntries(Object.entries(f).filter(([k, v]) => v !== order[k]));
    if (!Object.keys(body).length) { onClose(); return; }
    save.mutate(body);
  };
  const confirmRemove = () => {
    if (confirm(`Remove order ${order.code} from the list? It is archived, never erased, and still counts in revenue.`)) remove.mutate();
  };

  return (
    <Modal title={`Order ${order.code}`} onClose={onClose} wide>
      <div className="order-grid">
        <div>
          <h3>Customer</h3>
          <p><b>{order.customer_name}</b><br />
            <a href={`tel:${order.phone}`}>{order.phone}</a></p>
          <p className="muted">{order.mode}{order.is_delivery ? ' (home delivery)' : ' (pickup)'}<br />{order.address || '—'}</p>
          {order.delivery_contact && <p className="muted">Delivery contact given: {order.delivery_contact}</p>}
          <h3>Items</h3>
          <table className="mini">
            <tbody>
              {order.items.map((it, i) => (
                <tr key={i}><td>{it.name} × {it.qty}</td><td className="r">{rupees(it.price_at_order * it.qty)}</td></tr>
              ))}
              <tr className="sum"><td>Total ({order.payment_method})</td><td className="r">{rupees(order.total)}</td></tr>
            </tbody>
          </table>
          <p className="muted">Placed {fmtDate(order.created_at)}</p>
        </div>

        <div>
          <h3>Update</h3>
          <label>Order status
            <select value={f.status} onChange={set('status')}>
              {[order.status, ...order.allowed_next].map(s => <option key={s}>{s}</option>)}
            </select>
            <small className="muted">
              {order.allowed_next.length ? 'Orders move one step at a time, and can be cancelled until they are finished.' : 'This order is finished.'}
            </small>
          </label>
          {order.is_delivery && order.allowed_next.includes(OUT_FOR_DELIVERY) && f.status !== OUT_FOR_DELIVERY && (
            <button type="button" className="btn out-btn block" onClick={() => setF(x => ({ ...x, status: OUT_FOR_DELIVERY }))}>
              <LuBike aria-hidden="true" />Mark as out for delivery
            </button>
          )}
          <label>Payment
            <select value={f.payment_status} onChange={set('payment_status')} disabled={!canPay}>
              {PAYMENT_STATUSES.map(s => <option key={s}>{s}</option>)}
            </select>
            {!canPay && <small className="muted">Only the owner or manager can change payment.</small>}
          </label>
          <label>Delivery person
            <input value={f.rider_name} onChange={set('rider_name')} placeholder="Name" maxLength={100} />
          </label>
          <label>Delivery person phone
            <input type="tel" value={f.rider_phone} onChange={set('rider_phone')} placeholder="Phone number" />
          </label>
          <label>Estimated arrival
            <input value={f.eta} onChange={set('eta')} placeholder="e.g. 25 minutes" maxLength={60} />
          </label>
          <p className="muted small">Customers see the status, rider and ETA on their Orders tab.</p>
        </div>
      </div>
      <div className="modal-foot">
        {canArchive && <button className="btn danger" onClick={confirmRemove} disabled={remove.isPending}><LuTrash2 aria-hidden="true" />Remove</button>}
        <span className="spacer" />
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" onClick={submit} disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save changes'}</button>
      </div>
    </Modal>
  );
}

export default function Orders({ permissions }) {
  const qc = useQueryClient();
  const notify = useToast();
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState(null);
  const dq = useDebounced(q.trim(), 300);

  // The key holds every filter: a slow answer for an old search can never replace a newer one (stale requests are
  // cancelled), and going back to a tab or filter shows what was loaded before while it refreshes.
  const { data, isPending, isFetching, error } = useQuery({
    queryKey: ['orders', status, dq, page],
    queryFn: ({ signal }) => api.orders({ status, q: dq, limit: PAGE, offset: page * PAGE, signal }),
    placeholderData: keepPreviousData,
    refetchInterval: 20_000,
    staleTime: 10_000,
  });
  useEffect(() => { if (error) notify(error.message, 'error'); }, [error, notify]);

  const items = data?.items || [];
  const total = data?.total || 0;
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const open = items.find(o => o.id === openId) || null;
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['orders'] });
    qc.invalidateQueries({ queryKey: ['order-summary'] });
    qc.invalidateQueries({ queryKey: ['stats'] });
  };

  return (
    <>
      <h1 className="page-title">Orders</h1>
      <div className="toolbar">
        <input className="search" placeholder="Search code, name or phone…" value={q}
          onChange={e => { setQ(e.target.value); setPage(0); }} />
        <select value={status} onChange={e => { setStatus(e.target.value); setPage(0); }}>
          <option value="">All statuses</option>
          {ORDER_STATUSES.map(s => <option key={s}>{s}</option>)}
        </select>
        <button className="btn" onClick={refresh} disabled={isFetching}><LuRefreshCw className={isFetching ? 'spin' : ''} aria-hidden="true" />Refresh</button>
      </div>

      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Order</th><th>Customer</th><th>Items</th><th className="r">Total</th><th>Status</th><th>Placed</th></tr></thead>
          <tbody>
            {isPending && <TableSkeleton rows={6} cols={6} />}
            {items.map(o => (
              <tr key={o.id} onClick={() => setOpenId(o.id)} className="clickable">
                <td data-label="Order"><b>{o.code}</b></td>
                <td data-label="Customer">{o.customer_name}<br /><span className="muted">{o.phone}</span></td>
                <td data-label="Items" className="items-cell">{o.items.map(i => `${i.name} ×${i.qty}`).join(', ')}</td>
                <td data-label="Total" className="r">{rupees(o.total)}</td>
                <td data-label="Status"><InlineStatus order={o} permissions={permissions} onChanged={refresh} /></td>
                <td data-label="Placed" className="muted">{fmtDate(o.created_at)}</td>
              </tr>
            ))}
            {!isPending && !items.length && <tr><td colSpan="6" className="empty">No orders found.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <button className="btn" disabled={page === 0} onClick={() => setPage(p => p - 1)}><LuChevronLeft aria-hidden="true" />Prev</button>
        <span className="muted">Page {page + 1} of {pages} · {total} orders</span>
        <button className="btn" disabled={page + 1 >= pages} onClick={() => setPage(p => p + 1)}>Next<LuChevronRight aria-hidden="true" /></button>
      </div>

      {open && <OrderModal key={open.id} order={open} permissions={permissions} onClose={() => setOpenId(null)} onChanged={refresh} />}
    </>
  );
}
