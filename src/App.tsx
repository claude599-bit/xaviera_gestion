import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { auth } from './lib/firebase.ts';
import { apiFetch, bindAuthUserGetter, setActingRoleOverride } from './lib/api.ts';
import { AppModule, ROLE_MODULE_ACCESS, UserRole } from './shared/rbac.ts';
import { LoginView } from './components/LoginView.tsx';
import { AppShell } from './components/AppShell.tsx';
import { CockpitView } from './components/CockpitView.tsx';
import { Campus3DView } from './components/Campus3DView.tsx';
import { PmsView } from './components/PmsView.tsx';
import { CrmView } from './components/CrmView.tsx';
import { HousekeepingView } from './components/HousekeepingView.tsx';
import { MaintenanceView } from './components/MaintenanceView.tsx';
import { PosView } from './components/PosView.tsx';
import { EventsView } from './components/EventsView.tsx';
import { StocksView } from './components/StocksView.tsx';
import { FinanceView } from './components/FinanceView.tsx';
import { HrView } from './components/HrView.tsx';
import { SecurityCommsView } from './components/SecurityCommsView.tsx';
import { ReportsAdminView } from './components/ReportsAdminView.tsx';

interface MeProfile {
  user: {
    id: number;
    uid: string;
    email: string;
    displayName: string;
    role: string;
  };
  effectiveRole: UserRole;
  allowedModules: AppModule[];
  notifications: Array<{
    id: number;
    title: string;
    message: string;
    severity: string;
    isRead: boolean;
    linkedModule: string;
  }>;
}

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profile, setProfile] = useState<MeProfile | null>(null);
  const [buildings, setBuildings] = useState<Array<{ id: number; code: string; name: string }>>([]);
  const [selectedBuildingId, setSelectedBuildingId] = useState<number | null>(null);
  const [activeModule, setActiveModule] = useState<AppModule>('cockpit');

  useEffect(() => {
    bindAuthUserGetter(() => auth.currentUser);
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
      setAuthReady(true);
      if (!u) {
        setProfile(null);
        setActingRoleOverride(null);
      }
    });
    return () => unsub();
  }, []);

  const loadSessionProfile = useCallback(async () => {
    if (!firebaseUser) return;
    try {
      setAuthError(null);
      const [meData, structData] = await Promise.all([
        apiFetch<MeProfile>('/api/me'),
        apiFetch<{ buildings: Array<{ id: number; code: string; name: string }> }>('/api/structure'),
      ]);
      setProfile(meData);
      setBuildings(structData.buildings || []);

      const allowed = meData.allowedModules || [];
      setActiveModule((prev) => {
        if (allowed.includes(prev)) return prev;
        if (prev === 'security' && allowed.includes('comms')) return 'security';
        return allowed[0] || 'comms';
      });
    } catch (err: any) {
      setAuthError(err.message || 'Impossible de charger la session.');
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (firebaseUser) {
      loadSessionProfile();
    }
  }, [firebaseUser, loadSessionProfile]);

  const handleChangeActingRole = async (role: UserRole | null) => {
    setActingRoleOverride(role);
    await loadSessionProfile();
  };

  const handleMarkNotifRead = async (id: number) => {
    await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            notifications: prev.notifications.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
          }
        : prev
    );
  };

  const handleSignOut = async () => {
    setActingRoleOverride(null);
    await signOut(auth);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6 text-sm text-stone-600">
        Initialisation de Xaviera Gestion...
      </div>
    );
  }

  if (!firebaseUser || !profile) {
    if (firebaseUser && !authError) {
      return (
        <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6 text-sm text-stone-600">
          Chargement du profil et des droits d'accès...
        </div>
      );
    }
    return <LoginView authError={authError} />;
  }

  const effectiveRole = profile.effectiveRole;
  const allowedModules = ROLE_MODULE_ACCESS[effectiveRole] || profile.allowedModules;

  const renderModule = () => {
    switch (activeModule) {
      case 'cockpit':
        return (
          <CockpitView
            selectedBuildingId={selectedBuildingId}
            onSelectBuildingId={setSelectedBuildingId}
            onNavigateModule={setActiveModule}
          />
        );
      case 'campus':
        return (
          <Campus3DView
            effectiveRole={effectiveRole}
            selectedBuildingId={selectedBuildingId}
            onSelectBuildingId={setSelectedBuildingId}
          />
        );
      case 'pms':
        return <PmsView effectiveRole={effectiveRole} selectedBuildingId={selectedBuildingId} />;
      case 'crm':
        return <CrmView effectiveRole={effectiveRole} />;
      case 'housekeeping':
        return <HousekeepingView effectiveRole={effectiveRole} selectedBuildingId={selectedBuildingId} />;
      case 'maintenance':
        return <MaintenanceView effectiveRole={effectiveRole} selectedBuildingId={selectedBuildingId} />;
      case 'pos':
        return <PosView />;
      case 'events':
        return <EventsView selectedBuildingId={selectedBuildingId} />;
      case 'stocks':
        return <StocksView effectiveRole={effectiveRole} />;
      case 'finance':
        return <FinanceView effectiveRole={effectiveRole} selectedBuildingId={selectedBuildingId} />;
      case 'hr':
        return <HrView effectiveRole={effectiveRole} />;
      case 'security':
      case 'comms':
        return <SecurityCommsView selectedBuildingId={selectedBuildingId} />;
      case 'reports':
        return <ReportsAdminView mode="reports" effectiveRole={effectiveRole} selectedBuildingId={selectedBuildingId} />;
      case 'admin':
        return <ReportsAdminView mode="admin" effectiveRole={effectiveRole} selectedBuildingId={selectedBuildingId} />;
      default:
        return null;
    }
  };

  return (
    <AppShell
      activeModule={activeModule}
      onSelectModule={setActiveModule}
      allowedModules={allowedModules}
      user={profile.user}
      effectiveRole={effectiveRole}
      onChangeActingRole={handleChangeActingRole}
      buildings={buildings}
      selectedBuildingId={selectedBuildingId}
      onSelectBuildingId={setSelectedBuildingId}
      notifications={profile.notifications || []}
      onMarkNotifRead={handleMarkNotifRead}
      onSignOut={handleSignOut}
    >
      {renderModule()}
    </AppShell>
  );
}
