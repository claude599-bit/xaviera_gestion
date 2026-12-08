import React, { useEffect, useState } from 'react';
import { Package, ArrowRightLeft, ShoppingCart, CheckCircle } from 'lucide-react';
import { apiFetch, formatXaf } from '../lib/api.ts';
import { hasActionPerm, UserRole } from '../shared/rbac.ts';

interface StocksViewProps {
  effectiveRole: UserRole;
}

export function StocksView({ effectiveRole }: StocksViewProps) {
  const [data, setData] = useState<any>(null);
  const [tab, setTab] = useState<'balances' | 'movements' | 'purchases'>('balances');
  const [msg, setMsg] = useState<string | null>(null);

  const [mvForm, setMvForm] = useState({
    itemId: '',
    movementType: 'transfer',
    fromLocationId: '',
    toLocationId: '',
    quantity: '1',
    reason: '',
  });
  const [prForm, setPrForm] = useState({ itemId: '', quantity: '10', priority: 'normal', reason: '' });
  const [poForm, setPoForm] = useState({ purchaseRequestId: '', supplierId: '', itemId: '', quantity: '10', unitCostXaf: '5000' });
  const [recLocId, setRecLocId] = useState('');
  const [recInvoice, setRecInvoice] = useState('');

  const canApprove = hasActionPerm(effectiveRole, 'approve');
  const canAdjust = hasActionPerm(effectiveRole, 'adjust_stock');

  const load = async () => {
    const res = await apiFetch('/api/stocks/data');
    setData(res);
    if (res.items?.length > 0 && !mvForm.itemId) {
      setMvForm((m) => ({
        ...m,
        itemId: String(res.items[0].id),
        fromLocationId: res.locations[0] ? String(res.locations[0].id) : '',
        toLocationId: res.locations[1] ? String(res.locations[1].id) : '',
      }));
      setPrForm((p) => ({ ...p, itemId: String(res.items[0].id) }));
      setPoForm((p) => ({
        ...p,
        itemId: String(res.items[0].id),
        supplierId: res.suppliers[0] ? String(res.suppliers[0].id) : '',
      }));
      if (res.locations[0]) setRecLocId(String(res.locations[0].id));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const submitMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/stocks/movements', { method: 'POST', body: JSON.stringify(mvForm) });
      setMvForm((m) => ({ ...m, reason: '' }));
      setMsg('Mouvement de stock enregistré.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const submitPR = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/stocks/purchase-requests', { method: 'POST', body: JSON.stringify(prForm) });
      setPrForm((p) => ({ ...p, reason: '' }));
      setMsg("Demande d'achat soumise.");
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const decidePR = async (id: number, decision: 'approved' | 'rejected') => {
    await apiFetch(`/api/stocks/purchase-requests/${id}/approve`, {
      method: 'PATCH',
      body: JSON.stringify({ decision }),
    });
    load();
  };

  const submitPO = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/stocks/purchase-orders', { method: 'POST', body: JSON.stringify(poForm) });
      setMsg('Bon de commande émis.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const receivePO = async (po: any) => {
    try {
      await apiFetch(`/api/stocks/purchase-orders/${po.id}/receive`, {
        method: 'POST',
        body: JSON.stringify({
          locationId: Number(recLocId),
          receivedQty: po.quantity,
          supplierInvoiceRef: recInvoice,
        }),
      });
      setRecInvoice('');
      setMsg(`Réception enregistrée pour ${po.poNumber}.`);
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  if (!data) return <div className="p-6 text-xs text-stone-500">Chargement Stocks & Achats...</div>;

  const itemMap = new Map<number, any>(data.items.map((i: any) => [i.id, i]));
  const locMap = new Map<number, any>(data.locations.map((l: any) => [l.id, l]));
  const supMap = new Map<number, any>(data.suppliers.map((s: any) => [s.id, s]));

  return (
    <div className="space-y-4">
      <div className="bg-white border border-stone-200 p-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('balances')}
          className={`px-3 py-1.5 text-xs font-semibold cursor-pointer ${
            tab === 'balances' ? 'bg-[#870B0B] text-white' : 'bg-stone-100 text-stone-700'
          }`}
        >
          Inventaire & Dépôts ({data.items.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('movements')}
          className={`px-3 py-1.5 text-xs font-semibold cursor-pointer ${
            tab === 'movements' ? 'bg-[#870B0B] text-white' : 'bg-stone-100 text-stone-700'
          }`}
        >
          Mouvements & Transferts ({data.movements.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('purchases')}
          className={`px-3 py-1.5 text-xs font-semibold cursor-pointer ${
            tab === 'purchases' ? 'bg-[#870B0B] text-white' : 'bg-stone-100 text-stone-700'
          }`}
        >
          Demandes, Commandes & Réceptions ({data.purchaseOrders.length})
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

      {tab === 'balances' && (
        <div className="bg-white border border-stone-200 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-[#FAF8F5] border-b border-stone-200 text-stone-600 uppercase text-[10px]">
                <th className="p-3">SKU</th>
                <th className="p-3">Article</th>
                <th className="p-3">Famille</th>
                <th className="p-3">Détail par dépôt</th>
                <th className="p-3 text-right">Stock total</th>
                <th className="p-3 text-right">Seuil min</th>
                <th className="p-3 text-right">Valorisation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {data.items.map((item: any) => {
                const bals = data.balances.filter((b: any) => b.itemId === item.id);
                const total = bals.reduce((s: number, b: any) => s + b.quantity, 0);
                const isLow = total <= item.minThreshold;
                return (
                  <tr key={item.id} className={isLow ? 'bg-red-50/40' : ''}>
                    <td className="p-3 font-mono-tabular font-bold">{item.sku}</td>
                    <td className="p-3 font-semibold text-stone-900">{item.name}</td>
                    <td className="p-3 uppercase text-[11px]">{item.family}</td>
                    <td className="p-3 text-[11px] text-stone-600">
                      {bals.map((b: any) => `${locMap.get(b.locationId)?.name || 'Dépôt'}: ${b.quantity}`).join(' · ') || '—'}
                    </td>
                    <td className={`p-3 text-right font-bold tabular-nums ${isLow ? 'text-red-700' : 'text-stone-900'}`}>
                      {total} {item.unit}
                    </td>
                    <td className="p-3 text-right tabular-nums">{item.minThreshold}</td>
                    <td className="p-3 text-right tabular-nums">{formatXaf(total * item.lastUnitCostXaf)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'movements' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 bg-white border border-stone-200 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-[#FAF8F5] border-b border-stone-200 text-stone-600 uppercase text-[10px]">
                  <th className="p-3">Type</th>
                  <th className="p-3">Article</th>
                  <th className="p-3 text-right">Delta</th>
                  <th className="p-3">Motif</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {data.movements.map((m: any) => (
                  <tr key={m.id}>
                    <td className="p-3 font-semibold uppercase">{m.movementType}</td>
                    <td className="p-3">{itemMap.get(m.itemId)?.name || m.itemId}</td>
                    <td className="p-3 text-right font-mono-tabular font-bold">{m.quantityDelta}</td>
                    <td className="p-3 text-stone-600">{m.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <form onSubmit={submitMovement} className="lg:col-span-4 bg-white border border-stone-200 p-4 space-y-2.5 text-xs h-fit">
            <h3 className="font-bold text-stone-900 flex items-center gap-1.5">
              <ArrowRightLeft className="w-4 h-4 text-[#870B0B]" />
              Saisir un mouvement
            </h3>
            <select
              value={mvForm.itemId}
              onChange={(e) => setMvForm({ ...mvForm, itemId: e.target.value })}
              className="w-full border border-stone-300 px-2.5 py-2 bg-white"
            >
              {data.items.map((i: any) => (
                <option key={i.id} value={i.id}>
                  {i.sku} — {i.name}
                </option>
              ))}
            </select>
            <select
              value={mvForm.movementType}
              onChange={(e) => setMvForm({ ...mvForm, movementType: e.target.value })}
              className="w-full border border-stone-300 px-2.5 py-2 bg-white"
            >
              <option value="transfer">Transfert entre dépôts</option>
              <option value="issue">Sortie service</option>
              <option value="receipt">Entrée manuelle</option>
              {canAdjust && <option value="loss">Perte / Casse (motif requis)</option>}
              {canAdjust && <option value="adjustment">Ajustement inventaire (motif requis)</option>}
            </select>
            <select
              value={mvForm.fromLocationId}
              onChange={(e) => setMvForm({ ...mvForm, fromLocationId: e.target.value })}
              className="w-full border border-stone-300 px-2.5 py-2 bg-white"
            >
              <option value="">Dépôt source...</option>
              {data.locations.map((l: any) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
            <select
              value={mvForm.toLocationId}
              onChange={(e) => setMvForm({ ...mvForm, toLocationId: e.target.value })}
              className="w-full border border-stone-300 px-2.5 py-2 bg-white"
            >
              <option value="">Dépôt destination...</option>
              {data.locations.map((l: any) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              step="0.5"
              value={mvForm.quantity}
              onChange={(e) => setMvForm({ ...mvForm, quantity: e.target.value })}
              placeholder="Quantité"
              className="w-full border border-stone-300 px-2.5 py-2"
              required
            />
            <input
              value={mvForm.reason}
              onChange={(e) => setMvForm({ ...mvForm, reason: e.target.value })}
              placeholder="Motif / justificatif"
              className="w-full border border-stone-300 px-2.5 py-2"
            />
            <button type="submit" className="w-full py-2 bg-[#870B0B] text-white font-semibold cursor-pointer">
              Valider mouvement
            </button>
          </form>
        </div>
      )}

      {tab === 'purchases' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <div className="lg:col-span-8 space-y-4">
            <div className="bg-white border border-stone-200 p-4 space-y-2">
              <h3 className="font-bold text-stone-900">Demandes d'achat internes</h3>
              {data.purchaseRequests.map((pr: any) => (
                <div key={pr.id} className="py-2 border-b border-stone-100 flex flex-wrap justify-between items-center gap-2">
                  <div>
                    <span className="font-mono-tabular font-bold">{pr.requestCode}</span> ·{' '}
                    {itemMap.get(pr.itemId)?.name} ({pr.quantity}) — {pr.reason}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold uppercase text-[#870B0B]">{pr.status}</span>
                    {canApprove && pr.status === 'pending_approval' && (
                      <>
                        <button
                          type="button"
                          onClick={() => decidePR(pr.id, 'approved')}
                          className="px-2 py-1 bg-emerald-700 text-white font-semibold cursor-pointer"
                        >
                          Approuver
                        </button>
                        <button
                          type="button"
                          onClick={() => decidePR(pr.id, 'rejected')}
                          className="px-2 py-1 bg-red-700 text-white font-semibold cursor-pointer"
                        >
                          Rejeter
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="bg-white border border-stone-200 p-4 space-y-3">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <h3 className="font-bold text-stone-900">Bons de commande & Réceptions</h3>
                <div className="flex gap-2">
                  <select
                    value={recLocId}
                    onChange={(e) => setRecLocId(e.target.value)}
                    className="border border-stone-300 px-2 py-1 bg-white"
                  >
                    {data.locations.map((l: any) => (
                      <option key={l.id} value={l.id}>
                        Réceptionner vers : {l.name}
                      </option>
                    ))}
                  </select>
                  <input
                    value={recInvoice}
                    onChange={(e) => setRecInvoice(e.target.value)}
                    placeholder="Réf. facture fournisseur"
                    className="border border-stone-300 px-2 py-1"
                  />
                </div>
              </div>
              {data.purchaseOrders.map((po: any) => (
                <div key={po.id} className="py-2.5 border-b border-stone-100 flex flex-wrap justify-between items-center gap-2">
                  <div>
                    <div className="font-mono-tabular font-bold text-stone-900">
                      {po.poNumber} · {supMap.get(po.supplierId)?.name}
                    </div>
                    <div className="text-stone-600 tabular-nums">
                      {itemMap.get(po.itemId)?.name} × {po.quantity} · {formatXaf(po.totalXaf)} · Statut :{' '}
                      <strong>{po.status}</strong> {po.supplierInvoiceRef ? `(${po.supplierInvoiceRef})` : ''}
                    </div>
                  </div>
                  {po.status === 'issued' && (
                    <button
                      type="button"
                      onClick={() => receivePO(po)}
                      className="px-3 py-1.5 bg-emerald-700 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>Réceptionner & rapprocher</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4 space-y-4">
            <form onSubmit={submitPR} className="bg-white border border-stone-200 p-4 space-y-2.5">
              <h3 className="font-bold text-stone-900 flex items-center gap-1.5">
                <Package className="w-4 h-4 text-[#870B0B]" />
                Demande d'achat
              </h3>
              <select
                value={prForm.itemId}
                onChange={(e) => setPrForm({ ...prForm, itemId: e.target.value })}
                className="w-full border border-stone-300 px-2.5 py-2 bg-white"
              >
                {data.items.map((i: any) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                value={prForm.quantity}
                onChange={(e) => setPrForm({ ...prForm, quantity: e.target.value })}
                placeholder="Quantité"
                className="w-full border border-stone-300 px-2.5 py-2"
                required
              />
              <input
                value={prForm.reason}
                onChange={(e) => setPrForm({ ...prForm, reason: e.target.value })}
                placeholder="Besoin / motif"
                className="w-full border border-stone-300 px-2.5 py-2"
                required
              />
              <button type="submit" className="w-full py-2 bg-[#870B0B] text-white font-semibold cursor-pointer">
                Soumettre demande
              </button>
            </form>

            {canApprove && (
              <form onSubmit={submitPO} className="bg-white border border-stone-200 p-4 space-y-2.5">
                <h3 className="font-bold text-stone-900 flex items-center gap-1.5">
                  <ShoppingCart className="w-4 h-4 text-[#870B0B]" />
                  Émettre un bon de commande
                </h3>
                <select
                  value={poForm.supplierId}
                  onChange={(e) => setPoForm({ ...poForm, supplierId: e.target.value })}
                  className="w-full border border-stone-300 px-2.5 py-2 bg-white"
                >
                  {data.suppliers.map((s: any) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <select
                  value={poForm.itemId}
                  onChange={(e) => setPoForm({ ...poForm, itemId: e.target.value })}
                  className="w-full border border-stone-300 px-2.5 py-2 bg-white"
                >
                  {data.items.map((i: any) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  value={poForm.quantity}
                  onChange={(e) => setPoForm({ ...poForm, quantity: e.target.value })}
                  placeholder="Quantité"
                  className="w-full border border-stone-300 px-2.5 py-2"
                  required
                />
                <input
                  type="number"
                  value={poForm.unitCostXaf}
                  onChange={(e) => setPoForm({ ...poForm, unitCostXaf: e.target.value })}
                  placeholder="Prix unitaire XAF"
                  className="w-full border border-stone-300 px-2.5 py-2"
                  required
                />
                <button type="submit" className="w-full py-2 bg-stone-900 text-white font-semibold cursor-pointer">
                  Émettre BC
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
