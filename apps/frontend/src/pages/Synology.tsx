import { useEffect, useState } from 'react';
import { ExternalLink, HardDrive, Network, Server } from 'lucide-react';
import { api } from '../services/api';
import type { SynologySystem } from '../types/domain';

const bytes = (value: number) => {
  if (!value) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  return `${(value / 1024 ** index).toFixed(index > 2 ? 1 : 0)} ${units[index]}`;
};

export function Synology() {
  const [systems, setSystems] = useState<SynologySystem[]>();
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    let loading = false;
    async function load() {
      if (loading) return;
      loading = true;
      try {
        const result = await api<{ systems: SynologySystem[] }>('/synology/status');
        if (active) {
          setSystems(result.systems);
          setError('');
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Synology-Daten konnten nicht geladen werden.');
      } finally {
        loading = false;
      }
    }
    void load();
    const interval = window.setInterval(() => { void load(); }, 1_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);
  if (error) return <div className="error">{error}</div>;
  if (!systems) return <p>Lade Synology-Daten…</p>;
  return <section><header className="top"><div><span>Synology</span><h2>NAS-Übersicht</h2></div></header>
    {systems.length === 0 && <article className="card empty-state"><Server size={32}/><h3>Keine Synology eingerichtet</h3><p>Lege die DSM-Verbindung unter Einstellungen → Synology an.</p></article>}
    {systems.map((nas) => <div key={nas.id}>
      <article className="card nas-header">
        <div><h3>{nas.name}</h3><span className={`status ${nas.status}`}>{nas.status === 'online' ? 'Online' : 'Offline'}</span></div>
        <div className="muted">{[nas.model, nas.dsmVersion].filter(Boolean).join(' · ')}</div>
        <a className="button-link" href={nas.dsmUrl} target="_blank" rel="noreferrer"><ExternalLink size={17}/> DSM öffnen</a>
        {nas.error && <div className="error">{nas.error}</div>}
      </article>
      <div className="grid metrics">
        <article className="card metric"><span>CPU</span><strong>{nas.cpu}%</strong><progress max="100" value={nas.cpu}/></article>
        <article className="card metric"><span>RAM</span><strong>{nas.ram}%</strong><progress max="100" value={nas.ram}/></article>
        <article className="card metric"><span>Netzwerk Download</span><strong>{bytes(nas.networkIn)}/s</strong><Network size={20}/></article>
        <article className="card metric"><span>Netzwerk Upload</span><strong>{bytes(nas.networkOut)}/s</strong><Network size={20}/></article>
      </div>
      <div className="grid two">
        <article className="card"><h3><HardDrive size={19}/> Speicherpools</h3>
          {nas.pools.length ? nas.pools.map((pool) => <div className="row" key={pool.name}><strong>{pool.name}</strong><span>{pool.status}</span></div>) : <p className="muted">Keine Speicherpools gemeldet.</p>}
        </article>
        <article className="card"><h3><HardDrive size={19}/> Volumes</h3>
          {nas.volumes.length ? nas.volumes.map((volume) => <div className="volume" key={volume.name}>
            <div className="row"><strong>{volume.name}</strong><span>{volume.status}</span></div>
            <div className="muted">{bytes(volume.free)} frei von {bytes(volume.total)}</div>
            <progress max={volume.total || 1} value={volume.used}/>
          </div>) : <p className="muted">Keine Volumes gemeldet.</p>}
        </article>
      </div>
      <article className="card"><h3><HardDrive size={19}/> Festplattenzustand und SMART</h3>
        {nas.disks.length === 0 ? <p className="muted">Keine Festplattendaten gemeldet.</p> :
          <div className="disk-grid">{nas.disks.map((disk) => <div className={`disk-card ${disk.warning ? 'disk-warning' : ''}`} key={disk.id}>
            <div className="row"><strong>{disk.name}</strong><span className={`status ${disk.warning ? 'warning' : 'online'}`}>{disk.warning ? 'Warnung' : 'Normal'}</span></div>
            {disk.model && <div className="muted">{disk.model}</div>}
            <dl className="node-hardware">
              {disk.size !== undefined && <><dt>Kapazität</dt><dd>{bytes(disk.size)}</dd></>}
              <dt>Zustand</dt><dd>{disk.health}</dd>
              <dt>SMART</dt><dd>{disk.smartStatus}</dd>
              {disk.temperature !== undefined && <><dt>Temperatur</dt><dd>{disk.temperature} °C</dd></>}
            </dl>
          </div>)}</div>}
      </article>
    </div>)}
  </section>;
}
