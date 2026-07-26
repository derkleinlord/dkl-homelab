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
  return <div className="shell"><aside><h1>DKL Homelab</h1><nav>{nav.map(([id, path, label, Icon]) =>
    <a href={path} className={view === id ? 'nav-item active' : 'nav-item'} key={id} onClick={(event) => { event.preventDefault(); onNavigate(id); }}>
      <Icon size={18}/>{label}
    </a>
  )}</nav></aside><main>{children}</main></div>;
}
