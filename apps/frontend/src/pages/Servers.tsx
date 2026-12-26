import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, File as FileIcon, Folder, FolderPlus, Pencil, Server, TerminalSquare, Trash2, Upload } from 'lucide-react';
import { SshTerminalDialog } from '../components/SshTerminalDialog';
import { api, apiBlob } from '../services/api';
import type { SftpEntry, SshServer, User } from '../types/domain';

const parentPath = (value: string) => value === '/' ? '/' : value.replace(/\/+$/, '').replace(/\/[^/]*$/, '') || '/';
const joinPath = (base: string, name: string) => `${base.replace(/\/+$/, '')}/${name}`;
const fileSize = (bytes: number) => bytes < 1024 ? `${bytes} B` : bytes < 1024 ** 2 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 ** 2).toFixed(1)} MB`;

export function Servers({ user }: { user: User }) {
  const [servers, setServers] = useState<SshServer[]>([]);
  const [selected, setSelected] = useState<SshServer>();
  const [terminal, setTerminal] = useState<SshServer>();
  const [entries, setEntries] = useState<SftpEntry[]>([]);
  const [currentPath, setCurrentPath] = useState('/');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const uploadRef = useRef<HTMLInputElement | null>(null);
  const folderUploadRef = useRef<HTMLInputElement | null>(null);
  const canOperate = user.role !== 'viewer';

  const loadServers = useCallback(async () => {
    const result = await api<{ servers: SshServer[] }>('/servers');
    setServers(result.servers);
    setSelected((old) => old ? result.servers.find((item) => item.id === old.id) : result.servers[0]);
  }, []);
  useEffect(() => { void loadServers().catch((reason) => setError(reason.message)); }, [loadServers]);

  const loadFiles = useCallback(async (server = selected, target = currentPath) => {
    if (!server) return;
    setBusy(true); setError('');
    try {
      const result = await api<{ path: string; entries: SftpEntry[] }>(`/servers/${server.id}/files?path=${encodeURIComponent(target)}`);
      setCurrentPath(result.path); setEntries(result.entries);
    } catch (reason) { setEntries([]); setError(reason instanceof Error ? reason.message : 'Verzeichnis konnte nicht geladen werden.'); }
    finally { setBusy(false); }
  }, [selected, currentPath]);
  useEffect(() => { if (selected && canOperate) void loadFiles(selected, '/'); }, [selected?.id]);

  async function test(server: SshServer) {
    setError(''); setNotice('Verbindung wird geprüft …');
    try { const result = await api<{ message: string }>(`/servers/${server.id}/test`, { method: 'POST' }); setNotice(result.message); }
    catch (reason) { setNotice(''); setError(reason instanceof Error ? reason.message : 'Verbindung fehlgeschlagen.'); }
  }
  async function download(entry: SftpEntry) {
    if (!selected) return;
    try {
      const blob = await apiBlob(`/servers/${selected.id}/files/download?path=${encodeURIComponent(entry.path)}`);
      const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = entry.name; link.click(); URL.revokeObjectURL(url);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Download fehlgeschlagen.'); }
  }
  async function upload(file?: File) {
    if (!selected || !file) return;
    if (file.size > 10 * 1024 * 1024) return setError('Dateien dürfen höchstens 10 MB groß sein.');
    const bytes = new Uint8Array(await file.arrayBuffer()); let binary = '';
    for (const value of bytes) binary += String.fromCharCode(value);
    await api(`/servers/${selected.id}/files/upload`, { method: 'POST', body: JSON.stringify({ path: joinPath(currentPath, file.name), content: btoa(binary) }) });
    await loadFiles(); if (uploadRef.current) uploadRef.current.value = '';
  }
  async function uploadFolder(files?: FileList | null) {
    if (!selected || !files?.length) return;
    const items = Array.from(files);
    const oversized = items.find((file) => file.size > 10 * 1024 * 1024);
    if (oversized) return setError(`„${oversized.name}“ ist größer als 10 MB.`);
    setBusy(true); setError('');
    try {
      for (let index = 0; index < items.length; index += 1) {
        const file = items[index] as File & { webkitRelativePath?: string };
        const relativePath = file.webkitRelativePath || file.name;
        setNotice(`Ordner-Upload: ${index + 1} von ${items.length} Dateien …`);
        const bytes = new Uint8Array(await file.arrayBuffer()); let binary = '';
        for (const value of bytes) binary += String.fromCharCode(value);
        await api(`/servers/${selected.id}/files/upload`, {
          method: 'POST',
          body: JSON.stringify({ path: joinPath(currentPath, relativePath), content: btoa(binary) })
        });
      }
      setNotice(`${items.length} Dateien samt Ordnerstruktur wurden hochgeladen.`);
      await loadFiles();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Ordner-Upload fehlgeschlagen.'); }
    finally {
      setBusy(false);
      if (folderUploadRef.current) folderUploadRef.current.value = '';
    }
  }
  async function createDirectory() {
    if (!selected) return; const name = prompt('Name des neuen Ordners:'); if (!name) return;
    await api(`/servers/${selected.id}/files/directory`, { method: 'POST', body: JSON.stringify({ path: joinPath(currentPath, name) }) }); await loadFiles();
  }
  async function rename(entry: SftpEntry) {
    if (!selected) return; const name = prompt('Neuer Name:', entry.name); if (!name || name === entry.name) return;
    await api(`/servers/${selected.id}/files/rename`, { method: 'PUT', body: JSON.stringify({ from: entry.path, to: joinPath(currentPath, name) }) }); await loadFiles();
  }
  async function removeEntry(entry: SftpEntry) {
    if (!selected || !confirm(`„${entry.name}“ wirklich löschen? Leere Ordner können ebenfalls gelöscht werden.`)) return;
    await api(`/servers/${selected.id}/files`, { method: 'DELETE', body: JSON.stringify({ path: entry.path }) }); await loadFiles();
  }

  const entryActions = (entry: SftpEntry) => <div className="actions file-actions">
    {entry.type === 'file' && <button type="button" className="ghost icon-button" title="Herunterladen" aria-label={`${entry.name} herunterladen`} onClick={() => void download(entry)}><Download size={18}/></button>}
    {canOperate && <><button type="button" className="ghost icon-button" title="Umbenennen" aria-label={`${entry.name} umbenennen`} onClick={() => void rename(entry)}><Pencil size={18}/></button><button type="button" className="danger-button icon-button" title="Löschen" aria-label={`${entry.name} löschen`} onClick={() => void removeEntry(entry)}><Trash2 size={18}/></button></>}
  </div>;

  return <><header className="top"><div><span>Remotezugriff</span><h2>Server</h2></div></header>
    {error && <div className="error">{error}</div>}{notice && <div className="notice">{notice}</div>}
    <section className="server-layout">
      <aside className="card server-list"><h3>SSH-Server</h3>
        {servers.length === 0 && <p className="muted">Noch kein externer Server eingerichtet.</p>}
        {servers.length > 0 && <label className="mobile-server-select">Server auswählen<select value={selected?.id ?? ''} onChange={(event) => setSelected(servers.find((server) => server.id === event.target.value))}>{servers.map((server) => <option value={server.id} key={server.id}>{server.name} · {server.host}</option>)}</select></label>}
        <div className="desktop-server-list">{servers.map((server) => <button type="button" aria-pressed={selected?.id === server.id} key={server.id} className={selected?.id === server.id ? 'server-item active' : 'server-item'} onClick={() => setSelected(server)}>
          <Server size={20}/><span><strong>{server.name}</strong><small>{server.username}@{server.host}:{server.port}</small></span>
        </button>)}</div>
      </aside>
      <div>
        {selected ? <article className="card"><div className="server-toolbar"><div><h3>{selected.name}</h3><p className="muted">{selected.username}@{selected.host}:{selected.port} · {selected.authType === 'key' ? 'SSH-Key' : 'Passwort'}</p></div>
          <div className="actions"><button onClick={() => void test(selected)}>Testen</button>{canOperate && <button onClick={() => setTerminal(selected)}><TerminalSquare size={17}/> Terminal</button>}
            </div>
        </div></article> : <article className="card empty-state"><Server size={32}/><h3>Kein Server ausgewählt</h3></article>}
        {selected && canOperate && <article className="card sftp-card"><div className="server-toolbar"><div className="path-heading"><h3>SFTP-Dateien</h3><code title={currentPath}>{currentPath}</code></div>
          <div className="actions"><button className="ghost" disabled={currentPath === '/'} onClick={() => void loadFiles(selected, parentPath(currentPath))}>Nach oben</button>
            {canOperate && <><button className="ghost" onClick={() => void createDirectory()}><FolderPlus size={17}/> Neuer Ordner</button>
              <button onClick={() => uploadRef.current?.click()}><Upload size={17}/> Datei hochladen</button>
              <button onClick={() => folderUploadRef.current?.click()}><FolderPlus size={17}/> Ordner hochladen</button>
              <input ref={uploadRef} hidden type="file" onChange={(event) => void upload(event.target.files?.[0])}/>
              <input ref={(node) => { folderUploadRef.current = node; node?.setAttribute('webkitdirectory', ''); node?.setAttribute('directory', ''); }} hidden type="file" multiple onChange={(event) => void uploadFolder(event.target.files)}/></>}</div>
        </div>
        {busy ? <p>Lade …</p> : <div className="file-table"><div className="file-table-desktop"><table><thead><tr><th>Name</th><th>Größe</th><th>Geändert</th><th>Rechte</th><th>Aktionen</th></tr></thead><tbody>
          {entries.map((entry) => <tr key={entry.path}><td>{entry.type === 'directory' ? <button className="file-name" onClick={() => void loadFiles(selected, entry.path)}><Folder size={18}/> {entry.name}</button> : <span className="file-name"><FileIcon size={18}/> {entry.name}</span>}</td>
            <td>{entry.type === 'file' ? fileSize(entry.size) : '—'}</td><td>{new Date(entry.modifiedAt).toLocaleString('de-DE')}</td><td>{entry.permissions}</td>
            <td>{entryActions(entry)}</td></tr>)}
        </tbody></table></div><div className="file-card-list">{entries.map((entry) => <section className="file-card" key={entry.path}>
          {entry.type === 'directory' ? <button type="button" className="file-card-name" onClick={() => void loadFiles(selected, entry.path)}><Folder size={24}/><span><strong>{entry.name}</strong><small>Ordner öffnen</small></span></button> : <div className="file-card-name"><FileIcon size={24}/><span><strong>{entry.name}</strong><small>{fileSize(entry.size)}</small></span></div>}
          <dl><dt>Geändert</dt><dd>{new Date(entry.modifiedAt).toLocaleString('de-DE')}</dd><dt>Rechte</dt><dd>{entry.permissions}</dd></dl>{entryActions(entry)}
        </section>)}</div>{entries.length === 0 && <p className="muted">Dieser Ordner ist leer.</p>}</div>}</article>}
      </div>
    </section>
    {terminal && <SshTerminalDialog server={terminal} onClose={() => setTerminal(undefined)}/>}
  </>;
}
