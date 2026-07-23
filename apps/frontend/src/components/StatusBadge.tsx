import type { Status } from '../types/domain';
const labels: Record<Status, string> = { online: 'Online', warning: 'Warnung', offline: 'Offline', running: 'Läuft', stopped: 'Gestoppt' };
export function StatusBadge({ status }: { status: Status }) { return <span className={`status ${status}`}>{labels[status]}</span>; }
