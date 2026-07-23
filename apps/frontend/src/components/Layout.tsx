import type { ReactNode } from 'react';
import { Activity, Boxes, Container, Database, Gauge, HardDrive, Home, Network, Settings, Shield, Server, Users } from 'lucide-react';
const nav = [['Übersicht', Home], ['Infrastruktur', Server], ['Proxmox', Shield], ['Virtuelle Maschinen', Gauge], ['LXC-Container', Container], ['Docker', Boxes], ['Dienste', Activity], ['Netzwerk', Network], ['Speicher', HardDrive], ['Backups', Database], ['Ollama', Activity], ['Logs', Activity], ['Benutzer', Users], ['Einstellungen', Settings]] as const;
export function Layout({ children }: { children: ReactNode }) { return <div className="shell"><aside><h1>DKL Homelab</h1><nav>{nav.map(([label, Icon]) => <a key={label} href="#"><Icon size={18}/>{label}</a>)}</nav></aside><main>{children}</main></div>; }
