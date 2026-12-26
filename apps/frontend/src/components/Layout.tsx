import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BookOpen, Ellipsis, HardDrive, Home, HousePlug, LogOut, Server, Settings, Shield, SquareKanban } from 'lucide-react';

export type View = 'dashboard' | 'projects' | 'wiki' | 'proxmox' | 'synology' | 'servers' | 'smart-home' | 'settings';

const nav: readonly [View, string, string, typeof Home][] = [
  ['dashboard', '/', 'Übersicht', Home],
  ['projects', '/projects', 'Projekte', SquareKanban],
  ['wiki', '/wiki', 'Wiki', BookOpen],
  ['proxmox', '/proxmox', 'Proxmox', Shield],
  ['synology', '/synology', 'Synology', HardDrive],
  ['servers', '/servers', 'Server', Server],
  ['smart-home', '/smart-home', 'Smart Home', HousePlug]
];
// Auf dem Handy ist nur Platz für vier Einträge, diese liegen dort unter „Mehr“.
const overflow: readonly View[] = ['wiki', 'synology', 'servers'];

export function Layout({ children, view, onNavigate, onLogout }: { children: ReactNode; view: View; onNavigate: (view: View) => void; onLogout: () => Promise<void> }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [menuOpen]);

  useEffect(() => { setMoreOpen(false); }, [view]);

  async function logout() {
    setLoggingOut(true);
    try { await onLogout(); }
    finally { setLoggingOut(false); }
  }

  const link = (id: View, path: string, label: string, Icon: typeof Home, extra: string) =>
    <a href={path} className={`nav-item ${extra} ${view === id ? 'active' : ''}`} aria-current={view === id ? 'page' : undefined} title={label} key={id} onClick={(event) => { event.preventDefault(); setMoreOpen(false); onNavigate(id); }}>
      <Icon size={20} aria-hidden="true"/><span>{label}</span>
    </a>;

  return <div className="shell"><aside className="app-sidebar"><div className="brand-menu" ref={menuRef}>
    <button type="button" className={menuOpen ? 'app-brand active' : 'app-brand'} aria-haspopup="menu" aria-expanded={menuOpen} aria-label="Benutzermenü öffnen" onClick={() => setMenuOpen((open) => !open)}>
      <img src="/favicon.png?v=2" alt=""/><h1>DKL Homelab</h1>
    </button>
    {menuOpen && <div className="brand-dropdown" role="menu">
      <button type="button" role="menuitem" className={view === 'settings' ? 'active' : ''} onClick={() => { onNavigate('settings'); setMenuOpen(false); }}><Settings size={18} aria-hidden="true"/><span>Einstellungen</span></button>
      <button type="button" role="menuitem" className="logout-item" disabled={loggingOut} onClick={() => void logout()}><LogOut size={18} aria-hidden="true"/><span>{loggingOut ? 'Wird abgemeldet…' : 'Ausloggen'}</span></button>
    </div>}
  </div><nav className="app-navigation" aria-label="Hauptnavigation">{nav.map(([id, path, label, Icon]) => link(id, path, label, Icon, overflow.includes(id) ? 'nav-overflow' : ''))}
    <button type="button" className={overflow.includes(view) || moreOpen ? 'nav-item nav-more active' : 'nav-item nav-more'} aria-expanded={moreOpen} onClick={() => setMoreOpen((open) => !open)}><Ellipsis size={20} aria-hidden="true"/><span>Mehr</span></button>
  </nav>
  {moreOpen && <div className="more-menu">{nav.filter(([id]) => overflow.includes(id)).map(([id, path, label, Icon]) => link(id, path, label, Icon, ''))}</div>}
  </aside><main className="app-content">{children}</main></div>;
}
