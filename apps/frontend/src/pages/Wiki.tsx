import { useCallback, useEffect, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ArrowLeft, BookOpen, Eye, FilePlus, FileText, Pencil, Search, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { api } from '../services/api';
import { confirmLeave, setUnsaved } from '../services/unsaved';
import type { User, WikiNode, WikiPage } from '../types/domain';

const message = (reason: unknown) => reason instanceof Error ? reason.message : 'Aktion fehlgeschlagen.';

// react-markdown gibt rohes HTML nicht aus und entfernt javascript:-Adressen. Kein rehype-raw ergänzen.
function Rendered({ text }: { text: string }) {
  return <div className="markdown"><Markdown remarkPlugins={[remarkGfm]} components={{
    a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noreferrer"/>,
    // Fremde Bilder würden beim Öffnen ungefragt von anderen Servern geladen, daher nur als Link.
    img: ({ src, alt }) => <a href={src} target="_blank" rel="noreferrer">{alt || src}</a>
  }}>{text}</Markdown></div>;
}

function Tree({ nodes, parentId, activeId, onOpen }: { nodes: WikiNode[]; parentId: string | null; activeId?: string; onOpen: (id: string) => void }) {
  const children = nodes.filter((node) => node.parentId === parentId);
  if (!children.length) return null;
  return <ul>{children.map((node) => <li key={node.id}>
    <a className={node.id === activeId ? 'wiki-link active' : 'wiki-link'} href={`/wiki/${node.id}`} onClick={(event) => { event.preventDefault(); onOpen(node.id); }}><FileText size={16}/><span>{node.title}</span></a>
    <Tree nodes={nodes} parentId={node.id} activeId={activeId} onOpen={onOpen}/>
  </li>)}</ul>;
}

/** Alle Seiten unterhalb von id, damit man eine Seite nicht unter sich selbst hängen kann. */
function descendants(nodes: WikiNode[], id: string): string[] {
  return nodes.filter((node) => node.parentId === id).flatMap((node) => [node.id, ...descendants(nodes, node.id)]);
}

export function Wiki({ user, pageId, onOpen }: { user: User; pageId?: string; onOpen: (id?: string) => void }) {
  const canEdit = user.role !== 'viewer';
  const [nodes, setNodes] = useState<WikiNode[]>();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ id: string; title: string; snippet: string }[]>();
  const [newTitle, setNewTitle] = useState('');
  const [error, setError] = useState('');

  const loadTree = useCallback(() => api<{ pages: WikiNode[] }>('/wiki').then((result) => setNodes(result.pages)).catch((reason) => setError(message(reason))), []);
  useEffect(() => { void loadTree(); }, [loadTree]);

  useEffect(() => {
    if (query.trim().length < 2) return setResults(undefined);
    let current = true;
    const timer = window.setTimeout(() => {
      api<{ results: { id: string; title: string; snippet: string }[] }>(`/wiki/search?q=${encodeURIComponent(query.trim())}`)
        .then((result) => { if (current) setResults(result.results); })
        .catch((reason) => setError(message(reason)));
    }, 250);
    return () => { current = false; window.clearTimeout(timer); };
  }, [query]);

  async function create(title: string, parentId: string | null) {
    // Vor dem Anlegen fragen, sonst entsteht die Seite auch bei „Abbrechen“.
    if (!confirmLeave()) return;
    setError('');
    try {
      const { id } = await api<{ id: string }>('/wiki', { method: 'POST', body: JSON.stringify({ title, parentId }) });
      setNewTitle(''); await loadTree(); onOpen(id);
    } catch (reason) { setError(message(reason)); }
  }

  return <><header className="top"><div><span>Wissen</span><h2>Wiki</h2></div></header>
    {error && <div className="error">{error}</div>}
    <section className={pageId ? 'wiki-layout has-page' : 'wiki-layout'}>
      <div className="card wiki-sidebar">
        <label className="wiki-search"><Search size={17}/><input type="search" aria-label="Wiki durchsuchen" placeholder="Suchen…" value={query} onChange={(event) => setQuery(event.target.value)}/></label>
        {results ? <div className="wiki-results">
          {results.length === 0 && <p className="muted">Nichts gefunden.</p>}
          {results.map((result) => <a key={result.id} className="wiki-result" href={`/wiki/${result.id}`} onClick={(event) => { event.preventDefault(); onOpen(result.id); }}><strong>{result.title}</strong><small className="muted">{result.snippet}</small></a>)}
        </div> : <nav className="wiki-tree" aria-label="Wiki-Seiten"><Tree nodes={nodes ?? []} parentId={null} activeId={pageId} onOpen={onOpen}/>{nodes?.length === 0 && <p className="muted">Noch keine Seiten.</p>}</nav>}
        {canEdit && <form className="wiki-new" onSubmit={(event) => { event.preventDefault(); void create(newTitle, null); }}>
          <input required maxLength={200} aria-label="Titel der neuen Seite" placeholder="Neue Seite" value={newTitle} onChange={(event) => setNewTitle(event.target.value)}/>
          <button className="icon-button" aria-label="Seite anlegen" title="Seite anlegen"><FilePlus size={18}/></button>
        </form>}
      </div>
      {pageId
        ? <Page key={pageId} pageId={pageId} nodes={nodes ?? []} canEdit={canEdit} onOpen={onOpen} onChanged={loadTree} onCreateChild={(title) => create(title, pageId)}/>
        : <article className="card empty-state wiki-page wiki-empty"><BookOpen size={32}/><h3>Wähle links eine Seite</h3></article>}
    </section>
  </>;
}

