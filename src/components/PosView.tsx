import { useEffect, useState } from 'react';
import { UtensilsCrossed, ShoppingBag, BedDouble, CreditCard } from 'lucide-react';
import { apiFetch, formatXaf } from '../lib/api.ts';

export function PosView() {
  const [data, setData] = useState<any>(null);
  const [selectedOutletId, setSelectedOutletId] = useState<number | null>(null);
  const [cart, setCart] = useState<Array<{ menuItemId: number; name: string; priceXaf: number; quantity: number }>>([]);
  const [tableLabel, setTableLabel] = useState('Table 04');
  const [stayId, setStayId] = useState('');
  const [payMethod, setPayMethod] = useState('cash');
  const [externalRef, setExternalRef] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    const res = await apiFetch('/api/pos/data');
    setData(res);
    if (!selectedOutletId && res.outlets?.length > 0) {
      const enabled = res.outlets.find((o: any) => o.isEnabled) || res.outlets[0];
      setSelectedOutletId(enabled.id);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const addToCart = (item: any) => {
    setCart((prev) => {
      const idx = prev.findIndex((p) => p.menuItemId === item.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [...prev, { menuItemId: item.id, name: item.name, priceXaf: item.priceXaf, quantity: 1 }];
    });
  };

  const submitOrder = async () => {
    if (!selectedOutletId || cart.length === 0) return;
    try {
      await apiFetch('/api/pos/orders', {
        method: 'POST',
        body: JSON.stringify({
          outletId: selectedOutletId,
          tableLabel,
          reservationId: stayId ? Number(stayId) : null,
          lines: cart.map((c) => ({ menuItemId: c.menuItemId, quantity: c.quantity })),
        }),
      });
      setCart([]);
      setMsg('Commande envoyée en cuisine / comptoir.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const settleOrder = async (orderId: number, mode: 'charged_to_folio' | 'immediate_payment', resId?: number) => {
    try {
      await apiFetch(`/api/pos/orders/${orderId}/settle`, {
        method: 'POST',
        body: JSON.stringify({
          mode,
          reservationId: resId || (stayId ? Number(stayId) : null),
          method: payMethod,
          externalRef,
          cashSessionId: data?.openCashSessions?.[0]?.id || null,
        }),
      });
      setMsg(
        mode === 'charged_to_folio'
          ? 'Note imputée sur le folio chambre et stock déduit.'
          : 'Règlement POS encaissé et stock déduit.'
      );
      setExternalRef('');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const toggleOutlet = async (outlet: any) => {
    try {
      await apiFetch(`/api/structure/outlets/${outlet.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isEnabled: !outlet.isEnabled, confirmedByHotel: true }),
      });
      setMsg(`Point de vente "${outlet.name}" ${!outlet.isEnabled ? 'activé' : 'désactivé'}.`);
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  if (!data) return <div className="p-6 text-xs text-stone-500">Chargement Points de Vente...</div>;

  const activeOutlet = data.outlets.find((o: any) => o.id === selectedOutletId);
  const outletMenu = data.menuItems.filter((m: any) => m.outletId === selectedOutletId);
  const cartTotal = cart.reduce((s, c) => s + c.priceXaf * c.quantity, 0);

  return (
    <div className="space-y-4">
      {/* Outlets Strip */}
      <div className="bg-white border border-stone-200 p-3 space-y-2">
        <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
          Points de vente configurables (activer uniquement les services confirmés par l'hôtel)
        </p>
        <div className="flex flex-wrap gap-2">
          {data.outlets.map((o: any) => (
            <div key={o.id} className="inline-flex items-center border border-stone-300 bg-[#FAF8F5]">
              <button
                type="button"
                onClick={() => setSelectedOutletId(o.id)}
                className={`px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  selectedOutletId === o.id ? 'bg-[#870B0B] text-white' : 'text-stone-800'
                }`}
              >
                {o.name}
              </button>
              <button
                type="button"
                onClick={() => toggleOutlet(o)}
                className={`px-2 py-1.5 text-[10px] font-bold border-l border-stone-300 cursor-pointer ${
                  o.isEnabled ? 'bg-emerald-100 text-emerald-900' : 'bg-stone-200 text-stone-600'
                }`}
                title="Activer ou désactiver ce point de vente"
              >
                {o.isEnabled ? 'Actif' : 'Inactif'}
              </button>
            </div>
          ))}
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Menu & Order Builder */}
        <div className="lg:col-span-7 bg-white border border-stone-200 p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-stone-200 pb-2">
            <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
              <UtensilsCrossed className="w-4 h-4 text-[#870B0B]" />
              Carte — {activeOutlet?.name}
            </h3>
            {!activeOutlet?.isEnabled && (
              <span className="text-xs font-semibold text-amber-800">
                Service désactivé : activez-le ci-dessus pour ouvrir des tickets.
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {outletMenu.length === 0 ? (
              <p className="text-xs text-stone-500 col-span-2">Aucun article configuré pour ce point de vente.</p>
            ) : (
              outletMenu.map((item: any) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={!activeOutlet?.isEnabled}
                  onClick={() => addToCart(item)}
                  className="text-left p-3 border border-stone-200 bg-[#FAF8F5] hover:border-[#870B0B] disabled:opacity-50 flex justify-between items-center cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-bold text-stone-900">{item.name}</div>
                    <div className="text-[11px] text-stone-500">{item.category}</div>
                  </div>
                  <div className="text-xs font-bold text-[#870B0B] tabular-nums">{formatXaf(item.priceXaf)}</div>
                </button>
              ))
            )}
          </div>

          {/* Cart */}
          <div className="border-t border-stone-200 pt-3 space-y-2 text-xs">
            <div className="flex flex-wrap gap-2 items-center">
              <input
                value={tableLabel}
                onChange={(e) => setTableLabel(e.target.value)}
                placeholder="Table / Emplacement"
                className="border border-stone-300 px-2.5 py-1.5"
              />
              <select
                value={stayId}
                onChange={(e) => setStayId(e.target.value)}
                className="border border-stone-300 px-2.5 py-1.5 bg-white flex-1"
              >
                <option value="">Client externe (comptoir)</option>
                {data.inHouseStays.map((s: any) => (
                  <option key={s.reservationId} value={s.reservationId}>
                    Chambre {s.roomCode} — {s.guestName} ({s.code})
                  </option>
                ))}
              </select>
            </div>

            {cart.length > 0 && (
              <div className="bg-[#FAF8F5] border border-stone-200 p-3 space-y-1.5">
                {cart.map((c) => (
                  <div key={c.menuItemId} className="flex justify-between tabular-nums">
                    <span>
                      {c.quantity}× {c.name}
                    </span>
                    <span className="font-semibold">{formatXaf(c.priceXaf * c.quantity)}</span>
                  </div>
                ))}
                <div className="flex justify-between font-bold text-sm border-t border-stone-300 pt-1.5 tabular-nums">
                  <span>Total TTC</span>
                  <span>{formatXaf(cartTotal)}</span>
                </div>
                <button
                  type="button"
                  onClick={submitOrder}
                  className="w-full py-2 mt-2 bg-[#870B0B] text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Envoyer ticket en préparation</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* KDS & Active Tickets */}
        <div className="lg:col-span-5 bg-white border border-stone-200 p-4 space-y-3 text-xs">
          <h3 className="text-sm font-bold text-stone-900">Tickets & KDS Cuisine / Comptoir</h3>

          <div className="grid grid-cols-2 gap-2 bg-[#FAF8F5] p-2.5 border border-stone-200">
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value)}
              className="border border-stone-300 bg-white px-2 py-1"
            >
              <option value="cash">Espèces</option>
              <option value="mtn_momo">MTN MoMo</option>
              <option value="orange_money">Orange Money</option>
              <option value="card">Carte bancaire</option>
            </select>
            <input
              value={externalRef}
              onChange={(e) => setExternalRef(e.target.value)}
              placeholder="Réf. MoMo / Carte"
              className="border border-stone-300 bg-white px-2 py-1"
            />
          </div>

          <div className="space-y-2.5 max-h-[480px] overflow-y-auto">
            {data.orders.map((o: any) => (
              <div key={o.id} className="border border-stone-200 p-3 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-mono-tabular font-bold text-stone-900">
                    {o.orderNumber} · {o.tableLabel}
                  </span>
                  <span className="font-bold uppercase text-[#870B0B]">{o.status}</span>
                </div>
                <div className="text-stone-600">
                  {(o.lines || []).map((l: any) => `${l.quantity}× ${l.itemName}`).join(', ')}
                </div>
                <div className="flex justify-between items-center pt-1">
                  <span className="font-bold text-sm tabular-nums">{formatXaf(o.totalXaf)}</span>
                  {!['paid', 'charged_to_folio', 'cancelled'].includes(o.status) && (
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => settleOrder(o.id, 'immediate_payment')}
                        className="px-2.5 py-1 bg-emerald-700 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CreditCard className="w-3 h-3" />
                        <span>Encaisser</span>
                      </button>
                      {(o.reservationId || stayId) && (
                        <button
                          type="button"
                          onClick={() => settleOrder(o.id, 'charged_to_folio', o.reservationId)}
                          className="px-2.5 py-1 bg-[#870B0B] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <BedDouble className="w-3 h-3" />
                          <span>Note chambre</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
