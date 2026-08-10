import { useEffect, useState } from 'react';
import { StatusBadge } from '../components/StatusBadge';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ConsoleDialog } from '../components/ConsoleDialog';
import { api } from '../services/api';
import { useResponsiveRefresh } from '../hooks/useResponsiveRefresh';
import type { ProxmoxResource } from '../types/domain';

type Resources = {
  vms: ProxmoxResource[];
  lxcs: ProxmoxResource[];
  nodes: { name: string; ip?: string; status: 'online' | 'warning' | 'offline'; cpu: number; ram: number; storage: number; cpuModel?: string; cpuCores?: number; ramUsedBytes?: number; ramBytes?: number; storageUsedBytes?: number; storageBytes?: number; shellUrl?: string }[];
  errors: { connection: string; message: string }[];
};
type PendingAction = { type: 'vm' | 'lxc'; item: ProxmoxResource; action: 'start' | 'stop' | 'restart' };

function formatBytes(bytes?: number) {
  if (!bytes) return undefined;
  const gibibytes = bytes / 1024 ** 3;
  return `${new Intl.NumberFormat('de-DE', { maximumFractionDigits: gibibytes >= 10 ? 0 : 1 }).format(gibibytes)} GiB`;
}

function formatUsage(used?: number, total?: number) {
  if (!total) return undefined;
  return used !== undefined ? `${formatBytes(used) ?? '0 GiB'} / ${formatBytes(total)}` : formatBytes(total);
}

