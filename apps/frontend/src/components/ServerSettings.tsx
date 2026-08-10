import { useCallback, useEffect, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import type { SshServer } from '../types/domain';

const initialForm = { name: '', host: '', port: 22, username: '', authType: 'key' as 'password' | 'key', password: '', privateKey: '', passphrase: '' };

export function ServerSettings({ onChanged }: { onChanged: () => void }) {
  const [servers, setServers] = useState<SshServer[]>([]);
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState<string>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    const result = await api<{ servers: SshServer[] }>('/servers');
    setServers(result.servers);
  }, []);
  useEffect(() => { void load().catch((reason) => setError(reason instanceof Error ? reason.message : 'Server konnten nicht geladen werden.')); }, [load]);

  function edit(server: SshServer) {
    setEditingId(server.id);
    setForm({ name: server.name, host: server.host, port: server.port, username: server.username, authType: server.authType, password: '', privateKey: '', passphrase: '' });
    setError(''); setNotice('');
  }

  async function remove(server: SshServer) {
    if (!confirm(`Server „${server.name}“ wirklich entfernen?`)) return;
    try {
      await api(`/servers/${server.id}`, { method: 'DELETE' });
      setNotice('Server wurde entfernt.'); await load(); onChanged();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Löschen fehlgeschlagen.'); }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault(); setError(''); setNotice('');
    try {
      const body = { ...form, password: form.password || undefined, privateKey: form.privateKey || undefined, passphrase: form.passphrase || undefined };
      if (editingId) await api(`/servers/${editingId}`, { method: 'PUT', body: JSON.stringify(body) });
      else await api('/servers', { method: 'POST', body: JSON.stringify(body) });
      setNotice(editingId ? 'Server wurde aktualisiert.' : 'Server wurde hinzugefügt.');
      setEditingId(undefined); setForm(initialForm); await load(); onChanged();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Speichern fehlgeschlagen.'); }
  }

  return <section className="grid two settings-grid">
    <article className="card"><h3>SSH-/SFTP-Server</h3>
      {servers.length === 0 ? <p className="muted">Noch kein externer Server eingerichtet.</p> : servers.map((server) =>
        <div className="connection" key={server.id}>
          <strong>{server.name}</strong><span>{server.username}@{server.host}:{server.port}</span>
          <small>{server.authType === 'key' ? 'SSH Private Key' : 'Passwort'}</small>
          <div className="actions"><button type="button" className="ghost" onClick={() => edit(server)}><Pencil size={16}/> Bearbeiten</button>
            <button type="button" className="danger-button" onClick={() => void remove(server)}><Trash2 size={16}/> Löschen</button></div>
        </div>)}
    </article>
    <form className="card" onSubmit={save}><h3>{editingId ? 'Server bearbeiten' : 'Server hinzufügen'}</h3>
      <label>Name<input required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}/></label>
      <div className="grid two"><label>Host oder IP<input required value={form.host} onChange={(e) => setForm({ ...form, host: e.target.value })}/></label>
        <label>SSH-Port<input required type="number" min="1" max="65535" value={form.port} onChange={(e) => setForm({ ...form, port: Number(e.target.value) })}/></label></div>
      <label>Benutzer<input required value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })}/></label>
      <label>Authentifizierung<select value={form.authType} onChange={(e) => setForm({ ...form, authType: e.target.value as 'password' | 'key' })}><option value="key">SSH Private Key</option><option value="password">Passwort</option></select></label>
      {form.authType === 'password'
        ? <label>Passwort {editingId && <small className="muted">(leer lassen zum Beibehalten)</small>}<input type="password" required={!editingId} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}/></label>
        : <><label>Private Key {editingId && <small className="muted">(leer lassen zum Beibehalten)</small>}<textarea required={!editingId} rows={7} placeholder="-----BEGIN OPENSSH PRIVATE KEY-----" value={form.privateKey} onChange={(e) => setForm({ ...form, privateKey: e.target.value })}/></label>
          <label>Passphrase (optional)<input type="password" value={form.passphrase} onChange={(e) => setForm({ ...form, passphrase: e.target.value })}/></label></>}
      {error && <div className="error">{error}</div>}{notice && <div className="notice">{notice}</div>}
      <div className="actions"><button>{editingId ? 'Änderungen speichern' : 'Server speichern'}</button>{editingId && <button type="button" className="ghost" onClick={() => { setEditingId(undefined); setForm(initialForm); }}>Abbrechen</button>}</div>
    </form>
  </section>;
}
