import { useRef, useState } from 'react';
import { BookOpen, CalendarDays, Star } from 'lucide-react';
import { useResponsiveRefresh } from '../hooks/useResponsiveRefresh';
import { useTile } from '../hooks/useTile';
import { api } from '../services/api';
import type { DueTask, Favorite, RecentPage } from '../types/domain';
import { EntityCard, entityName, type EntityAction } from './EntityCard';

export function FavoritesTile({ canOperate, onOpen }: { canOperate: boolean; onOpen: () => void }) {
  const [favorites, setFavorites] = useState<Favorite[]>();
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState('');
  // Antworten, die vor einer Aktion angefragt wurden, würden den alten Zustand zurückholen.
  const generation = useRef(0);

  async function load() {
    const current = generation.current;
    try {
      const result = await api<{ favorites: Favorite[] }>('/home-assistant/favorites');
      if (current !== generation.current) return;
      setFavorites(result.favorites.sort((a, b) => entityName(a.entity).localeCompare(entityName(b.entity), 'de')));
      setLoadError('');
    } catch { setLoadError('Favoriten konnten nicht geladen werden.'); }
  }
  useResponsiveRefresh(load);

  async function change(key: string, path: string, method: string, body: object) {
    generation.current++;
    setBusy(key); setActionError('');
    try { await api(path, { method, body: JSON.stringify(body) }); }
    catch (reason) { setActionError(reason instanceof Error ? reason.message : 'Aktion fehlgeschlagen.'); }
    finally {
      generation.current++;
      await load();
      setBusy('');
    }
  }

  const act = (item: Favorite, action: EntityAction) => change(`${item.connectionId}:${item.entity.entity_id}`, '/home-assistant/actions', 'POST', { connectionId: item.connectionId, entityId: item.entity.entity_id, action });
  const remove = (item: Favorite) => change(`${item.connectionId}:${item.entity.entity_id}`, '/home-assistant/favorites', 'PUT', { connectionId: item.connectionId, entityId: item.entity.entity_id, favorite: false });

  return <article className="card dashboard-favorites">
    <h3><Star size={18}/> Favoriten</h3>
    {loadError && <div className="error">{loadError}</div>}
    {actionError && <div className="error">{actionError}</div>}
    {!favorites ? !loadError && <p className="muted">Wird geladen…</p>
      : favorites.length === 0 ? <p className="muted">Noch keine Favoriten. Markiere Geräte im <button type="button" className="link-button" onClick={onOpen}>Smart Home</button> mit dem Stern.</p>
      : <div className="entity-grid">{favorites.map((item) => <EntityCard key={`${item.connectionId}:${item.entity.entity_id}`} entity={item.entity} detail={item.connectionName} canOperate={canOperate}
          busy={busy === `${item.connectionId}:${item.entity.entity_id}`} onAction={(action) => void act(item, action)} onFavorite={() => void remove(item)}/>)}</div>}
  </article>;
}

export function MyTasksTile({ onOpen }: { onOpen: (projectId: string) => void }) {
  const { data, error } = useTile<{ tasks: DueTask[] }>('/tasks/mine', 'Aufgaben konnten nicht geladen werden.');
  // Lokales Datum, toISOString läge nachts einen Tag daneben.
  const today = new Date().toLocaleDateString('sv-SE');
  return <article className="card">
    <h3><CalendarDays size={18}/> Meine fälligen Aufgaben</h3>
    {error && <div className="error">{error}</div>}
    {!data ? !error && <p className="muted">Wird geladen…</p>
      : data.tasks.length === 0 ? <p className="muted">Keine Aufgaben mit Termin.</p>
      : <ul className="dashboard-list">{data.tasks.map((task) => <li key={task.id}><button type="button" onClick={() => onOpen(task.projectId)}>
          <span><strong>{task.title}</strong><small>{task.projectName}</small></span>
          <span className={task.dueDate < today ? 'task-chip chip-overdue' : 'task-chip'}>{new Date(`${task.dueDate}T00:00:00`).toLocaleDateString('de-DE')}</span>
        </button></li>)}</ul>}
  </article>;
}

export function RecentWikiTile({ onOpen }: { onOpen: (pageId: string) => void }) {
  const { data, error } = useTile<{ pages: RecentPage[] }>('/wiki/recent', 'Wiki-Seiten konnten nicht geladen werden.');
  return <article className="card">
    <h3><BookOpen size={18}/> Zuletzt im Wiki</h3>
    {error && <div className="error">{error}</div>}
    {!data ? !error && <p className="muted">Wird geladen…</p>
      : data.pages.length === 0 ? <p className="muted">Noch keine Seiten.</p>
      : <ul className="dashboard-list">{data.pages.map((page) => <li key={page.id}><button type="button" onClick={() => onOpen(page.id)}>
          <span><strong>{page.title}</strong><small>{new Date(page.updatedAt).toLocaleDateString('de-DE')}{page.updatedByName ? ` · ${page.updatedByName}` : ''}</small></span>
        </button></li>)}</ul>}
  </article>;
}