export function Proxmox() {
  const [resources, setResources] = useState<Resources>();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [pendingAction, setPendingAction] = useState<PendingAction>();
  const [pendingNode, setPendingNode] = useState<string>();
  const [consoleTarget, setConsoleTarget] = useState<{ title: string; url: string }>();

  function load() {
    setError('');
    return api<Resources>('/proxmox/resources').then(setResources).catch((err) => setError(err instanceof Error ? err.message : 'Proxmox-Daten konnten nicht geladen werden.'));
  }
  useResponsiveRefresh(load);
  useEffect(() => {
    if (!message) return;
    const timeout = window.setTimeout(() => setMessage(''), 4_000);
    return () => window.clearTimeout(timeout);
  }, [message]);

  function action(type: 'vm' | 'lxc', item: ProxmoxResource, act: 'start' | 'stop' | 'restart') {
    setPendingAction({ type, item, action: act });
  }

  async function executeAction(type: 'vm' | 'lxc', item: ProxmoxResource, act: 'start' | 'stop' | 'restart') {
    setError(''); setMessage('');
    try {
      const res = await api<{ message: string }>('/proxmox/actions', { method: 'POST', body: JSON.stringify({ node: item.node, type, id: item.id, action: act }) });
      setMessage(res.message);
      window.setTimeout(load, 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Aktion konnte nicht ausgeführt werden.');
    }
  }

  function confirmPendingAction() {
    if (!pendingAction) return;
    const { type, item, action: pending } = pendingAction;
    setPendingAction(undefined);
    void executeAction(type, item, pending);
  }

  async function confirmNodeReboot() {
    if (!pendingNode) return;
    const node = pendingNode;
    setPendingNode(undefined); setError(''); setMessage('');
    try {
      const result = await api<{ message: string }>('/proxmox/node-actions', { method: 'POST', body: JSON.stringify({ node, action: 'reboot' }) });
      setMessage(result.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Node konnte nicht neu gestartet werden.');
    }
  }

  const resourceActions = (type: 'vm' | 'lxc', item: ProxmoxResource) => <div className="actions resource-actions">
    <button className="ghost" onClick={() => setConsoleTarget({ title: item.name, url: item.consoleUrl })}>Konsole</button>
    <button onClick={() => action(type, item, 'start')}>Start</button>
    <span className="danger-actions"><button className="danger-button" onClick={() => action(type, item, 'stop')}>Stop</button><button className="ghost" onClick={() => action(type, item, 'restart')}>Neustart</button></span>
  </div>;

  const table = (title: string, type: 'vm' | 'lxc', items: ProxmoxResource[] = []) => <article className="card resource-section"><h3>{title}</h3>
    <div className="resource-table-wrap"><table className="resource-table"><colgroup><col className="col-id"/><col className="col-name"/><col className="col-node"/><col className="col-ip"/><col className="col-status"/><col className="col-cpu"/><col className="col-ram"/><col className="col-actions"/></colgroup><thead><tr><th>ID</th><th>Name</th><th>Node</th><th>IP-Adresse</th><th>Status</th><th>CPU</th><th>RAM</th><th>Aktionen</th></tr></thead><tbody>{items.map((item) => <tr key={`${item.node}-${item.id}`}><td>{item.id}</td><td>{item.name}</td><td>{item.node}</td><td className="guest-ips">{item.ips.length ? item.ips.map((ip) => <span key={ip}>{ip}</span>) : <span className="muted">Nicht verfügbar</span>}</td><td><StatusBadge status={item.status}/></td><td><strong>{item.cpu}%</strong>{item.cpuCores && <small className="resource-allocation">von {item.cpuCores} {item.cpuCores === 1 ? 'Kern' : 'Kernen'}</small>}</td><td><strong>{item.ram}%</strong>{item.ramBytes && <small className="resource-allocation">{formatUsage(item.ramUsedBytes, item.ramBytes)}</small>}</td><td>{resourceActions(type, item)}</td></tr>)}</tbody></table></div>
    <div className="resource-card-list">{items.map((item) => <section className="resource-card" key={`${item.node}-${item.id}`}>
      <header><div><strong>{item.name}</strong><small>#{item.id} · {item.node}</small></div><StatusBadge status={item.status}/></header>
      <dl><dt>IP-Adresse</dt><dd className="guest-ips">{item.ips.length ? item.ips.map((ip) => <span key={ip}>{ip}</span>) : 'Nicht verfügbar'}</dd><dt>CPU</dt><dd>{item.cpu}%{item.cpuCores ? ` · ${item.cpuCores} ${item.cpuCores === 1 ? 'Kern' : 'Kerne'}` : ''}</dd><dt>RAM</dt><dd>{item.ram}%{item.ramBytes ? ` · ${formatUsage(item.ramUsedBytes, item.ramBytes)}` : ''}</dd></dl>
      {resourceActions(type, item)}
    </section>)}</div>
  </article>;

  return <section><header className="top"><div><span>Proxmox</span><h2>VM- und LXC-Übersicht</h2></div></header>
    {message && <p className="notice">{message}</p>}{error && <p className="error">{error}</p>}
    {resources?.errors.map((item) => <p className="error" key={item.connection}><strong>{item.connection}:</strong> {item.message}</p>)}
    <div className="grid metrics">{resources?.nodes.map((node) => <article className="card" key={node.name}><h3>{node.name}</h3><StatusBadge status={node.status}/>{node.ip && <p className="node-ip">{node.ip}</p>}<p>CPU {node.cpu}% · RAM {node.ram}% · Speicher {node.storage}%</p>{(node.cpuModel || node.cpuCores || node.ramBytes || node.storageBytes) && <dl className="node-hardware">{node.cpuModel && <><dt>Prozessor</dt><dd>{node.cpuModel}</dd></>}{node.cpuCores && <><dt>CPU-Kerne</dt><dd>{node.cpuCores}</dd></>}{node.ramBytes && <><dt>RAM</dt><dd>{formatUsage(node.ramUsedBytes, node.ramBytes)}</dd></>}{node.storageBytes && <><dt>Speicher</dt><dd>{formatUsage(node.storageUsedBytes, node.storageBytes)}</dd></>}</dl>}<div className="actions">{node.shellUrl && <button className="ghost" onClick={() => setConsoleTarget({ title: node.name, url: node.shellUrl! })}>Konsole</button>}<button className="danger-button" onClick={() => setPendingNode(node.name)}>Node neu starten</button></div></article>)}</div>
    {table('Virtuelle Maschinen', 'vm', resources?.vms)}{table('LXC-Container', 'lxc', resources?.lxcs)}
    <ConfirmDialog
      open={Boolean(pendingAction)}
      title={pendingAction?.action === 'start' ? 'System starten?' : pendingAction?.action === 'stop' ? 'System stoppen?' : 'System neu starten?'}
      message={pendingAction ? `${pendingAction.item.name} wird ${pendingAction.action === 'start' ? 'gestartet' : pendingAction.action === 'stop' ? 'sofort gestoppt' : 'neu gestartet'}. Möchtest du fortfahren?` : ''}
      confirmLabel={pendingAction?.action === 'start' ? 'Starten' : pendingAction?.action === 'stop' ? 'Stoppen' : 'Neu starten'}
      danger={pendingAction?.action === 'stop'}
      onCancel={() => setPendingAction(undefined)}
      onConfirm={confirmPendingAction}
    />
    <ConfirmDialog
      open={Boolean(pendingNode)}
      title="Node neu starten?"
      message={`${pendingNode ?? 'Der Node'} wird vollständig neu gestartet. Alle darauf laufenden Systeme können dabei unterbrochen werden.`}
      confirmLabel="Neu starten"
      danger
      onCancel={() => setPendingNode(undefined)}
      onConfirm={() => void confirmNodeReboot()}
    />
    {consoleTarget && <ConsoleDialog title={consoleTarget.title} url={consoleTarget.url} onClose={() => setConsoleTarget(undefined)}/>}
  </section>;
}
