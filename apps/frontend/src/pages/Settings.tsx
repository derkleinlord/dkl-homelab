import { useEffect, useState } from 'react';
import { api } from '../services/api';
import type { ProxmoxConnection, User } from '../types/domain';

const initialForm = { name: '', apiUrl: '', username: '', tokenId: '', tokenSecret: '', consolePassword: '' };

export function SettingsPage({ user, onChanged }: { user: User; onChanged: () => void }) {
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
  return <><header className="top"><div><span>System</span><h2>Einstellungen</h2></div></header><section className="grid two">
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
  </section></>;
}
