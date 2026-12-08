export const ROLES = [
  'admin_system',
  'direction_generale',
  'ops_manager',
  'head_reception',
  'receptionist',
  'head_housekeeping',
  'housekeeping_staff',
  'maintenance_tech',
  'fnb_manager',
  'cashier_server',
  'storekeeper',
  'procurement',
  'hr_manager',
  'finance_accounting',
  'auditor',
] as const;

export type UserRole = (typeof ROLES)[number];

export const ROLE_LABELS: Record<UserRole, string> = {
  admin_system: 'Administrateur système',
  direction_generale: 'Direction générale',
  ops_manager: "Directeur / responsable d'exploitation",
  head_reception: 'Chef de réception',
  receptionist: 'Réceptionniste',
  head_housekeeping: 'Responsable hébergement',
  housekeeping_staff: "Équipe d'étage",
  maintenance_tech: 'Maintenance',
  fnb_manager: 'Responsable restauration',
  cashier_server: 'Caissier / serveur',
  storekeeper: 'Économe / magasinier',
  procurement: 'Achats / approvisionnement',
  hr_manager: 'Ressources humaines',
  finance_accounting: 'Finance / comptabilité',
  auditor: 'Auditeur / consultation',
};

export type AppModule =
  | 'cockpit'
  | 'campus'
  | 'pms'
  | 'crm'
  | 'housekeeping'
  | 'pos'
  | 'events'
  | 'stocks'
  | 'maintenance'
  | 'hr'
  | 'finance'
  | 'security'
  | 'comms'
  | 'reports'
  | 'admin';

export type ActionPermission =
  | 'view'
  | 'create'
  | 'edit'
  | 'approve'
  | 'cancel'
  | 'refund'
  | 'close_cash'
  | 'reopen'
  | 'discount'
  | 'adjust_stock'
  | 'manage_structure'
  | 'manage_users'
  | 'view_sensitive_hr'
  | 'view_confidential_incidents'
  | 'export_data';

const FULL_PERMS: ActionPermission[] = [
  'view',
  'create',
  'edit',
  'approve',
  'cancel',
  'refund',
  'close_cash',
  'reopen',
  'discount',
  'adjust_stock',
  'manage_structure',
  'manage_users',
  'view_sensitive_hr',
  'view_confidential_incidents',
  'export_data',
];

export const ROLE_MODULE_ACCESS: Record<UserRole, AppModule[]> = {
  admin_system: [
    'cockpit', 'campus', 'pms', 'crm', 'housekeeping', 'pos', 'events',
    'stocks', 'maintenance', 'hr', 'finance', 'security', 'comms', 'reports', 'admin',
  ],
  direction_generale: [
    'cockpit', 'campus', 'pms', 'crm', 'housekeeping', 'pos', 'events',
    'stocks', 'maintenance', 'hr', 'finance', 'security', 'comms', 'reports', 'admin',
  ],
  ops_manager: [
    'cockpit', 'campus', 'pms', 'crm', 'housekeeping', 'pos', 'events',
    'stocks', 'maintenance', 'security', 'comms', 'reports',
  ],
  head_reception: ['cockpit', 'campus', 'pms', 'crm', 'housekeeping', 'events', 'finance', 'security', 'comms', 'reports'],
  receptionist: ['campus', 'pms', 'crm', 'housekeeping', 'finance', 'security', 'comms'],
  head_housekeeping: ['campus', 'housekeeping', 'maintenance', 'stocks', 'security', 'comms', 'reports'],
  housekeeping_staff: ['housekeeping', 'maintenance', 'security', 'comms'],
  maintenance_tech: ['campus', 'maintenance', 'stocks', 'security', 'comms', 'reports'],
  fnb_manager: ['cockpit', 'pos', 'stocks', 'events', 'finance', 'comms', 'reports'],
  cashier_server: ['pos', 'finance', 'comms'],
  storekeeper: ['stocks', 'maintenance', 'comms', 'reports'],
  procurement: ['stocks', 'finance', 'comms', 'reports'],
  hr_manager: ['hr', 'comms', 'reports'],
  finance_accounting: ['cockpit', 'pms', 'pos', 'events', 'stocks', 'finance', 'reports'],
  auditor: [
    'cockpit', 'campus', 'pms', 'crm', 'housekeeping', 'pos', 'events',
    'stocks', 'maintenance', 'finance', 'security', 'comms', 'reports',
  ],
};

export const ROLE_ACTION_PERMS: Record<UserRole, ActionPermission[]> = {
  admin_system: FULL_PERMS,
  direction_generale: [
    'view', 'create', 'edit', 'approve', 'cancel', 'refund', 'close_cash',
    'reopen', 'discount', 'adjust_stock', 'manage_structure',
    'view_sensitive_hr', 'view_confidential_incidents', 'export_data',
  ],
  ops_manager: [
    'view', 'create', 'edit', 'approve', 'cancel', 'refund', 'close_cash',
    'discount', 'adjust_stock', 'manage_structure', 'view_confidential_incidents', 'export_data',
  ],
  head_reception: ['view', 'create', 'edit', 'approve', 'cancel', 'refund', 'close_cash', 'discount', 'export_data'],
  receptionist: ['view', 'create', 'edit'],
  head_housekeeping: ['view', 'create', 'edit', 'approve'],
  housekeeping_staff: ['view', 'create', 'edit'],
  maintenance_tech: ['view', 'create', 'edit', 'approve'],
  fnb_manager: ['view', 'create', 'edit', 'approve', 'cancel', 'discount', 'close_cash', 'export_data'],
  cashier_server: ['view', 'create', 'edit'],
  storekeeper: ['view', 'create', 'edit', 'adjust_stock', 'export_data'],
  procurement: ['view', 'create', 'edit', 'approve', 'export_data'],
  hr_manager: ['view', 'create', 'edit', 'approve', 'view_sensitive_hr', 'export_data'],
  finance_accounting: ['view', 'create', 'edit', 'approve', 'refund', 'close_cash', 'reopen', 'export_data'],
  auditor: ['view', 'export_data'],
};

export function hasModuleAccess(role: string, mod: AppModule): boolean {
  const allowed = ROLE_MODULE_ACCESS[role as UserRole];
  if (!allowed) return false;
  return allowed.includes(mod);
}

export function hasActionPerm(role: string, action: ActionPermission): boolean {
  const perms = ROLE_ACTION_PERMS[role as UserRole];
  if (!perms) return false;
  return perms.includes(action);
}
