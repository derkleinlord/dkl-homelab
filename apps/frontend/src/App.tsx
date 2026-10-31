import { useEffect, useState } from 'react';
import { Layout, type View } from './components/Layout';
import { Dashboard } from './pages/Dashboard';
import { Login } from './pages/Login';
import { Proxmox } from './pages/Proxmox';
import { SettingsPage } from './pages/Settings';
import { Synology } from './pages/Synology';
import { Servers } from './pages/Servers';
import { SmartHome } from './pages/SmartHome';
import { api } from './services/api';
import type { User } from './types/domain';

const paths: Record<View, string> = { dashboard: '/', proxmox: '/proxmox', synology: '/synology', servers: '/servers', 'smart-home': '/smart-home', settings: '/settings' };
function viewFromPath(): View {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/proxmox') return 'proxmox';
  if (path === '/synology') return 'synology';
  if (path === '/servers') return 'servers';
  if (path === '/smart-home') return 'smart-home';
  if (path === '/settings') return 'settings';
  return 'dashboard';
}

export function App() {
  const [user, setUser] = useState<User | null>();
  const [view, setView] = useState<View>(viewFromPath);
  const [dataVersion, setDataVersion] = useState(0);
  useEffect(() => { api<{ user: User | null }>('/auth/me').then((res) => setUser(res.user)).catch(() => setUser(null)); }, []);
  useEffect(() => {
    const onPopState = () => setView(viewFromPath());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  function navigate(nextView: View) {
    if (nextView === view) return;
    window.history.pushState({}, '', paths[nextView]);
    setView(nextView);
  }
  async function logout() {
    await api('/auth/logout', { method: 'POST' });
    window.history.replaceState({}, '', '/');
    setView('dashboard');
    setUser(null);
  }
  if (user === undefined) return <main className="login">Lade…</main>;
  if (!user) return <Login onLogin={setUser} />;

  const content = view === 'dashboard'
    ? <Dashboard key={dataVersion}/>
    : view === 'proxmox'
      ? <Proxmox key={dataVersion}/>
      : view === 'synology'
        ? <Synology key={dataVersion}/>
        : view === 'servers'
          ? <Servers user={user} key={dataVersion}/>
          : view === 'smart-home'
            ? <SmartHome user={user} key={dataVersion}/>
            : <SettingsPage user={user} onChanged={() => setDataVersion((value) => value + 1)}/>;
  return <Layout view={view} onNavigate={navigate} onLogout={logout}>{content}</Layout>;
}
