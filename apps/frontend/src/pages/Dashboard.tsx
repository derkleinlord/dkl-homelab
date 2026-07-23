import { useEffect, useState } from 'react';
import { MetricCard } from '../components/MetricCard';
import { StatusBadge } from '../components/StatusBadge';
import { api } from '../services/api';
import type { DashboardData } from '../types/domain';

export function Dashboard() {
  const [data, setData] = useState<DashboardData>(); const [error, setError] = useState('');
  useEffect(() => { api<DashboardData>('/dashboard').then(setData).catch((err) => setError(err.message)); }, []);
  if (error) return <div className="error">{error}</div>; if (!data) return <p>Lade Dashboard…</p>;
  return <><header className="top"><div><span>Übersicht</span><h2>Willkommen im DKL Homelab</h2></div><button>Aktualisieren</button></header><section className="grid metrics"><MetricCard title="Server" value={data.cards.servers}/><MetricCard title="Laufende Dienste" value={data.cards.runningServices}/><MetricCard title="Container" value={data.cards.runningContainers}/><MetricCard title="Warnungen" value={data.cards.warnings}/></section><section className="grid two"><article className="card"><h3>Ressourcen</h3>{[['CPU', data.resources.cpu], ['RAM', data.resources.ram], ['Speicher', data.resources.storage]].map(([label, value]) => <div className="bar" key={label}><span>{label}</span><progress value={value} max="100"/><b>{value}%</b></div>)}<p>Netzwerk: ↓ {data.resources.networkIn} / ↑ {data.resources.networkOut}</p></article><article className="card"><h3>Backup-Status</h3><p>{data.backupStatus}</p><h3>Favoriten</h3><div className="chips">{data.favorites.map((f) => <button key={f}>{f}</button>)}</div></article><article className="card"><h3>Serverstatus</h3>{data.serverStatus.map((server) => <div className="row" key={server.name}><span>{server.name}</span><StatusBadge status={server.status}/></div>)}</article><article className="card"><h3>Aktuelle Ereignisse</h3><ul>{data.events.map((event) => <li key={event}>{event}</li>)}</ul><h3>Ausgefallene Dienste</h3>{data.failedServices.map((service) => <p key={service.name} className="danger">{service.name} auf {service.server}</p>)}</article></section></>;
}
