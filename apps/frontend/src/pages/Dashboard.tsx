import { useEffect, useState } from 'react';
import { Boxes, Cpu, MemoryStick, Server } from 'lucide-react';
import { MetricCard } from '../components/MetricCard';
import { StatusBadge } from '../components/StatusBadge';
import { api } from '../services/api';
import type { ProxmoxResource } from '../types/domain';

type ProxmoxDashboardData = {
  nodes: {
    name: string;
    status: 'online' | 'warning' | 'offline';
    cpu: number;
    ram: number;
    storage: number;
    cpuCores?: number;
    ramUsedBytes?: number;
    ramBytes?: number;
    storageUsedBytes?: number;
    storageBytes?: number;
  }[];
  vms: ProxmoxResource[];
  lxcs: ProxmoxResource[];
  errors: { connection: string; message: string }[];
};

function Usage({ label, value }: { label: string; value: number }) {
  return <div className="bar"><span>{label}</span><progress value={value} max="100"/><b>{value}%</b></div>;
}

function formatBytes(bytes?: number) {
  if (bytes === undefined) return undefined;
  const gibibytes = bytes / 1024 ** 3;
  return `${new Intl.NumberFormat('de-DE', { maximumFractionDigits: gibibytes >= 10 ? 0 : 1 }).format(gibibytes)} GiB`;
}

function formatUsage(used?: number, total?: number) {
  if (!total) return undefined;
  return used !== undefined ? `${formatBytes(used)} / ${formatBytes(total)}` : formatBytes(total);
}

export function Dashboard() {
  const [data, setData] = useState<ProxmoxDashboardData>();
  const [error, setError] = useState('');

  function load() {
    setError('');
    api<ProxmoxDashboardData>('/proxmox/resources').then(setData).catch((err) => setError(err instanceof Error ? err.message : 'Proxmox-Daten konnten nicht geladen werden.'));
  }

  useEffect(() => {
    load();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, 5_000);
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, []);

  if (error && !data) return <div className="error">{error}</div>;
  if (!data) return <p>Lade Proxmox-Daten…</p>;
  const runningGuests = [...data.vms, ...data.lxcs].filter((guest) => guest.status === 'running').length;

  return <><header className="top"><div><span>Übersicht</span><h2>Proxmox Dashboard</h2></div></header>
    {error && <div className="error">{error}</div>}
    {data.errors.map((item) => <div className="error" key={item.connection}><strong>{item.connection}:</strong> {item.message}</div>)}
    <section className="grid metrics">
      <MetricCard title="Proxmox Nodes" value={data.nodes.length}/>
      <MetricCard title="Virtuelle Maschinen" value={data.vms.length}/>
      <MetricCard title="LXC-Container" value={data.lxcs.length}/>
      <MetricCard title="Aktive VMs & LXCs" value={runningGuests}/>
    </section>
    <div className="section-heading"><div><span>Live-Auslastung</span><h3>Proxmox Nodes</h3></div></div>
    {data.nodes.length === 0 ? <article className="card empty-state"><Server size={32}/><h3>Keine Proxmox Nodes gefunden</h3><p>Richte zuerst eine Verbindung in den Einstellungen ein.</p></article> :
      <section className="grid node-grid">{data.nodes.map((node) => <article className="card node-usage" key={node.name}>
        <div className="node-header"><div className="node-title"><Server size={22}/><div><h3>{node.name}</h3><small>Proxmox Node</small></div></div><StatusBadge status={node.status}/></div>
        <div className="usage-label"><Cpu size={17}/><span>Prozessor</span>{node.cpuCores && <strong className="usage-capacity">{node.cpuCores} Kerne</strong>}</div><Usage label="CPU" value={node.cpu}/>
        <div className="usage-label"><MemoryStick size={17}/><span>Arbeitsspeicher</span>{node.ramBytes && <strong className="usage-capacity">{formatUsage(node.ramUsedBytes, node.ramBytes)}</strong>}</div><Usage label="RAM" value={node.ram}/>
        <div className="usage-label"><Boxes size={17}/><span>Lokaler Speicher</span>{node.storageBytes && <strong className="usage-capacity">{formatUsage(node.storageUsedBytes, node.storageBytes)}</strong>}</div><Usage label="Disk" value={node.storage}/>
      </article>)}</section>}
    <section className="grid two guest-summary">
      <article className="card"><h3>Virtuelle Maschinen</h3><strong className="summary-number">{data.vms.filter((vm) => vm.status === 'running').length}</strong><span className="muted"> von {data.vms.length} laufen</span></article>
      <article className="card"><h3>LXC-Container</h3><strong className="summary-number">{data.lxcs.filter((lxc) => lxc.status === 'running').length}</strong><span className="muted"> von {data.lxcs.length} laufen</span></article>
    </section>
  </>;
}
