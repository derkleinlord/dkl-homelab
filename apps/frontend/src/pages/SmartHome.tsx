import { useEffect, useMemo, useState } from 'react';
import { Activity, HousePlug, Lightbulb, Play, Power, RefreshCw, Thermometer, ToggleLeft } from 'lucide-react';
import { api } from '../services/api';
import type { HomeAssistantEntity, HomeAssistantSystem, User } from '../types/domain';

const domainLabels: Record<string, string> = { light: 'Lichter', switch: 'Schalter & Steckdosen', cover: 'Rollläden', climate: 'Klima', sensor: 'Sensoren', binary_sensor: 'Binärsensoren', scene: 'Szenen', script: 'Skripte', automation: 'Automationen' };
const controllable = new Set(['light', 'switch', 'cover', 'scene', 'script', 'automation']);

function entityName(entity: HomeAssistantEntity) {
  return String(entity.attributes?.friendly_name ?? entity.entity_id.split('.')[1].replaceAll('_', ' '));
}

export function SmartHome({ user }: { user: User }) {
  const [systems, setSystems] = useState<HomeAssistantSystem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const canOperate = user.role !== 'viewer';

  async function load() {
    setLoading(true); setError('');
    try { setSystems((await api<{ systems: HomeAssistantSystem[] }>('/home-assistant/entities')).systems); }
    catch (err) { setError(err instanceof Error ? err.message : 'Smart-Home-Daten konnten nicht geladen werden.'); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  const counts = useMemo(() => {
    const entities = systems.flatMap((system) => system.entities);
    return { systems: systems.filter((system) => system.status === 'online').length, entities: entities.length, lights: entities.filter((entity) => entity.entity_id.startsWith('light.') && entity.state === 'on').length, alerts: entities.filter((entity) => entity.entity_id.startsWith('binary_sensor.') && entity.state === 'on').length };
  }, [systems]);

  async function action(systemId: string, entity: HomeAssistantEntity) {
    const domain = entity.entity_id.split('.')[0];
    const next = ['scene', 'script', 'automation'].includes(domain) ? 'turn_on' : entity.state === 'on' ? 'turn_off' : 'turn_on';
    setBusy(entity.entity_id); setError('');
    try { await api('/home-assistant/actions', { method: 'POST', body: JSON.stringify({ connectionId: systemId, entityId: entity.entity_id, action: next }) }); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Aktion fehlgeschlagen.'); }
    finally { setBusy(''); }
  }

  return <><header className="top"><div><span>Home Assistant</span><h2>Smart Home</h2></div><button className="ghost" onClick={() => void load()} disabled={loading}><RefreshCw size={17}/> Aktualisieren</button></header>
    {error && <div className="error">{error}</div>}
    <section className="grid metrics smart-metrics">
      <article className="card metric"><span><HousePlug size={18}/> Systeme online</span><strong>{counts.systems}/{systems.length}</strong></article>
      <article className="card metric"><span><Activity size={18}/> Entitäten</span><strong>{counts.entities}</strong></article>
      <article className="card metric"><span><Lightbulb size={18}/> Lichter an</span><strong>{counts.lights}</strong></article>
      <article className="card metric"><span><ToggleLeft size={18}/> Aktive Sensoren</span><strong>{counts.alerts}</strong></article>
    </section>
    {loading && systems.length === 0 ? <article className="card">Smart Home wird geladen…</article> : systems.length === 0 ? <article className="card empty-state"><HousePlug size={34}/><h3>Noch kein Smart Home verbunden</h3><p className="muted">Lege in den Einstellungen eine Home-Assistant-Verbindung an.</p></article> : systems.map((system) => <SystemCard key={system.id} system={system} canOperate={canOperate} busy={busy} onAction={action}/>)}</>;
}

function SystemCard({ system, canOperate, busy, onAction }: { system: HomeAssistantSystem; canOperate: boolean; busy: string; onAction: (systemId: string, entity: HomeAssistantEntity) => Promise<void> }) {
  const groupedEntities = system.entities.reduce<Record<string, HomeAssistantEntity[]>>((groups, entity) => {
    const domain = entity.entity_id.split('.')[0];
    (groups[domain] ??= []).push(entity);
    return groups;
  }, {});
  const groups = Object.entries(groupedEntities);
  return <article className="card smart-system"><div className="nas-header"><div><HousePlug size={22}/><div><h3>{system.name}</h3><span className={`status ${system.status}`}>{system.status === 'online' ? 'Online' : 'Offline'}</span></div></div><a className="button-link ghost" href={system.url} target="_blank" rel="noreferrer">Home Assistant öffnen</a></div>
    {system.error && <div className="danger">{system.error}</div>}
    {groups.map(([domain, entities]) => <section key={domain} className="entity-group"><h4>{domain === 'climate' ? <Thermometer size={17}/> : domainLabels[domain] ?? domain}</h4><div className="entity-grid">{entities?.map((entity) => {
      const isAction = ['scene', 'script', 'automation'].includes(domain);
      return <div className="entity-card" key={entity.entity_id}><div><strong>{entityName(entity)}</strong><small>{entity.entity_id}</small></div><div className="entity-state"><span className={`status ${entity.state === 'on' ? 'online' : entity.state === 'unavailable' ? 'offline' : ''}`}>{entity.state}</span>{controllable.has(domain) && canOperate && <button title={isAction ? 'Ausführen' : 'Umschalten'} disabled={busy === entity.entity_id} onClick={() => void onAction(system.id, entity)}>{isAction ? <Play size={16}/> : <Power size={16}/>}</button>}</div></div>;
    })}</div></section>)}</article>;
}
