import { useEffect, useState } from 'react';
import { api } from '../services/api';
import type { HomeAssistantConnection, ProxmoxConnection, SynologyConnection, User } from '../types/domain';
import { ServerSettings } from '../components/ServerSettings';

const initialForm = { name: '', apiUrl: '', username: '', tokenId: '', tokenSecret: '', consolePassword: '' };

export function SettingsPage({ user, onChanged }: { user: User; onChanged: () => void }) {
  const [tab, setTab] = useState<'proxmox' | 'synology' | 'servers' | 'smart-home'>('proxmox');
  const [connections, setConnections] = useState<ProxmoxConnection[]>([]);
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState<string>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function load() {
    try {
      const result = await api<{ connections: ProxmoxConnection[] }>('/proxmox/connections');
      setConnections(result.connections);
    } catch (err) { setError(err instanceof Error ? err.message : 'Einstellungen konnten nicht geladen werden.'); }
  }
  useEffect(() => { void load(); }, []);

  function edit(connection: ProxmoxConnection) {
    setEditingId(connection.id);
    setForm({ name: connection.name, apiUrl: connection.apiUrl, username: connection.username, tokenId: connection.tokenId, tokenSecret: '', consolePassword: '' });
    setError(''); setNotice('');
  }

  function cancelEdit() {
    setEditingId(undefined);
    setForm(initialForm);
    setError(''); setNotice('');
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError(''); setNotice('');
    try {
      if (editingId) {
        const body = { ...form, tokenSecret: form.tokenSecret || undefined, consolePassword: form.consolePassword || undefined };
        await api(`/proxmox/connections/${editingId}`, { method: 'PUT', body: JSON.stringify(body) });
        setNotice('Proxmox-Verbindung wurde aktualisiert.');
      } else {
        await api('/proxmox/connections', { method: 'POST', body: JSON.stringify(form) });
        setNotice('Proxmox-Verbindung wurde gespeichert.');
      }
      setEditingId(undefined); setForm(initialForm);
      await load(); onChanged();
    } catch (err) { setError(err instanceof Error ? err.message : 'Speichern fehlgeschlagen.'); }
  }

  if (user.role !== 'admin' && user.role !== 'owner') return <><header className="top"><div><span>System</span><h2>Einstellungen</h2></div></header><div className="error">Nur Administratoren können Verbindungen verwalten.</div></>;
  return <><header className="top"><div><span>System</span><h2>Einstellungen</h2></div></header>
    <div className="settings-tabs" role="tablist" aria-label="Einstellungsbereiche">
      <button type="button" role="tab" aria-selected={tab === 'proxmox'} className={tab === 'proxmox' ? 'active' : 'ghost'} onClick={() => setTab('proxmox')}>Proxmox</button>
      <button type="button" role="tab" aria-selected={tab === 'synology'} className={tab === 'synology' ? 'active' : 'ghost'} onClick={() => setTab('synology')}>Synology</button>
      <button type="button" role="tab" aria-selected={tab === 'servers'} className={tab === 'servers' ? 'active' : 'ghost'} onClick={() => setTab('servers')}>Server</button>
      <button type="button" role="tab" aria-selected={tab === 'smart-home'} className={tab === 'smart-home' ? 'active' : 'ghost'} onClick={() => setTab('smart-home')}>Smart Home</button>
    </div>
    {tab === 'smart-home' ? <HomeAssistantSettings onChanged={onChanged}/> : tab === 'servers' ? <ServerSettings onChanged={onChanged}/> : tab === 'synology' ? <SynologySettings onChanged={onChanged}/> : <section className="grid two settings-grid">
    <article className="card"><h3>Proxmox-Verbindungen</h3>
      {connections.length === 0 ? <p className="muted">Noch kein Proxmox-Server eingerichtet.</p> :
        connections.map((connection) => <div className="connection" key={connection.id}>
          <strong>{connection.name}</strong><span>{connection.apiUrl}</span><small>{connection.username} · {connection.tokenId} · Konsole {connection.hasConsolePassword ? 'bereit' : 'nicht eingerichtet'}</small>
          <div><button type="button" className="ghost" onClick={() => edit(connection)}>Bearbeiten</button></div>
        </div>)}
    </article>
    <form className="card" onSubmit={submit}><h3>{editingId ? 'Proxmox bearbeiten' : 'Proxmox hinzufügen'}</h3>
      <label>Name<input required minLength={2} value={form.name} onChange={(e) => setForm({...form, name: e.target.value})}/></label>
      <label>API-Adresse<input required type="url" placeholder="https://pve.example:8006" value={form.apiUrl} onChange={(e) => setForm({...form, apiUrl: e.target.value})}/></label>
      <label>Benutzer<input required placeholder="root@pam" value={form.username} onChange={(e) => setForm({...form, username: e.target.value})}/></label>
      <label>Token-ID<input required value={form.tokenId} onChange={(e) => setForm({...form, tokenId: e.target.value})}/></label>
      <label>Token-Secret {editingId && <small className="muted">(leer lassen, um es beizubehalten)</small>}<input required={!editingId} type="password" value={form.tokenSecret} onChange={(e) => setForm({...form, tokenSecret: e.target.value})}/></label>
      <label>Konsolen-Passwort <small className="muted">(für Konsole ohne erneute Anmeldung)</small><input type="password" value={form.consolePassword} onChange={(e) => setForm({...form, consolePassword: e.target.value})}/></label>
      {error && <div className="error">{error}</div>}{notice && <div className="notice">{notice}</div>}
      <div className="actions"><button>{editingId ? 'Änderungen speichern' : 'Verbindung speichern'}</button>{editingId && <button type="button" className="ghost" onClick={cancelEdit}>Abbrechen</button>}</div>
    </form>
  </section>}</>;
}

