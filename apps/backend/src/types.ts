export type Role = 'viewer' | 'operator' | 'admin' | 'owner';
export type Permission = 'read' | 'operate' | 'admin' | 'owner';

export interface SessionUser { id: string; name: string; role: Role; }
export interface SessionData { id: string; version: number; }
