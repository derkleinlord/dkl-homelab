import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CalendarDays, Pencil, Plus, SquareKanban, Trash2, UserRound, X } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { api } from '../services/api';
import type { Project, Task, TaskPriority, TaskStatus, User, UserName } from '../types/domain';

const columns: [TaskStatus, string][] = [['new', 'Neu'], ['in_progress', 'In Arbeit'], ['waiting', 'Wartet'], ['done', 'Erledigt']];
const priorityLabels: Record<TaskPriority, string> = { low: 'Niedrig', normal: 'Normal', high: 'Hoch' };
const message = (reason: unknown) => reason instanceof Error ? reason.message : 'Aktion fehlgeschlagen.';
const formatDate = (value: string) => value.split('-').reverse().join('.');
const today = () => new Date().toLocaleDateString('sv-SE');

export function Projects({ user, projectId, onOpen }: { user: User; projectId?: string; onOpen: (id?: string) => void }) {
  const canEdit = user.role !== 'viewer';
  return projectId ? <Board key={projectId} projectId={projectId} canEdit={canEdit} onBack={() => onOpen()}/> : <ProjectList canEdit={canEdit} onOpen={onOpen}/>;
}

function ProjectList({ canEdit, onOpen }: { canEdit: boolean; onOpen: (id: string) => void }) {
  const [projects, setProjects] = useState<Project[]>();
  const [form, setForm] = useState({ name: '', description: '' });
  const [error, setError] = useState('');

  useEffect(() => { api<{ projects: Project[] }>('/projects').then((result) => setProjects(result.projects)).catch((reason) => setError(message(reason))); }, []);

  async function create(event: React.FormEvent) {
    event.preventDefault(); setError('');
    try { onOpen((await api<{ id: string }>('/projects', { method: 'POST', body: JSON.stringify(form) })).id); }
    catch (reason) { setError(message(reason)); }
  }

  return <><header className="top"><div><span>Planung</span><h2>Projekte</h2></div></header>
    {error && <div className="error">{error}</div>}
    <section className="project-grid">
      {projects?.map((project) => <a className="card project-card" key={project.id} href={`/projects/${project.id}`} onClick={(event) => { event.preventDefault(); onOpen(project.id); }}>
        <h3><SquareKanban size={19}/> {project.name}</h3>
        {project.description && <p className="muted">{project.description}</p>}
        <progress max={project.total || 1} value={project.done}/>
        <small className="muted">{project.done} von {project.total} Aufgaben erledigt</small>
      </a>)}
      {canEdit && <form className="card" onSubmit={create}><h3>Neues Projekt</h3>
        <label>Name<input required minLength={2} maxLength={120} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })}/></label>
        <label>Beschreibung<input maxLength={2000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })}/></label>
        <div className="actions"><button><Plus size={17}/> Projekt anlegen</button></div>
      </form>}
    </section>
    {projects?.length === 0 && !canEdit && <article className="card empty-state"><SquareKanban size={32}/><h3>Noch keine Projekte</h3></article>}
  </>;
}

type Draft = { id?: string; title: string; description: string; status: TaskStatus; priority: TaskPriority; dueDate: string | null; assigneeId: string | null };

