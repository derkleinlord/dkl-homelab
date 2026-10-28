import type { ReactNode } from 'react';
import { HardDrive, Home, Server, Settings, Shield } from 'lucide-react';

export type View = 'dashboard' | 'proxmox' | 'synology' | 'servers' | 'settings';

const nav: readonly [View, string, string, typeof Home][] = [
  ['dashboard', '/', 'Übersicht', Home],
  ['proxmox', '/proxmox', 'Proxmox', Shield],
  ['synology', '/synology', 'Synology', HardDrive],
  ['servers', '/servers', 'Server', Server],
  ['settings', '/settings', 'Einstellungen', Settings]
];

export function Layout({ children, view, onNavigate }: { children: ReactNode; view: View; onNavigate: (view: View) => void }) {
  return <div className="shell"><aside className="app-sidebar"><div className="app-brand"><img src="/favicon.png" alt="DKL Logo"/><h1>DKL Homelab</h1></div><nav className="app-navigation" aria-label="Hauptnavigation">{nav.map(([id, path, label, Icon]) =>
    <a href={path} className={view === id ? 'nav-item active' : 'nav-item'} aria-current={view === id ? 'page' : undefined} title={label} key={id} onClick={(event) => { event.preventDefault(); onNavigate(id); }}>
      <Icon size={20} aria-hidden="true"/><span>{label}</span>
    </a>
  )}</nav></aside><main className="app-content">{children}</main></div>;
}
