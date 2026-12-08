import React, { useState } from 'react';
import {
  LayoutDashboard,
  Box,
  BedDouble,
  Users,
  Sparkles,
  Wrench,
  UtensilsCrossed,
  CalendarClock,
  Package,
  UserCheck,
  Landmark,
  ShieldAlert,
  BarChart3,
  Settings,
  Bell,
  LogOut,
  Menu,
  X,
  Building2,
} from 'lucide-react';
import { AppModule, ROLE_LABELS, ROLES, UserRole } from '../shared/rbac.ts';
import { OfflineIndicator } from './OfflineIndicator.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';

export interface NavModuleDef {
  id: AppModule;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'direction' | 'operations' | 'gestion' | 'admin';
}

export const NAV_MODULES: NavModuleDef[] = [
  { id: 'cockpit', label: 'Cockpit Direction', shortLabel: 'Cockpit', icon: LayoutDashboard, group: 'direction' },
  { id: 'campus', label: 'Campus 3D & Structure', shortLabel: 'Campus 3D', icon: Box, group: 'direction' },
  { id: 'pms', label: 'Réception & Folios', shortLabel: 'PMS', icon: BedDouble, group: 'operations' },
  { id: 'crm', label: 'Clients & Sociétés', shortLabel: 'CRM', icon: Users, group: 'operations' },
  { id: 'housekeeping', label: 'Étages & Gouvernante', shortLabel: 'Étages', icon: Sparkles, group: 'operations' },
  { id: 'maintenance', label: 'Maintenance & Actifs', shortLabel: 'Technique', icon: Wrench, group: 'operations' },
  { id: 'pos', label: 'Points de Vente & KDS', shortLabel: 'POS', icon: UtensilsCrossed, group: 'operations' },
  { id: 'events', label: 'Événements & Groupes', shortLabel: 'Événements', icon: CalendarClock, group: 'gestion' },
  { id: 'stocks', label: 'Stocks & Achats', shortLabel: 'Stocks', icon: Package, group: 'gestion' },
  { id: 'finance', label: 'Finance & Caisses', shortLabel: 'Finance', icon: Landmark, group: 'gestion' },
  { id: 'hr', label: 'Ressources Humaines', shortLabel: 'RH', icon: UserCheck, group: 'gestion' },
  { id: 'security', label: 'Sécurité & Consignes', shortLabel: 'Sécurité', icon: ShieldAlert, group: 'gestion' },
  { id: 'reports', label: 'Rapports & Exports', shortLabel: 'Rapports', icon: BarChart3, group: 'admin' },
  { id: 'admin', label: 'Administration & Audit', shortLabel: 'Admin', icon: Settings, group: 'admin' },
];

