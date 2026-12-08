import React, { useEffect, useState } from 'react';
import { Landmark, Lock, Receipt, Moon } from 'lucide-react';
import { apiFetch, formatDateFr, formatXaf } from '../lib/api.ts';
import { hasActionPerm, UserRole } from '../shared/rbac.ts';

interface FinanceViewProps {
  effectiveRole: UserRole;
  selectedBuildingId: number | null;
}

export function FinanceView({ effectiveRole, selectedBuildingId }: FinanceViewProps) {
  const [data, setData] = useState<any>(null);
  const [tab, setTab] = useState<'cash' | 'payments' | 'expenses' | 'night_audit'>('cash');
  const [msg, setMsg] = useState<string | null>(null);
  const [openFloat, setOpenFloat] = useState('50000');
  const [closeCounts, setCloseCounts] = useState<Record<number, { counted: string; reason: string }>>({});
  const [expForm, setExpForm] = useState({ supplierName: '', category: 'Fournitures', description: '', amountXaf: '', buildingId: '' });
  const [auditDate, setAuditDate] = useState(new Date().toISOString().slice(0, 10));

  const canApprove = hasActionPerm(effectiveRole, 'approve');
  const canNightAudit = hasActionPerm(effectiveRole, 'close_cash');

  const load = async () => {
    const q = selectedBuildingId ? `?buildingId=${selectedBuildingId}` : '';
    const res = await apiFetch(`/api/finance/data${q}`);
    setData(res);
    if (res.buildings?.length > 0 && !expForm.buildingId) {
      setExpForm((f) => ({ ...f, buildingId: String(res.buildings[0].id) }));
    }
  };

  useEffect(() => {
    load();
  }, [selectedBuildingId]);

  const openCashSession = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/finance/cash-sessions/open', {
        method: 'POST',
        body: JSON.stringify({ openingFloatXaf: Number(openFloat) }),
      });
      setMsg('Session de caisse ouverte.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const closeCashSession = async (id: number) => {
    const entry = closeCounts[id] || { counted: '', reason: '' };
    try {
      await apiFetch(`/api/finance/cash-sessions/${id}/close`, {
        method: 'POST',
        body: JSON.stringify({ countedCashXaf: Number(entry.counted), varianceReason: entry.reason }),
      });
      setMsg('Session de caisse clôturée.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const createExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/finance/expenses', { method: 'POST', body: JSON.stringify(expForm) });
      setExpForm((f) => ({ ...f, supplierName: '', description: '', amountXaf: '' }));
      setMsg('Dépense saisie pour approbation.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const decideExpense = async (id: number, status: 'approved' | 'paid' | 'rejected') => {
    await apiFetch(`/api/finance/expenses/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    load();
  };

  const runNightAudit = async () => {
    try {
      await apiFetch('/api/finance/night-audit', {
        method: 'POST',
        body: JSON.stringify({ auditDate }),
      });
      setMsg(`Clôture journalière (Night Audit) validée pour le ${auditDate}.`);
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  if (!data) return <div className="p-6 text-xs text-stone-500">Chargement Finance & Caisses...</div>;

  return (
    <div className="space-y-4">
      <div className="bg-white border border-stone-200 p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['cash', 'Caisses & Écarts'],
              ['payments', 'Encaissements & Factures'],
              ['expenses', 'Dépenses & Achats'],
              ['night_audit', 'Clôture Journalière'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                tab === id ? 'bg-[#870B0B] text-white' : 'bg-stone-100 text-stone-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="text-xs font-semibold text-stone-700 tabular-nums">
          Créances folios ouvertes : <span className="text-[#870B0B]">{formatXaf(data.openReceivablesXaf)}</span>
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

      {tab === 'cash' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 space-y-3">
            {data.cashSessions.map((cs: any) => (
              <div key={cs.id} className="bg-white border border-stone-200 p-4 space-y-2 text-xs">
                <div className="flex justify-between items-center">
                  <span className="font-mono-tabular font-bold text-sm text-stone-900">{cs.sessionCode}</span>
                  <span className="font-bold uppercase text-[#870B0B]">{cs.status}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 tabular-nums text-stone-700">
                  <div>Fond initial : {formatXaf(cs.openingFloatXaf)}</div>
                  <div>Attendu théorique : {formatXaf(cs.expectedCashXaf)}</div>
                  <div>
                    Compté : {cs.countedCashXaf !== null ? formatXaf(cs.countedCashXaf) : 'En cours'} (Écart :{' '}
                    {formatXaf(cs.varianceXaf)})
                  </div>
                </div>
                {cs.status === 'open' && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-stone-100">
                    <input
                      type="number"
                      placeholder="Espèces comptées XAF"
                      value={closeCounts[cs.id]?.counted ?? ''}
                      onChange={(e) =>
                        setCloseCounts({
                          ...closeCounts,
                          [cs.id]: { counted: e.target.value, reason: closeCounts[cs.id]?.reason || '' },
                        })
                      }
                      className="border border-stone-300 px-2.5 py-1.5"
                    />
                    <input
                      placeholder="Motif si écart ≠ 0"
                      value={closeCounts[cs.id]?.reason ?? ''}
                      onChange={(e) =>
                        setCloseCounts({
                          ...closeCounts,
                          [cs.id]: { counted: closeCounts[cs.id]?.counted || '', reason: e.target.value },
                        })
                      }
                      className="border border-stone-300 px-2.5 py-1.5 flex-1"
                    />
                    <button
                      type="button"
                      onClick={() => closeCashSession(cs.id)}
                      className="px-3 py-1.5 bg-[#870B0B] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Clôturer caisse</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={openCashSession} className="lg:col-span-4 bg-white border border-stone-200 p-4 space-y-3 text-xs h-fit">
            <h3 className="font-bold text-stone-900 flex items-center gap-1.5">
              <Landmark className="w-4 h-4 text-[#870B0B]" />
              Ouvrir une caisse
            </h3>
            <label className="block text-stone-600">Fond de caisse initial (FCFA)</label>
            <input
              type="number"
              value={openFloat}
              onChange={(e) => setOpenFloat(e.target.value)}
              className="w-full border border-stone-300 px-2.5 py-2"
              required
            />
            <button type="submit" className="w-full py-2 bg-[#870B0B] text-white font-semibold cursor-pointer">
              Ouvrir la session
            </button>
          </form>
        </div>
      )}

      {tab === 'payments' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-stone-200 p-4 overflow-x-auto">
            <h3 className="text-sm font-bold text-stone-900 mb-3">Journal des règlements</h3>
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-[#FAF8F5] border-b border-stone-200 text-stone-600 uppercase text-[10px]">
                  <th className="p-2">Réf.</th>
                  <th className="p-2">Mode</th>
                  <th className="p-2">Statut</th>
                  <th className="p-2 text-right">Montant</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 tabular-nums">
                {data.payments.map((p: any) => (
                  <tr key={p.id}>
                    <td className="p-2 font-mono-tabular font-semibold">{p.paymentRef}</td>
                    <td className="p-2">{p.method}</td>
                    <td className="p-2 uppercase font-semibold">{p.status}</td>
                    <td className="p-2 text-right font-bold">{formatXaf(p.amountXaf)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-white border border-stone-200 p-4 overflow-x-auto">
            <h3 className="text-sm font-bold text-stone-900 mb-3">Factures & Avoirs émis</h3>
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-[#FAF8F5] border-b border-stone-200 text-stone-600 uppercase text-[10px]">
                  <th className="p-2">N° Pièce</th>
                  <th className="p-2">Type</th>
                  <th className="p-2">Date</th>
                  <th className="p-2 text-right">Total TTC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 tabular-nums">
                {data.invoices.map((inv: any) => (
                  <tr key={inv.id}>
                    <td className="p-2 font-mono-tabular font-semibold">{inv.invoiceNumber}</td>
                    <td className="p-2 uppercase">{inv.docType}</td>
                    <td className="p-2">{formatDateFr(inv.issuedAt)}</td>
                    <td className="p-2 text-right font-bold">{formatXaf(inv.totalTtcXaf)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'expenses' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <div className="lg:col-span-8 bg-white border border-stone-200 divide-y divide-stone-100">
            {data.expenses.map((ex: any) => (
              <div key={ex.id} className="p-3.5 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <div className="font-mono-tabular font-bold text-stone-900">
                    {ex.expenseCode} · {ex.supplierName}
                  </div>
                  <div className="text-stone-600">
                    {ex.category} — {ex.description} ({formatDateFr(ex.expenseDate)})
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-bold tabular-nums">{formatXaf(ex.amountXaf)}</span>
                  <span className="uppercase font-semibold text-[#870B0B]">{ex.status}</span>
                  {canApprove && ex.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => decideExpense(ex.id, 'approved')}
                      className="px-2.5 py-1 bg-emerald-700 text-white font-semibold cursor-pointer"
                    >
                      Approuver
                    </button>
                  )}
                  {canApprove && ex.status === 'approved' && (
                    <button
                      type="button"
                      onClick={() => decideExpense(ex.id, 'paid')}
                      className="px-2.5 py-1 bg-stone-900 text-white font-semibold cursor-pointer"
                    >
                      Marquer payée
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          <form onSubmit={createExpense} className="lg:col-span-4 bg-white border border-stone-200 p-4 space-y-2.5 h-fit">
            <h3 className="font-bold text-stone-900 flex items-center gap-1.5">
              <Receipt className="w-4 h-4 text-[#870B0B]" />
              Saisir une dépense
            </h3>
            <input
              value={expForm.supplierName}
              onChange={(e) => setExpForm({ ...expForm, supplierName: e.target.value })}
              placeholder="Fournisseur / Prestataire"
              className="w-full border border-stone-300 px-2.5 py-2"
              required
            />
            <input
              value={expForm.category}
              onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}
              placeholder="Catégorie"
              className="w-full border border-stone-300 px-2.5 py-2"
            />
            <input
              value={expForm.description}
              onChange={(e) => setExpForm({ ...expForm, description: e.target.value })}
              placeholder="Objet de la dépense"
              className="w-full border border-stone-300 px-2.5 py-2"
              required
            />
            <input
              type="number"
              value={expForm.amountXaf}
              onChange={(e) => setExpForm({ ...expForm, amountXaf: e.target.value })}
              placeholder="Montant TTC XAF"
              className="w-full border border-stone-300 px-2.5 py-2"
              required
            />
            <button type="submit" className="w-full py-2 bg-[#870B0B] text-white font-semibold cursor-pointer">
              Enregistrer dépense
            </button>
          </form>
        </div>
      )}

      {tab === 'night_audit' && (
        <div className="bg-white border border-stone-200 p-4 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-3">
            <div>
              <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                <Moon className="w-4 h-4 text-[#870B0B]" />
                Clôture Journalière (Night Audit)
              </h3>
              <p className="text-stone-600">
                Fige l'occupation, le chiffre d'affaires chambres/POS et les encaissements confirmés de la journée.
              </p>
            </div>
            {canNightAudit && (
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={auditDate}
                  onChange={(e) => setAuditDate(e.target.value)}
                  className="border border-stone-300 px-2.5 py-1.5"
                />
                <button
                  type="button"
                  onClick={runNightAudit}
                  className="px-4 py-1.5 bg-[#870B0B] text-white font-semibold cursor-pointer"
                >
                  Exécuter clôture
                </button>
              </div>
            )}
          </div>

          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-[#FAF8F5] border-b border-stone-200 text-stone-600 uppercase text-[10px]">
                <th className="p-2">Date</th>
                <th className="p-2 text-right">Ch. vendues</th>
                <th className="p-2 text-right">Occupation</th>
                <th className="p-2 text-right">CA Chambres</th>
                <th className="p-2 text-right">CA POS</th>
                <th className="p-2 text-right">Encaissé</th>
                <th className="p-2">Clôturé par</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 tabular-nums">
              {data.nightAudits.map((na: any) => (
                <tr key={na.id}>
                  <td className="p-2 font-mono-tabular font-bold">{na.auditDate}</td>
                  <td className="p-2 text-right">{na.totalRoomsSold}</td>
                  <td className="p-2 text-right">{na.occupancyRatePct}%</td>
                  <td className="p-2 text-right">{formatXaf(na.roomRevenueXaf)}</td>
                  <td className="p-2 text-right">{formatXaf(na.posRevenueXaf)}</td>
                  <td className="p-2 text-right font-bold">{formatXaf(na.confirmedPaymentsXaf)}</td>
                  <td className="p-2">{na.closedByName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
