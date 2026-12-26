import { useEffect, useState } from 'react';
import { api } from '../services/api';
import type { User } from '../types/domain';

export function Login({ onLogin }: { onLogin: (user: User) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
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
        body: JSON.stringify({ username, password })
      });
      onLogin(result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Anmeldung fehlgeschlagen');
    }
  }

  return (
    <main className="login">
      <form onSubmit={submit} className="login-card">
        <img className="login-logo" src="/favicon.png?v=2" alt="DKL Logo" />
        <span className="login-brand">DKL Homelab</span>
        <h1>{bootstrap ? 'Konto anlegen' : needsBootstrap ? 'Willkommen' : 'Willkommen zurück'}</h1>
        <p>Zentrale Verwaltung für Server, Dienste und Proxmox.</p>
        <label><span className="sr-only">Benutzername</span><input autoComplete="username" placeholder="Benutzername" required value={username} onChange={(e) => setUsername(e.target.value)} /></label>
        <label><span className="sr-only">Passwort</span><input type="password" autoComplete={bootstrap ? 'new-password' : 'current-password'} placeholder="Passwort" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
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
