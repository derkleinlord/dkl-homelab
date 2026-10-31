import { useEffect, useRef, useState, type ReactNode } from 'react';
import { HardDrive, Home, HousePlug, LogOut, Server, Settings, Shield } from 'lucide-react';

export type View = 'dashboard' | 'proxmox' | 'synology' | 'servers' | 'smart-home' | 'settings';

const nav: readonly [View, string, string, typeof Home][] = [
  ['dashboard', '/', 'Übersicht', Home],
  ['proxmox', '/proxmox', 'Proxmox', Shield],
  ['synology', '/synology', 'Synology', HardDrive],
  ['servers', '/servers', 'Server', Server],
  ['smart-home', '/smart-home', 'Smart Home', HousePlug]
];

export function Layout({ children, view, onNavigate, onLogout }: { children: ReactNode; view: View; onNavigate: (view: View) => void; onLogout: () => Promise<void> }) {
  const [menuOpen, setMenuOpen] = useState(false);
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

  async function logout() {
    setLoggingOut(true);
    try { await onLogout(); }
    finally { setLoggingOut(false); }
  }

  return <div className="shell"><aside className="app-sidebar"><div className="brand-menu" ref={menuRef}>
    <button type="button" className={menuOpen ? 'app-brand active' : 'app-brand'} aria-haspopup="menu" aria-expanded={menuOpen} aria-label="Benutzermenü öffnen" onClick={() => setMenuOpen((open) => !open)}>
      <img src="/favicon.png" alt=""/><h1>DKL Homelab</h1>
    </button>
    {menuOpen && <div className="brand-dropdown" role="menu">
      <button type="button" role="menuitem" className={view === 'settings' ? 'active' : ''} onClick={() => { onNavigate('settings'); setMenuOpen(false); }}><Settings size={18} aria-hidden="true"/><span>Einstellungen</span></button>
      <button type="button" role="menuitem" className="logout-item" disabled={loggingOut} onClick={() => void logout()}><LogOut size={18} aria-hidden="true"/><span>{loggingOut ? 'Wird abgemeldet…' : 'Ausloggen'}</span></button>
    </div>}
  </div><nav className="app-navigation" aria-label="Hauptnavigation">{nav.map(([id, path, label, Icon]) =>
    <a href={path} className={view === id ? 'nav-item active' : 'nav-item'} aria-current={view === id ? 'page' : undefined} title={label} key={id} onClick={(event) => { event.preventDefault(); onNavigate(id); }}>
      <Icon size={20} aria-hidden="true"/><span>{label}</span>
    </a>
  )}</nav></aside><main className="app-content">{children}</main></div>;
}
