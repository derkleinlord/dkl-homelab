import { useEffect, useState } from 'react';
import { StatusBadge } from '../components/StatusBadge';
import { api } from '../services/api';
import type { ProxmoxResource } from '../types/domain';

export function Proxmox() {
  const [resources, setResources] = useState<{ vms: ProxmoxResource[]; lxcs: ProxmoxResource[]; nodes: { name: string; status: 'online' | 'warning' | 'offline'; cpu: number; ram: number }[] }>(); const [message, setMessage] = useState('');
  useEffect(() => { api<typeof resources>('/proxmox/resources').then(setResources); }, []);
  async function action(type: 'vm' | 'lxc', item: ProxmoxResource, act: 'start' | 'stop' | 'restart') { if ((act === 'stop' || act === 'restart') && !confirm(`${item.name} wirklich ${act}?`)) return; const res = await api<{ message: string }>('/proxmox/actions', { method: 'POST', body: JSON.stringify({ node: item.node, type, id: item.id, action: act }) }); setMessage(res.message); }
  const table = (title: string, type: 'vm' | 'lxc', items: ProxmoxResource[] = []) => <article className="card"><h3>{title}</h3><table><thead><tr><th>ID</th><th>Name</th><th>Node</th><th>Status</th><th>CPU</th><th>RAM</th><th>Aktionen</th></tr></thead><tbody>{items.map((item) => <tr key={item.id}><td>{item.id}</td><td>{item.name}</td><td>{item.node}</td><td><StatusBadge status={item.status}/></td><td>{item.cpu}%</td><td>{item.ram}%</td><td className="actions"><button onClick={() => action(type, item, 'start')}>Start</button><button onClick={() => action(type, item, 'stop')}>Stop</button><button onClick={() => action(type, item, 'restart')}>Neustart</button></td></tr>)}</tbody></table></article>;
  return <section><header className="top"><div><span>Proxmox</span><h2>VM- und LXC-Übersicht</h2></div><button>Weboberfläche öffnen</button></header>{message && <p className="notice">{message}</p>}<div className="grid metrics">{resources?.nodes.map((node) => <article className="card" key={node.name}><h3>{node.name}</h3><StatusBadge status={node.status}/><p>CPU {node.cpu}% · RAM {node.ram}%</p></article>)}</div>{table('Virtuelle Maschinen', 'vm', resources?.vms)}{table('LXC-Container', 'lxc', resources?.lxcs)}</section>;
}
