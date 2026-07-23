export type Role = 'viewer' | 'operator' | 'admin' | 'owner';
export type Permission = 'read' | 'operate' | 'admin' | 'owner';

export interface SessionUser { id: string; name: string; email: string; role: Role; }
