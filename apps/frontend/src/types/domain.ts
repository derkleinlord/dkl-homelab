export type Status = 'online' | 'warning' | 'offline' | 'running' | 'stopped';
export type Role = 'viewer' | 'operator' | 'admin' | 'owner';
export interface User { id: string; name: string; email: string; role: Role; }
export interface DashboardData { cards: Record<string, number>; resources: { cpu: number; ram: number; storage: number; networkIn: string; networkOut: string }; backupStatus: string; favorites: string[]; events: string[]; serverStatus: { name: string; status: Status }[]; failedServices: { name: string; server: string }[]; }
export interface ProxmoxResource { id: number; name: string; node: string; status: Status; cpu: number; ram: number; ips: string[]; consoleUrl: string; }
export interface ProxmoxConnection { id: string; name: string; apiUrl: string; username: string; tokenId: string; hasConsolePassword: boolean; createdAt: string; }
