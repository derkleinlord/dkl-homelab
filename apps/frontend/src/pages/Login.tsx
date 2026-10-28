import { useEffect, useState } from 'react';
import { api } from '../services/api';
import type { User } from '../types/domain';

export function Login({ onLogin }: { onLogin: (user: User) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('Dennis');
  const [bootstrap, setBootstrap] = useState(false);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void api<{ needsBootstrap: boolean }>('/auth/status')
      .then((result) => setNeedsBootstrap(result.needsBootstrap))
      .catch(() => setNeedsBootstrap(false));
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    try {
      const result = await api<{ user: User }>(bootstrap ? '/auth/bootstrap' : '/auth/login', {
        method: 'POST',
        body: JSON.stringify(bootstrap ? { name, email, password } : { email, password })
      });
      onLogin(result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Anmeldung fehlgeschlagen');
    }
  }

  return (
    <main className="login">
      <form onSubmit={submit} className="card login-card">
        <img className="login-logo" src="/favicon.png" alt="DKL Logo" />
        <h1>DKL Homelab</h1>
        <p>Zentrale Verwaltung für Server, Dienste und Proxmox.</p>
        {bootstrap && <label>Name<input value={name} onChange={(e) => setName(e.target.value)} /></label>}
        <label>E-Mail<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>Passwort<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {error && <div className="error">{error}</div>}
        <button>{bootstrap ? 'Eigentümer anlegen' : 'Anmelden'}</button>
        {needsBootstrap && (
          <button type="button" className="ghost" onClick={() => setBootstrap(!bootstrap)}>
            {bootstrap ? 'Zur Anmeldung' : 'Ersten Eigentümer anlegen'}
          </button>
        )}
      </form>
    </main>
  );
}
