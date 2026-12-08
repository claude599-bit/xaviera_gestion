import React, { useEffect, useState } from 'react';
import { CheckSquare, Sparkles, BellRing, Plus } from 'lucide-react';
import { apiFetch, formatXaf, HK_STATUS_LABELS } from '../lib/api.ts';
import { hasActionPerm, UserRole } from '../shared/rbac.ts';

interface HousekeepingViewProps {
  effectiveRole: UserRole;
  selectedBuildingId: number | null;
}

export function HousekeepingView({ effectiveRole, selectedBuildingId }: HousekeepingViewProps) {
  const [data, setData] = useState<any>(null);
  const [tab, setTab] = useState<'tasks' | 'rooms' | 'requests'>('tasks');
  const [msg, setMsg] = useState<string | null>(null);
  const [reqForm, setReqForm] = useState({ spaceId: '', category: 'linen', description: '', chargeXaf: '0' });
  const [taskForm, setTaskForm] = useState({ spaceId: '', taskType: 'checkout_clean', priority: 'high', assignedToName: 'Équipe Étage' });

  const canInspect = hasActionPerm(effectiveRole, 'approve') || effectiveRole === 'head_reception';

  const load = async () => {
    try {
      const q = selectedBuildingId ? `?buildingId=${selectedBuildingId}` : '';
      const res = await apiFetch(`/api/housekeeping/data${q}`);
      setData(res);
      if (res.spaces?.length > 0 && !taskForm.spaceId) {
        setTaskForm((t) => ({ ...t, spaceId: String(res.spaces[0].id) }));
        setReqForm((r) => ({ ...r, spaceId: String(res.spaces[0].id) }));
      }
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  useEffect(() => {
    load();
  }, [selectedBuildingId]);

  const toggleChecklist = async (task: any, key: 'bedLinen' | 'bathroom' | 'amenities' | 'equipmentCheck') => {
    const nextChecklist = { ...task.checklist, [key]: !task.checklist[key] };
    try {
      await apiFetch(`/api/housekeeping/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ checklist: nextChecklist }),
      });
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const updateTaskStatus = async (taskId: number, status: string, checklist: any) => {
    try {
      await apiFetch(`/api/housekeeping/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, checklist }),
      });
      setMsg(`Tâche passée au statut "${status}".`);
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const updateSpaceHk = async (spaceId: number, hkStatus: string) => {
    try {
      await apiFetch(`/api/housekeeping/spaces/${spaceId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ hkStatus }),
      });
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const createTask = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/housekeeping/tasks', { method: 'POST', body: JSON.stringify(taskForm) });
      setMsg('Tâche étages créée.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const createRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/guest-requests', { method: 'POST', body: JSON.stringify(reqForm) });
      setReqForm((r) => ({ ...r, description: '', chargeXaf: '0' }));
      setMsg('Demande client enregistrée.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const updateRequest = async (id: number, status: string) => {
    try {
      await apiFetch(`/api/guest-requests/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  if (!data) return <div className="p-6 text-xs text-stone-500">Chargement Hébergement & Étages...</div>;

  const spaceMap = new Map<number, any>(data.spaces.map((s: any) => [s.id, s]));

  return (
    <div className="space-y-4">
      <div className="bg-white border border-stone-200 p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setTab('tasks')}
            className={`min-h-[44px] px-4 text-xs font-semibold cursor-pointer ${
              tab === 'tasks' ? 'bg-[#870B0B] text-white' : 'bg-stone-100 text-stone-700'
            }`}
          >
            Fiches Nettoyage ({data.tasks.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('rooms')}
            className={`min-h-[44px] px-4 text-xs font-semibold cursor-pointer ${
              tab === 'rooms' ? 'bg-[#870B0B] text-white' : 'bg-stone-100 text-stone-700'
            }`}
          >
            Grille Chambres ({data.spaces.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('requests')}
            className={`min-h-[44px] px-4 text-xs font-semibold cursor-pointer ${
              tab === 'requests' ? 'bg-[#870B0B] text-white' : 'bg-stone-100 text-stone-700'
            }`}
          >
            Demandes Clients ({data.guestRequests.length})
          </button>
        </div>
      </div>

      {msg && (
        <div className="bg-amber-50 border border-amber-300 px-4 py-2 text-xs text-amber-900 flex justify-between">
          <span>{msg}</span>
          <button type="button" onClick={() => setMsg(null)} className="font-bold cursor-pointer">
            OK
          </button>
        </div>
      )}

      {tab === 'tasks' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 space-y-3">
            {data.tasks.map((t: any) => {
              const sp = spaceMap.get(t.spaceId);
              return (
                <div key={t.id} className="bg-white border border-stone-200 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-stone-900">
                        {sp ? `${sp.stableCode} — ${sp.name}` : `Espace #${t.spaceId}`}
                      </div>
                      <div className="text-xs text-stone-600">
                        {t.taskType} · Priorité : {t.priority} · Équipe : {t.assignedToName}
                      </div>
                    </div>
                    <span className="text-xs font-bold uppercase text-[#870B0B]">{t.status}</span>
                  </div>

                  {t.notes && <p className="text-xs text-stone-600">{t.notes}</p>}

                  {/* Mobile-first 44px checklist targets */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        ['bedLinen', 'Literie'],
                        ['bathroom', "Salle d'eau"],
                        ['amenities', "Produits d'accueil"],
                        ['equipmentCheck', 'Équipements'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => toggleChecklist(t, key)}
                        className={`min-h-[44px] px-3 text-xs font-semibold border flex items-center gap-2 cursor-pointer ${
                          t.checklist?.[key]
                            ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                            : 'bg-[#FAF8F5] border-stone-300 text-stone-700'
                        }`}
                      >
                        <CheckSquare className="w-4 h-4 shrink-0" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {t.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => updateTaskStatus(t.id, 'in_progress', t.checklist)}
                        className="min-h-[44px] px-4 bg-[#DE9433] text-stone-950 text-xs font-bold cursor-pointer"
                      >
                        Démarrer nettoyage
                      </button>
                    )}
                    {['pending', 'in_progress'].includes(t.status) && (
                      <button
                        type="button"
                        onClick={() => updateTaskStatus(t.id, 'completed', t.checklist)}
                        className="min-h-[44px] px-4 bg-stone-900 text-white text-xs font-bold cursor-pointer"
                      >
                        Marquer propre
                      </button>
                    )}
                    {canInspect && t.status !== 'inspected' && (
                      <button
                        type="button"
                        onClick={() => updateTaskStatus(t.id, 'inspected', t.checklist)}
                        className="min-h-[44px] px-4 bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Valider inspection
                      </button>
                    )}
                    {t.status !== 'issue_flagged' && t.status !== 'inspected' && (
                      <button
                        type="button"
                        onClick={() => updateTaskStatus(t.id, 'issue_flagged', t.checklist)}
                        className="min-h-[44px] px-4 border border-red-300 text-red-700 text-xs font-semibold cursor-pointer"
                      >
                        Signaler anomalie
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <form onSubmit={createTask} className="lg:col-span-4 bg-white border border-stone-200 p-4 space-y-3 text-xs h-fit">
            <h3 className="font-bold text-stone-900 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#870B0B]" />
              Planifier une tâche étages
            </h3>
            <select
              value={taskForm.spaceId}
              onChange={(e) => setTaskForm({ ...taskForm, spaceId: e.target.value })}
              className="w-full border border-stone-300 px-2.5 py-2 bg-white"
              required
            >
              {data.spaces.map((s: any) => (
                <option key={s.id} value={s.id}>
                  {s.stableCode} — {s.name}
                </option>
              ))}
            </select>
            <select
              value={taskForm.taskType}
              onChange={(e) => setTaskForm({ ...taskForm, taskType: e.target.value })}
              className="w-full border border-stone-300 px-2.5 py-2 bg-white"
            >
              <option value="checkout_clean">Nettoyage départ</option>
              <option value="stayover_clean">Recouche séjour</option>
              <option value="deep_clean">Grand nettoyage</option>
              <option value="inspection">Inspection contrôle</option>
            </select>
            <input
              value={taskForm.assignedToName}
              onChange={(e) => setTaskForm({ ...taskForm, assignedToName: e.target.value })}
              placeholder="Intervenant / Équipe"
              className="w-full border border-stone-300 px-2.5 py-2"
            />
            <button type="submit" className="w-full min-h-[44px] bg-[#870B0B] text-white font-semibold cursor-pointer">
              Créer la fiche
            </button>
          </form>
        </div>
      )}

      {tab === 'rooms' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.spaces.map((sp: any) => (
            <div key={sp.id} className="bg-white border border-stone-200 p-4 space-y-2 text-xs">
              <div className="flex justify-between items-center">
                <span className="font-mono-tabular font-bold text-sm text-stone-900">{sp.stableCode}</span>
                <span className="font-semibold text-[#870B0B]">{HK_STATUS_LABELS[sp.hkStatus] || sp.hkStatus}</span>
              </div>
              <p className="text-stone-600">{sp.name} · Occupation : {sp.occupancyStatus}</p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(['dirty', 'in_progress', 'clean', 'dnd'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => updateSpaceHk(sp.id, st)}
                    className="min-h-[38px] px-2.5 border border-stone-300 bg-[#FAF8F5] hover:bg-stone-100 font-medium cursor-pointer"
                  >
                    {HK_STATUS_LABELS[st]}
                  </button>
                ))}
                {canInspect && (
                  <button
                    type="button"
                    onClick={() => updateSpaceHk(sp.id, 'inspected')}
                    className="min-h-[38px] px-2.5 bg-emerald-700 text-white font-semibold cursor-pointer"
                  >
                    Inspectée
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'requests' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 bg-white border border-stone-200 divide-y divide-stone-100">
            {data.guestRequests.map((r: any) => {
              const sp = r.spaceId ? spaceMap.get(r.spaceId) : null;
              return (
                <div key={r.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-stone-900">
                      {sp ? `${sp.stableCode} · ` : ''}
                      {r.category} — {r.description}
                    </div>
                    <div className="text-stone-500 mt-0.5 tabular-nums">
                      Statut : {r.status} {r.chargeXaf > 0 ? `· Supplément : ${formatXaf(r.chargeXaf)}` : ''}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    {r.status !== 'completed' && r.status !== 'billed' && (
                      <button
                        type="button"
                        onClick={() => updateRequest(r.id, 'completed')}
                        className="px-3 py-1.5 bg-stone-900 text-white font-semibold cursor-pointer"
                      >
                        Terminer
                      </button>
                    )}
                    {r.chargeXaf > 0 && r.reservationId && r.status !== 'billed' && (
                      <button
                        type="button"
                        onClick={() => updateRequest(r.id, 'billed')}
                        className="px-3 py-1.5 bg-[#870B0B] text-white font-semibold cursor-pointer"
                      >
                        Facturer folio
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <form onSubmit={createRequest} className="lg:col-span-4 bg-white border border-stone-200 p-4 space-y-2.5 text-xs h-fit">
            <h3 className="font-bold text-stone-900 flex items-center gap-1.5">
              <BellRing className="w-4 h-4 text-[#870B0B]" />
              Nouvelle demande client
            </h3>
            <select
              value={reqForm.spaceId}
              onChange={(e) => setReqForm({ ...reqForm, spaceId: e.target.value })}
              className="w-full border border-stone-300 px-2.5 py-2 bg-white"
            >
              {data.spaces.map((s: any) => (
                <option key={s.id} value={s.id}>
                  {s.stableCode} — {s.name}
                </option>
              ))}
            </select>
            <select
              value={reqForm.category}
              onChange={(e) => setReqForm({ ...reqForm, category: e.target.value })}
              className="w-full border border-stone-300 px-2.5 py-2 bg-white"
            >
              <option value="linen">Linge / Oreiller</option>
              <option value="repair">Dépannage chambre</option>
              <option value="wakeup">Réveil</option>
              <option value="transport">Navette / Taxi</option>
              <option value="housekeeping">Nettoyage complémentaire</option>
            </select>
            <input
              value={reqForm.description}
              onChange={(e) => setReqForm({ ...reqForm, description: e.target.value })}
              placeholder="Demande précise"
              className="w-full border border-stone-300 px-2.5 py-2"
              required
            />
            <input
              type="number"
              value={reqForm.chargeXaf}
              onChange={(e) => setReqForm({ ...reqForm, chargeXaf: e.target.value })}
              placeholder="Montant facturable XAF (0 si offert)"
              className="w-full border border-stone-300 px-2.5 py-2"
            />
            <button type="submit" className="w-full min-h-[44px] bg-[#870B0B] text-white font-semibold inline-flex items-center justify-center gap-1 cursor-pointer">
              <Plus className="w-4 h-4" />
              <span>Enregistrer demande</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
