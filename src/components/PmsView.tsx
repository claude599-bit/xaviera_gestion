import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  LogIn,
  LogOut,
  FileText,
  CreditCard,
  ArrowLeftRight,
  Printer,
  X,
} from 'lucide-react';
import { apiFetch, formatDateFr, formatXaf, HK_STATUS_LABELS, RES_STATUS_LABELS } from '../lib/api.ts';
import { hasActionPerm, UserRole } from '../shared/rbac.ts';

interface ReservationRow {
  id: number;
  code: string;
  guestId: number;
  guestName: string;
  guestPhone: string;
  companyId: number | null;
  companyName: string | null;
  roomTypeId: number;
  roomTypeName: string;
  spaceId: number | null;
  spaceName: string;
  spaceCode: string | null;
  spaceHkStatus: string | null;
  buildingId: number | null;
  source: string;
  status: string;
  checkInDate: string;
  checkOutDate: string;
  adults: number;
  children: number;
  nightlyRateXaf: number;
  folioId: number | null;
  folioNumber: string | null;
  folioBalanceXaf: number;
  folioTotalXaf: number;
}

interface PmsViewProps {
  effectiveRole: UserRole;
  selectedBuildingId: number | null;
}

export function PmsView({ effectiveRole, selectedBuildingId }: PmsViewProps) {
  const [reservations, setReservations] = useState<ReservationRow[]>([]);
  const [structure, setStructure] = useState<any>(null);
  const [crm, setCrm] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'all' | 'arrivals' | 'in_house' | 'departures' | 'planning'>('all');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Create Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    guestId: '',
    companyId: '',
    roomTypeId: '',
    spaceId: '',
    source: 'direct',
    checkInDate: new Date().toISOString().slice(0, 10),
    checkOutDate: new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10),
    adults: '1',
    nightlyRateXaf: '',
    specialRequests: '',
  });

  // Detail & Folio Drawer
  const [activeRes, setActiveRes] = useState<ReservationRow | null>(null);
  const [folioDetail, setFolioDetail] = useState<any>(null);
  const [checkInSpaceId, setCheckInSpaceId] = useState('');
  const [moveRoomId, setMoveRoomId] = useState('');
  const [moveReason, setMoveReason] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [allowCorpCheckOut, setAllowCorpCheckOut] = useState(false);
  const [lineForm, setLineForm] = useState({
    lineType: 'service',
    description: '',
    quantity: '1',
    unitPriceXaf: '',
    reason: '',
  });
  const [payForm, setPayForm] = useState({
    method: 'cash',
    amountXaf: '',
    externalRef: '',
    status: 'confirmed',
  });
  const [refundForm, setRefundForm] = useState({ amountXaf: '', method: 'cash', reason: '' });
  const [printInvoice, setPrintInvoice] = useState<any>(null);

  const canRefund = hasActionPerm(effectiveRole, 'refund');
  const canCancel = hasActionPerm(effectiveRole, 'cancel');
  const canDiscount = hasActionPerm(effectiveRole, 'discount');

  const loadAll = async () => {
    try {
      setLoading(true);
      const q = selectedBuildingId ? `?buildingId=${selectedBuildingId}` : '';
      const [resRows, structData, crmData] = await Promise.all([
        apiFetch<ReservationRow[]>(`/api/pms/reservations${q}`),
        apiFetch('/api/structure'),
        apiFetch('/api/crm/data').catch(() => ({ guests: [], companies: [] })),
      ]);
      setReservations(resRows);
      setStructure(structData);
      setCrm(crmData);
      if (structData.roomTypes?.length > 0 && !form.roomTypeId) {
        setForm((f) => ({
          ...f,
          roomTypeId: String(structData.roomTypes[0].id),
          nightlyRateXaf: String(structData.roomTypes[0].baseRateXaf),
        }));
      }
      if (crmData.guests?.length > 0 && !form.guestId) {
        setForm((f) => ({ ...f, guestId: String(crmData.guests[0].id) }));
      }
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [selectedBuildingId]);

  const openDetail = async (r: ReservationRow) => {
    setActiveRes(r);
    setCheckInSpaceId(r.spaceId ? String(r.spaceId) : '');
    try {
      const f = await apiFetch(`/api/pms/folios/${r.id}`);
      setFolioDetail(f);
      if (f?.folio?.balanceXaf > 0) {
        setPayForm((p) => ({ ...p, amountXaf: String(f.folio.balanceXaf) }));
      }
    } catch {
      setFolioDetail(null);
    }
  };

  const today = new Date().toISOString().slice(0, 10);

  const filteredRes = useMemo(() => {
    return reservations.filter((r) => {
      if (tab === 'arrivals' && !(r.checkInDate === today && !['cancelled', 'no_show'].includes(r.status))) {
        return false;
      }
      if (tab === 'in_house' && r.status !== 'checked_in') return false;
      if (tab === 'departures' && !(r.checkOutDate === today && ['checked_in', 'checked_out'].includes(r.status))) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${r.code} ${r.guestName} ${r.spaceName} ${r.companyName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [reservations, tab, search, today]);

  const rooms = useMemo(() => {
    if (!structure?.spaces) return [];
    return structure.spaces.filter(
      (s: any) => s.spaceKind === 'room' && s.isActive && (!selectedBuildingId || s.buildingId === selectedBuildingId)
    );
  }, [structure, selectedBuildingId]);

  const planningDays = useMemo(() => {
    const arr: string[] = [];
    for (let i = -1; i < 6; i++) {
      const d = new Date(Date.now() + i * 86400000);
      arr.push(d.toISOString().slice(0, 10));
    }
    return arr;
  }, []);

  const handleCreateReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/pms/reservations', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          guestId: Number(form.guestId),
          companyId: form.companyId ? Number(form.companyId) : null,
          roomTypeId: Number(form.roomTypeId),
          spaceId: form.spaceId ? Number(form.spaceId) : null,
          adults: Number(form.adults),
          nightlyRateXaf: form.nightlyRateXaf ? Number(form.nightlyRateXaf) : undefined,
        }),
      });
      setCreateOpen(false);
      setFeedback({ type: 'ok', text: 'Réservation et folio créés avec contrôle de disponibilité.' });
      loadAll();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message });
    }
  };

  const handleCheckIn = async () => {
    if (!activeRes) return;
    try {
      await apiFetch(`/api/pms/reservations/${activeRes.id}/check-in`, {
        method: 'POST',
        body: JSON.stringify({ spaceId: checkInSpaceId ? Number(checkInSpaceId) : activeRes.spaceId }),
      });
      setFeedback({ type: 'ok', text: `Check-in effectué pour ${activeRes.guestName}.` });
      await loadAll();
      setActiveRes(null);
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message });
    }
  };

  const handleCheckOut = async () => {
    if (!activeRes) return;
    try {
      await apiFetch(`/api/pms/reservations/${activeRes.id}/check-out`, {
        method: 'POST',
        body: JSON.stringify({ allowCorporateBalance: allowCorpCheckOut }),
      });
      setFeedback({
        type: 'ok',
        text: `Check-out effectué : chambre passée à nettoyer et tâche étages générée.`,
      });
      await loadAll();
      setActiveRes(null);
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message });
    }
  };

  const handleMoveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRes || !moveRoomId) return;
    try {
      await apiFetch(`/api/pms/reservations/${activeRes.id}/change-room`, {
        method: 'POST',
        body: JSON.stringify({ newSpaceId: Number(moveRoomId), reason: moveReason }),
      });
      setFeedback({ type: 'ok', text: 'Changement de chambre enregistré et audité.' });
      setMoveReason('');
      await loadAll();
      setActiveRes(null);
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message });
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    if (!activeRes) return;
    try {
      await apiFetch(`/api/pms/reservations/${activeRes.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus, reason: cancelReason }),
      });
      setFeedback({ type: 'ok', text: `Statut dossier mis à jour (${RES_STATUS_LABELS[newStatus] || newStatus}).` });
      setCancelReason('');
      await loadAll();
      setActiveRes(null);
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message });
    }
  };

  const handleAddLine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!folioDetail?.folio) return;
    try {
      await apiFetch(`/api/pms/folios/${folioDetail.folio.id}/lines`, {
        method: 'POST',
        body: JSON.stringify(lineForm),
      });
      setLineForm({ lineType: 'service', description: '', quantity: '1', unitPriceXaf: '', reason: '' });
      const updated = await apiFetch(`/api/pms/folios/${activeRes!.id}`);
      setFolioDetail(updated);
      loadAll();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message });
    }
  };

  const handlePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!folioDetail?.folio) return;
    try {
      await apiFetch(`/api/pms/folios/${folioDetail.folio.id}/payments`, {
        method: 'POST',
        body: JSON.stringify(payForm),
      });
      setFeedback({ type: 'ok', text: 'Règlement enregistré sur le folio.' });
      const updated = await apiFetch(`/api/pms/folios/${activeRes!.id}`);
      setFolioDetail(updated);
      loadAll();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message });
    }
  };

  const handleRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!folioDetail?.folio) return;
    try {
      await apiFetch(`/api/pms/folios/${folioDetail.folio.id}/refund`, {
        method: 'POST',
        body: JSON.stringify(refundForm),
      });
      setRefundForm({ amountXaf: '', method: 'cash', reason: '' });
      const updated = await apiFetch(`/api/pms/folios/${activeRes!.id}`);
      setFolioDetail(updated);
      loadAll();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message });
    }
  };

  const handleIssueInvoice = async (docType: 'invoice' | 'proforma' | 'credit_note') => {
    if (!folioDetail?.folio) return;
    try {
      const inv = await apiFetch(`/api/pms/folios/${folioDetail.folio.id}/invoices`, {
        method: 'POST',
        body: JSON.stringify({ docType }),
      });
      const updated = await apiFetch(`/api/pms/folios/${activeRes!.id}`);
      setFolioDetail(updated);
      setPrintInvoice({ invoice: inv, res: activeRes, folio: updated });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message });
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-stone-200 p-3 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              ['all', 'Toutes'],
              ['arrivals', "Arrivées du jour"],
              ['in_house', 'En séjour'],
              ['departures', 'Départs du jour'],
              ['planning', 'Planning chambres'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                tab === id ? 'bg-[#870B0B] text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher code, client, chambre..."
              className="pl-8 pr-3 py-1.5 text-xs border border-stone-300 bg-[#FAF8F5] w-56"
            />
          </div>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#870B0B] hover:bg-[#680808] text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nouvelle réservation</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-2.5 text-xs border flex items-center justify-between no-print ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="font-bold cursor-pointer">
            Fermer
          </button>
        </div>
      )}

      {/* Printable CGI Art. 150 Invoice Modal */}
      {printInvoice && (
        <div className="bg-white border-2 border-stone-900 p-6 space-y-4">
          <div className="flex items-start justify-between border-b border-stone-300 pb-4">
            <div className="flex items-center gap-3">
              <img
                src="/assets/aistudio/Xaviera_Hotel_Logo_4K_Transparent_f3a25990.png"
                alt="Xaviera Hôtel"
                className="h-12 w-auto object-contain"
              />
              <div>
                <h2 className="text-lg font-extrabold text-stone-900">XAVIERA HÔTEL — YAOUNDÉ</h2>
                <p className="text-xs text-stone-600">
                  {structure?.settings?.legalEntity || 'Entité légale à confirmer'} · NIU :{' '}
                  {structure?.settings?.taxIdNumber || 'À confirmer'}
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-sm font-bold text-[#870B0B] uppercase">{printInvoice.invoice.docType}</p>
              <p className="text-sm font-mono-tabular font-bold">{printInvoice.invoice.invoiceNumber}</p>
              <p className="text-xs text-stone-500">{formatDateFr(printInvoice.invoice.issuedAt)}</p>
            </div>
          </div>

          <div className="text-xs grid grid-cols-2 gap-4">
            <div>
              <p className="font-bold text-stone-500 uppercase">Client / Société</p>
              <p className="font-bold text-stone-900 text-sm">{printInvoice.res.guestName}</p>
              {printInvoice.res.companyName && <p className="text-stone-700">{printInvoice.res.companyName}</p>}
            </div>
            <div className="text-right">
              <p className="font-bold text-stone-500 uppercase">Séjour</p>
              <p className="font-mono-tabular">
                {printInvoice.res.code} · {printInvoice.res.spaceName}
              </p>
              <p>
                {formatDateFr(printInvoice.res.checkInDate)} → {formatDateFr(printInvoice.res.checkOutDate)}
              </p>
            </div>
          </div>

          <table className="w-full text-xs border-t border-b border-stone-300">
            <thead>
              <tr className="border-b border-stone-200 text-stone-600">
                <th className="py-2 text-left">Désignation</th>
                <th className="py-2 text-right">Qté</th>
                <th className="py-2 text-right">PU</th>
                <th className="py-2 text-right">Total TTC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 tabular-nums">
              {printInvoice.folio.lines.map((l: any) => (
                <tr key={l.id}>
                  <td className="py-1.5">{l.description}</td>
                  <td className="py-1.5 text-right">{l.quantity}</td>
                  <td className="py-1.5 text-right">{formatXaf(l.unitPriceXaf)}</td>
                  <td className="py-1.5 text-right font-semibold">{formatXaf(l.totalXaf)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="flex justify-end text-xs">
            <div className="w-64 space-y-1 tabular-nums">
              <div className="flex justify-between">
                <span>Sous-total HT estimé</span>
                <span>{formatXaf(printInvoice.invoice.subtotalHtXaf)}</span>
              </div>
              <div className="flex justify-between">
                <span>TVA (19,25% — à valider comptable)</span>
                <span>{formatXaf(printInvoice.invoice.taxAmountXaf)}</span>
              </div>
              <div className="flex justify-between font-bold text-sm border-t border-stone-300 pt-1">
                <span>Total TTC</span>
                <span>{formatXaf(printInvoice.invoice.totalTtcXaf)}</span>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-stone-500">
            Document conforme au modèle CGI Cameroun Art. 150 (mentions fiscales définitives à valider avec le cabinet
            comptable de Xaviera Hôtel).
          </p>

          <div className="flex gap-2 no-print">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 text-xs font-semibold bg-[#870B0B] text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimer / PDF</span>
            </button>
            <button
              type="button"
              onClick={() => setPrintInvoice(null)}
              className="px-3 py-1.5 text-xs border border-stone-300 cursor-pointer"
            >
              Fermer aperçu
            </button>
          </div>
        </div>
      )}

      {/* PLANNING GRID VIEW */}
      {tab === 'planning' ? (
        <div className="bg-white border border-stone-200 p-4 overflow-x-auto no-print">
          <h3 className="text-sm font-bold text-stone-900 mb-3">Planning occupation chambres (7 jours)</h3>
          <table className="w-full text-xs border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-stone-200 bg-[#FAF8F5]">
                <th className="p-2 text-left w-44">Unité / Chambre</th>
                {planningDays.map((d) => (
                  <th key={d} className={`p-2 text-center font-mono-tabular ${d === today ? 'text-[#870B0B]' : ''}`}>
                    {d.slice(5)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {rooms.map((rm: any) => (
                <tr key={rm.id}>
                  <td className="p-2 font-semibold text-stone-900">
                    <span className="font-mono-tabular">{rm.stableCode}</span> · {rm.name}
                    <div className="text-[10px] font-normal text-stone-500">
                      {HK_STATUS_LABELS[rm.hkStatus] || rm.hkStatus}
                    </div>
                  </td>
                  {planningDays.map((day) => {
                    const match = reservations.find(
                      (r) =>
                        r.spaceId === rm.id &&
                        !['cancelled', 'no_show'].includes(r.status) &&
                        r.checkInDate <= day &&
                        r.checkOutDate > day
                    );
                    if (rm.hkStatus === 'out_of_service') {
                      return (
                        <td key={day} className="p-1 text-center bg-red-50 text-[10px] text-red-700 border border-stone-100">
                          Hors service
                        </td>
                      );
                    }
                    if (!match) {
                      return (
                        <td key={day} className="p-1 text-center text-stone-300 border border-stone-100">
                          ·
                        </td>
                      );
                    }
                    return (
                      <td
                        key={day}
                        onClick={() => openDetail(match)}
                        className={`p-1 text-center border border-white cursor-pointer text-[10px] font-semibold truncate max-w-[110px] ${
                          match.status === 'checked_in'
                            ? 'bg-[#870B0B] text-white'
                            : 'bg-[#DE9433] text-stone-950'
                        }`}
                        title={`${match.code} — ${match.guestName}`}
                      >
                        {match.guestName}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        /* LIST VIEW */
        <div className="bg-white border border-stone-200 overflow-x-auto no-print">
          {loading && reservations.length === 0 ? (
            <p className="p-6 text-xs text-stone-500">Chargement des dossiers PMS...</p>
          ) : (
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-stone-200 bg-[#FAF8F5] text-stone-600 uppercase text-[10px]">
                  <th className="p-3">Dossier</th>
                  <th className="p-3">Client / Société</th>
                  <th className="p-3">Unité</th>
                  <th className="p-3">Dates</th>
                  <th className="p-3">Statut</th>
                  <th className="p-3 text-right">Solde Folio</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredRes.map((r) => (
                  <tr key={r.id} className="hover:bg-[#FAF8F5]">
                    <td className="p-3">
                      <div className="font-mono-tabular font-bold text-stone-900">{r.code}</div>
                      <div className="text-[11px] text-stone-500">{r.source}</div>
                    </td>
                    <td className="p-3">
                      <div className="font-semibold text-stone-900">{r.guestName}</div>
                      {r.companyName && <div className="text-[11px] text-stone-500">{r.companyName}</div>}
                    </td>
                    <td className="p-3">
                      <div className="font-medium text-stone-800">{r.spaceName}</div>
                      <div className="text-[11px] text-stone-500">{r.roomTypeName}</div>
                    </td>
                    <td className="p-3 font-mono-tabular">
                      {formatDateFr(r.checkInDate)} → {formatDateFr(r.checkOutDate)}
                    </td>
                    <td className="p-3 font-semibold text-stone-800">
                      {RES_STATUS_LABELS[r.status] || r.status}
                    </td>
                    <td
                      className={`p-3 text-right font-bold tabular-nums ${
                        r.folioBalanceXaf > 0 ? 'text-[#870B0B]' : 'text-emerald-700'
                      }`}
                    >
                      {formatXaf(r.folioBalanceXaf)}
                    </td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={() => openDetail(r)}
                        className="px-2.5 py-1 text-xs font-semibold border border-stone-300 bg-white hover:bg-stone-50 cursor-pointer"
                      >
                        Ouvrir dossier
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* CREATE RESERVATION MODAL */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-stone-200 max-w-xl w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h3 className="text-sm font-bold text-stone-900">Nouvelle réservation & folio</h3>
              <button type="button" onClick={() => setCreateOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateReservation} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Client</label>
                <select
                  value={form.guestId}
                  onChange={(e) => setForm({ ...form, guestId: e.target.value })}
                  className="w-full border border-stone-300 px-2.5 py-2 bg-white"
                  required
                >
                  {crm?.guests?.map((g: any) => (
                    <option key={g.id} value={g.id}>
                      {g.fullName} ({g.phone || g.email})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Société (optionnel)</label>
                <select
                  value={form.companyId}
                  onChange={(e) => setForm({ ...form, companyId: e.target.value })}
                  className="w-full border border-stone-300 px-2.5 py-2 bg-white"
                >
                  <option value="">Individuel</option>
                  {crm?.companies?.map((c: any) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Canal</label>
                <select
                  value={form.source}
                  onChange={(e) => setForm({ ...form, source: e.target.value })}
                  className="w-full border border-stone-300 px-2.5 py-2 bg-white"
                >
                  <option value="direct">Direct réception</option>
                  <option value="phone">Téléphone</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="corporate">Société / Contrat</option>
                  <option value="walk_in">Passage (Walk-in)</option>
                  <option value="agency">Agence</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Catégorie de chambre</label>
                <select
                  value={form.roomTypeId}
                  onChange={(e) => {
                    const rt = structure?.roomTypes?.find((r: any) => r.id === Number(e.target.value));
                    setForm({
                      ...form,
                      roomTypeId: e.target.value,
                      nightlyRateXaf: rt ? String(rt.baseRateXaf) : form.nightlyRateXaf,
                    });
                  }}
                  className="w-full border border-stone-300 px-2.5 py-2 bg-white"
                  required
                >
                  {structure?.roomTypes?.map((rt: any) => (
                    <option key={rt.id} value={rt.id}>
                      {rt.name} ({formatXaf(rt.baseRateXaf)}/nuit)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Unité / Chambre (optionnel)</label>
                <select
                  value={form.spaceId}
                  onChange={(e) => setForm({ ...form, spaceId: e.target.value })}
                  className="w-full border border-stone-300 px-2.5 py-2 bg-white"
                >
                  <option value="">Attribution au check-in</option>
                  {rooms.map((rm: any) => (
                    <option key={rm.id} value={rm.id}>
                      {rm.stableCode} — {rm.name} ({HK_STATUS_LABELS[rm.hkStatus] || rm.hkStatus})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Date d'arrivée</label>
                <input
                  type="date"
                  value={form.checkInDate}
                  onChange={(e) => setForm({ ...form, checkInDate: e.target.value })}
                  className="w-full border border-stone-300 px-2.5 py-2"
                  required
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Date de départ</label>
                <input
                  type="date"
                  value={form.checkOutDate}
                  onChange={(e) => setForm({ ...form, checkOutDate: e.target.value })}
                  className="w-full border border-stone-300 px-2.5 py-2"
                  required
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Tarif nuitée (FCFA — exemple non validé)</label>
                <input
                  type="number"
                  value={form.nightlyRateXaf}
                  onChange={(e) => setForm({ ...form, nightlyRateXaf: e.target.value })}
                  className="w-full border border-stone-300 px-2.5 py-2"
                  required
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Adultes</label>
                <input
                  type="number"
                  min={1}
                  value={form.adults}
                  onChange={(e) => setForm({ ...form, adults: e.target.value })}
                  className="w-full border border-stone-300 px-2.5 py-2"
                />
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 border border-stone-300 cursor-pointer"
                >
                  Annuler
                </button>
                <button type="submit" className="px-4 py-2 bg-[#870B0B] text-white font-semibold cursor-pointer">
                  Confirmer la réservation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DETAIL / FOLIO DRAWER */}
      {activeRes && (
        <div className="fixed inset-0 z-50 bg-black/40 flex justify-end no-print">
          <div className="bg-white w-full max-w-2xl h-full overflow-y-auto p-5 space-y-5 border-l border-stone-200">
            <div className="flex items-start justify-between border-b border-stone-200 pb-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-[#870B0B]">{activeRes.code}</p>
                <h3 className="text-lg font-bold text-stone-900">{activeRes.guestName}</h3>
                <p className="text-xs text-stone-600">
                  {formatDateFr(activeRes.checkInDate)} → {formatDateFr(activeRes.checkOutDate)} ·{' '}
                  {RES_STATUS_LABELS[activeRes.status] || activeRes.status}
                </p>
              </div>
              <button type="button" onClick={() => setActiveRes(null)} className="p-1 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Stay Lifecycle Actions */}
            <div className="bg-[#FAF8F5] border border-stone-200 p-4 space-y-3 text-xs">
              <p className="font-bold text-stone-900 uppercase tracking-wider text-[11px]">
                Opérations de réception
              </p>

              {['confirmed', 'guaranteed', 'prepaid', 'option'].includes(activeRes.status) && (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={checkInSpaceId}
                    onChange={(e) => setCheckInSpaceId(e.target.value)}
                    className="border border-stone-300 bg-white px-2.5 py-1.5"
                  >
                    <option value="">Attribuer une chambre prête...</option>
                    {rooms.map((rm: any) => (
                      <option key={rm.id} value={rm.id}>
                        {rm.stableCode} — {rm.name} ({HK_STATUS_LABELS[rm.hkStatus]})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleCheckIn}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 text-white font-semibold cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Effectuer Check-in</span>
                  </button>
                </div>
              )}

              {activeRes.status === 'checked_in' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 text-stone-700">
                      <input
                        type="checkbox"
                        checked={allowCorpCheckOut}
                        onChange={(e) => setAllowCorpCheckOut(e.target.checked)}
                      />
                      <span>Report facture société (si solde &gt; 0)</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleCheckOut}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#870B0B] text-white font-semibold cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Effectuer Check-out</span>
                    </button>
                  </div>

                  <form onSubmit={handleMoveRoom} className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-200">
                    <select
                      value={moveRoomId}
                      onChange={(e) => setMoveRoomId(e.target.value)}
                      className="border border-stone-300 bg-white px-2 py-1"
                      required
                    >
                      <option value="">Déloger / changer chambre...</option>
                      {rooms
                        .filter((rm: any) => rm.id !== activeRes.spaceId)
                        .map((rm: any) => (
                          <option key={rm.id} value={rm.id}>
                            {rm.stableCode} — {rm.name}
                          </option>
                        ))}
                    </select>
                    <input
                      value={moveReason}
                      onChange={(e) => setMoveReason(e.target.value)}
                      placeholder="Motif obligatoire"
                      className="border border-stone-300 bg-white px-2 py-1 flex-1"
                      required
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-stone-800 text-white font-semibold cursor-pointer"
                    >
                      <ArrowLeftRight className="w-3 h-3" />
                      <span>Changer</span>
                    </button>
                  </form>
                </div>
              )}

              {canCancel && !['checked_out', 'cancelled', 'no_show'].includes(activeRes.status) && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-200">
                  <input
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Motif écrit obligatoire (annulation / no-show)"
                    className="border border-stone-300 bg-white px-2 py-1 flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => handleStatusChange('cancelled')}
                    className="px-2.5 py-1 bg-red-700 text-white font-semibold cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStatusChange('no_show')}
                    className="px-2.5 py-1 bg-stone-700 text-white font-semibold cursor-pointer"
                  >
                    No-show
                  </button>
                </div>
              )}
            </div>

            {/* Folio & Billing */}
            {folioDetail && (
              <div className="space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-2">
                  <div>
                    <h4 className="font-bold text-sm text-stone-900 font-mono-tabular">
                      {folioDetail.folio.folioNumber}
                    </h4>
                    <p className="text-stone-600 tabular-nums">
                      Total : {formatXaf(folioDetail.folio.totalChargesXaf)} · Payé :{' '}
                      {formatXaf(folioDetail.folio.totalPaymentsXaf)} · Solde :{' '}
                      <strong className="text-[#870B0B]">{formatXaf(folioDetail.folio.balanceXaf)}</strong>
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleIssueInvoice('proforma')}
                      className="px-2.5 py-1 border border-stone-300 font-semibold cursor-pointer"
                    >
                      Proforma
                    </button>
                    <button
                      type="button"
                      onClick={() => handleIssueInvoice('invoice')}
                      className="px-2.5 py-1 bg-[#870B0B] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Facture CGI</span>
                    </button>
                  </div>
                </div>

                {/* Lines table */}
                <table className="w-full text-xs border border-stone-200">
                  <thead>
                    <tr className="bg-[#FAF8F5] border-b border-stone-200 text-stone-600">
                      <th className="p-2 text-left">Prestation</th>
                      <th className="p-2 text-right">Qté</th>
                      <th className="p-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 tabular-nums">
                    {folioDetail.lines.map((l: any) => (
                      <tr key={l.id}>
                        <td className="p-2">
                          <div className="font-medium text-stone-900">{l.description}</div>
                          <div className="text-[10px] text-stone-500">
                            {l.lineType} · {l.sourceModule}
                          </div>
                        </td>
                        <td className="p-2 text-right">{l.quantity}</td>
                        <td className="p-2 text-right font-semibold">{formatXaf(l.totalXaf)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Add line */}
                <form onSubmit={handleAddLine} className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#FAF8F5] p-3 border border-stone-200">
                  <select
                    value={lineForm.lineType}
                    onChange={(e) => setLineForm({ ...lineForm, lineType: e.target.value })}
                    className="border border-stone-300 bg-white px-2 py-1.5"
                  >
                    <option value="service">Service / Extra</option>
                    <option value="pos">F&B / Minibar</option>
                    {canDiscount && <option value="discount">Remise (motif requis)</option>}
                    {canDiscount && <option value="adjustment">Ajustement (motif requis)</option>}
                  </select>
                  <input
                    value={lineForm.description}
                    onChange={(e) => setLineForm({ ...lineForm, description: e.target.value })}
                    placeholder="Libellé"
                    className="border border-stone-300 bg-white px-2 py-1.5 sm:col-span-2"
                    required
                  />
                  <input
                    type="number"
                    value={lineForm.unitPriceXaf}
                    onChange={(e) => setLineForm({ ...lineForm, unitPriceXaf: e.target.value })}
                    placeholder="Montant XAF"
                    className="border border-stone-300 bg-white px-2 py-1.5"
                    required
                  />
                  {['discount', 'adjustment'].includes(lineForm.lineType) && (
                    <input
                      value={lineForm.reason}
                      onChange={(e) => setLineForm({ ...lineForm, reason: e.target.value })}
                      placeholder="Motif obligatoire"
                      className="border border-stone-300 bg-white px-2 py-1.5 col-span-2 sm:col-span-3"
                      required
                    />
                  )}
                  <button
                    type="submit"
                    className="px-3 py-1.5 bg-stone-900 text-white font-semibold cursor-pointer"
                  >
                    Imputer
                  </button>
                </form>

                {/* Payment Form */}
                <form onSubmit={handlePayment} className="bg-[#FAF8F5] p-3 border border-stone-200 space-y-2">
                  <p className="font-bold text-stone-900 flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-[#870B0B]" />
                    Encaisser un règlement
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <select
                      value={payForm.method}
                      onChange={(e) => setPayForm({ ...payForm, method: e.target.value })}
                      className="border border-stone-300 bg-white px-2 py-1.5"
                    >
                      <option value="cash">Espèces (XAF)</option>
                      <option value="mtn_momo">MTN MoMo (réf. requise)</option>
                      <option value="orange_money">Orange Money (réf. requise)</option>
                      <option value="card">Carte bancaire (réf. requise)</option>
                      <option value="bank_transfer">Virement bancaire</option>
                    </select>
                    <input
                      type="number"
                      value={payForm.amountXaf}
                      onChange={(e) => setPayForm({ ...payForm, amountXaf: e.target.value })}
                      placeholder="Montant XAF"
                      className="border border-stone-300 bg-white px-2 py-1.5"
                      required
                    />
                    <input
                      value={payForm.externalRef}
                      onChange={(e) => setPayForm({ ...payForm, externalRef: e.target.value })}
                      placeholder="Réf. transaction / reçu"
                      className="border border-stone-300 bg-white px-2 py-1.5"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 bg-[#870B0B] text-white font-semibold cursor-pointer"
                    >
                      Enregistrer
                    </button>
                  </div>
                </form>

                {canRefund && (
                  <form onSubmit={handleRefund} className="bg-red-50/50 p-3 border border-red-200 grid grid-cols-3 gap-2">
                    <input
                      type="number"
                      value={refundForm.amountXaf}
                      onChange={(e) => setRefundForm({ ...refundForm, amountXaf: e.target.value })}
                      placeholder="Remboursement XAF"
                      className="border border-stone-300 bg-white px-2 py-1.5"
                      required
                    />
                    <input
                      value={refundForm.reason}
                      onChange={(e) => setRefundForm({ ...refundForm, reason: e.target.value })}
                      placeholder="Motif obligatoire"
                      className="border border-stone-300 bg-white px-2 py-1.5"
                      required
                    />
                    <button type="submit" className="px-3 py-1.5 bg-red-800 text-white font-semibold cursor-pointer">
                      Rembourser
                    </button>
                  </form>
                )}

                {folioDetail.payments.length > 0 && (
                  <div className="space-y-1">
                    <p className="font-bold text-stone-700">Paiements enregistrés</p>
                    {folioDetail.payments.map((p: any) => (
                      <div key={p.id} className="flex justify-between py-1 border-b border-stone-100 tabular-nums">
                        <span>
                          {p.paymentRef} · {p.method} ({p.status}) {p.externalRef ? `· ${p.externalRef}` : ''}
                        </span>
                        <span className="font-semibold">{formatXaf(p.amountXaf)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
