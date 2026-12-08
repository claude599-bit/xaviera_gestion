import React, { useEffect, useState } from 'react';
import { UserCheck, CalendarDays, Clock, Plus } from 'lucide-react';
import { apiFetch, formatDateFr, formatXaf } from '../lib/api.ts';
import { hasActionPerm, UserRole } from '../shared/rbac.ts';

interface HrViewProps {
  effectiveRole: UserRole;
}

export function HrView({ effectiveRole }: HrViewProps) {
  const [data, setData] = useState<any>(null);
  const [tab, setTab] = useState<'employees' | 'shifts' | 'leaves'>('employees');
  const [msg, setMsg] = useState<string | null>(null);
  const [empForm, setEmpForm] = useState({
    matricule: '',
    fullName: '',
    roleTitle: '',
    departmentId: '',
    buildingId: '',
    contractType: 'CDI',
    baseSalaryIndicativeXaf: '150000',
  });
  const [shiftForm, setShiftForm] = useState({
    employeeId: '',
    shiftDate: new Date().toISOString().slice(0, 10),
    startTime: '07:00',
    endTime: '15:00',
    shiftLabel: 'Matin',
  });

  const canApprove = hasActionPerm(effectiveRole, 'approve');

  const load = async () => {
    const res = await apiFetch('/api/hr/data');
    setData(res);
    if (res.employees?.length > 0 && !shiftForm.employeeId) {
      setShiftForm((s) => ({ ...s, employeeId: String(res.employees[0].id) }));
    }
    if (res.departments?.length > 0 && !empForm.departmentId) {
      setEmpForm((e) => ({
        ...e,
        departmentId: String(res.departments[0].id),
        buildingId: res.buildings[0] ? String(res.buildings[0].id) : '',
      }));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/hr/employees', { method: 'POST', body: JSON.stringify(empForm) });
      setEmpForm((f) => ({ ...f, matricule: '', fullName: '', roleTitle: '' }));
      setMsg('Fiche collaborateur ajoutée.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const createShift = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/hr/shifts', { method: 'POST', body: JSON.stringify(shiftForm) });
      setMsg('Shift planifié.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const markShift = async (id: number, status: string) => {
    await apiFetch(`/api/hr/shifts/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    load();
  };

  const decideLeave = async (id: number, status: 'approved' | 'rejected') => {
    await apiFetch(`/api/hr/leaves/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    load();
  };

  if (!data) return <div className="p-6 text-xs text-stone-500">Chargement Ressources Humaines...</div>;

  const empMap = new Map<number, any>(data.employees.map((e: any) => [e.id, e]));

  return (
    <div className="space-y-4">
      <div className="bg-white border border-stone-200 p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setTab('employees')}
            className={`px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              tab === 'employees' ? 'bg-[#870B0B] text-white' : 'bg-stone-100 text-stone-700'
            }`}
          >
            Collaborateurs ({data.employees.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('shifts')}
            className={`px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              tab === 'shifts' ? 'bg-[#870B0B] text-white' : 'bg-stone-100 text-stone-700'
            }`}
          >
            Planning & Présences ({data.shifts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('leaves')}
            className={`px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              tab === 'leaves' ? 'bg-[#870B0B] text-white' : 'bg-stone-100 text-stone-700'
            }`}
          >
            Congés & Absences ({data.leaveRequests.length})
          </button>
        </div>
        <span className="text-[11px] font-semibold text-stone-600">
          Module restreint · Accès paie indicative : {data.canSeeSensitive ? 'Autorisé' : 'Masqué'}
        </span>
      </div>

      {msg && (
        <div className="bg-amber-50 border border-amber-300 px-4 py-2 text-xs text-amber-900 flex justify-between">
          <span>{msg}</span>
          <button type="button" onClick={() => setMsg(null)} className="font-bold cursor-pointer">
            OK
          </button>
        </div>
      )}

      {tab === 'employees' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <div className="lg:col-span-8 bg-white border border-stone-200 overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-[#FAF8F5] border-b border-stone-200 text-stone-600 uppercase text-[10px]">
                  <th className="p-3">Matricule</th>
                  <th className="p-3">Collaborateur</th>
                  <th className="p-3">Poste</th>
                  <th className="p-3">Contrat</th>
                  {data.canSeeSensitive && <th className="p-3 text-right">Base indicative</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {data.employees.map((e: any) => (
                  <tr key={e.id}>
                    <td className="p-3 font-mono-tabular font-bold">{e.matricule}</td>
                    <td className="p-3 font-semibold text-stone-900">{e.fullName}</td>
                    <td className="p-3 text-stone-600">{e.roleTitle}</td>
                    <td className="p-3">{e.contractType}</td>
                    {data.canSeeSensitive && (
                      <td className="p-3 text-right tabular-nums">{formatXaf(e.baseSalaryIndicativeXaf)}</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <form onSubmit={createEmployee} className="lg:col-span-4 bg-white border border-stone-200 p-4 space-y-2.5 h-fit">
            <h3 className="font-bold text-stone-900 flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-[#870B0B]" />
              Ajouter un collaborateur
            </h3>
            <input
              value={empForm.matricule}
              onChange={(e) => setEmpForm({ ...empForm, matricule: e.target.value })}
              placeholder="Matricule ex. EMP-015"
              className="w-full border border-stone-300 px-2.5 py-2"
              required
            />
            <input
              value={empForm.fullName}
              onChange={(e) => setEmpForm({ ...empForm, fullName: e.target.value })}
              placeholder="Nom complet"
              className="w-full border border-stone-300 px-2.5 py-2"
              required
            />
            <input
              value={empForm.roleTitle}
              onChange={(e) => setEmpForm({ ...empForm, roleTitle: e.target.value })}
              placeholder="Intitulé du poste"
              className="w-full border border-stone-300 px-2.5 py-2"
              required
            />
            <button type="submit" className="w-full py-2 bg-[#870B0B] text-white font-semibold inline-flex items-center justify-center gap-1 cursor-pointer">
              <Plus className="w-3.5 h-3.5" />
              <span>Enregistrer</span>
            </button>
          </form>
        </div>
      )}

      {tab === 'shifts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <div className="lg:col-span-8 bg-white border border-stone-200 divide-y divide-stone-100">
            {data.shifts.map((s: any) => (
              <div key={s.id} className="p-3.5 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <div className="font-bold text-stone-900">{empMap.get(s.employeeId)?.fullName || s.employeeId}</div>
                  <div className="text-stone-600 font-mono-tabular">
                    {formatDateFr(s.shiftDate)} · {s.shiftLabel} ({s.startTime} - {s.endTime})
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold uppercase text-[#870B0B] mr-2">{s.status}</span>
                  <button
                    type="button"
                    onClick={() => markShift(s.id, 'present')}
                    className="px-2.5 py-1 bg-emerald-700 text-white font-semibold cursor-pointer"
                  >
                    Présent
                  </button>
                  <button
                    type="button"
                    onClick={() => markShift(s.id, 'late')}
                    className="px-2.5 py-1 bg-amber-600 text-white font-semibold cursor-pointer"
                  >
                    Retard
                  </button>
                  <button
                    type="button"
                    onClick={() => markShift(s.id, 'absent')}
                    className="px-2.5 py-1 bg-red-700 text-white font-semibold cursor-pointer"
                  >
                    Absent
                  </button>
                </div>
              </div>
            ))}
          </div>
          <form onSubmit={createShift} className="lg:col-span-4 bg-white border border-stone-200 p-4 space-y-2.5 h-fit">
            <h3 className="font-bold text-stone-900 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#870B0B]" />
              Planifier un shift
            </h3>
            <select
              value={shiftForm.employeeId}
              onChange={(e) => setShiftForm({ ...shiftForm, employeeId: e.target.value })}
              className="w-full border border-stone-300 px-2.5 py-2 bg-white"
            >
              {data.employees.map((e: any) => (
                <option key={e.id} value={e.id}>
                  {e.fullName}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={shiftForm.shiftDate}
              onChange={(e) => setShiftForm({ ...shiftForm, shiftDate: e.target.value })}
              className="w-full border border-stone-300 px-2.5 py-2"
            />
            <select
              value={shiftForm.shiftLabel}
              onChange={(e) => setShiftForm({ ...shiftForm, shiftLabel: e.target.value })}
              className="w-full border border-stone-300 px-2.5 py-2 bg-white"
            >
              <option value="Matin">Matin (07:00 - 15:00)</option>
              <option value="Après-midi">Après-midi (14:00 - 22:00)</option>
              <option value="Nuit">Nuit (21:30 - 07:30)</option>
            </select>
            <button type="submit" className="w-full py-2 bg-[#870B0B] text-white font-semibold cursor-pointer">
              Planifier
            </button>
          </form>
        </div>
      )}

      {tab === 'leaves' && (
        <div className="bg-white border border-stone-200 divide-y divide-stone-100 text-xs">
          {data.leaveRequests.map((l: any) => (
            <div key={l.id} className="p-4 flex flex-wrap justify-between items-center gap-2">
              <div>
                <div className="font-bold text-stone-900 flex items-center gap-1.5">
                  <CalendarDays className="w-4 h-4 text-[#870B0B]" />
                  {empMap.get(l.employeeId)?.fullName || l.employeeId} ({l.leaveType})
                </div>
                <div className="text-stone-600 mt-0.5">
                  Du {formatDateFr(l.startDate)} au {formatDateFr(l.endDate)} — {l.reason}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-bold uppercase text-[#870B0B]">{l.status}</span>
                {canApprove && l.status === 'pending' && (
                  <>
                    <button
                      type="button"
                      onClick={() => decideLeave(l.id, 'approved')}
                      className="px-3 py-1 bg-emerald-700 text-white font-semibold cursor-pointer"
                    >
                      Approuver
                    </button>
                    <button
                      type="button"
                      onClick={() => decideLeave(l.id, 'rejected')}
                      className="px-3 py-1 bg-red-700 text-white font-semibold cursor-pointer"
                    >
                      Refuser
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
