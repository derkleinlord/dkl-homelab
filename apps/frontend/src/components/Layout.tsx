import { WebsiteLayout } from '@derkleinlord/website-layout';
import '@derkleinlord/website-layout/styles.css';
import { HardDrive, Home, HousePlug, Server, Settings, Shield } from 'lucide-react';
import { useState, type ReactNode } from 'react';

export type View = 'dashboard' | 'proxmox' | 'synology' | 'servers' | 'smart-home' | 'settings';

const nav: readonly [View, string, string, typeof Home][] = [
  ['dashboard', '/', 'Übersicht', Home],
  ['proxmox', '/proxmox', 'Proxmox', Shield],
  ['synology', '/synology', 'Synology', HardDrive],
  ['servers', '/servers', 'Server', Server],
  ['smart-home', '/smart-home', 'Smart Home', HousePlug],
  ['settings', '/settings', 'Einstellungen', Settings],
];

interface LayoutProps {
  children: ReactNode;
  view: View;
  onNavigate: (view: View) => void;
  onLogout: () => Promise<void>;
}

export function Layout({ children, view, onNavigate, onLogout }: LayoutProps) {
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);

  async function logout() {
    setLoggingOut(true);
    setLogoutFailed(false);
    try {
      await onLogout();
    } catch {
      setLogoutFailed(true);
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <WebsiteLayout
      name="DKL Homelab"
      logoSrc="/favicon.png"
      theme={{
        '--website-background': 'var(--bg)',
        '--website-surface': 'var(--panel)',
        '--website-text': 'var(--text)',
        '--website-border': '#223656',
        '--website-accent': '#245197',
      }}
      navigation={nav.map(([id, href, label, Icon]) => ({
        href,
        label,
        active: view === id,
        icon: <Icon size={18} aria-hidden="true" />,
        onClick: (event) => {
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          onNavigate(id);
        },
      }))}
      actions={<button type="button" className="ghost" disabled={loggingOut} onClick={() => void logout()}>
        {loggingOut ? 'Wird abgemeldet…' : 'Ausloggen'}
      </button>}
    >
      {logoutFailed && <p className="error" role="alert">Abmelden fehlgeschlagen. Bitte versuche es erneut.</p>}
      {children}
    </WebsiteLayout>
  );
}
