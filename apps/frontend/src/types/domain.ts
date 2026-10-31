export type Status = 'online' | 'warning' | 'offline' | 'running' | 'stopped';
export type Role = 'viewer' | 'operator' | 'admin' | 'owner';
export interface User { id: string; name: string; email: string; role: Role; }
export interface DashboardData { cards: Record<string, number>; resources: { cpu: number; ram: number; storage: number; networkIn: string; networkOut: string }; backupStatus: string; favorites: string[]; events: string[]; serverStatus: { name: string; status: Status }[]; failedServices: { name: string; server: string }[]; }
export interface ProxmoxResource { id: number; name: string; node: string; status: Status; cpu: number; cpuCores?: number; ram: number; ramUsedBytes?: number; ramBytes?: number; ips: string[]; consoleUrl: string; }
export interface ProxmoxConnection { id: string; name: string; apiUrl: string; username: string; tokenId: string; hasConsolePassword: boolean; createdAt: string; }
export interface SynologyConnection { id: string; name: string; apiUrl: string; username: string; createdAt: string; }
export interface HomeAssistantConnection { id: string; name: string; apiUrl: string; createdAt: string; }
export interface HomeAssistantEntity { entity_id: string; state: string; attributes?: Record<string, unknown>; last_changed?: string; }
export interface HomeAssistantSystem { id: string; name: string; url: string; status: 'online' | 'offline'; entities: HomeAssistantEntity[]; error?: string; }
export interface SshServer {
  id: string; name: string; host: string; port: number; username: string; authType: 'password' | 'key';
  hasPassword: boolean; hasPrivateKey: boolean; createdAt: string;
}
export interface SftpEntry {
  name: string; path: string; type: 'directory' | 'file' | 'link'; size: number; modifiedAt: string; permissions: string;
}
export interface SynologySystem {
  id: string; name: string; status: 'online' | 'offline'; model?: string; dsmVersion?: string; dsmUrl: string; error?: string;
  cpu: number; ram: number; networkIn: number; networkOut: number;
  pools: { name: string; status: string }[];
  volumes: { name: string; status: string; total: number; used: number; free: number }[];
  disks: { id: string; name: string; model: string; size?: number; health: string; smartStatus: string; temperature?: number; warning: boolean }[];
}