function Board({ projectId, canEdit, onBack }: { projectId: string; canEdit: boolean; onBack: () => void }) {
  const [project, setProject] = useState<{ name: string; description: string | null }>();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [users, setUsers] = useState<UserName[]>([]);
  const [draft, setDraft] = useState<Draft>();
  const [editProject, setEditProject] = useState<{ name: string; description: string }>();
  const [deleting, setDeleting] = useState<'task' | 'project'>();
  const [dragged, setDragged] = useState<string>();
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const result = await api<{ project: { name: string; description: string | null }; tasks: Task[] }>(`/projects/${projectId}`);
      setProject(result.project); setTasks(result.tasks);
    } catch (reason) { setError(message(reason)); }
  }, [projectId]);
  useEffect(() => {
    void load();
    void api<{ users: UserName[] }>('/users/names').then((result) => setUsers(result.users)).catch(() => undefined);
    // Änderungen anderer Personen erscheinen spätestens beim Zurückkehren ins Fenster.
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, [load]);

  async function run(action: () => Promise<unknown>) {
    setError('');
    try { await action(); await load(); return true; }
    catch (reason) { setError(message(reason)); return false; }
  }

  function drop(status: TaskStatus, index: number) {
    const id = dragged;
    setDragged(undefined);
    if (id) void run(() => api(`/tasks/${id}/move`, { method: 'PUT', body: JSON.stringify({ status, index }) }));
  }

  async function saveTask(event: React.FormEvent) {
    event.preventDefault();
    const { id, ...body } = draft!;
    if (await run(() => api(id ? `/tasks/${id}` : `/projects/${projectId}/tasks`, { method: id ? 'PUT' : 'POST', body: JSON.stringify(body) }))) setDraft(undefined);
  }

  async function confirmDelete() {
    const target = deleting; setDeleting(undefined);
    if (target === 'task') { if (await run(() => api(`/tasks/${draft!.id}`, { method: 'DELETE' }))) setDraft(undefined); }
    else {
      try { await api(`/projects/${projectId}`, { method: 'DELETE' }); onBack(); }
      catch (reason) { setError(message(reason)); }
    }
  }

  const newTask = (status: TaskStatus): Draft => ({ title: '', description: '', status, priority: 'normal', dueDate: null, assigneeId: null });

  return <><header className="top"><div><span>Projekt</span><h2>{project?.name ?? '…'}</h2>{project?.description && <p className="muted">{project.description}</p>}</div>
      <div className="actions">
        <button type="button" className="ghost" onClick={onBack}><ArrowLeft size={17}/> Alle Projekte</button>
        {canEdit && project && <><button type="button" className="ghost" onClick={() => setEditProject({ name: project.name, description: project.description ?? '' })}><Pencil size={16}/> Bearbeiten</button>
          <button type="button" className="danger-button" onClick={() => setDeleting('project')}><Trash2 size={16}/> Löschen</button></>}
      </div>
    </header>
    {error && <div className="error">{error}</div>}
    {editProject && <form className="card" onSubmit={(event) => { event.preventDefault(); void run(() => api(`/projects/${projectId}`, { method: 'PUT', body: JSON.stringify(editProject) })).then((ok) => ok && setEditProject(undefined)); }}>
      <label>Name<input required minLength={2} maxLength={120} value={editProject.name} onChange={(event) => setEditProject({ ...editProject, name: event.target.value })}/></label>
      <label>Beschreibung<input maxLength={2000} value={editProject.description} onChange={(event) => setEditProject({ ...editProject, description: event.target.value })}/></label>
      <div className="actions"><button>Speichern</button><button type="button" className="ghost" onClick={() => setEditProject(undefined)}>Abbrechen</button></div>
    </form>}
    <section className="board">
      {columns.map(([status, label]) => {
        const cards = tasks.filter((task) => task.status === status);
        return <div className="card board-column" key={status} aria-label={label}
          onDragOver={(event) => { if (dragged) event.preventDefault(); }}
          onDrop={(event) => { event.preventDefault(); drop(status, cards.filter((task) => task.id !== dragged).length); }}>
          <div className="board-title"><h3>{label} <span className="muted">{cards.length}</span></h3>
            {canEdit && <button type="button" className="ghost icon-button" aria-label={`Aufgabe in „${label}“ anlegen`} title="Neue Aufgabe" onClick={() => setDraft(newTask(status))}><Plus size={17}/></button>}</div>
          {cards.map((task) => {
            const open = () => setDraft({ id: task.id, title: task.title, description: task.description ?? '', status: task.status, priority: task.priority, dueDate: task.dueDate, assigneeId: task.assigneeId });
            // Ein div statt button, weil Firefox Schaltflächen nicht zuverlässig ziehen lässt.
            return <div role="button" tabIndex={0} className={`task task-${task.priority}`} key={task.id} draggable={canEdit}
            onDragStart={(event) => { event.dataTransfer.setData('text/plain', task.id); setDragged(task.id); }}
            onDragEnd={() => setDragged(undefined)}
            onDrop={(event) => {
              event.preventDefault(); event.stopPropagation();
              if (task.id === dragged) return setDragged(undefined);
              // Unterhalb der Kartenmitte landet die Aufgabe hinter der Karte, sonst davor.
              const box = event.currentTarget.getBoundingClientRect();
              const below = event.clientY > box.top + box.height / 2 ? 1 : 0;
              drop(status, cards.filter((item) => item.id !== dragged).findIndex((item) => item.id === task.id) + below);
            }}
            onClick={open}
            onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } }}>
            <strong>{task.title}</strong>
            <span className="task-meta">
              {task.priority !== 'normal' && <span className={`task-chip chip-${task.priority}`}>{priorityLabels[task.priority]}</span>}
              {task.dueDate && <span className={`task-chip ${task.dueDate < today() && status !== 'done' ? 'chip-overdue' : ''}`}><CalendarDays size={13}/> {formatDate(task.dueDate)}</span>}
              {task.assigneeName && <span className="task-chip"><UserRound size={13}/> {task.assigneeName}</span>}
            </span>
          </div>;
          })}
        </div>;
      })}
    </section>
    {draft && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDraft(undefined); }}>
      <form className="task-dialog" role="dialog" aria-modal="true" aria-label="Aufgabe" onSubmit={saveTask} onKeyDown={(event) => { if (event.key === 'Escape') setDraft(undefined); }}>
        <div className="board-title"><h3>{draft.id ? 'Aufgabe' : 'Neue Aufgabe'}</h3><button type="button" className="modal-close" aria-label="Dialog schließen" onClick={() => setDraft(undefined)}><X size={20}/></button></div>
        {error && <div className="error">{error}</div>}
        <fieldset disabled={!canEdit}>
          <label>Titel<input required maxLength={200} autoFocus value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })}/></label>
          <label>Beschreibung<textarea rows={5} maxLength={10000} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })}/></label>
          <div className="grid two">
            <label>Status<select value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value as TaskStatus })}>{columns.map(([status, label]) => <option key={status} value={status}>{label}</option>)}</select></label>
            <label>Priorität<select value={draft.priority} onChange={(event) => setDraft({ ...draft, priority: event.target.value as TaskPriority })}>{Object.entries(priorityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label>Fällig am<input type="date" value={draft.dueDate ?? ''} onChange={(event) => setDraft({ ...draft, dueDate: event.target.value || null })}/></label>
            <label>Zuständig<select value={draft.assigneeId ?? ''} onChange={(event) => setDraft({ ...draft, assigneeId: event.target.value || null })}><option value="">Niemand</option>{users.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          </div>
        </fieldset>
        {canEdit && <div className="dialog-actions">
          {draft.id && <button type="button" className="danger-button" onClick={() => setDeleting('task')}><Trash2 size={16}/> Löschen</button>}
          <button>Speichern</button>
        </div>}
      </form>
    </div>}
    <ConfirmDialog open={Boolean(deleting)} title={deleting === 'project' ? 'Projekt löschen?' : 'Aufgabe löschen?'}
      message={deleting === 'project' ? `${project?.name ?? 'Das Projekt'} wird mit allen ${tasks.length} Aufgaben gelöscht.` : `„${draft?.title ?? ''}“ wird gelöscht.`}
      confirmLabel="Löschen" danger onCancel={() => setDeleting(undefined)} onConfirm={() => void confirmDelete()}/>
  </>;
}
