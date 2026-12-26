import { useState } from 'react';
import { Boxes, Cpu, Download, Gauge, HardDrive, MemoryStick, Server, Upload } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { FavoritesTile, MyTasksTile, RecentWikiTile } from '../components/DashboardTiles';
import { useTile } from '../hooks/useTile';
import type { ProxmoxResource, SynologySystem, User } from '../types/domain';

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

type MySpeedData = {
  configured: boolean;
  latest?: {
    id?: number;
    ping: number;
    jitter: number | null;
    download: number;
    upload: number;
    created: string;
    serverName?: string;
  };
  error?: string;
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

function TileState({ error }: { error?: string }) {
  return error ? <div className="error">{error}</div> : <article className="card muted">Wird geladen…</article>;
}

// Jeder Bereich lädt für sich, damit ein langsames oder defektes System die anderen nicht aufhält.
function ProxmoxSection() {
  const { data, error } = useTile<ProxmoxDashboardData>('/proxmox/resources', 'Proxmox-Daten konnten nicht geladen werden.');
  if (!data) return <><div className="section-heading"><div><span>Live-Auslastung</span><h3>Proxmox Nodes</h3></div></div><TileState error={error}/></>;
  return <>
    {error && <div className="error">{error}</div>}
    {data.errors.map((item) => <div className="error" key={item.connection}><strong>{item.connection}:</strong> {item.message}</div>)}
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

function SpeedtestSection() {
  const { data: mySpeed, error } = useTile<MySpeedData>('/myspeed/latest', 'MySpeed-Daten konnten nicht geladen werden.');
  return <>
    <div className="section-heading"><div><span>Internet</span><h3>Letzter Speedtest</h3></div></div>
    {!mySpeed ? <TileState error={error}/> : !mySpeed.configured ? <article className="card empty-state"><Gauge size={32}/><h3>MySpeed nicht eingerichtet</h3><p>Trage die Adresse mit <code>MYSPEED_URL</code> in der .env-Datei ein.</p></article> :
      mySpeed.error ? <div className="error">{mySpeed.error}</div> :
      mySpeed.latest && <section className="grid speedtest-metrics">
        <article className="card metric speedtest-card"><span><Download size={18}/> Download</span><strong>{mySpeed.latest.download.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong><small>Mbit/s</small></article>
        <article className="card metric speedtest-card"><span><Upload size={18}/> Upload</span><strong>{mySpeed.latest.upload.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong><small>Mbit/s</small></article>
        <article className="card metric speedtest-card"><span><Gauge size={18}/> Ping</span><strong>{mySpeed.latest.ping.toLocaleString('de-DE', { maximumFractionDigits: 0 })}</strong><small>ms</small></article>
        <p className="speedtest-time">Gemessen {new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(mySpeed.latest.created))}{mySpeed.latest.serverName ? ` · ${mySpeed.latest.serverName}` : ''}</p>
      </section>}
  </>;
}

function SynologySection() {
  const { data, error } = useTile<{ systems: SynologySystem[] }>('/synology/status', 'Synology-Daten konnten nicht geladen werden.');
  return <>
    <div className="section-heading"><div><span>NAS</span><h3>Synology</h3></div></div>
    {error && <div className="error">{error}</div>}
    {!data ? !error && <TileState/> : data.systems.length === 0 ? <article className="card empty-state"><HardDrive size={32}/><h3>Keine Synology eingerichtet</h3><p>Richte das NAS unter Einstellungen → Synology ein.</p></article> :
      <section className="grid node-grid">{data.systems.map((nas) => <article className="card node-usage" key={nas.id}>
        <div className="node-header"><div className="node-title"><HardDrive size={22}/><div><h3>{nas.name}</h3><small>{nas.model || 'Synology NAS'}</small></div></div><StatusBadge status={nas.status}/></div>
        {nas.error && <div className="error">{nas.error}</div>}
        {nas.disks.some((disk) => disk.warning) &&
          <div className="danger"><strong>SMART-Warnung:</strong> {nas.disks.filter((disk) => disk.warning).map((disk) => disk.name).join(', ')}</div>}
        {nas.volumes.length === 0 ? <p className="muted">Keine Volumes gemeldet.</p> : nas.volumes.map((volume) => {
          const usedPercent = volume.total > 0 ? Math.round((volume.used / volume.total) * 1000) / 10 : 0;
          return <div className="dashboard-volume" key={volume.name}>
            <div className="usage-label"><Boxes size={17}/><span>{volume.name}</span><strong className="usage-capacity">{formatUsage(volume.used, volume.total)}</strong></div>
            <Usage label="Belegt" value={usedPercent}/>
            <small className="muted">{formatBytes(volume.free)} frei</small>
          </div>;
        })}
      </article>)}</section>}
  </>;
}

export function Dashboard({ user, onOpen }: { user: User; onOpen: (view: 'projects' | 'wiki' | 'smart-home', id?: string) => void }) {
  return <><header className="top"><div><span>Übersicht</span><h2>Homelab Dashboard</h2></div></header>
    <FavoritesTile canOperate={user.role !== 'viewer'} onOpen={() => onOpen('smart-home')}/>
    <section className="grid two dashboard-personal">
      <MyTasksTile onOpen={(id) => onOpen('projects', id)}/>
      <RecentWikiTile onOpen={(id) => onOpen('wiki', id)}/>
    </section>
    <ProxmoxSection/>
    <SpeedtestSection/>
    <SynologySection/>
  </>;
}