interface AppShellProps {
  activeModule: AppModule;
  onSelectModule: (m: AppModule) => void;
  allowedModules: AppModule[];
  user: {
    displayName: string;
    email: string;
    role: string;
  };
  effectiveRole: UserRole;
  onChangeActingRole: (role: UserRole | null) => void;
  buildings: Array<{ id: number; code: string; name: string }>;
  selectedBuildingId: number | null;
  onSelectBuildingId: (id: number | null) => void;
  notifications: Array<{
    id: number;
    title: string;
    message: string;
    severity: string;
    isRead: boolean;
    linkedModule: string;
  }>;
  onMarkNotifRead: (id: number) => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

export function AppShell({
  activeModule,
  onSelectModule,
  allowedModules,
  user,
  effectiveRole,
  onChangeActingRole,
  buildings,
  selectedBuildingId,
  onSelectBuildingId,
  notifications,
  onMarkNotifRead,
  onSignOut,
  children,
}: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const visibleModules = NAV_MODULES.filter((m) => {
    if (m.id === 'security') {
      return allowedModules.includes('security') || allowedModules.includes('comms');
    }
    return allowedModules.includes(m.id);
  });

  const activeDef = NAV_MODULES.find((m) => m.id === activeModule) || visibleModules[0];
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const mobileQuickTabs = visibleModules.slice(0, 4);

  const renderNavList = (onItemClick?: () => void) => (
    <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
      {(['direction', 'operations', 'gestion', 'admin'] as const).map((grp) => {
        const items = visibleModules.filter((m) => m.group === grp);
        if (items.length === 0) return null;
        const grpLabel =
          grp === 'direction'
            ? 'Pilotage'
            : grp === 'operations'
              ? 'Opérations Terrain'
              : grp === 'gestion'
                ? 'Gestion & Contrôle'
                : 'Gouvernance';
        return (
          <div key={grp}>
            <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-widest text-stone-400">
              {grpLabel}
            </p>
            <div className="space-y-0.5">
              {items.map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectModule(item.id);
                      onItemClick?.();
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium transition-colors cursor-pointer text-left ${
                      active
                        ? 'bg-[#870B0B] text-white font-semibold'
                        : 'text-stone-700 hover:bg-stone-100 hover:text-stone-900'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#DE9433]' : 'text-stone-500'}`} />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-stone-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-stone-200 z-30 no-print">
        <div className="h-16 px-4 flex items-center justify-between border-b border-stone-200">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/assets/aistudio/Xaviera_Hotel_Logo_4K_Transparent_f3a25990.png"
              alt="Xaviera Hôtel"
              className="h-9 w-auto object-contain shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-extrabold tracking-wider text-[#870B0B] truncate">XAVIERA</p>
              <p className="text-[10px] font-medium text-stone-500 uppercase tracking-widest truncate">
                Gestion Interne
              </p>
            </div>
          </div>
        </div>
        {renderNavList()}
        <div className="p-3 border-t border-stone-200 bg-stone-50">
          <div className="text-xs font-semibold text-stone-900 truncate">{user.displayName}</div>
          <div className="text-[11px] text-stone-600 truncate">{ROLE_LABELS[effectiveRole]}</div>
          {user.role === 'admin_system' && (
            <div className="mt-2">
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-stone-500 mb-1">
                Tester un rôle RBAC
              </label>
              <select
                value={effectiveRole}
                onChange={(e) => {
                  const val = e.target.value as UserRole;
                  onChangeActingRole(val === user.role ? null : val);
                }}
                className="w-full text-[11px] bg-white border border-stone-300 px-2 py-1 text-stone-800"
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile / Tablet Slide-over Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-black/40" onClick={() => setDrawerOpen(false)} />
          <div className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col border-r border-stone-200 z-10">
            <div className="h-16 px-4 flex items-center justify-between border-b border-stone-200">
              <img
                src="/assets/aistudio/Xaviera_Hotel_Logo_4K_Transparent_f3a25990.png"
                alt="Xaviera Hôtel"
                className="h-9 w-auto object-contain"
              />
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-2 text-stone-600 hover:text-stone-900 cursor-pointer"
                aria-label="Fermer le menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNavList(() => setDrawerOpen(false))}
            {user.role === 'admin_system' && (
              <div className="p-3 border-t border-stone-200 bg-stone-50">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-stone-500 mb-1">
                  Tester un rôle RBAC
                </label>
                <select
                  value={effectiveRole}
                  onChange={(e) => {
                    const val = e.target.value as UserRole;
                    onChangeActingRole(val === user.role ? null : val);
                  }}
                  className="w-full text-xs bg-white border border-stone-300 px-2 py-1.5 text-stone-800"
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Utility Bar (3 zones) */}
        <header className="h-16 bg-white border-b border-stone-200 px-4 lg:px-6 flex items-center justify-between gap-3 sticky top-0 z-20 no-print">
          {/* Zone 1: Menu & Module Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 text-stone-700 hover:bg-stone-100 cursor-pointer"
              aria-label="Ouvrir la navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-widest text-[#870B0B]">
                Xaviera Hôtel · Yaoundé
              </div>
              <h1 className="text-sm sm:text-base font-bold text-stone-900 truncate">
                {activeDef?.label || 'Tableau de bord'}
              </h1>
            </div>
          </div>

          {/* Zone 2: Building Scope Filter */}
          <div className="hidden md:flex items-center gap-2">
            <Building2 className="w-4 h-4 text-stone-500" />
            <select
              value={selectedBuildingId ?? ''}
              onChange={(e) => onSelectBuildingId(e.target.value ? Number(e.target.value) : null)}
              className="text-xs font-medium bg-[#FAF8F5] border border-stone-300 px-3 py-1.5 text-stone-800"
              aria-label="Filtrer par bâtiment"
            >
              <option value="">Tous les bâtiments (3)</option>
              {buildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          </div>

          {/* Zone 3: Connectivity, PWA, Notifications, Sign out */}
          <div className="flex items-center gap-2 relative">
            <OfflineIndicator />
            <PWAInstallButton />

            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              className="relative p-2 text-stone-700 hover:bg-stone-100 cursor-pointer"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 bg-[#870B0B] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 w-80 max-w-[90vw] bg-white border border-stone-200 shadow-lg z-40">
                <div className="px-3 py-2 border-b border-stone-200 flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-900">Alertes & notifications</span>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="text-xs text-stone-500 hover:text-stone-900 cursor-pointer"
                  >
                    Fermer
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-stone-100">
                  {notifications.length === 0 ? (
                    <p className="p-4 text-xs text-stone-500">Aucune notification récente.</p>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`p-3 text-xs ${n.isRead ? 'bg-white text-stone-600' : 'bg-[#FAF8F5] text-stone-900'}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold">{n.title}</span>
                          {!n.isRead && (
                            <button
                              type="button"
                              onClick={() => onMarkNotifRead(n.id)}
                              className="text-[10px] text-[#870B0B] font-semibold shrink-0 cursor-pointer"
                            >
                              Lu
                            </button>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] leading-snug">{n.message}</p>
                        {n.linkedModule && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectModule(n.linkedModule as AppModule);
                              setNotifOpen(false);
                            }}
                            className="mt-1.5 text-[11px] font-semibold text-[#870B0B] hover:underline cursor-pointer"
                          >
                            Ouvrir le module
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 border border-stone-200 cursor-pointer"
              title="Se déconnecter"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Déconnexion</span>
            </button>
          </div>
        </header>

        {/* Mobile building selector strip */}
        <div className="md:hidden bg-white border-b border-stone-200 px-4 py-2 flex items-center justify-between gap-2 no-print">
          <span className="text-[11px] font-semibold text-stone-600">Périmètre :</span>
          <select
            value={selectedBuildingId ?? ''}
            onChange={(e) => onSelectBuildingId(e.target.value ? Number(e.target.value) : null)}
            className="text-xs bg-[#FAF8F5] border border-stone-300 px-2 py-1 text-stone-800"
          >
            <option value="">Tous les bâtiments</option>
            {buildings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        {/* Workspace Viewport */}
        <main className="flex-1 p-4 lg:p-6 pb-20 lg:pb-8 max-w-[1600px] w-full mx-auto">
          {children}
        </main>

        {/* Mobile Bottom Navigation */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-white border-t border-stone-200 flex items-stretch justify-around z-30 no-print">
          {mobileQuickTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeModule === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectModule(tab.id)}
                className={`flex-1 py-2.5 px-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
                  active ? 'text-[#870B0B] bg-[#FAF8F5]' : 'text-stone-600'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="truncate max-w-full">{tab.shortLabel}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex-1 py-2.5 px-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-stone-600 cursor-pointer"
          >
            <Menu className="w-4 h-4" />
            <span>Plus</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
