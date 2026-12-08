import React, { useEffect, useState } from 'react';
import { UserPlus, Building2, MessageSquareWarning, GitMerge } from 'lucide-react';
import { apiFetch, formatXaf } from '../lib/api.ts';
import { hasActionPerm, UserRole } from '../shared/rbac.ts';

interface CrmViewProps {
  effectiveRole: UserRole;
}

export function CrmView({ effectiveRole }: CrmViewProps) {
  const [data, setData] = useState<any>(null);
  const [tab, setTab] = useState<'guests' | 'companies' | 'complaints'>('guests');
  const [msg, setMsg] = useState<string | null>(null);

  const [guestForm, setGuestForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    nationality: 'Camerounaise',
    vipStatus: 'standard',
    companyId: '',
  });
  const [companyForm, setCompanyForm] = useState({
    name: '',
    taxId: '',
    contactName: '',
    phone: '',
    creditLimitXaf: '2000000',
  });
  const [mergeForm, setMergeForm] = useState({ primaryGuestId: '', duplicateGuestId: '', reason: '' });
  const [complaintForm, setComplaintForm] = useState({ guestId: '', category: 'Bruit / Confort', urgency: 'normal', description: '' });

  const canApprove = hasActionPerm(effectiveRole, 'approve');

  const load = async () => {
    const res = await apiFetch('/api/crm/data');
    setData(res);
    if (res.guests?.length > 0 && !complaintForm.guestId) {
      setComplaintForm((c) => ({ ...c, guestId: String(res.guests[0].id) }));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const submitGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/crm/guests', { method: 'POST', body: JSON.stringify(guestForm) });
      setGuestForm({ fullName: '', phone: '', email: '', nationality: 'Camerounaise', vipStatus: 'standard', companyId: '' });
      setMsg('Fiche client créée.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const submitCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/crm/companies', { method: 'POST', body: JSON.stringify(companyForm) });
      setCompanyForm({ name: '', taxId: '', contactName: '', phone: '', creditLimitXaf: '2000000' });
      setMsg('Compte société enregistré.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const submitMerge = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/crm/guests/merge', { method: 'POST', body: JSON.stringify(mergeForm) });
      setMergeForm({ primaryGuestId: '', duplicateGuestId: '', reason: '' });
      setMsg('Doublons fusionnés et historiques rattachés.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const submitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/crm/complaints', { method: 'POST', body: JSON.stringify(complaintForm) });
      setComplaintForm((c) => ({ ...c, description: '' }));
      setMsg('Réclamation client enregistrée.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const resolveComplaint = async (id: number) => {
    await apiFetch(`/api/crm/complaints/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'resolved', resolutionNotes: 'Traitée avec le client.' }),
    });
    load();
  };

  if (!data) return <div className="p-6 text-xs text-stone-500">Chargement CRM...</div>;

  return (
    <div className="space-y-4">
      <div className="bg-white border border-stone-200 p-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setTab('guests')}
          className={`px-3 py-1.5 text-xs font-semibold cursor-pointer ${
            tab === 'guests' ? 'bg-[#870B0B] text-white' : 'bg-stone-100 text-stone-700'
          }`}
        >
          Clients ({data.guests.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('companies')}
          className={`px-3 py-1.5 text-xs font-semibold cursor-pointer ${
            tab === 'companies' ? 'bg-[#870B0B] text-white' : 'bg-stone-100 text-stone-700'
          }`}
        >
          Sociétés & Partenaires ({data.companies.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('complaints')}
          className={`px-3 py-1.5 text-xs font-semibold cursor-pointer ${
            tab === 'complaints' ? 'bg-[#870B0B] text-white' : 'bg-stone-100 text-stone-700'
          }`}
        >
          Réclamations ({data.complaints.length})
        </button>
      </div>

      {msg && (
        <div className="bg-amber-50 border border-amber-300 px-4 py-2 text-xs text-amber-900 flex justify-between">
          <span>{msg}</span>
          <button type="button" onClick={() => setMsg(null)} className="font-bold cursor-pointer">
            OK
          </button>
        </div>
      )}

      {tab === 'guests' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 bg-white border border-stone-200 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-[#FAF8F5] border-b border-stone-200 text-stone-600 uppercase text-[10px]">
                  <th className="p-3">Nom complet</th>
                  <th className="p-3">Contact</th>
                  <th className="p-3">Catégorie</th>
                  <th className="p-3 text-right">Séjours</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {data.guests.map((g: any) => (
                  <tr key={g.id}>
                    <td className="p-3 font-semibold text-stone-900">{g.fullName}</td>
                    <td className="p-3 text-stone-600">
                      {g.phone} · {g.email}
                    </td>
                    <td className="p-3 uppercase text-[11px] font-semibold text-[#870B0B]">{g.vipStatus}</td>
                    <td className="p-3 text-right tabular-nums font-bold">{g.staysCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="lg:col-span-4 space-y-4">
            <form onSubmit={submitGuest} className="bg-white border border-stone-200 p-4 space-y-2.5 text-xs">
              <h3 className="font-bold text-stone-900 flex items-center gap-1.5">
                <UserPlus className="w-4 h-4 text-[#870B0B]" />
                Nouvelle fiche client
              </h3>
              <input
                value={guestForm.fullName}
                onChange={(e) => setGuestForm({ ...guestForm, fullName: e.target.value })}
                placeholder="Nom complet"
                className="w-full border border-stone-300 px-2.5 py-1.5"
                required
              />
              <input
                value={guestForm.phone}
                onChange={(e) => setGuestForm({ ...guestForm, phone: e.target.value })}
                placeholder="Téléphone"
                className="w-full border border-stone-300 px-2.5 py-1.5"
              />
              <input
                value={guestForm.email}
                onChange={(e) => setGuestForm({ ...guestForm, email: e.target.value })}
                placeholder="Email"
                className="w-full border border-stone-300 px-2.5 py-1.5"
              />
              <select
                value={guestForm.vipStatus}
                onChange={(e) => setGuestForm({ ...guestForm, vipStatus: e.target.value })}
                className="w-full border border-stone-300 px-2.5 py-1.5 bg-white"
              >
                <option value="standard">Standard</option>
                <option value="corporate">Corporate</option>
                <option value="recurrent">Récurrent</option>
                <option value="vip">VIP</option>
              </select>
              <button type="submit" className="w-full py-2 bg-[#870B0B] text-white font-semibold cursor-pointer">
                Enregistrer client
              </button>
            </form>

            {canApprove && (
              <form onSubmit={submitMerge} className="bg-white border border-stone-200 p-4 space-y-2.5 text-xs">
                <h3 className="font-bold text-stone-900 flex items-center gap-1.5">
                  <GitMerge className="w-4 h-4 text-[#870B0B]" />
                  Fusionner des doublons
                </h3>
                <select
                  value={mergeForm.primaryGuestId}
                  onChange={(e) => setMergeForm({ ...mergeForm, primaryGuestId: e.target.value })}
                  className="w-full border border-stone-300 px-2.5 py-1.5 bg-white"
                  required
                >
                  <option value="">Fiche principale à conserver...</option>
                  {data.guests.map((g: any) => (
                    <option key={g.id} value={g.id}>
                      {g.fullName}
                    </option>
                  ))}
                </select>
                <select
                  value={mergeForm.duplicateGuestId}
                  onChange={(e) => setMergeForm({ ...mergeForm, duplicateGuestId: e.target.value })}
                  className="w-full border border-stone-300 px-2.5 py-1.5 bg-white"
                  required
                >
                  <option value="">Doublon à fusionner...</option>
                  {data.guests.map((g: any) => (
                    <option key={g.id} value={g.id}>
                      {g.fullName}
                    </option>
                  ))}
                </select>
                <input
                  value={mergeForm.reason}
                  onChange={(e) => setMergeForm({ ...mergeForm, reason: e.target.value })}
                  placeholder="Motif de fusion"
                  className="w-full border border-stone-300 px-2.5 py-1.5"
                  required
                />
                <button type="submit" className="w-full py-2 bg-stone-900 text-white font-semibold cursor-pointer">
                  Fusionner
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {tab === 'companies' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 bg-white border border-stone-200 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-[#FAF8F5] border-b border-stone-200 text-stone-600 uppercase text-[10px]">
                  <th className="p-3">Société</th>
                  <th className="p-3">NIU</th>
                  <th className="p-3">Contact</th>
                  <th className="p-3 text-right">Plafond crédit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {data.companies.map((c: any) => (
                  <tr key={c.id}>
                    <td className="p-3 font-bold text-stone-900">{c.name}</td>
                    <td className="p-3 font-mono-tabular">{c.taxId}</td>
                    <td className="p-3">{c.contactName} · {c.phone}</td>
                    <td className="p-3 text-right tabular-nums font-semibold">{formatXaf(c.creditLimitXaf)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <form onSubmit={submitCompany} className="lg:col-span-4 bg-white border border-stone-200 p-4 space-y-2.5 text-xs">
            <h3 className="font-bold text-stone-900 flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-[#870B0B]" />
              Ajouter une société
            </h3>
            <input
              value={companyForm.name}
              onChange={(e) => setCompanyForm({ ...companyForm, name: e.target.value })}
              placeholder="Raison sociale"
              className="w-full border border-stone-300 px-2.5 py-1.5"
              required
            />
            <input
              value={companyForm.taxId}
              onChange={(e) => setCompanyForm({ ...companyForm, taxId: e.target.value })}
              placeholder="NIU"
              className="w-full border border-stone-300 px-2.5 py-1.5"
            />
            <input
              value={companyForm.contactName}
              onChange={(e) => setCompanyForm({ ...companyForm, contactName: e.target.value })}
              placeholder="Interlocuteur"
              className="w-full border border-stone-300 px-2.5 py-1.5"
            />
            <input
              type="number"
              value={companyForm.creditLimitXaf}
              onChange={(e) => setCompanyForm({ ...companyForm, creditLimitXaf: e.target.value })}
              placeholder="Plafond crédit XAF"
              className="w-full border border-stone-300 px-2.5 py-1.5"
            />
            <button type="submit" className="w-full py-2 bg-[#870B0B] text-white font-semibold cursor-pointer">
              Créer compte société
            </button>
          </form>
        </div>
      )}

      {tab === 'complaints' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 bg-white border border-stone-200 divide-y divide-stone-100">
            {data.complaints.map((c: any) => (
              <div key={c.id} className="p-4 flex items-start justify-between gap-3 text-xs">
                <div>
                  <div className="font-bold text-stone-900">
                    {c.category} · Urgence : {c.urgency}
                  </div>
                  <p className="text-stone-700 mt-1">{c.description}</p>
                  {c.resolutionNotes && <p className="text-emerald-700 mt-1">Résolution : {c.resolutionNotes}</p>}
                </div>
                {c.status !== 'resolved' ? (
                  <button
                    type="button"
                    onClick={() => resolveComplaint(c.id)}
                    className="px-2.5 py-1 bg-emerald-700 text-white font-semibold shrink-0 cursor-pointer"
                  >
                    Clôturer
                  </button>
                ) : (
                  <span className="font-semibold text-emerald-700">Résolue</span>
                )}
              </div>
            ))}
          </div>
          <form onSubmit={submitComplaint} className="lg:col-span-4 bg-white border border-stone-200 p-4 space-y-2.5 text-xs">
            <h3 className="font-bold text-stone-900 flex items-center gap-1.5">
              <MessageSquareWarning className="w-4 h-4 text-[#870B0B]" />
              Enregistrer une réclamation
            </h3>
            <select
              value={complaintForm.guestId}
              onChange={(e) => setComplaintForm({ ...complaintForm, guestId: e.target.value })}
              className="w-full border border-stone-300 px-2.5 py-1.5 bg-white"
              required
            >
              {data.guests.map((g: any) => (
                <option key={g.id} value={g.id}>
                  {g.fullName}
                </option>
              ))}
            </select>
            <input
              value={complaintForm.category}
              onChange={(e) => setComplaintForm({ ...complaintForm, category: e.target.value })}
              placeholder="Catégorie"
              className="w-full border border-stone-300 px-2.5 py-1.5"
              required
            />
            <select
              value={complaintForm.urgency}
              onChange={(e) => setComplaintForm({ ...complaintForm, urgency: e.target.value })}
              className="w-full border border-stone-300 px-2.5 py-1.5 bg-white"
            >
              <option value="normal">Normale</option>
              <option value="high">Haute</option>
              <option value="critical">Critique</option>
            </select>
            <textarea
              value={complaintForm.description}
              onChange={(e) => setComplaintForm({ ...complaintForm, description: e.target.value })}
              placeholder="Description détaillée..."
              className="w-full border border-stone-300 px-2.5 py-1.5 h-20"
              required
            />
            <button type="submit" className="w-full py-2 bg-[#870B0B] text-white font-semibold cursor-pointer">
              Ouvrir réclamation
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
