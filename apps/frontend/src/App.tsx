import { useEffect, useState } from 'react';
import { Layout } from './components/Layout';
import { Dashboard } from './pages/Dashboard';
import { Login } from './pages/Login';
import { Proxmox } from './pages/Proxmox';
import { api } from './services/api';
import type { User } from './types/domain';

export function App() {
  const [user, setUser] = useState<User | null>();
  useEffect(() => { api<{ user: User | null }>('/auth/me').then((res) => setUser(res.user)).catch(() => setUser(null)); }, []);
  if (user === undefined) return <main className="login">Lade…</main>;
  if (!user) return <Login onLogin={setUser} />;
  return <Layout><Dashboard /><Proxmox /></Layout>;
}
