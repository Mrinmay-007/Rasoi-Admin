import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LuKeyRound, LuPlus } from 'react-icons/lu';
import { api, fmtDate } from '../api.js';
import { ROLES } from '../constants.js';
import Modal from '../components/Modal.jsx';
import { TableSkeleton } from '../components/Skeleton.jsx';
import { useToast } from '../components/Toast.jsx';

// Change your own password (signs you out of every other device).
export function PasswordModal({ onClose }) {
  const notify = useToast();
  const [f, setF] = useState({ current_password: '', new_password: '' });
  const [busy, setBusy] = useState(false);
  const submit = async e => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.changePassword(f);
      notify('Password changed. Please sign in again.');
      window.dispatchEvent(new Event('rasoi-logout'));
    } catch (err) { notify(err.message, 'error'); setBusy(false); }
  };
  return (
    <Modal title="Change password" onClose={onClose}>
      <form onSubmit={submit}>
        <label>Current password<input type="password" autoComplete="current-password" required value={f.current_password}
          onChange={e => setF(x => ({ ...x, current_password: e.target.value }))} /></label>
        <label>New password<input type="password" autoComplete="new-password" required minLength={12} value={f.new_password}
          onChange={e => setF(x => ({ ...x, new_password: e.target.value }))} /><small className="muted">At least 12 characters.</small></label>
        <div className="modal-foot flat"><span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button></div>
      </form>
    </Modal>
  );
}

function NewStaffModal({ onClose, onCreated }) {
  const notify = useToast();
  const [f, setF] = useState({ username: '', password: '', role: 'kitchen' });
  const create = useMutation({
    mutationFn: () => api.createStaff(f),
    onSuccess: () => { notify('Account created'); onCreated(); onClose(); },
    onError: e => notify(e.message, 'error'),
  });
  const set = k => e => setF(x => ({ ...x, [k]: e.target.value }));
  return (
    <Modal title="New staff account" onClose={onClose}>
      <form onSubmit={e => { e.preventDefault(); create.mutate(); }}>
        <label>Username<input required value={f.username} onChange={set('username')} autoComplete="off" /><small className="muted">Letters, numbers, dot, dash or underscore.</small></label>
        <label>Password<input required type="password" minLength={12} value={f.password} onChange={set('password')} autoComplete="new-password" /><small className="muted">At least 12 characters.</small></label>
        <label>Role
          <select value={f.role} onChange={set('role')}>{ROLES.map(r => <option key={r}>{r}</option>)}</select>
          <small className="muted">Kitchen: moves orders along. Manager: also menu, website, payments. Owner: everything, including staff.</small>
        </label>
        <div className="modal-foot flat"><span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={create.isPending}>Create</button></div>
      </form>
    </Modal>
  );
}

export default function Staff() {
  const qc = useQueryClient();
  const notify = useToast();
  const [adding, setAdding] = useState(false);
  const { data, error } = useQuery({ queryKey: ['staff'], queryFn: api.staff });
  const reload = () => qc.invalidateQueries({ queryKey: ['staff'] });

  const patch = async (u, body, done) => {
    try { await api.updateStaff(u.id, body); notify(done); reload(); }
    catch (e) { notify(e.message, 'error'); }
  };
  const resetPassword = u => {
    const password = prompt(`New password for ${u.username} (at least 12 characters). They will be signed out everywhere.`);
    if (password) patch(u, { password }, 'Password reset');
  };

  return (
    <>
      <div className="page-head">
        <h1 className="page-title">Staff</h1>
        <button className="btn primary" onClick={() => setAdding(true)}><LuPlus aria-hidden="true" />Add staff</button>
      </div>
      {error && <p className="error">{error.message}</p>}
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Username</th><th>Role</th><th>Active</th><th>Created</th><th></th></tr></thead>
          <tbody>
            {!data && !error && <TableSkeleton rows={3} cols={5} />}
            {data?.map(u => (
              <tr key={u.id} className={u.is_active ? '' : 'dim'}>
                <td data-label="Username"><b>{u.username}</b></td>
                <td data-label="Role">
                  <select value={u.role} aria-label={`${u.username} role`} onChange={e => patch(u, { role: e.target.value }, 'Role changed')}>
                    {ROLES.map(r => <option key={r}>{r}</option>)}
                  </select>
                </td>
                <td data-label="Active">
                  <button className={`switch${u.is_active ? ' on' : ''}`} role="switch" aria-checked={u.is_active}
                    aria-label={`${u.username} active`} onClick={() => patch(u, { is_active: !u.is_active }, u.is_active ? 'Account disabled' : 'Account enabled')}><i /></button>
                </td>
                <td data-label="Created" className="muted">{fmtDate(u.created_at)}</td>
                <td className="actions"><button className="btn sm" onClick={() => resetPassword(u)}><LuKeyRound aria-hidden="true" />Reset password</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {adding && <NewStaffModal onClose={() => setAdding(false)} onCreated={reload} />}
    </>
  );
}
