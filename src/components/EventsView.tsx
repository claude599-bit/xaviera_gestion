import React, { useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, Plus } from 'lucide-react';
import { apiFetch, formatDateFr, formatXaf } from '../lib/api.ts';

interface EventsViewProps {
  selectedBuildingId: number | null;
}

export function EventsView({ selectedBuildingId }: EventsViewProps) {
  const [data, setData] = useState<any>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: '',
    contactName: '',
    contactPhone: '',
    eventType: 'conference',
    buildingId: '',
    spaceId: '',
    startDate: new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 86400000 * 4).toISOString().slice(0, 10),
    expectedGuests: '40',
    quotedTotalXaf: '950000',
  });

  const load = async () => {
    const q = selectedBuildingId ? `?buildingId=${selectedBuildingId}` : '';
    const res = await apiFetch(`/api/events${q}`);
    setData(res);
    if (res.buildings?.length > 0 && !form.buildingId) {
      setForm((f) => ({ ...f, buildingId: String(res.buildings[0].id) }));
    }
  };

  useEffect(() => {
    load();
  }, [selectedBuildingId]);

  const createEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/events', { method: 'POST', body: JSON.stringify(form) });
      setForm((f) => ({ ...f, title: '', contactName: '', contactPhone: '' }));
      setMsg('Devis événementiel créé.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const confirmEvent = async (id: number) => {
    await apiFetch(`/api/events/${id}`, { method: 'PATCH', body: JSON.stringify({ status: 'confirmed' }) });
    setMsg('Événement confirmé — tâches transverses générées pour Salle, F&B et Technique.');
    load();
  };

  const bumpQuote = async (ev: any) => {
    await apiFetch(`/api/events/${ev.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ bumpQuoteVersion: true, quotedTotalXaf: ev.quotedTotalXaf }),
    });
    setMsg(`Devis ${ev.eventCode} passé en version v${ev.quoteVersion + 1}.`);
    load();
  };

  if (!data) return <div className="p-6 text-xs text-stone-500">Chargement Événements & Groupes...</div>;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-8 space-y-3">
        {msg && (
          <div className="bg-amber-50 border border-amber-300 px-4 py-2 text-xs text-amber-900 flex justify-between">
            <span>{msg}</span>
            <button type="button" onClick={() => setMsg(null)} className="font-bold cursor-pointer">
              OK
            </button>
          </div>
        )}
        {data.events.map((ev: any) => (
          <div key={ev.id} className="bg-white border border-stone-200 p-4 space-y-2 text-xs">
            <div className="flex flex-wrap justify-between gap-2">
              <div>
                <span className="font-mono-tabular font-bold text-[#870B0B]">{ev.eventCode}</span>
                <span className="ml-2 font-bold text-sm text-stone-900">{ev.title}</span>
              </div>
              <span className="font-bold uppercase text-stone-800">
                {ev.status} · Devis v{ev.quoteVersion}
              </span>
            </div>
            <div className="text-stone-600">
              Contact : {ev.contactName} ({ev.contactPhone}) · {formatDateFr(ev.startDate)} → {formatDateFr(ev.endDate)}{' '}
              · {ev.expectedGuests} pers.
            </div>
            <div className="bg-[#FAF8F5] border border-stone-200 p-2.5 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div>
                <strong>Mise en place :</strong> {ev.functionSheet?.setupStyle}
              </div>
              <div>
                <strong>AV :</strong> {ev.functionSheet?.avNeeds}
              </div>
              <div>
                <strong>Restauration :</strong> {ev.functionSheet?.cateringNotes}
              </div>
              <div className="tabular-nums">
                <strong>Devis :</strong> {formatXaf(ev.quotedTotalXaf)}
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              {ev.status !== 'confirmed' && ev.status !== 'completed' && (
                <button
                  type="button"
                  onClick={() => confirmEvent(ev.id)}
                  className="px-3 py-1.5 bg-emerald-700 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Confirmer & générer tâches</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => bumpQuote(ev)}
                className="px-3 py-1.5 border border-stone-300 font-semibold cursor-pointer"
              >
                Nouvelle version devis
              </button>
            </div>
          </div>
        ))}
      </div>

      <form onSubmit={createEvent} className="lg:col-span-4 bg-white border border-stone-200 p-4 space-y-2.5 text-xs h-fit">
        <h3 className="font-bold text-stone-900 flex items-center gap-1.5">
          <CalendarClock className="w-4 h-4 text-[#870B0B]" />
          Nouveau dossier événementiel
        </h3>
        <input
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          placeholder="Intitulé (Séminaire, Banquet...)"
          className="w-full border border-stone-300 px-2.5 py-2"
          required
        />
        <input
          value={form.contactName}
          onChange={(e) => setForm({ ...form, contactName: e.target.value })}
          placeholder="Nom du contact"
          className="w-full border border-stone-300 px-2.5 py-2"
          required
        />
        <input
          value={form.contactPhone}
          onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
          placeholder="Téléphone"
          className="w-full border border-stone-300 px-2.5 py-2"
        />
        <select
          value={form.buildingId}
          onChange={(e) => setForm({ ...form, buildingId: e.target.value })}
          className="w-full border border-stone-300 px-2.5 py-2 bg-white"
        >
          {data.buildings.map((b: any) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <select
          value={form.spaceId}
          onChange={(e) => setForm({ ...form, spaceId: e.target.value })}
          className="w-full border border-stone-300 px-2.5 py-2 bg-white"
        >
          <option value="">Salle de conférence / espace...</option>
          {data.spaces.map((s: any) => (
            <option key={s.id} value={s.id}>
              {s.stableCode} — {s.name} ({s.capacity} pers.)
            </option>
          ))}
        </select>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="date"
            value={form.startDate}
            onChange={(e) => setForm({ ...form, startDate: e.target.value })}
            className="border border-stone-300 px-2 py-1.5"
            required
          />
          <input
            type="date"
            value={form.endDate}
            onChange={(e) => setForm({ ...form, endDate: e.target.value })}
            className="border border-stone-300 px-2 py-1.5"
            required
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            value={form.expectedGuests}
            onChange={(e) => setForm({ ...form, expectedGuests: e.target.value })}
            placeholder="Participants"
            className="border border-stone-300 px-2 py-1.5"
          />
          <input
            type="number"
            value={form.quotedTotalXaf}
            onChange={(e) => setForm({ ...form, quotedTotalXaf: e.target.value })}
            placeholder="Devis XAF"
            className="border border-stone-300 px-2 py-1.5"
          />
        </div>
        <button type="submit" className="w-full py-2 bg-[#870B0B] text-white font-semibold inline-flex items-center justify-center gap-1 cursor-pointer">
          <Plus className="w-4 h-4" />
          <span>Créer le devis</span>
        </button>
      </form>
    </div>
  );
}
