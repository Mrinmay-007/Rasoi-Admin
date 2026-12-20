import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { LuChefHat } from 'react-icons/lu';
import { api } from '../api.js';

export default function Login({ onLogin }) {
  const brand = useQuery({ queryKey: ['brand'], queryFn: api.brand, staleTime: 5 * 60_000 });
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async e => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await api.login(username, password); onLogin(); }
    catch (err) { setError(err.status === 429 ? 'Too many attempts. Wait a few minutes and try again.' : err.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <div className="mark"><LuChefHat /></div>
        <h1>{brand.data?.name || 'Admin panel'}</h1>
        <p className="muted">Kitchen admin panel</p>
        <label>Username
          <input autoComplete="username" autoFocus required value={username} onChange={e => setUsername(e.target.value)} />
        </label>
        <label>Password
          <input type="password" autoComplete="current-password" required value={password}
            onChange={e => setPassword(e.target.value)} />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn primary block" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  );
}
