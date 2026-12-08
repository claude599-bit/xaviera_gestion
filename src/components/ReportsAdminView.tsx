import { useEffect, useState } from 'react';
import { BarChart3, Download, Printer, Shield, Database, Plug, FileClock } from 'lucide-react';
import { apiDownloadCsv, apiFetch, formatXaf } from '../lib/api.ts';
import { hasActionPerm, ROLE_LABELS, ROLES, UserRole } from '../shared/rbac.ts';

interface ReportsAdminViewProps {
  mode: 'reports' | 'admin';
  effectiveRole: UserRole;
  selectedBuildingId: number | null;
}

export function ReportsAdminView({ mode, effectiveRole, selectedBuildingId }: ReportsAdminViewProps) {
  const [reportData, setReportData] = useState<any>(null);
  const [adminData, setAdminData] = useState<any>(null);
  const [purgeConfirm, setPurgeConfirm] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [settingsForm, setSettingsForm] = useState<any>(null);

  const canManageUsers = hasActionPerm(effectiveRole, 'manage_users');
  const canExport = hasActionPerm(effectiveRole, 'export_data');

  const load = async () => {
    try {
      if (mode === 'reports') {
        const q = selectedBuildingId ? `?buildingId=${selectedBuildingId}` : '';
        const res = await apiFetch(`/api/reports/summary${q}`);
        setReportData(res);
      } else {
        const res = await apiFetch('/api/admin/overview');
        setAdminData(res);
        setSettingsForm(res.settings);
      }
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  useEffect(() => {
    load();
  }, [mode, selectedBuildingId]);

  const updateUserRole = async (userId: number, role: string, isActive: boolean) => {
    try {
      await apiFetch(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role, isActive }),
      });
      setMsg('Droits utilisateur mis à jour.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const saveSettings = async () => {
    try {
      await apiFetch('/api/settings', { method: 'PATCH', body: JSON.stringify(settingsForm) });
      setMsg('Paramètres établissement enregistrés.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const runValidationAction = async (action: 'seed' | 'verify' | 'purge') => {
    try {
      const res = await apiFetch(`/api/admin/validation/${action}`, {
        method: 'POST',
        body: action === 'purge' ? JSON.stringify({ confirmText: purgeConfirm }) : undefined,
      });
      setPurgeConfirm('');
      setMsg(
        action === 'verify'
          ? `Vérification batch : ${res.totalTaggedRecords} enregistrement(s) marqués.`
          : action === 'purge'
            ? `Purge terminée : ${res.purgedRecords} enregistrement(s) de validation supprimés.`
            : 'Jeu de validation généré.'
      );
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  if (mode === 'reports') {
    if (!reportData) return <div className="p-6 text-xs text-stone-500">Calcul des rapports...</div>;
    return (
      <div className="space-y-4">
        <div className="bg-white border border-stone-200 p-4 flex flex-wrap items-center justify-between gap-3 no-print">
          <div>
            <h2 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4 text-[#870B0B]" />
              Rapports Opérationnels & Exports Comptables OHADA
            </h2>
            <p className="text-xs text-stone-600">Consolidation des 3 bâtiments et journaux exportables CSV UTF-8.</p>
          </div>
          {canExport && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => apiDownloadCsv('/api/reports/export?type=ohada_journal', 'xaviera-journal-ohada.csv')}
                className="px-3 py-1.5 bg-[#870B0B] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Journal OHADA</span>
              </button>
              <button
                type="button"
                onClick={() => apiDownloadCsv('/api/reports/export?type=reservations', 'xaviera-reservations.csv')}
                className="px-3 py-1.5 border border-stone-300 bg-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Réservations</span>
              </button>
              <button
                type="button"
                onClick={() => apiDownloadCsv('/api/reports/export?type=stocks', 'xaviera-stocks.csv')}
                className="px-3 py-1.5 border border-stone-300 bg-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Stocks</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-1.5 border border-stone-300 bg-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Imprimer</span>
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="bg-white border border-stone-200 p-4">
            <div className="text-stone-500 uppercase text-[10px] font-bold">Chiffre POS cumulé</div>
            <div className="text-lg font-extrabold text-stone-900 mt-1 tabular-nums">
              {formatXaf(reportData.totalPosRevenueXaf)}
            </div>
          </div>
          <div className="bg-white border border-stone-200 p-4">
            <div className="text-stone-500 uppercase text-[10px] font-bold">Dépenses enregistrées</div>
            <div className="text-lg font-extrabold text-stone-900 mt-1 tabular-nums">
              {formatXaf(reportData.totalExpensesXaf)}
            </div>
          </div>
          <div className="bg-white border border-stone-200 p-4">
            <div className="text-stone-500 uppercase text-[10px] font-bold">Valorisation Stocks</div>
            <div className="text-lg font-extrabold text-stone-900 mt-1 tabular-nums">
              {formatXaf(reportData.stockValuationXaf)}
            </div>
          </div>
          <div className="bg-white border border-stone-200 p-4">
            <div className="text-stone-500 uppercase text-[10px] font-bold">Inspections / Tickets</div>
            <div className="text-lg font-extrabold text-stone-900 mt-1 tabular-nums">
              {reportData.housekeepingInspected}/{reportData.housekeepingTotal} HK · {reportData.maintenanceOpen} OT
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className="bg-white border border-stone-200 p-4">
            <h3 className="font-bold text-stone-900 mb-3">Performance par bâtiment</h3>
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-stone-200 text-stone-500 uppercase text-[10px]">
                  <th className="py-2">Bâtiment</th>
                  <th className="py-2 text-right">Occupation</th>
                  <th className="py-2 text-right">Revenu Chambres</th>
                  <th className="py-2 text-right">Tickets</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 tabular-nums">
                {reportData.buildingPerformance.map((b: any) => (
                  <tr key={b.buildingId}>
                    <td className="py-2 font-semibold">{b.name}</td>
                    <td className="py-2 text-right">
                      {b.occupiedRooms}/{b.totalRooms} ({b.occupancyPct}%)
                    </td>
                    <td className="py-2 text-right font-semibold">{formatXaf(b.roomRevenueXaf)}</td>
                    <td className="py-2 text-right">{b.openWorkOrders}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-white border border-stone-200 p-4 space-y-4">
            <div>
              <h3 className="font-bold text-stone-900 mb-2">Encaissements confirmés par mode</h3>
              <div className="space-y-1.5 tabular-nums">
                {Object.entries(reportData.paymentsByMethod).map(([m, amt]) => (
                  <div key={m} className="flex justify-between py-1 border-b border-stone-100">
                    <span className="uppercase font-medium text-stone-700">{m}</span>
                    <span className="font-bold">{formatXaf(Number(amt))}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h3 className="font-bold text-stone-900 mb-2">Réservations par canal</h3>
              <div className="grid grid-cols-2 gap-2 tabular-nums">
                {Object.entries(reportData.reservationsBySource).map(([src, cnt]) => (
                  <div key={src} className="bg-[#FAF8F5] border border-stone-200 px-3 py-1.5 flex justify-between">
                    <span>{src}</span>
                    <strong>{String(cnt)}</strong>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ADMIN MODE
  if (!adminData) return <div className="p-6 text-xs text-stone-500">Chargement Administration...</div>;

  return (
    <div className="space-y-6 text-xs">
      {msg && (
        <div className="bg-amber-50 border border-amber-300 px-4 py-2 text-amber-900 flex justify-between">
          <span>{msg}</span>
          <button type="button" onClick={() => setMsg(null)} className="font-bold cursor-pointer">
            OK
          </button>
        </div>
      )}

      {/* Users & RBAC */}
      <div className="bg-white border border-stone-200 p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-stone-200 pb-2">
          <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-[#870B0B]" />
            Utilisateurs & Matrice RBAC (15 profils)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-[#FAF8F5] border-b border-stone-200 text-stone-600 uppercase text-[10px]">
                <th className="p-2.5">Collaborateur</th>
                <th className="p-2.5">Email</th>
                <th className="p-2.5">Rôle nominatif</th>
                <th className="p-2.5">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {adminData.users.map((u: any) => (
                <tr key={u.id}>
                  <td className="p-2.5 font-semibold text-stone-900">{u.displayName}</td>
                  <td className="p-2.5 text-stone-600">{u.email}</td>
                  <td className="p-2.5">
                    {canManageUsers ? (
                      <select
                        value={u.role}
                        onChange={(e) => updateUserRole(u.id, e.target.value, u.isActive)}
                        className="border border-stone-300 bg-white px-2 py-1"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABELS[r]}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span>{ROLE_LABELS[u.role as UserRole] || u.role}</span>
                    )}
                  </td>
                  <td className="p-2.5">
                    {canManageUsers ? (
                      <button
                        type="button"
                        onClick={() => updateUserRole(u.id, u.role, !u.isActive)}
                        className={`px-2.5 py-1 font-semibold cursor-pointer ${
                          u.isActive ? 'bg-emerald-100 text-emerald-900' : 'bg-red-100 text-red-900'
                        }`}
                      >
                        {u.isActive ? 'Actif' : 'Désactivé'}
                      </button>
                    ) : u.isActive ? (
                      'Actif'
                    ) : (
                      'Désactivé'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Settings & Validation Purge */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {settingsForm && (
          <div className="bg-white border border-stone-200 p-4 space-y-3">
            <h3 className="text-sm font-bold text-stone-900">Paramètres Établissement & Fiscalité CGI</h3>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-1">Raison sociale</label>
                <input
                  value={settingsForm.legalEntity}
                  onChange={(e) => setSettingsForm({ ...settingsForm, legalEntity: e.target.value })}
                  className="w-full border border-stone-300 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-1">NIU Fiscal</label>
                <input
                  value={settingsForm.taxIdNumber}
                  onChange={(e) => setSettingsForm({ ...settingsForm, taxIdNumber: e.target.value })}
                  className="w-full border border-stone-300 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-1">Heure Check-in</label>
                <input
                  value={settingsForm.checkInTime}
                  onChange={(e) => setSettingsForm({ ...settingsForm, checkInTime: e.target.value })}
                  className="w-full border border-stone-300 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-1">Mode environnement</label>
                <select
                  value={settingsForm.environmentMode}
                  onChange={(e) => setSettingsForm({ ...settingsForm, environmentMode: e.target.value })}
                  className="w-full border border-stone-300 bg-white px-2.5 py-1.5"
                >
                  <option value="validation">Validation (pré-exploitation)</option>
                  <option value="production">Production réelle</option>
                </select>
              </div>
            </div>
            <button
              type="button"
              onClick={saveSettings}
              className="px-4 py-2 bg-[#870B0B] text-white font-semibold cursor-pointer"
            >
              Enregistrer paramètres
            </button>
          </div>
        )}

        <div className="bg-white border border-stone-200 p-4 space-y-3">
          <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <Database className="w-4 h-4 text-[#870B0B]" />
            Sauvegarde & Jeu de Validation ({adminData.validationSummary?.batchId})
          </h3>
          <p className="text-stone-600 tabular-nums">
            Enregistrements de validation actuellement présents :{' '}
            <strong>{adminData.validationSummary?.totalTaggedRecords ?? 0}</strong> (strictement isolés pour purge
            complète avant mise en service réelle).
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => apiDownloadCsv('/api/admin/backup', 'xaviera-backup.json')}
              className="px-3 py-1.5 bg-stone-900 text-white font-semibold cursor-pointer"
            >
              Sauvegarde JSON complète
            </button>
            <button
              type="button"
              onClick={() => runValidationAction('verify')}
              className="px-3 py-1.5 border border-stone-300 font-semibold cursor-pointer"
            >
              Vérifier lot validation
            </button>
            <button
              type="button"
              onClick={() => runValidationAction('seed')}
              className="px-3 py-1.5 border border-stone-300 font-semibold cursor-pointer"
            >
              Réinjecter lot validation
            </button>
          </div>
          {canManageUsers && (
            <div className="pt-2 border-t border-stone-200 flex flex-wrap gap-2 items-center">
              <input
                value={purgeConfirm}
                onChange={(e) => setPurgeConfirm(e.target.value)}
                placeholder='Taper "PURGER-VALIDATION"'
                className="border border-stone-300 px-2.5 py-1.5 flex-1"
              />
              <button
                type="button"
                onClick={() => runValidationAction('purge')}
                className="px-3 py-1.5 bg-red-700 text-white font-semibold cursor-pointer"
              >
                Purger données validation
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Documented External Integrations */}
      <div className="bg-white border border-stone-200 p-4 space-y-3">
        <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
          <Plug className="w-4 h-4 text-[#870B0B]" />
          Adaptateurs d'Intégrations Externes (en attente de contractualisation)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {adminData.integrations.map((intg: any) => (
            <div key={intg.id} className="bg-[#FAF8F5] border border-stone-200 p-3 space-y-1">
              <div className="flex justify-between">
                <span className="font-bold text-stone-900">{intg.name}</span>
                <span className="uppercase text-[10px] font-bold text-amber-800">{intg.status}</span>
              </div>
              <p className="text-[11px] text-stone-600">{intg.externalBlockingReason}</p>
              <p className="text-[10px] text-stone-500">Auth : {intg.documentation?.authMode}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Immutable Audit Trail */}
      <div className="bg-white border border-stone-200 p-4 space-y-3">
        <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
          <FileClock className="w-4 h-4 text-[#870B0B]" />
          Journal d'Audit (100 derniers événements)
        </h3>
        <div className="max-h-72 overflow-y-auto overflow-x-auto">
          <table className="w-full text-left text-[11px]">
            <thead>
              <tr className="bg-[#FAF8F5] border-b border-stone-200 text-stone-600 uppercase">
                <th className="p-2">Acteur</th>
                <th className="p-2">Action</th>
                <th className="p-2">Entité</th>
                <th className="p-2">Motif</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {adminData.auditEvents.map((ev: any) => (
                <tr key={ev.id}>
                  <td className="p-2">
                    {ev.actorName} ({ev.actorRole})
                  </td>
                  <td className="p-2 font-mono-tabular font-semibold text-[#870B0B]">{ev.action}</td>
                  <td className="p-2 font-mono-tabular">
                    {ev.entityType} #{ev.entityId}
                  </td>
                  <td className="p-2 text-stone-600">{ev.reason || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
