import { useEffect, useState } from 'react';
import { Layout, type View } from './components/Layout';
import { Dashboard } from './pages/Dashboard';
import { Login } from './pages/Login';
import { Projects } from './pages/Projects';
import { Proxmox } from './pages/Proxmox';
import { SettingsPage } from './pages/Settings';
import { Synology } from './pages/Synology';
import { Servers } from './pages/Servers';
import { SmartHome } from './pages/SmartHome';
import { Wiki } from './pages/Wiki';
import { confirmLeave, hasUnsaved } from './services/unsaved';
import { api } from './services/api';
import type { User } from './types/domain';

const paths: Record<View, string> = { dashboard: '/', projects: '/projects', wiki: '/wiki', proxmox: '/proxmox', synology: '/synology', servers: '/servers', 'smart-home': '/smart-home', settings: '/settings' };

/** Der erste Pfadteil wählt die Ansicht, der zweite ein Objekt darin, z. B. /projects/<id>. */
function routeFromPath(): { view: View; id?: string } {
  const [first, id] = window.location.pathname.split('/').filter(Boolean);
  const view = (Object.keys(paths) as View[]).find((key) => paths[key] === `/${first}`) ?? 'dashboard';
  return { view, id };
}

export function App() {
  const [user, setUser] = useState<User | null>();
  const [route, setRoute] = useState(routeFromPath);
  const [dataVersion, setDataVersion] = useState(0);
  useEffect(() => { api<{ user: User | null }>('/auth/me').then((res) => setUser(res.user)).catch(() => setUser(null)); }, []);
  useEffect(() => {
    let current = window.location.pathname;
    const onPopState = () => {
      // Bei ungespeichertem Text kann man das Zurückgehen abbrechen.
      if (!confirmLeave()) return window.history.pushState({}, '', current);
      current = window.location.pathname;
      setRoute(routeFromPath());
    };
    const onNavigate = () => { current = window.location.pathname; };
    window.addEventListener('dkl:navigated', onNavigate);
    // Mit offenem Entwurf bleibt die Seite stehen, sonst wäre der Text weg.
    const onUnauthorized = () => { if (!hasUnsaved()) setUser(null); };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('dkl:unauthorized', onUnauthorized);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('dkl:navigated', onNavigate);
      window.removeEventListener('dkl:unauthorized', onUnauthorized);
    };
  }, []);

  function navigate(view: View, id?: string) {
    if ((view === route.view && id === route.id) || !confirmLeave()) return;
    window.history.pushState({}, '', id ? `${paths[view]}/${id}` : paths[view]);
    window.dispatchEvent(new Event('dkl:navigated'));
    setRoute({ view, id });
  }
  async function logout() {
    if (!confirmLeave()) return;
    await api('/auth/logout', { method: 'POST' });
    window.history.replaceState({}, '', '/');
    setRoute({ view: 'dashboard', id: undefined });
    setUser(null);
  }
  if (user === undefined) return <main className="login">Lade…</main>;
  if (!user) return <Login onLogin={setUser} />;

  const { view, id } = route;
  const content = view === 'dashboard'
    ? <Dashboard key={dataVersion} user={user} onOpen={navigate}/>
    : view === 'wiki'
      ? <Wiki user={user} pageId={id} onOpen={(pageId) => navigate('wiki', pageId)}/>
      : view === 'projects'
      ? <Projects user={user} projectId={id} onOpen={(projectId) => navigate('projects', projectId)}/>
      : view === 'proxmox'
        ? <Proxmox key={dataVersion}/>
        : view === 'synology'
          ? <Synology key={dataVersion}/>
          : view === 'servers'
            ? <Servers user={user} key={dataVersion}/>
            : view === 'smart-home'
              ? <SmartHome user={user} key={dataVersion}/>
              : <SettingsPage user={user} onChanged={() => setDataVersion((value) => value + 1)}/>;
  return <Layout view={view} onNavigate={(next) => navigate(next)} onLogout={logout}>{content}</Layout>;
}
