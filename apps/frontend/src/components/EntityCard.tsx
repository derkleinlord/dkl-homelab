import { ChevronDown, ChevronUp, Play, Power, Star } from 'lucide-react';
import type { HomeAssistantEntity } from '../types/domain';

export type EntityAction = 'turn_on' | 'turn_off' | 'open_cover' | 'close_cover';

const stateLabels: Record<string, string> = { on: 'An', off: 'Aus', open: 'Offen', closed: 'Geschlossen', opening: 'Öffnet', closing: 'Schließt', unavailable: 'Nicht erreichbar', unknown: 'Unbekannt' };

export function entityName(entity: HomeAssistantEntity) {
  return String(entity.attributes?.friendly_name ?? entity.entity_id.split('.')[1].replaceAll('_', ' '));
}

function stateText(entity: HomeAssistantEntity, domain: string) {
  if (entity.state === 'unavailable') return stateLabels.unavailable;
  // Der Zustand einer Szene ist nur der Zeitpunkt der letzten Ausführung.
  if (domain === 'scene') return undefined;
  if (domain === 'automation') return entity.state === 'on' ? 'Aktiv' : 'Inaktiv';
  const unit = entity.attributes?.unit_of_measurement;
  return stateLabels[entity.state] ?? (unit ? `${entity.state} ${unit}` : entity.state);
}

export function EntityCard({ entity, detail, canOperate, busy, onAction, onFavorite }: { entity: HomeAssistantEntity; detail?: string; canOperate: boolean; busy: boolean; onAction: (action: EntityAction) => void; onFavorite: () => void }) {
  const domain = entity.entity_id.split('.')[0];
  const name = entityName(entity);
  const text = stateText(entity, domain);
  const disabled = busy || entity.state === 'unavailable';
  const runnable = ['scene', 'script', 'automation'].includes(domain);
  const tone = entity.state === 'on' || entity.state === 'open' ? 'online' : entity.state === 'unavailable' ? 'offline' : '';

  return <div className="entity-card">
    <div><strong>{name}</strong><small>{detail ?? entity.entity_id}</small></div>
    <div className="entity-state">
      {text && <span className={`status ${tone}`}>{text}</span>}
      {canOperate && domain === 'cover' && <>
        <button type="button" aria-label={`${name} öffnen`} title="Öffnen" disabled={disabled} onClick={() => onAction('open_cover')}><ChevronUp size={16}/></button>
        <button type="button" aria-label={`${name} schließen`} title="Schließen" disabled={disabled} onClick={() => onAction('close_cover')}><ChevronDown size={16}/></button>
      </>}
      {canOperate && (domain === 'light' || domain === 'switch') && <button type="button" aria-label={`${name} umschalten`} title="Umschalten" disabled={disabled} onClick={() => onAction(entity.state === 'on' ? 'turn_off' : 'turn_on')}><Power size={16}/></button>}
      {canOperate && runnable && <button type="button" aria-label={`${name} ausführen`} title="Ausführen" disabled={disabled} onClick={() => onAction('turn_on')}><Play size={16}/></button>}
      <button type="button" className={entity.favorite ? 'favorite-button active' : 'favorite-button'} aria-pressed={Boolean(entity.favorite)} aria-label={`${name} als Favorit`} title={entity.favorite ? 'Favorit entfernen' : 'Als Favorit merken'} onClick={onFavorite}><Star size={16} fill={entity.favorite ? 'currentColor' : 'none'}/></button>
    </div>
  </div>;
}