const initialHomeAssistantForm = { name: '', apiUrl: '', token: '' };
function HomeAssistantSettings({ onChanged }: { onChanged: () => void }) {
  const [connections, setConnections] = useState<HomeAssistantConnection[]>([]);
  const [form, setForm] = useState(initialHomeAssistantForm);
  const [editingId, setEditingId] = useState<string>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  async function load() { try { setConnections((await api<{ connections: HomeAssistantConnection[] }>('/home-assistant/connections')).connections); } catch (err) { setError(err instanceof Error ? err.message : 'Verbindungen konnten nicht geladen werden.'); } }
  useEffect(() => { void load(); }, []);
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError(''); setNotice('');
    try {
      if (editingId) await api(`/home-assistant/connections/${editingId}`, { method: 'PUT', body: JSON.stringify({ ...form, token: form.token || undefined }) });
      else await api('/home-assistant/connections', { method: 'POST', body: JSON.stringify(form) });
      setNotice(editingId ? 'Home-Assistant-Verbindung wurde aktualisiert.' : 'Home-Assistant-Verbindung wurde gespeichert.');
      setEditingId(undefined); setForm(initialHomeAssistantForm); await load(); onChanged();
    } catch (err) { setError(err instanceof Error ? err.message : 'Speichern fehlgeschlagen.'); }
  }
  return <section className="grid two settings-grid"><article className="card"><h3>Home-Assistant-Verbindungen</h3>{connections.length === 0 ? <p className="muted">Noch kein Smart Home eingerichtet.</p> : connections.map((connection) => <div className="connection" key={connection.id}><strong>{connection.name}</strong><span>{connection.apiUrl}</span><div><button type="button" className="ghost" onClick={() => { setEditingId(connection.id); setForm({ name: connection.name, apiUrl: connection.apiUrl, token: '' }); }}>Bearbeiten</button></div></div>)}</article>
    <form className="card" onSubmit={submit}><h3>{editingId ? 'Home Assistant bearbeiten' : 'Home Assistant hinzufügen'}</h3><label>Name<input required minLength={2} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })}/></label><label>Home-Assistant-Adresse<input required type="url" placeholder="https://homeassistant.example.de" value={form.apiUrl} onChange={(event) => setForm({ ...form, apiUrl: event.target.value })}/></label><label>Long-Lived Access Token {editingId && <small className="muted">(leer lassen, um es beizubehalten)</small>}<textarea required={!editingId} rows={4} value={form.token} onChange={(event) => setForm({ ...form, token: event.target.value })}/></label><p className="muted">Den Token findest du in Home Assistant unter Profil → Langlebige Zugriffstoken.</p>{error && <div className="error">{error}</div>}{notice && <div className="notice">{notice}</div>}<div className="actions"><button>{editingId ? 'Änderungen speichern' : 'Verbindung speichern'}</button>{editingId && <button type="button" className="ghost" onClick={() => { setEditingId(undefined); setForm(initialHomeAssistantForm); }}>Abbrechen</button>}</div></form></section>;
}

