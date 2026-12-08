import React, { useEffect, useState } from 'react';
import { ShieldAlert, Briefcase, MessageSquareText, BookOpen, CheckSquare } from 'lucide-react';
import { apiFetch, formatDateFr } from '../lib/api.ts';

interface SecurityCommsViewProps {
  selectedBuildingId: number | null;
}

export function SecurityCommsView({ selectedBuildingId }: SecurityCommsViewProps) {
  const [data, setData] = useState<any>(null);
  const [tab, setTab] = useState<'incidents' | 'lost' | 'handovers' | 'tasks' | 'sops'>('incidents');
  const [msg, setMsg] = useState<string | null>(null);

  const [incForm, setIncForm] = useState({
    title: '',
    category: 'security',
    severity: 'medium',
    isConfidential: false,
    buildingId: '',
    description: '',
  });
  const [lostForm, setLostForm] = useState({ description: '', storageLocation: 'Coffre Réception', buildingId: '' });
  const [handForm, setHandForm] = useState({ shiftName: 'Matin', summary: '', openIssues: '', buildingId: '' });
  const [taskForm, setTaskForm] = useState({ title: '', assignedToName: 'Réception', priority: 'normal' });

  const load = async () => {
    const q = selectedBuildingId ? `?buildingId=${selectedBuildingId}` : '';
    const res = await apiFetch(`/api/security-comms/data${q}`);
    setData(res);
    if (res.buildings?.length > 0 && !incForm.buildingId) {
      const bId = String(res.buildings[0].id);
      setIncForm((f) => ({ ...f, buildingId: bId }));
      setLostForm((f) => ({ ...f, buildingId: bId }));
      setHandForm((f) => ({ ...f, buildingId: bId }));
    }
  };

  useEffect(() => {
    load();
  }, [selectedBuildingId]);

  const submitIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/incidents', { method: 'POST', body: JSON.stringify(incForm) });
      setIncForm((f) => ({ ...f, title: '', description: '', isConfidential: false }));
      setMsg('Incident enregistré.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const submitLost = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/lost-items', { method: 'POST', body: JSON.stringify(lostForm) });
      setLostForm((f) => ({ ...f, description: '' }));
      setMsg('Objet trouvé enregistré.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const returnLost = async (id: number) => {
    const claimantName = window.prompt('Nom du bénéficiaire (pièce d’identité vérifiée) :');
    if (!claimantName) return;
    try {
      await apiFetch(`/api/lost-items/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'returned', claimantName, claimantIdVerified: true }),
      });
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const submitHandover = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/handovers', { method: 'POST', body: JSON.stringify(handForm) });
      setHandForm((f) => ({ ...f, summary: '', openIssues: '' }));
      setMsg('Note de passation publiée.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const ackHandover = async (id: number) => {
    await apiFetch(`/api/handovers/${id}/ack`, { method: 'POST' });
    load();
  };

  const submitTask = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/tasks', { method: 'POST', body: JSON.stringify(taskForm) });
    setTaskForm({ title: '', assignedToName: 'Réception', priority: 'normal' });
    load();
  };

  const updateTask = async (id: number, status: string) => {
    await apiFetch(`/api/tasks/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    load();
  };

  if (!data) return <div className="p-6 text-xs text-stone-500">Chargement Sécurité & Consignes...</div>;

  return (
    <div className="space-y-4">
      <div className="bg-white border border-stone-200 p-3 flex flex-wrap gap-1.5">
        {(
          [
            ['incidents', `Incidents (${data.incidents.length})`],
            ['lost', `Objets trouvés (${data.lostItems.length})`],
            ['handovers', `Passations (${data.handovers.length})`],
            ['tasks', `Tâches internes (${data.tasks.length})`],
            ['sops', `Procédures SOP (${data.procedures.length})`],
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

      {msg && (
        <div className="bg-amber-50 border border-amber-300 px-4 py-2 text-xs text-amber-900 flex justify-between">
          <span>{msg}</span>
          <button type="button" onClick={() => setMsg(null)} className="font-bold cursor-pointer">
            OK
          </button>
        </div>
      )}

      {tab === 'incidents' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <div className="lg:col-span-8 space-y-2.5">
            {data.incidents.map((inc: any) => (
              <div key={inc.id} className="bg-white border border-stone-200 p-4 space-y-1">
                <div className="flex justify-between">
                  <span className="font-mono-tabular font-bold text-[#870B0B]">
                    {inc.incidentCode} · {inc.title}
                  </span>
                  <span className="font-bold uppercase">
                    {inc.severity} {inc.isConfidential ? '· CONFIDENTIEL' : ''}
                  </span>
                </div>
                <p className="text-stone-700">{inc.description}</p>
                <p className="text-stone-500">Déclaré par {inc.reportedByName} · Statut : {inc.status}</p>
              </div>
            ))}
          </div>
          <form onSubmit={submitIncident} className="lg:col-span-4 bg-white border border-stone-200 p-4 space-y-2.5 h-fit">
            <h3 className="font-bold text-stone-900 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-[#870B0B]" />
              Déclarer un incident
            </h3>
            <input
              value={incForm.title}
              onChange={(e) => setIncForm({ ...incForm, title: e.target.value })}
              placeholder="Titre synthétique"
              className="w-full border border-stone-300 px-2.5 py-2"
              required
            />
            <select
              value={incForm.severity}
              onChange={(e) => setIncForm({ ...incForm, severity: e.target.value })}
              className="w-full border border-stone-300 px-2.5 py-2 bg-white"
            >
              <option value="low">Gravité faible</option>
              <option value="medium">Moyenne</option>
              <option value="high">Haute</option>
              <option value="critical">Critique</option>
            </select>
            <label className="flex items-center gap-2 text-stone-700">
              <input
                type="checkbox"
                checked={incForm.isConfidential}
                onChange={(e) => setIncForm({ ...incForm, isConfidential: e.target.checked })}
              />
              <span>Incident confidentiel (Direction / Sécurité)</span>
            </label>
            <textarea
              value={incForm.description}
              onChange={(e) => setIncForm({ ...incForm, description: e.target.value })}
              placeholder="Faits constatés..."
              className="w-full border border-stone-300 px-2.5 py-2 h-20"
              required
            />
            <button type="submit" className="w-full py-2 bg-[#870B0B] text-white font-semibold cursor-pointer">
              Enregistrer incident
            </button>
          </form>
        </div>
      )}

      {tab === 'lost' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <div className="lg:col-span-8 bg-white border border-stone-200 divide-y divide-stone-100">
            {data.lostItems.map((l: any) => (
              <div key={l.id} className="p-4 flex justify-between items-center gap-2">
                <div>
                  <div className="font-mono-tabular font-bold text-stone-900">
                    {l.itemCode} · {l.description}
                  </div>
                  <div className="text-stone-600">
                    Dépôt : {l.storageLocation} · Trouvé par : {l.foundByName} · Statut : <strong>{l.status}</strong>
                  </div>
                </div>
                {l.status === 'stored' && (
                  <button
                    type="button"
                    onClick={() => returnLost(l.id)}
                    className="px-3 py-1.5 bg-emerald-700 text-white font-semibold cursor-pointer"
                  >
                    Restituer (avec pièce ID)
                  </button>
                )}
              </div>
            ))}
          </div>
          <form onSubmit={submitLost} className="lg:col-span-4 bg-white border border-stone-200 p-4 space-y-2.5 h-fit">
            <h3 className="font-bold text-stone-900 flex items-center gap-1.5">
              <Briefcase className="w-4 h-4 text-[#870B0B]" />
              Enregistrer objet trouvé
            </h3>
            <input
              value={lostForm.description}
              onChange={(e) => setLostForm({ ...lostForm, description: e.target.value })}
              placeholder="Description précise de l'objet"
              className="w-full border border-stone-300 px-2.5 py-2"
              required
            />
            <input
              value={lostForm.storageLocation}
              onChange={(e) => setLostForm({ ...lostForm, storageLocation: e.target.value })}
              placeholder="Lieu de conservation"
              className="w-full border border-stone-300 px-2.5 py-2"
            />
            <button type="submit" className="w-full py-2 bg-[#870B0B] text-white font-semibold cursor-pointer">
              Enregistrer au registre
            </button>
          </form>
        </div>
      )}

      {tab === 'handovers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <div className="lg:col-span-8 space-y-3">
            {data.handovers.map((h: any) => (
              <div key={h.id} className="bg-white border border-stone-200 p-4 space-y-1.5">
                <div className="flex justify-between">
                  <span className="font-bold text-stone-900">
                    Shift {h.shiftName} · {formatDateFr(h.shiftDate)} ({h.createdByName})
                  </span>
                  {h.acknowledgedByName ? (
                    <span className="text-emerald-700 font-semibold">Lu par {h.acknowledgedByName}</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => ackHandover(h.id)}
                      className="px-2.5 py-1 bg-[#870B0B] text-white font-semibold cursor-pointer"
                    >
                      Accuser réception
                    </button>
                  )}
                </div>
                <p className="text-stone-800">{h.summary}</p>
                {h.openIssues && <p className="text-amber-800">Points ouverts : {h.openIssues}</p>}
              </div>
            ))}
          </div>
          <form onSubmit={submitHandover} className="lg:col-span-4 bg-white border border-stone-200 p-4 space-y-2.5 h-fit">
            <h3 className="font-bold text-stone-900 flex items-center gap-1.5">
              <MessageSquareText className="w-4 h-4 text-[#870B0B]" />
              Rédiger une passation
            </h3>
            <select
              value={handForm.shiftName}
              onChange={(e) => setHandForm({ ...handForm, shiftName: e.target.value })}
              className="w-full border border-stone-300 px-2.5 py-2 bg-white"
            >
              <option value="Matin">Équipe Matin</option>
              <option value="Après-midi">Équipe Après-midi</option>
              <option value="Nuit">Équipe Nuit</option>
            </select>
            <textarea
              value={handForm.summary}
              onChange={(e) => setHandForm({ ...handForm, summary: e.target.value })}
              placeholder="Consignes & résumé de poste..."
              className="w-full border border-stone-300 px-2.5 py-2 h-24"
              required
            />
            <input
              value={handForm.openIssues}
              onChange={(e) => setHandForm({ ...handForm, openIssues: e.target.value })}
              placeholder="Points de vigilance à suivre"
              className="w-full border border-stone-300 px-2.5 py-2"
            />
            <button type="submit" className="w-full py-2 bg-[#870B0B] text-white font-semibold cursor-pointer">
              Publier la passation
            </button>
          </form>
        </div>
      )}

      {tab === 'tasks' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <div className="lg:col-span-8 bg-white border border-stone-200 divide-y divide-stone-100">
            {data.tasks.map((t: any) => (
              <div key={t.id} className="p-3.5 flex justify-between items-center gap-2">
                <div>
                  <div className="font-bold text-stone-900">{t.title}</div>
                  <div className="text-stone-600">
                    {t.assignedToName} · Priorité : {t.priority} · Statut : {t.status}
                  </div>
                </div>
                {t.status !== 'done' && (
                  <button
                    type="button"
                    onClick={() => updateTask(t.id, 'done')}
                    className="px-3 py-1 bg-emerald-700 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CheckSquare className="w-3.5 h-3.5" />
                    <span>Terminer</span>
                  </button>
                )}
              </div>
            ))}
          </div>
          <form onSubmit={submitTask} className="lg:col-span-4 bg-white border border-stone-200 p-4 space-y-2.5 h-fit">
            <h3 className="font-bold text-stone-900">Nouvelle tâche interne</h3>
            <input
              value={taskForm.title}
              onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
              placeholder="Intitulé de la tâche"
              className="w-full border border-stone-300 px-2.5 py-2"
              required
            />
            <input
              value={taskForm.assignedToName}
              onChange={(e) => setTaskForm({ ...taskForm, assignedToName: e.target.value })}
              placeholder="Service / Responsable"
              className="w-full border border-stone-300 px-2.5 py-2"
            />
            <button type="submit" className="w-full py-2 bg-[#870B0B] text-white font-semibold cursor-pointer">
              Assigner tâche
            </button>
          </form>
        </div>
      )}

      {tab === 'sops' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {data.procedures.map((p: any) => (
            <div key={p.id} className="bg-white border border-stone-200 p-4 space-y-2">
              <div className="flex justify-between items-center border-b border-stone-200 pb-2">
                <span className="font-bold text-stone-900 flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-[#870B0B]" />
                  {p.code} — {p.title}
                </span>
                <span className="font-mono-tabular text-stone-500">v{p.version}</span>
              </div>
              <p className="text-stone-700 leading-relaxed">{p.content}</p>
              <p className="text-[11px] text-stone-500">
                Responsable : {p.ownerName} · Effet : {formatDateFr(p.effectiveDate)}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
