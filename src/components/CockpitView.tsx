import { useEffect, useState } from 'react';
import {
  BedDouble,
  TrendingUp,
  Wallet,
  AlertTriangle,
  Sparkles,
  Wrench,
  PackageX,
  Users,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { apiFetch, formatXaf, HK_STATUS_LABELS } from '../lib/api.ts';
import { AppModule } from '../shared/rbac.ts';

interface CockpitData {
  kpis: {
    occupancyPct: number;
    occupiedCount: number;
    sellableCount: number;
    totalRoomsCount: number;
    adrXaf: number;
    revParXaf: number;
    totalChargesXaf: number;
    confirmedPaymentsXaf: number;
    receivablesXaf: number;
    arrivalsTodayCount: number;
    departuresTodayCount: number;
    inHouseCount: number;
    openWorkOrdersCount: number;
    openHkTasksCount: number;
    criticalStockCount: number;
    staffScheduledToday: number;
    staffPresentToday: number;
    openTasksCount: number;
  };
  byBuilding: Array<{
    id: number;
    code: string;
    name: string;
    status: string;
    totalRooms: number;
    occupiedRooms: number;
    readyRooms: number;
    dirtyRooms: number;
    outOfServiceRooms: number;
    openWorkOrders: number;
    occupancyPct: number;
  }>;
  roomStatusBreakdown: Record<string, number>;
  criticalStockItems: Array<{ id: number; sku: string; name: string; unit: string; totalQty: number; minThreshold: number }>;
  openWorkOrders: Array<{ id: number; ticketCode: string; priority: string; description: string; status: string }>;
  alerts: Array<{
    id: number;
    severity: string;
    title: string;
    message: string;
    recommendedAction: string;
    linkedModule: string;
  }>;
}

interface CockpitViewProps {
  selectedBuildingId: number | null;
  onSelectBuildingId: (id: number | null) => void;
  onNavigateModule: (mod: AppModule) => void;
}

export function CockpitView({
  selectedBuildingId,
  onSelectBuildingId,
  onNavigateModule,
}: CockpitViewProps) {
  const [data, setData] = useState<CockpitData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      setLoading(true);
      const q = selectedBuildingId ? `?buildingId=${selectedBuildingId}` : '';
      const res = await apiFetch<CockpitData>(`/api/cockpit${q}`);
      setData(res);
      setError(null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [selectedBuildingId]);

  if (loading && !data) {
    return <div className="p-8 text-sm text-stone-600">Calcul des indicateurs de direction...</div>;
  }
  if (error && !data) {
    return <div className="p-6 bg-red-50 border border-red-200 text-sm text-red-800">{error}</div>;
  }
  if (!data) return null;

  const { kpis } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#870B0B]">
            Synthèse exécutive temps réel
          </p>
          <p className="text-xs text-stone-600 mt-0.5">
            Indicateurs consolidés sur le périmètre sélectionné — cliquez sur une carte ou alerte pour agir.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white border border-stone-300 hover:bg-stone-50 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Actualiser</span>
        </button>
      </div>

      {/* Primary KPI Grid (10 KPIs cleanly organized) */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
        <div
          onClick={() => onNavigateModule('pms')}
          className="bg-white border border-stone-200 p-4 hover:border-[#870B0B] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-[11px] font-bold uppercase tracking-wider">Occupation</span>
            <BedDouble className="w-4 h-4 text-[#870B0B]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-stone-900 tabular-nums">{kpis.occupancyPct}%</div>
          <div className="text-[11px] text-stone-600 tabular-nums mt-0.5">
            {kpis.occupiedCount} / {kpis.sellableCount} vendables ({kpis.totalRoomsCount} total)
          </div>
        </div>

        <div
          onClick={() => onNavigateModule('reports')}
          className="bg-white border border-stone-200 p-4 hover:border-[#870B0B] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-[11px] font-bold uppercase tracking-wider">ADR / RevPAR</span>
            <TrendingUp className="w-4 h-4 text-[#DE9433]" />
          </div>
          <div className="mt-2 text-lg font-extrabold text-stone-900 tabular-nums">{formatXaf(kpis.adrXaf)}</div>
          <div className="text-[11px] text-stone-600 tabular-nums mt-0.5">
            RevPAR : {formatXaf(kpis.revParXaf)}
          </div>
        </div>

        <div
          onClick={() => onNavigateModule('finance')}
          className="bg-white border border-stone-200 p-4 hover:border-[#870B0B] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-[11px] font-bold uppercase tracking-wider">Encaissements</span>
            <Wallet className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="mt-2 text-lg font-extrabold text-stone-900 tabular-nums">
            {formatXaf(kpis.confirmedPaymentsXaf)}
          </div>
          <div className="text-[11px] text-stone-600 tabular-nums mt-0.5">
            À recouvrer : {formatXaf(kpis.receivablesXaf)}
          </div>
        </div>

        <div
          onClick={() => onNavigateModule('pms')}
          className="bg-white border border-stone-200 p-4 hover:border-[#870B0B] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-[11px] font-bold uppercase tracking-wider">Mouvements Jour</span>
            <Users className="w-4 h-4 text-[#870B0B]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-stone-900 tabular-nums">
            {kpis.arrivalsTodayCount} / {kpis.departuresTodayCount}
          </div>
          <div className="text-[11px] text-stone-600 tabular-nums mt-0.5">
            Arrivées / Départs · {kpis.inHouseCount} en séjour
          </div>
        </div>

        <div
          onClick={() => onNavigateModule('housekeeping')}
          className="bg-white border border-stone-200 p-4 hover:border-[#870B0B] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-[11px] font-bold uppercase tracking-wider">Terrain & Alertes</span>
            <Sparkles className="w-4 h-4 text-[#DE9433]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-stone-900 tabular-nums">
            {kpis.openHkTasksCount} / {kpis.openWorkOrdersCount}
          </div>
          <div className="text-[11px] text-stone-600 tabular-nums mt-0.5">
            Étages ouverts / Tickets tech · {kpis.criticalStockCount} stocks bas
          </div>
        </div>
      </div>

      {/* Building Comparison + Room Status Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white border border-stone-200 p-4">
          <div className="flex items-center justify-between pb-3 border-b border-stone-200">
            <h2 className="text-sm font-bold text-stone-900">Comparatif par bâtiment</h2>
            <button
              type="button"
              onClick={() => onNavigateModule('campus')}
              className="text-xs font-semibold text-[#870B0B] inline-flex items-center gap-1 hover:underline cursor-pointer"
            >
              <span>Ouvrir Campus 3D</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto mt-3">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-stone-200 text-stone-500 uppercase text-[10px]">
                  <th className="py-2 pr-3">Bâtiment</th>
                  <th className="py-2 px-2 text-right">Chambres</th>
                  <th className="py-2 px-2 text-right">Occupées</th>
                  <th className="py-2 px-2 text-right">Prêtes</th>
                  <th className="py-2 px-2 text-right">Sales</th>
                  <th className="py-2 px-2 text-right">HS</th>
                  <th className="py-2 pl-2 text-right">Tickets</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 tabular-nums">
                {data.byBuilding.map((b) => (
                  <tr
                    key={b.id}
                    onClick={() => onSelectBuildingId(selectedBuildingId === b.id ? null : b.id)}
                    className={`cursor-pointer hover:bg-[#FAF8F5] ${
                      selectedBuildingId === b.id ? 'bg-[#FAF8F5] font-semibold' : ''
                    }`}
                  >
                    <td className="py-2.5 pr-3">
                      <div className="font-bold text-stone-900">{b.name}</div>
                      <div className="text-[11px] text-stone-500">{b.code}</div>
                    </td>
                    <td className="py-2.5 px-2 text-right">{b.totalRooms}</td>
                    <td className="py-2.5 px-2 text-right font-semibold text-[#870B0B]">
                      {b.occupiedRooms} ({b.occupancyPct}%)
                    </td>
                    <td className="py-2.5 px-2 text-right text-emerald-700">{b.readyRooms}</td>
                    <td className="py-2.5 px-2 text-right text-amber-700">{b.dirtyRooms}</td>
                    <td className="py-2.5 px-2 text-right text-red-700">{b.outOfServiceRooms}</td>
                    <td className="py-2.5 pl-2 text-right">{b.openWorkOrders}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-stone-200 p-4">
          <h2 className="text-sm font-bold text-stone-900 pb-3 border-b border-stone-200">
            Répartition du parc chambres
          </h2>
          <div className="grid grid-cols-2 gap-2.5 mt-3">
            {Object.entries(data.roomStatusBreakdown).map(([key, count]) => (
              <div key={key} className="bg-[#FAF8F5] border border-stone-200 p-2.5 flex items-center justify-between">
                <span className="text-xs text-stone-700">{HK_STATUS_LABELS[key] || key}</span>
                <span className="text-sm font-bold text-stone-900 tabular-nums">{count}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 pt-3 border-t border-stone-200 flex items-center justify-between text-xs text-stone-600">
            <span>Effectifs planifiés aujourd'hui</span>
            <span className="font-bold text-stone-900 tabular-nums">
              {kpis.staffPresentToday} présents / {kpis.staffScheduledToday} planifiés
            </span>
          </div>
        </div>
      </div>

      {/* Actionable Alerts & Critical Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white border border-stone-200 p-4">
          <div className="flex items-center justify-between pb-2 border-b border-stone-200">
            <span className="text-xs font-bold uppercase tracking-wider text-[#870B0B] flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" />
              Alertes prioritaires
            </span>
          </div>
          <div className="divide-y divide-stone-100 mt-2">
            {data.alerts.slice(0, 5).map((a) => (
              <div key={a.id} className="py-2.5 text-xs">
                <div className="font-bold text-stone-900">{a.title}</div>
                <p className="text-stone-600 mt-0.5">{a.message}</p>
                {a.linkedModule && (
                  <button
                    type="button"
                    onClick={() => onNavigateModule(a.linkedModule as AppModule)}
                    className="mt-1 text-[11px] font-semibold text-[#870B0B] hover:underline cursor-pointer"
                  >
                    Traiter dans {a.linkedModule}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-stone-200 p-4">
          <div className="flex items-center justify-between pb-2 border-b border-stone-200">
            <span className="text-xs font-bold uppercase tracking-wider text-stone-800 flex items-center gap-1.5">
              <Wrench className="w-4 h-4 text-[#870B0B]" />
              Tickets maintenance ouverts
            </span>
            <button
              type="button"
              onClick={() => onNavigateModule('maintenance')}
              className="text-xs font-semibold text-[#870B0B] cursor-pointer"
            >
              Voir tout
            </button>
          </div>
          <div className="divide-y divide-stone-100 mt-2">
            {data.openWorkOrders.slice(0, 5).map((w) => (
              <div key={w.id} className="py-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono-tabular font-bold text-stone-900">{w.ticketCode}</span>
                  <span className="text-[11px] font-semibold uppercase text-amber-800">{w.priority}</span>
                </div>
                <p className="text-stone-600 mt-0.5 truncate">{w.description}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-stone-200 p-4">
          <div className="flex items-center justify-between pb-2 border-b border-stone-200">
            <span className="text-xs font-bold uppercase tracking-wider text-stone-800 flex items-center gap-1.5">
              <PackageX className="w-4 h-4 text-[#870B0B]" />
              Stocks sous seuil minimum
            </span>
            <button
              type="button"
              onClick={() => onNavigateModule('stocks')}
              className="text-xs font-semibold text-[#870B0B] cursor-pointer"
            >
              Réapprovisionner
            </button>
          </div>
          <div className="divide-y divide-stone-100 mt-2">
            {data.criticalStockItems.length === 0 ? (
              <p className="py-4 text-xs text-stone-500">Aucune alerte de rupture critique.</p>
            ) : (
              data.criticalStockItems.slice(0, 5).map((item) => (
                <div key={item.id} className="py-2.5 text-xs flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-stone-900">{item.name}</div>
                    <div className="text-[11px] text-stone-500 font-mono-tabular">{item.sku}</div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="font-bold text-red-700">
                      {item.totalQty} {item.unit}
                    </div>
                    <div className="text-[10px] text-stone-500">Seuil : {item.minThreshold}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