const initialSynologyForm = { name: '', apiUrl: '', username: '', password: '' };

function SynologySettings({ onChanged }: { onChanged: () => void }) {
  const [connections, setConnections] = useState<SynologyConnection[]>([]);
  const [form, setForm] = useState(initialSynologyForm);
  const [editingId, setEditingId] = useState<string>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function load() {
    try {
      const result = await api<{ connections: SynologyConnection[] }>('/synology/connections');
      setConnections(result.connections);
    } catch (err) { setError(err instanceof Error ? err.message : 'Synology-Einstellungen konnten nicht geladen werden.'); }
  }
  useEffect(() => { void load(); }, []);

  function edit(connection: SynologyConnection) {
    setEditingId(connection.id);
    setForm({ name: connection.name, apiUrl: connection.apiUrl, username: connection.username, password: '' });
    setError(''); setNotice('');
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError(''); setNotice('');
    try {
      if (editingId) {
        await api(`/synology/connections/${editingId}`, { method: 'PUT', body: JSON.stringify({ ...form, password: form.password || undefined }) });
        setNotice('Synology-Verbindung wurde aktualisiert.');
      } else {
        await api('/synology/connections', { method: 'POST', body: JSON.stringify(form) });
        setNotice('Synology-Verbindung wurde gespeichert.');
      }
      setEditingId(undefined); setForm(initialSynologyForm);
      await load(); onChanged();
    } catch (err) { setError(err instanceof Error ? err.message : 'Speichern fehlgeschlagen.'); }
  }

  return <section className="grid two settings-grid">
    <article className="card"><h3>Synology-Verbindungen</h3>
      {connections.length === 0 ? <p className="muted">Noch kein Synology NAS eingerichtet.</p> :
        connections.map((connection) => <div className="connection" key={connection.id}>
          <strong>{connection.name}</strong><span>{connection.apiUrl}</span><small>{connection.username}</small>
          <div><button type="button" className="ghost" onClick={() => edit(connection)}>Bearbeiten</button></div>
        </div>)}
    </article>
    <form className="card" onSubmit={submit}><h3>{editingId ? 'Synology bearbeiten' : 'Synology hinzufügen'}</h3>
      <label>Name<input required minLength={2} value={form.name} onChange={(e) => setForm({...form, name: e.target.value})}/></label>
      <label>DSM-Adresse<input required type="url" placeholder="https://nas.example:5001" value={form.apiUrl} onChange={(e) => setForm({...form, apiUrl: e.target.value})}/></label>
      <label>DSM-Benutzer<input required value={form.username} onChange={(e) => setForm({...form, username: e.target.value})}/></label>
      <label>DSM-Passwort {editingId && <small className="muted">(leer lassen, um es beizubehalten)</small>}<input required={!editingId} type="password" value={form.password} onChange={(e) => setForm({...form, password: e.target.value})}/></label>
      <p className="muted">Empfohlen: ein eigenes DSM-Konto mit ausschließlich lesenden Berechtigungen.</p>
      {error && <div className="error">{error}</div>}{notice && <div className="notice">{notice}</div>}
      <div className="actions"><button>{editingId ? 'Änderungen speichern' : 'Verbindung speichern'}</button>
        {editingId && <button type="button" className="ghost" onClick={() => { setEditingId(undefined); setForm(initialSynologyForm); }}>Abbrechen</button>}
      </div>
    </form>
  </section>;
}
