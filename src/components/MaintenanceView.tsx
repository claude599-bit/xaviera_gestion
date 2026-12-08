import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Wrench, QrCode, CalendarCheck, Plus } from 'lucide-react';
import { apiFetch, formatDateFr, formatXaf } from '../lib/api.ts';
import { hasActionPerm, UserRole } from '../shared/rbac.ts';

interface MaintenanceViewProps {
  effectiveRole: UserRole;
  selectedBuildingId: number | null;
}

export function MaintenanceView({ effectiveRole, selectedBuildingId }: MaintenanceViewProps) {
  const [data, setData] = useState<any>(null);
  const [tab, setTab] = useState<'orders' | 'assets' | 'plans'>('orders');
  const [msg, setMsg] = useState<string | null>(null);
  const [qrPreview, setQrPreview] = useState<{ code: string; name: string; dataUrl: string } | null>(null);

  const [woForm, setWoForm] = useState({
    buildingId: '',
    spaceId: '',
    assetId: '',
    priority: 'normal',
    blockSpace: false,
    description: '',
    assignedToName: 'Service Technique',
  });
  const [assetForm, setAssetForm] = useState({
    assetCode: '',
    name: '',
    category: 'hvac',
    buildingId: '',
    brand: '',
    model: '',
  });

  const canApprove = hasActionPerm(effectiveRole, 'approve');

  const load = async () => {
    const q = selectedBuildingId ? `?buildingId=${selectedBuildingId}` : '';
    const res = await apiFetch(`/api/maintenance/data${q}`);
    setData(res);
    if (res.buildings?.length > 0 && !woForm.buildingId) {
      setWoForm((w) => ({ ...w, buildingId: String(res.buildings[0].id) }));
      setAssetForm((a) => ({ ...a, buildingId: String(res.buildings[0].id) }));
    }
  };

  useEffect(() => {
    load();
  }, [selectedBuildingId]);

  const showQr = async (asset: any) => {
    const url = await QRCode.toDataURL(`XAVIERA:${asset.assetCode}:${asset.qrToken}`, { width: 220, margin: 1 });
    setQrPreview({ code: asset.assetCode, name: asset.name, dataUrl: url });
  };

  const createWorkOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/maintenance/work-orders', { method: 'POST', body: JSON.stringify(woForm) });
      setWoForm((w) => ({ ...w, description: '', blockSpace: false }));
      setMsg('Ordre de travail créé.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const updateOrderStatus = async (id: number, status: string) => {
    try {
      await apiFetch(`/api/maintenance/work-orders/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setMsg(`Ticket mis à jour (${status}).`);
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const createAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/maintenance/assets', { method: 'POST', body: JSON.stringify(assetForm) });
      setAssetForm((a) => ({ ...a, assetCode: '', name: '', brand: '', model: '' }));
      setMsg('Équipement ajouté avec jeton QR généré.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const completePlan = async (id: number) => {
    await apiFetch(`/api/maintenance/plans/${id}/complete`, { method: 'POST' });
    setMsg('Contrôle préventif validé et prochaine échéance planifiée.');
    load();
  };

  if (!data) return <div className="p-6 text-xs text-stone-500">Chargement Maintenance & Actifs...</div>;

  return (
    <div className="space-y-4">
      <div className="bg-white border border-stone-200 p-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('orders')}
          className={`px-3 py-1.5 text-xs font-semibold cursor-pointer ${
            tab === 'orders' ? 'bg-[#870B0B] text-white' : 'bg-stone-100 text-stone-700'
          }`}
        >
          Ordres de travail ({data.workOrders.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('assets')}
          className={`px-3 py-1.5 text-xs font-semibold cursor-pointer ${
            tab === 'assets' ? 'bg-[#870B0B] text-white' : 'bg-stone-100 text-stone-700'
          }`}
        >
          Équipements & QR Codes ({data.assets.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('plans')}
          className={`px-3 py-1.5 text-xs font-semibold cursor-pointer ${
            tab === 'plans' ? 'bg-[#870B0B] text-white' : 'bg-stone-100 text-stone-700'
          }`}
        >
          Maintenance Préventive ({data.plans.length})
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

      {qrPreview && (
        <div className="bg-white border-2 border-stone-900 p-4 flex items-center justify-between gap-4 max-w-md">
          <div>
            <p className="text-xs font-bold uppercase text-[#870B0B]">Étiquette QR Équipement</p>
            <p className="text-sm font-bold text-stone-900">{qrPreview.name}</p>
            <p className="text-xs font-mono-tabular text-stone-600">{qrPreview.code}</p>
            <button
              type="button"
              onClick={() => setQrPreview(null)}
              className="mt-2 px-3 py-1 text-xs border border-stone-300 cursor-pointer"
            >
              Fermer
            </button>
          </div>
          <img src={qrPreview.dataUrl} alt={qrPreview.code} className="w-28 h-28 border border-stone-200" />
        </div>
      )}

      {tab === 'orders' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 space-y-3">
            {data.workOrders.map((wo: any) => (
              <div key={wo.id} className="bg-white border border-stone-200 p-4 space-y-2 text-xs">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <span className="font-mono-tabular font-bold text-sm text-stone-900">{wo.ticketCode}</span>
                    <span className="ml-2 font-semibold uppercase text-[#870B0B]">{wo.priority}</span>
                    {wo.blockSpace && (
                      <span className="ml-2 font-semibold text-red-700">· Espace bloqué hors service</span>
                    )}
                  </div>
                  <span className="font-bold uppercase text-stone-700">{wo.status}</span>
                </div>
                <p className="text-stone-800">{wo.description}</p>
                <div className="text-stone-500 tabular-nums">
                  Intervenant : {wo.assignedToName} · Pièces : {formatXaf(wo.partsCostXaf)}
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {wo.status === 'new' && (
                    <button
                      type="button"
                      onClick={() => updateOrderStatus(wo.id, 'in_progress')}
                      className="px-3 py-1.5 bg-[#DE9433] text-stone-950 font-semibold cursor-pointer"
                    >
                      Prendre en charge
                    </button>
                  )}
                  {['new', 'assigned', 'in_progress', 'waiting_part'].includes(wo.status) && (
                    <button
                      type="button"
                      onClick={() => updateOrderStatus(wo.id, 'resolved')}
                      className="px-3 py-1.5 bg-stone-900 text-white font-semibold cursor-pointer"
                    >
                      Marquer résolu
                    </button>
                  )}
                  {canApprove && wo.status === 'resolved' && (
                    <button
                      type="button"
                      onClick={() => updateOrderStatus(wo.id, 'verified')}
                      className="px-3 py-1.5 bg-emerald-700 text-white font-semibold cursor-pointer"
                    >
                      Vérifier & clôturer (remet à contrôler)
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={createWorkOrder} className="lg:col-span-4 bg-white border border-stone-200 p-4 space-y-2.5 text-xs h-fit">
            <h3 className="font-bold text-stone-900 flex items-center gap-1.5">
              <Wrench className="w-4 h-4 text-[#870B0B]" />
              Ouvrir un ticket technique
            </h3>
            <select
              value={woForm.buildingId}
              onChange={(e) => setWoForm({ ...woForm, buildingId: e.target.value })}
              className="w-full border border-stone-300 px-2.5 py-2 bg-white"
              required
            >
              {data.buildings.map((b: any) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <select
              value={woForm.spaceId}
              onChange={(e) => setWoForm({ ...woForm, spaceId: e.target.value })}
              className="w-full border border-stone-300 px-2.5 py-2 bg-white"
            >
              <option value="">Zone générale / sans unité précise</option>
              {data.spaces.map((s: any) => (
                <option key={s.id} value={s.id}>
                  {s.stableCode} — {s.name}
                </option>
              ))}
            </select>
            <select
              value={woForm.assetId}
              onChange={(e) => setWoForm({ ...woForm, assetId: e.target.value })}
              className="w-full border border-stone-300 px-2.5 py-2 bg-white"
            >
              <option value="">Équipement concerné (optionnel)</option>
              {data.assets.map((a: any) => (
                <option key={a.id} value={a.id}>
                  {a.assetCode} — {a.name}
                </option>
              ))}
            </select>
            <select
              value={woForm.priority}
              onChange={(e) => setWoForm({ ...woForm, priority: e.target.value })}
              className="w-full border border-stone-300 px-2.5 py-2 bg-white"
            >
              <option value="normal">Priorité normale</option>
              <option value="high">Haute</option>
              <option value="critical">Critique</option>
            </select>
            <label className="flex items-center gap-2 text-stone-700 py-1">
              <input
                type="checkbox"
                checked={woForm.blockSpace}
                onChange={(e) => setWoForm({ ...woForm, blockSpace: e.target.checked })}
              />
              <span>Bloquer l'espace hors service (HS)</span>
            </label>
            <textarea
              value={woForm.description}
              onChange={(e) => setWoForm({ ...woForm, description: e.target.value })}
              placeholder="Description de la panne ou intervention..."
              className="w-full border border-stone-300 px-2.5 py-2 h-20"
              required
            />
            <button type="submit" className="w-full py-2 bg-[#870B0B] text-white font-semibold cursor-pointer">
              Créer ordre de travail
            </button>
          </form>
        </div>
      )}

      {tab === 'assets' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 bg-white border border-stone-200 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-[#FAF8F5] border-b border-stone-200 text-stone-600 uppercase text-[10px]">
                  <th className="p-3">Code</th>
                  <th className="p-3">Équipement</th>
                  <th className="p-3">Catégorie</th>
                  <th className="p-3">Statut</th>
                  <th className="p-3 text-right">QR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {data.assets.map((a: any) => (
                  <tr key={a.id}>
                    <td className="p-3 font-mono-tabular font-bold">{a.assetCode}</td>
                    <td className="p-3">
                      <div className="font-semibold text-stone-900">{a.name}</div>
                      <div className="text-[11px] text-stone-500">
                        {a.brand} {a.model}
                      </div>
                    </td>
                    <td className="p-3 uppercase">{a.category}</td>
                    <td className="p-3 font-semibold">{a.status}</td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={() => showQr(a)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 border border-stone-300 hover:bg-stone-50 cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5 text-[#870B0B]" />
                        <span>QR Code</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <form onSubmit={createAsset} className="lg:col-span-4 bg-white border border-stone-200 p-4 space-y-2.5 text-xs h-fit">
            <h3 className="font-bold text-stone-900 flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-[#870B0B]" />
              Enregistrer un équipement
            </h3>
            <input
              value={assetForm.assetCode}
              onChange={(e) => setAssetForm({ ...assetForm, assetCode: e.target.value })}
              placeholder="Code ex. AST-GE-02"
              className="w-full border border-stone-300 px-2.5 py-2"
              required
            />
            <input
              value={assetForm.name}
              onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })}
              placeholder="Désignation"
              className="w-full border border-stone-300 px-2.5 py-2"
              required
            />
            <select
              value={assetForm.buildingId}
              onChange={(e) => setAssetForm({ ...assetForm, buildingId: e.target.value })}
              className="w-full border border-stone-300 px-2.5 py-2 bg-white"
            >
              {data.buildings.map((b: any) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <select
              value={assetForm.category}
              onChange={(e) => setAssetForm({ ...assetForm, category: e.target.value })}
              className="w-full border border-stone-300 px-2.5 py-2 bg-white"
            >
              <option value="hvac">Climatisation (CVC)</option>
              <option value="generator">Groupe électrogène</option>
              <option value="pump">Pompe / Surpresseur</option>
              <option value="fire_safety">Sécurité incendie</option>
              <option value="network">Réseau / Wi-Fi</option>
            </select>
            <input
              value={assetForm.brand}
              onChange={(e) => setAssetForm({ ...assetForm, brand: e.target.value })}
              placeholder="Marque"
              className="w-full border border-stone-300 px-2.5 py-2"
            />
            <button type="submit" className="w-full py-2 bg-[#870B0B] text-white font-semibold cursor-pointer">
              Créer & générer QR
            </button>
          </form>
        </div>
      )}

      {tab === 'plans' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.plans.map((p: any) => (
            <div key={p.id} className="bg-white border border-stone-200 p-4 space-y-2 text-xs">
              <div className="flex justify-between items-center">
                <span className="font-bold text-stone-900 flex items-center gap-1.5">
                  <CalendarCheck className="w-4 h-4 text-[#870B0B]" />
                  {p.title}
                </span>
                <span className="font-mono-tabular text-stone-600">Échéance : {formatDateFr(p.nextDueDate)}</span>
              </div>
              <p className="text-stone-600">Fréquence : {p.frequency}</p>
              <ul className="list-disc pl-5 text-stone-700">
                {(p.checklist || []).map((c: string, i: number) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => completePlan(p.id)}
                className="px-3 py-1.5 bg-emerald-700 text-white font-semibold cursor-pointer"
              >
                Valider contrôle préventif
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