type Draft = { title: string; content: string; parentId: string | null };

function Page({ pageId, nodes, canEdit, onOpen, onChanged, onCreateChild }: { pageId: string; nodes: WikiNode[]; canEdit: boolean; onOpen: (id?: string) => void; onChanged: () => Promise<void>; onCreateChild: (title: string) => Promise<void> }) {
  const [page, setPage] = useState<WikiPage>();
  const [draft, setDraft] = useState<Draft>();
  const [preview, setPreview] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try { setPage((await api<{ page: WikiPage }>(`/wiki/${pageId}`)).page); }
    catch (reason) { setError(message(reason)); }
  }, [pageId]);
  useEffect(() => { void load(); }, [load]);

  const dirty = Boolean(draft && page && (draft.title !== page.title || draft.content !== page.content || draft.parentId !== page.parentId));
  useEffect(() => { setUnsaved(dirty); return () => setUnsaved(false); }, [dirty]);

  async function save(version: number) {
    setSaving(true); setError('');
    try {
      await api(`/wiki/${pageId}`, { method: 'PUT', body: JSON.stringify({ ...draft, version }) });
      setUnsaved(false); setConflict(false);
      await Promise.all([load(), onChanged()]);
      setDraft(undefined);
    } catch (reason) {
      if ((reason as { status?: number }).status === 409) setConflict(true);
      setError((reason as { status?: number }).status === 401
        ? 'Du bist nicht mehr angemeldet. Dein Text bleibt hier stehen: Melde dich in einem zweiten Tab an und speichere dann erneut.'
        : message(reason));
    } finally { setSaving(false); }
  }

  // Der Nutzer hat entschieden, die fremde Änderung zu ersetzen: mit der neuesten Versionsnummer speichern.
  async function overwrite() {
    try { await save((await api<{ page: WikiPage }>(`/wiki/${pageId}`)).page.version); }
    catch (reason) { setError(message(reason)); }
  }

  async function discard() {
    setUnsaved(false); setDraft(undefined); setConflict(false); setError(''); setPreview(false);
    await load();
  }

  async function remove() {
    setDeleting(false);
    try { await api(`/wiki/${pageId}`, { method: 'DELETE' }); setUnsaved(false); await onChanged(); onOpen(); }
    catch (reason) { setError(message(reason)); }
  }

  if (!page) return <article className="card wiki-page">{error ? <div className="error">{error}</div> : <p>Lade…</p>}</article>;
  const blocked = [pageId, ...descendants(nodes, pageId)];

  // Der Dialog steht außerhalb der Karte: deren backdrop-filter würde ihn sonst einsperren.
  return <><article className="card wiki-page">
    <button type="button" className="ghost wiki-back" onClick={() => onOpen()}><ArrowLeft size={17}/> Alle Seiten</button>
    {error && <div className="error">{error}</div>}
    {conflict && <div className="actions">
      <button type="button" className="ghost" onClick={() => void discard()}>Meine Änderungen verwerfen</button>
      <button type="button" className="danger-button" onClick={() => void overwrite()}>Trotzdem mit meiner Fassung überschreiben</button>
    </div>}
    {draft ? <form onSubmit={(event) => { event.preventDefault(); void save(page.version); }}>
      <label>Titel<input required maxLength={200} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })}/></label>
      <label>Liegt unter<select value={draft.parentId ?? ''} onChange={(event) => setDraft({ ...draft, parentId: event.target.value || null })}>
        <option value="">Oberste Ebene</option>
        {nodes.filter((node) => !blocked.includes(node.id)).map((node) => <option key={node.id} value={node.id}>{node.title}</option>)}
      </select></label>
      {preview ? <Rendered text={draft.content}/> : <label>Text (Markdown)<textarea className="wiki-editor" maxLength={200000} value={draft.content} onChange={(event) => setDraft({ ...draft, content: event.target.value })}/></label>}
      <div className="actions">
        <button disabled={saving}>Speichern</button>
        <button type="button" className="ghost" onClick={() => setPreview(!preview)}>{preview ? <><Pencil size={16}/> Weiter schreiben</> : <><Eye size={16}/> Vorschau</>}</button>
        <button type="button" className="ghost" onClick={() => { if (!dirty || window.confirm('Änderungen verwerfen?')) void discard(); }}>Abbrechen</button>
      </div>
    </form> : <>
      <div className="wiki-title"><h1>{page.title}</h1>
        {canEdit && <div className="actions">
          <button type="button" onClick={() => setDraft({ title: page.title, content: page.content, parentId: page.parentId })}><Pencil size={16}/> Bearbeiten</button>
          <button type="button" className="ghost" onClick={() => { const title = window.prompt('Titel der Unterseite:')?.trim(); if (title) void onCreateChild(title); }}><FilePlus size={16}/> Unterseite</button>
          <button type="button" className="danger-button icon-button" aria-label="Seite löschen" title="Seite löschen" onClick={() => setDeleting(true)}><Trash2 size={17}/></button>
        </div>}
      </div>
      <small className="muted">Geändert am {new Date(page.updatedAt).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}{page.updatedByName ? ` von ${page.updatedByName}` : ''}</small>
      {page.content ? <Rendered text={page.content}/> : <p className="muted">Diese Seite ist noch leer.</p>}
    </>}
  </article>
    <ConfirmDialog open={deleting} title="Seite löschen?" message={`„${page.title}“ wird gelöscht. Unterseiten bleiben erhalten und rücken eine Ebene nach oben.`} confirmLabel="Löschen" danger
      onCancel={() => setDeleting(false)} onConfirm={() => void remove()}/>
  </>;
}
