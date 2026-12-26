import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { api } from '../services/api';
import type { Role, User } from '../types/domain';
import { ConfirmDialog } from './ConfirmDialog';

const roleLabels: Record<Role, string> = { viewer: 'Betrachter (nur ansehen)', operator: 'Bediener (Aufgaben, Geräte, SSH-Terminal, Dateien, Proxmox-Konsole und Neustarts)', admin: 'Admin (Verbindungen und Benutzer)', owner: 'Eigentümer (alles)' };
const emptyForm = { username: '', password: '', role: 'operator' as Role };
const message = (reason: unknown) => reason instanceof Error ? reason.message : 'Aktion fehlgeschlagen.';

export function AccountSettings() {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function save(event: React.FormEvent) {
    event.preventDefault(); setError(''); setNotice('');
    try {
      await api('/auth/password', { method: 'PUT', body: JSON.stringify(form) });
      setForm({ currentPassword: '', newPassword: '' });
      setNotice('Passwort geändert. Andere Sitzungen wurden abgemeldet.');
    } catch (reason) { setError(message(reason)); }
  }

  return <section className="grid two settings-grid"><form className="card" onSubmit={save}><h3>Passwort ändern</h3>
    <label>Aktuelles Passwort<input type="password" autoComplete="current-password" required value={form.currentPassword} onChange={(event) => setForm({ ...form, currentPassword: event.target.value })}/></label>
    <label>Neues Passwort<input type="password" autoComplete="new-password" required minLength={8} value={form.newPassword} onChange={(event) => setForm({ ...form, newPassword: event.target.value })}/></label>
    {error && <div className="error">{error}</div>}{notice && <div className="notice">{notice}</div>}
    <div className="actions"><button>Passwort speichern</button></div>
  </form></section>;
}

export function UserSettings({ currentUser }: { currentUser: User }) {
  const [users, setUsers] = useState<User[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [passwords, setPasswords] = useState<Record<string, string>>({});
  const [removing, setRemoving] = useState<User>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const isOwner = currentUser.role === 'owner';
  const roles: Role[] = isOwner ? ['viewer', 'operator', 'admin', 'owner'] : ['viewer', 'operator'];

  const load = () => api<{ users: User[] }>('/users').then((result) => setUsers(result.users)).catch((reason) => setError(message(reason)));
  useEffect(() => { void load(); }, []);

  async function run(action: () => Promise<unknown>, done: string) {
    setError(''); setNotice('');
    try { await action(); setNotice(done); }
    catch (reason) { setError(message(reason)); }
    await load();
  }

  return <section className="grid two settings-grid">
    <article className="card"><h3>Benutzer</h3>
      {error && <div className="error">{error}</div>}{notice && <div className="notice">{notice}</div>}
      {users.map((user) => {
        const own = user.id === currentUser.id;
        const manageable = !own && (isOwner || user.role === 'viewer' || user.role === 'operator');
        return <div className="connection" key={user.id}>
          <strong>{user.name}{own && ' (du)'}</strong>
          {manageable ? <>
            <select aria-label={`Rolle von ${user.name}`} value={user.role} onChange={(event) => void run(() => api(`/users/${user.id}`, { method: 'PUT', body: JSON.stringify({ role: event.target.value }) }), 'Rolle geändert.')}>
              {roles.map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}
            </select>
            <form className="inline-form" onSubmit={(event) => { event.preventDefault(); void run(async () => { await api(`/users/${user.id}`, { method: 'PUT', body: JSON.stringify({ password: passwords[user.id] }) }); setPasswords((old) => ({ ...old, [user.id]: '' })); }, `Passwort für ${user.name} gesetzt.`); }}>
              <input type="password" autoComplete="new-password" aria-label={`Neues Passwort für ${user.name}`} placeholder="Neues Passwort" required minLength={8} value={passwords[user.id] ?? ''} onChange={(event) => setPasswords({ ...passwords, [user.id]: event.target.value })}/>
              <button className="ghost">Setzen</button>
              <button type="button" className="danger-button icon-button" aria-label={`${user.name} löschen`} title="Löschen" onClick={() => setRemoving(user)}><Trash2 size={17}/></button>
            </form>
          </> : <span>{roleLabels[user.role]}</span>}
        </div>;
      })}
    </article>
    <form className="card" onSubmit={(event) => { event.preventDefault(); void run(async () => { await api('/users', { method: 'POST', body: JSON.stringify(form) }); setForm(emptyForm); }, 'Benutzer angelegt.'); }}><h3>Benutzer anlegen</h3>
      <label>Benutzername<input required minLength={2} maxLength={64} autoComplete="off" value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })}/></label>
      <label>Passwort<input type="password" required minLength={8} autoComplete="new-password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })}/></label>
      <label>Rolle<select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value as Role })}>{roles.map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}</select></label>
      <div className="actions"><button>Anlegen</button></div>
    </form>
    <ConfirmDialog open={Boolean(removing)} title="Benutzer löschen?" message={`${removing?.name ?? ''} kann sich danach nicht mehr anmelden. Zugewiesene Aufgaben bleiben erhalten.`} confirmLabel="Löschen" danger
      onCancel={() => setRemoving(undefined)}
      onConfirm={() => { const user = removing!; setRemoving(undefined); void run(() => api(`/users/${user.id}`, { method: 'DELETE' }), `${user.name} wurde gelöscht.`); }}/>
  </section>;
}
