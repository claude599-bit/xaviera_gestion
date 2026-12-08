import { Router } from 'express';
import { and, asc, desc, eq } from 'drizzle-orm';
import crypto from 'crypto';
import { db } from '../../db/index.ts';
import {
  auditEvents,
  buildings,
  cashSessions,
  companies,
  departments,
  employees,
  events,
  expenses,
  floors,
  folioLines,
  folios,
  guests,
  hotelSettings,
  housekeepingTasks,
  integrationConfigs,
  internalTasks,
  invoices,
  leaveRequests,
  menuItems,
  nightAudits,
  outlets,
  payments,
  posOrderLines,
  posOrders,
  purchaseOrders,
  purchaseRequests,
  reservations,
  roomTypes,
  shifts,
  spaces,
  stockBalances,
  stockItems,
  stockLocations,
  stockMovements,
  suppliers,
  users,
  workOrders,
} from '../../db/schema.ts';
import {
  DEFAULT_SEED_BATCH_ID,
  purgeValidationDataset,
  seedValidationDataset,
  verifyValidationBatch,
} from '../../db/seedValidation.ts';
import { recordAudit, requireModule, requirePermission, type AuthRequest } from '../../middleware/auth.ts';
import { ROLES, hasActionPerm } from '../../shared/rbac.ts';

export const commercialBackofficeRouter = Router();

// ---------------------------------------------------------------------------
// POINTS DE VENTE (POS) & KDS
// ---------------------------------------------------------------------------

commercialBackofficeRouter.get('/pos/data', requireModule('pos'), async (_req: AuthRequest, res) => {
  try {
    const [allOutlets, allMenu, allOrders, allOrderLines, activeRes, allGuests, allSpaces, openCash] =
      await Promise.all([
        db.select().from(outlets).orderBy(asc(outlets.code)),
        db.select().from(menuItems).orderBy(asc(menuItems.category), asc(menuItems.name)),
        db.select().from(posOrders).orderBy(desc(posOrders.createdAt)),
        db.select().from(posOrderLines),
        db.select().from(reservations).where(eq(reservations.status, 'checked_in')),
        db.select().from(guests),
        db.select().from(spaces),
        db.select().from(cashSessions).where(eq(cashSessions.status, 'open')),
      ]);

    const guestMap = new Map(allGuests.map((g) => [g.id, g]));
    const spaceMap = new Map(allSpaces.map((s) => [s.id, s]));
    const linesByOrder = new Map<number, typeof allOrderLines>();
    for (const l of allOrderLines) {
      const arr = linesByOrder.get(l.orderId) || [];
      arr.push(l);
      linesByOrder.set(l.orderId, arr);
    }

    const enrichedOrders = allOrders.map((o) => ({
      ...o,
      lines: linesByOrder.get(o.id) || [],
    }));

    const inHouseStays = activeRes.map((r) => ({
      reservationId: r.id,
      code: r.code,
      guestName: guestMap.get(r.guestId)?.fullName || 'Client',
      roomCode: r.spaceId ? spaceMap.get(r.spaceId)?.stableCode : '',
    }));

    res.json({
      outlets: allOutlets,
      menuItems: allMenu,
      orders: enrichedOrders,
      inHouseStays,
      openCashSessions: openCash,
    });
  } catch (err) {
    console.error('GET /pos/data error:', err);
    res.status(500).json({ error: 'Erreur lors du chargement des points de vente.' });
  }
});

commercialBackofficeRouter.post(
  '/pos/orders',
  requireModule('pos'),
  requirePermission('create'),
  async (req: AuthRequest, res) => {
    try {
      const { outletId, tableLabel, lines, reservationId } = req.body;
      if (!outletId || !Array.isArray(lines) || lines.length === 0) {
        return res.status(400).json({ error: 'Point de vente et articles requis.' });
      }
      const [outlet] = await db.select().from(outlets).where(eq(outlets.id, Number(outletId)));
      if (!outlet || !outlet.isEnabled) {
        return res.status(400).json({
          error: "Ce point de vente n'est pas activé. Activez-le dans la structure si confirmé par l'hôtel.",
        });
      }

      const menuRows = await db.select().from(menuItems).where(eq(menuItems.outletId, outlet.id));
      const menuMap = new Map(menuRows.map((m) => [m.id, m]));

      let totalTtc = 0;
      const preparedLines: Array<{
        menuItemId: number;
        itemName: string;
        quantity: number;
        unitPriceXaf: number;
        totalXaf: number;
      }> = [];

      for (const l of lines) {
        const item = menuMap.get(Number(l.menuItemId));
        if (!item) continue;
        const qty = Math.max(1, Number(l.quantity || 1));
        const lineTotal = item.priceXaf * qty;
        totalTtc += lineTotal;
        preparedLines.push({
          menuItemId: item.id,
          itemName: item.name,
          quantity: qty,
          unitPriceXaf: item.priceXaf,
          totalXaf: lineTotal,
        });
      }

      if (preparedLines.length === 0) {
        return res.status(400).json({ error: 'Aucun article valide dans la commande.' });
      }

      const subtotalHt = Math.round(totalTtc / 1.1925);
      const taxXaf = totalTtc - subtotalHt;
      const orderNumber = `POS-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

      const created = await db.transaction(async (tx) => {
        const [order] = await tx
          .insert(posOrders)
          .values({
            orderNumber,
            outletId: outlet.id,
            tableLabel: tableLabel || 'Comptoir',
            reservationId: reservationId ? Number(reservationId) : null,
            status: 'kitchen',
            subtotalXaf: subtotalHt,
            taxXaf,
            totalXaf: totalTtc,
            serverUid: req.authUser?.uid || 'system',
          })
          .returning();

        for (const pl of preparedLines) {
          await tx.insert(posOrderLines).values({
            orderId: order.id,
            ...pl,
          });
        }

        await recordAudit(tx, req, {
          action: 'pos.order_create',
          entityType: 'pos_order',
          entityId: order.id,
          buildingId: outlet.buildingId,
          afterState: order,
        });

        return order;
      });

      res.status(201).json(created);
    } catch (err) {
      console.error('POST /pos/orders error:', err);
      res.status(500).json({ error: 'Erreur lors de la création du ticket POS.' });
    }
  }
);

commercialBackofficeRouter.patch(
  '/pos/orders/:id/status',
  requireModule('pos'),
  requirePermission('edit'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { status, cancelReason } = req.body;
      const [existing] = await db.select().from(posOrders).where(eq(posOrders.id, id));
      if (!existing) return res.status(404).json({ error: 'Commande introuvable.' });

      if (status === 'cancelled') {
        if (!hasActionPerm(req.effectiveRole || 'auditor', 'cancel')) {
          return res.status(403).json({ error: 'Annulation ticket réservée à la supervision.' });
        }
        if (!cancelReason || String(cancelReason).trim().length < 3) {
          return res.status(400).json({ error: "Motif d'annulation obligatoire." });
        }
      }

      const [updated] = await db
        .update(posOrders)
        .set({
          status,
          cancelReason: cancelReason ?? existing.cancelReason,
        })
        .where(eq(posOrders.id, id))
        .returning();

      await recordAudit(db, req, {
        action: 'pos.order_status',
        entityType: 'pos_order',
        entityId: id,
        reason: cancelReason || '',
        beforeState: { status: existing.status },
        afterState: { status },
      });

      res.json(updated);
    } catch (err) {
      console.error('PATCH /pos/orders/:id/status error:', err);
      res.status(500).json({ error: 'Erreur lors du changement de statut POS.' });
    }
  }
);

commercialBackofficeRouter.post(
  '/pos/orders/:id/settle',
  requireModule('pos'),
  requirePermission('create'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { mode, reservationId, method, externalRef, cashSessionId } = req.body;
      // mode: 'charged_to_folio' | 'immediate_payment'
      const [order] = await db.select().from(posOrders).where(eq(posOrders.id, id));
      if (!order) return res.status(404).json({ error: 'Commande POS introuvable.' });
      if (['paid', 'charged_to_folio', 'cancelled'].includes(order.status)) {
        return res.status(400).json({ error: 'Cette commande est déjà clôturée ou annulée.' });
      }

      const [outlet] = await db.select().from(outlets).where(eq(outlets.id, order.outletId));
      const orderLines = await db.select().from(posOrderLines).where(eq(posOrderLines.orderId, order.id));
      const menuRows = await db.select().from(menuItems).where(eq(menuItems.outletId, order.outletId));
      const menuMap = new Map(menuRows.map((m) => [m.id, m]));

      const result = await db.transaction(async (tx) => {
        if (mode === 'charged_to_folio') {
          const targetResId = Number(reservationId || order.reservationId);
          if (!targetResId) {
            throw new Error('Séjour actif requis pour imputer une note sur un folio chambre.');
          }
          const [resRow] = await tx.select().from(reservations).where(eq(reservations.id, targetResId));
          if (!resRow || resRow.status !== 'checked_in') {
            throw new Error('Le client doit être en séjour actif (checked_in) pour une mise en note chambre.');
          }
          const [folio] = await tx.select().from(folios).where(eq(folios.reservationId, resRow.id));
          if (!folio) {
            throw new Error('Folio séjour introuvable.');
          }

          await tx.insert(folioLines).values({
            folioId: folio.id,
            lineType: 'pos',
            description: `${outlet?.name || 'POS'} — Ticket ${order.orderNumber}`,
            quantity: 1,
            unitPriceXaf: order.totalXaf,
            taxRatePct: 19.25,
            totalXaf: order.totalXaf,
            sourceModule: 'pos',
            sourceRefId: order.orderNumber,
            splitTarget: 'guest',
            postedByUid: req.authUser?.uid || 'system',
          });

          const newCharges = folio.totalChargesXaf + order.totalXaf;
          await tx
            .update(folios)
            .set({
              totalChargesXaf: newCharges,
              balanceXaf: newCharges - folio.totalPaymentsXaf,
              updatedAt: new Date(),
            })
            .where(eq(folios.id, folio.id));

          await tx
            .update(posOrders)
            .set({ status: 'charged_to_folio', reservationId: resRow.id, folioId: folio.id })
            .where(eq(posOrders.id, order.id));
        } else {
          // Immediate payment
          const payMethod = method || 'cash';
          let payStatus = 'confirmed';
          if (['mtn_momo', 'orange_money', 'card', 'bank_transfer'].includes(payMethod) && !externalRef) {
            payStatus = 'pending';
          }

          const paymentRef = `PAY-POS-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`;
          await tx.insert(payments).values({
            paymentRef,
            cashSessionId: cashSessionId ? Number(cashSessionId) : null,
            method: payMethod,
            status: payStatus,
            amountXaf: order.totalXaf,
            externalRef: externalRef || '',
            reason: `Règlement POS ${order.orderNumber}`,
            receivedByUid: req.authUser?.uid || 'system',
            confirmedAt: payStatus === 'confirmed' ? new Date() : null,
          });

          if (payMethod === 'cash' && payStatus === 'confirmed' && cashSessionId) {
            const [cs] = await tx.select().from(cashSessions).where(eq(cashSessions.id, Number(cashSessionId)));
            if (cs && cs.status === 'open') {
              await tx
                .update(cashSessions)
                .set({ expectedCashXaf: cs.expectedCashXaf + order.totalXaf })
                .where(eq(cashSessions.id, cs.id));
            }
          }

          await tx
            .update(posOrders)
            .set({ status: 'paid', cashSessionId: cashSessionId ? Number(cashSessionId) : null })
            .where(eq(posOrders.id, order.id));
        }

        // Deduct linked stock items (best effort recipe deduction)
        const allLocs = await tx.select().from(stockLocations);
        const targetLoc =
          allLocs.find((l) => l.buildingId === outlet?.buildingId) ||
          allLocs[0];

        if (targetLoc) {
          for (const ol of orderLines) {
            const mi = menuMap.get(ol.menuItemId);
            if (mi?.linkedStockItemId && mi.stockQtyPerUnit && mi.stockQtyPerUnit > 0) {
              const delta = -(mi.stockQtyPerUnit * ol.quantity);
              await tx.insert(stockMovements).values({
                itemId: mi.linkedStockItemId,
                fromLocationId: targetLoc.id,
                movementType: 'recipe_deduction',
                quantityDelta: delta,
                reason: `Consommation POS ${order.orderNumber}`,
                referenceType: 'pos_order',
                referenceId: order.orderNumber,
                performedByUid: req.authUser?.uid || 'system',
              });
              const [bal] = await tx
                .select()
                .from(stockBalances)
                .where(
                  and(
                    eq(stockBalances.itemId, mi.linkedStockItemId),
                    eq(stockBalances.locationId, targetLoc.id)
                  )
                );
              if (bal) {
                await tx
                  .update(stockBalances)
                  .set({ quantity: Math.max(0, bal.quantity + delta), updatedAt: new Date() })
                  .where(eq(stockBalances.id, bal.id));
              }
            }
          }
        }

        await recordAudit(tx, req, {
          action: 'pos.order_settle',
          entityType: 'pos_order',
          entityId: order.id,
          buildingId: outlet?.buildingId,
          afterState: { mode, reservationId, method },
        });

        return { ok: true };
      });

      res.json(result);
    } catch (err: any) {
      console.error('POST /pos/orders/:id/settle error:', err);
      res.status(400).json({ error: err.message || 'Erreur lors du règlement POS.' });
    }
  }
);

// ---------------------------------------------------------------------------
// ÉVÉNEMENTIEL & GROUPES
// ---------------------------------------------------------------------------

commercialBackofficeRouter.get('/events', requireModule('events'), async (req: AuthRequest, res) => {
  try {
    const buildingId = req.query.buildingId ? Number(req.query.buildingId) : null;
    const [allEvents, allBuildings, allSpaces, allCompanies] = await Promise.all([
      db.select().from(events).orderBy(desc(events.createdAt)),
      db.select().from(buildings).orderBy(asc(buildings.code)),
      db.select().from(spaces).orderBy(asc(spaces.stableCode)),
      db.select().from(companies).orderBy(asc(companies.name)),
    ]);

    res.json({
      events: buildingId ? allEvents.filter((e) => e.buildingId === buildingId) : allEvents,
      buildings: allBuildings,
      spaces: allSpaces.filter((s) => s.spaceKind === 'meeting_room' || s.spaceKind === 'common'),
      companies: allCompanies,
    });
  } catch (err) {
    console.error('GET /events error:', err);
    res.status(500).json({ error: 'Erreur lors du chargement des événements.' });
  }
});

commercialBackofficeRouter.post(
  '/events',
  requireModule('events'),
  requirePermission('create'),
  async (req: AuthRequest, res) => {
    try {
      const {
        companyId,
        contactName,
        contactPhone,
        title,
        eventType,
        spaceId,
        buildingId,
        startDate,
        endDate,
        expectedGuests,
        quotedTotalXaf,
        optionExpiresAt,
        functionSheet,
      } = req.body;
      if (!title || !contactName || !startDate || !endDate) {
        return res.status(400).json({ error: 'Titre, contact et dates obligatoires.' });
      }
      const eventCode = `EVT-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;

      const [created] = await db
        .insert(events)
        .values({
          eventCode,
          companyId: companyId ? Number(companyId) : null,
          contactName,
          contactPhone: contactPhone || '',
          title,
          eventType: eventType || 'conference',
          spaceId: spaceId ? Number(spaceId) : null,
          buildingId: buildingId ? Number(buildingId) : null,
          startDate,
          endDate,
          expectedGuests: Number(expectedGuests || 20),
          status: 'quote_sent',
          optionExpiresAt: optionExpiresAt || '',
          quotedTotalXaf: Number(quotedTotalXaf || 0),
          functionSheet: functionSheet || {
            setupStyle: 'Théâtre',
            avNeeds: 'À préciser',
            cateringNotes: 'À préciser',
            schedule: '08:30 - 17:00',
          },
        })
        .returning();

      await recordAudit(db, req, {
        action: 'event.create',
        entityType: 'event',
        entityId: created.id,
        buildingId: created.buildingId,
        afterState: created,
      });

      res.status(201).json(created);
    } catch (err) {
      console.error('POST /events error:', err);
      res.status(500).json({ error: "Erreur lors de la création de l'événement." });
    }
  }
);

commercialBackofficeRouter.patch(
  '/events/:id',
  requireModule('events'),
  requirePermission('edit'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { status, quotedTotalXaf, depositPaidXaf, extraChargesXaf, bumpQuoteVersion, functionSheet } = req.body;
      const [existing] = await db.select().from(events).where(eq(events.id, id));
      if (!existing) return res.status(404).json({ error: 'Événement introuvable.' });

      const updated = await db.transaction(async (tx) => {
        const [ev] = await tx
          .update(events)
          .set({
            status: status ?? existing.status,
            quotedTotalXaf: quotedTotalXaf !== undefined ? Number(quotedTotalXaf) : existing.quotedTotalXaf,
            depositPaidXaf: depositPaidXaf !== undefined ? Number(depositPaidXaf) : existing.depositPaidXaf,
            extraChargesXaf: extraChargesXaf !== undefined ? Number(extraChargesXaf) : existing.extraChargesXaf,
            quoteVersion: bumpQuoteVersion ? existing.quoteVersion + 1 : existing.quoteVersion,
            functionSheet: functionSheet ?? existing.functionSheet,
          })
          .where(eq(events.id, id))
          .returning();

        // When event becomes confirmed, generate cross-department tasks
        if (status === 'confirmed' && existing.status !== 'confirmed') {
          const allDepts = await tx.select().from(departments);
          const hkDept = allDepts.find((d) => d.code === 'DEP-HK');
          const fnbDept = allDepts.find((d) => d.code === 'DEP-FNB');
          const techDept = allDepts.find((d) => d.code === 'DEP-TECH');

          await tx.insert(internalTasks).values([
            {
              title: `Préparation salle — ${ev.title} (${ev.eventCode})`,
              description: `Mise en place ${ev.functionSheet.setupStyle} pour ${ev.expectedGuests} pers. le ${ev.startDate}.`,
              departmentId: hkDept?.id ?? null,
              buildingId: ev.buildingId,
              spaceId: ev.spaceId,
              linkedEntityType: 'event',
              linkedEntityId: String(ev.id),
              assignedToName: 'Équipe Étage / Salle',
              priority: 'high',
              createdByUid: req.authUser?.uid || 'system',
            },
            {
              title: `Restauration événement — ${ev.title}`,
              description: ev.functionSheet.cateringNotes || 'Vérifier feuille de fonction F&B.',
              departmentId: fnbDept?.id ?? null,
              buildingId: ev.buildingId,
              linkedEntityType: 'event',
              linkedEntityId: String(ev.id),
              assignedToName: 'Responsable Restauration',
              priority: 'high',
              createdByUid: req.authUser?.uid || 'system',
            },
            {
              title: `Contrôle AV / technique — ${ev.title}`,
              description: ev.functionSheet.avNeeds || 'Tester sonorisation, projection et climatisation.',
              departmentId: techDept?.id ?? null,
              buildingId: ev.buildingId,
              spaceId: ev.spaceId,
              linkedEntityType: 'event',
              linkedEntityId: String(ev.id),
              assignedToName: 'Maintenance',
              priority: 'normal',
              createdByUid: req.authUser?.uid || 'system',
            },
          ]);
        }

        await recordAudit(tx, req, {
          action: 'event.update',
          entityType: 'event',
          entityId: id,
          buildingId: existing.buildingId,
          beforeState: existing,
          afterState: ev,
        });
        return ev;
      });

      res.json(updated);
    } catch (err) {
      console.error('PATCH /events/:id error:', err);
      res.status(500).json({ error: "Erreur lors de la mise à jour de l'événement." });
    }
  }
);

// ---------------------------------------------------------------------------
// STOCKS, ACHATS & FOURNISSEURS
// ---------------------------------------------------------------------------

commercialBackofficeRouter.get('/stocks/data', requireModule('stocks'), async (_req: AuthRequest, res) => {
  try {
    const [
      allBuildings,
      allDepartments,
      allItems,
      allLocs,
      allBalances,
      allMovements,
      allSuppliers,
      allPRs,
      allPOs,
    ] = await Promise.all([
      db.select().from(buildings).orderBy(asc(buildings.code)),
      db.select().from(departments).orderBy(asc(departments.name)),
      db.select().from(stockItems).orderBy(asc(stockItems.sku)),
      db.select().from(stockLocations).orderBy(asc(stockLocations.code)),
      db.select().from(stockBalances),
      db.select().from(stockMovements).orderBy(desc(stockMovements.createdAt)).limit(80),
      db.select().from(suppliers).orderBy(asc(suppliers.name)),
      db.select().from(purchaseRequests).orderBy(desc(purchaseRequests.createdAt)),
      db.select().from(purchaseOrders).orderBy(desc(purchaseOrders.createdAt)),
    ]);

    res.json({
      buildings: allBuildings,
      departments: allDepartments,
      items: allItems,
      locations: allLocs,
      balances: allBalances,
      movements: allMovements,
      suppliers: allSuppliers,
      purchaseRequests: allPRs,
      purchaseOrders: allPOs,
    });
  } catch (err) {
    console.error('GET /stocks/data error:', err);
    res.status(500).json({ error: 'Erreur lors du chargement des stocks et achats.' });
  }
});

commercialBackofficeRouter.post(
  '/stocks/items',
  requireModule('stocks'),
  requirePermission('create'),
  async (req: AuthRequest, res) => {
    try {
      const { sku, name, family, unit, minThreshold, targetStock, lastUnitCostXaf } = req.body;
      if (!sku || !name || !family) return res.status(400).json({ error: 'SKU, nom et famille requis.' });

      const [created] = await db
        .insert(stockItems)
        .values({
          sku,
          name,
          family,
          unit: unit || 'unité',
          minThreshold: Number(minThreshold || 5),
          targetStock: Number(targetStock || 20),
          lastUnitCostXaf: Number(lastUnitCostXaf || 0),
        })
        .returning();

      res.status(201).json(created);
    } catch (err) {
      console.error('POST /stocks/items error:', err);
      res.status(500).json({ error: "Erreur lors de la création de l'article." });
    }
  }
);

commercialBackofficeRouter.post(
  '/stocks/movements',
  requireModule('stocks'),
  requirePermission('edit'),
  async (req: AuthRequest, res) => {
    try {
      const { itemId, fromLocationId, toLocationId, movementType, quantity, reason } = req.body;
      const qty = Math.abs(Number(quantity));
      if (!itemId || !movementType || !qty) {
        return res.status(400).json({ error: 'Article, type et quantité positive requis.' });
      }

      if (['adjustment', 'loss', 'breakage'].includes(movementType)) {
        if (!hasActionPerm(req.effectiveRole || 'auditor', 'adjust_stock')) {
          return res.status(403).json({ error: 'Ajustement ou perte stock réservé aux rôles habilités.' });
        }
        if (!reason || String(reason).trim().length < 3) {
          return res.status(400).json({ error: 'Motif obligatoire pour tout ajustement, perte ou casse.' });
        }
      }

      const result = await db.transaction(async (tx) => {
        const updateBal = async (locId: number, delta: number) => {
          const [bal] = await tx
            .select()
            .from(stockBalances)
            .where(and(eq(stockBalances.itemId, Number(itemId)), eq(stockBalances.locationId, locId)));
          if (bal) {
            const nextQty = bal.quantity + delta;
            if (nextQty < 0) throw new Error('Stock insuffisant dans ce dépôt.');
            await tx.update(stockBalances).set({ quantity: nextQty, updatedAt: new Date() }).where(eq(stockBalances.id, bal.id));
          } else {
            if (delta < 0) throw new Error('Stock insuffisant dans ce dépôt.');
            await tx.insert(stockBalances).values({
              itemId: Number(itemId),
              locationId: locId,
              quantity: delta,
            });
          }
        };

        let signedDelta = qty;
        if (movementType === 'transfer') {
          if (!fromLocationId || !toLocationId) throw new Error('Dépôts source et destination requis.');
          await updateBal(Number(fromLocationId), -qty);
          await updateBal(Number(toLocationId), qty);
        } else if (['issue', 'loss', 'breakage', 'recipe_deduction'].includes(movementType)) {
          if (!fromLocationId) throw new Error('Dépôt source requis.');
          signedDelta = -qty;
          await updateBal(Number(fromLocationId), -qty);
        } else if (movementType === 'adjustment') {
          const locId = Number(toLocationId || fromLocationId);
          const rawDelta = Number(quantity);
          signedDelta = rawDelta;
          await updateBal(locId, rawDelta);
        } else {
          // receipt | return
          const locId = Number(toLocationId || fromLocationId);
          if (!locId) throw new Error('Dépôt destination requis.');
          await updateBal(locId, qty);
        }

        const [mv] = await tx
          .insert(stockMovements)
          .values({
            itemId: Number(itemId),
            fromLocationId: fromLocationId ? Number(fromLocationId) : null,
            toLocationId: toLocationId ? Number(toLocationId) : null,
            movementType,
            quantityDelta: signedDelta,
            reason: reason || movementType,
            performedByUid: req.authUser?.uid || 'system',
          })
          .returning();

        await recordAudit(tx, req, {
          action: `stock.${movementType}`,
          entityType: 'stock_movement',
          entityId: mv.id,
          reason: reason || '',
          afterState: mv,
        });
        return mv;
      });

      res.status(201).json(result);
    } catch (err: any) {
      console.error('POST /stocks/movements error:', err);
      res.status(400).json({ error: err.message || 'Erreur lors du mouvement de stock.' });
    }
  }
);

commercialBackofficeRouter.post(
  '/stocks/purchase-requests',
  requireModule('stocks'),
  requirePermission('create'),
  async (req: AuthRequest, res) => {
    try {
      const { departmentId, buildingId, itemId, quantity, priority, reason } = req.body;
      if (!itemId || !quantity || !reason) {
        return res.status(400).json({ error: 'Article, quantité et motif obligatoires.' });
      }
      const requestCode = `DA-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;

      const [created] = await db
        .insert(purchaseRequests)
        .values({
          requestCode,
          departmentId: departmentId ? Number(departmentId) : null,
          buildingId: buildingId ? Number(buildingId) : null,
          itemId: Number(itemId),
          quantity: Number(quantity),
          priority: priority || 'normal',
          reason,
          status: 'pending_approval',
          requestedByUid: req.authUser?.uid || 'system',
        })
        .returning();

      res.status(201).json(created);
    } catch (err) {
      console.error('POST /stocks/purchase-requests error:', err);
      res.status(500).json({ error: "Erreur lors de la création de la demande d'achat." });
    }
  }
);

commercialBackofficeRouter.patch(
  '/stocks/purchase-requests/:id/approve',
  requireModule('stocks'),
  requirePermission('approve'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { decision } = req.body; // approved | rejected
      const [updated] = await db
        .update(purchaseRequests)
        .set({
          status: decision === 'rejected' ? 'rejected' : 'approved',
          approvedByUid: req.authUser?.uid || 'system',
        })
        .where(eq(purchaseRequests.id, id))
        .returning();
      if (!updated) return res.status(404).json({ error: "Demande d'achat introuvable." });

      await recordAudit(db, req, {
        action: 'purchase_request.decide',
        entityType: 'purchase_request',
        entityId: id,
        afterState: { status: updated.status },
      });

      res.json(updated);
    } catch (err) {
      console.error('PATCH /stocks/purchase-requests/:id/approve error:', err);
      res.status(500).json({ error: "Erreur lors de l'approbation de la demande." });
    }
  }
);

commercialBackofficeRouter.post(
  '/stocks/purchase-orders',
  requireModule('stocks'),
  requirePermission('approve'),
  async (req: AuthRequest, res) => {
    try {
      const { purchaseRequestId, supplierId, itemId, quantity, unitCostXaf, expectedDate } = req.body;
      if (!supplierId || !itemId || !quantity || !unitCostXaf) {
        return res.status(400).json({ error: 'Fournisseur, article, quantité et coût unitaire obligatoires.' });
      }
      const poNumber = `BC-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
      const totalXaf = Math.round(Number(quantity) * Number(unitCostXaf));

      const created = await db.transaction(async (tx) => {
        const [po] = await tx
          .insert(purchaseOrders)
          .values({
            poNumber,
            purchaseRequestId: purchaseRequestId ? Number(purchaseRequestId) : null,
            supplierId: Number(supplierId),
            itemId: Number(itemId),
            quantity: Number(quantity),
            unitCostXaf: Number(unitCostXaf),
            totalXaf,
            status: 'issued',
            expectedDate: expectedDate || '',
            createdByUid: req.authUser?.uid || 'system',
          })
          .returning();

        if (purchaseRequestId) {
          await tx
            .update(purchaseRequests)
            .set({ status: 'ordered' })
            .where(eq(purchaseRequests.id, Number(purchaseRequestId)));
        }

        await recordAudit(tx, req, {
          action: 'purchase_order.create',
          entityType: 'purchase_order',
          entityId: po.id,
          afterState: po,
        });

        return po;
      });

      res.status(201).json(created);
    } catch (err) {
      console.error('POST /stocks/purchase-orders error:', err);
      res.status(500).json({ error: 'Erreur lors de la création du bon de commande.' });
    }
  }
);

commercialBackofficeRouter.post(
  '/stocks/purchase-orders/:id/receive',
  requireModule('stocks'),
  requirePermission('edit'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { locationId, receivedQty, supplierInvoiceRef } = req.body;
      const [po] = await db.select().from(purchaseOrders).where(eq(purchaseOrders.id, id));
      if (!po) return res.status(404).json({ error: 'Bon de commande introuvable.' });
      if (po.status === 'reconciled' || po.status === 'cancelled') {
        return res.status(400).json({ error: 'Ce bon de commande est déjà rapproché ou annulé.' });
      }

      const qty = Number(receivedQty || po.quantity);
      const targetLocId = Number(locationId);
      if (!targetLocId) return res.status(400).json({ error: 'Dépôt de réception obligatoire.' });

      const updated = await db.transaction(async (tx) => {
        const [bal] = await tx
          .select()
          .from(stockBalances)
          .where(and(eq(stockBalances.itemId, po.itemId), eq(stockBalances.locationId, targetLocId)));
        if (bal) {
          await tx
            .update(stockBalances)
            .set({ quantity: bal.quantity + qty, updatedAt: new Date() })
            .where(eq(stockBalances.id, bal.id));
        } else {
          await tx.insert(stockBalances).values({
            itemId: po.itemId,
            locationId: targetLocId,
            quantity: qty,
          });
        }

        await tx
          .update(stockItems)
          .set({ lastUnitCostXaf: po.unitCostXaf })
          .where(eq(stockItems.id, po.itemId));

        await tx.insert(stockMovements).values({
          itemId: po.itemId,
          toLocationId: targetLocId,
          movementType: 'receipt',
          quantityDelta: qty,
          unitCostXaf: po.unitCostXaf,
          reason: `Réception BC ${po.poNumber}`,
          referenceType: 'purchase_order',
          referenceId: po.poNumber,
          performedByUid: req.authUser?.uid || 'system',
        });

        const nextStatus = supplierInvoiceRef ? 'reconciled' : 'received';
        const [poUpdated] = await tx
          .update(purchaseOrders)
          .set({
            status: nextStatus,
            supplierInvoiceRef: supplierInvoiceRef || po.supplierInvoiceRef,
          })
          .where(eq(purchaseOrders.id, id))
          .returning();

        await recordAudit(tx, req, {
          action: 'purchase_order.receive',
          entityType: 'purchase_order',
          entityId: id,
          afterState: { status: nextStatus, qty, supplierInvoiceRef },
        });
        return poUpdated;
      });

      res.json(updated);
    } catch (err) {
      console.error('POST /stocks/purchase-orders/:id/receive error:', err);
      res.status(500).json({ error: 'Erreur lors de la réception fournisseur.' });
    }
  }
);

// ---------------------------------------------------------------------------
// RESSOURCES HUMAINES (ACCÈS RESTREINT)
// ---------------------------------------------------------------------------

commercialBackofficeRouter.get('/hr/data', requireModule('hr'), async (req: AuthRequest, res) => {
  try {
    const canSeeSensitive = hasActionPerm(req.effectiveRole || 'auditor', 'view_sensitive_hr');
    const [allBuildings, allDepts, allEmps, allShifts, allLeaves] = await Promise.all([
      db.select().from(buildings).orderBy(asc(buildings.code)),
      db.select().from(departments).orderBy(asc(departments.name)),
      db.select().from(employees).orderBy(asc(employees.matricule)),
      db.select().from(shifts).orderBy(desc(shifts.shiftDate)),
      db.select().from(leaveRequests).orderBy(desc(leaveRequests.createdAt)),
    ]);

    const safeEmployees = allEmps.map((e) =>
      canSeeSensitive
        ? e
        : {
            ...e,
            baseSalaryIndicativeXaf: 0,
            variableBonusXaf: 0,
            confidentialNotes: 'Accès restreint',
          }
    );

    res.json({
      buildings: allBuildings,
      departments: allDepts,
      employees: safeEmployees,
      shifts: allShifts,
      leaveRequests: allLeaves,
      canSeeSensitive,
    });
  } catch (err) {
    console.error('GET /hr/data error:', err);
    res.status(500).json({ error: 'Erreur lors du chargement RH.' });
  }
});

commercialBackofficeRouter.post(
  '/hr/employees',
  requireModule('hr'),
  requirePermission('create'),
  async (req: AuthRequest, res) => {
    try {
      const {
        matricule,
        fullName,
        roleTitle,
        departmentId,
        buildingId,
        supervisorName,
        hireDate,
        contractType,
        phone,
        baseSalaryIndicativeXaf,
      } = req.body;
      if (!matricule || !fullName || !roleTitle) {
        return res.status(400).json({ error: 'Matricule, nom complet et poste requis.' });
      }
      const [created] = await db
        .insert(employees)
        .values({
          matricule,
          fullName,
          roleTitle,
          departmentId: departmentId ? Number(departmentId) : null,
          buildingId: buildingId ? Number(buildingId) : null,
          supervisorName: supervisorName || '',
          hireDate: hireDate || new Date().toISOString().slice(0, 10),
          contractType: contractType || 'CDI',
          phone: phone || '',
          baseSalaryIndicativeXaf: Number(baseSalaryIndicativeXaf || 0),
        })
        .returning();

      await recordAudit(db, req, {
        action: 'hr.employee_create',
        entityType: 'employee',
        entityId: created.id,
        buildingId: created.buildingId,
      });

      res.status(201).json(created);
    } catch (err) {
      console.error('POST /hr/employees error:', err);
      res.status(500).json({ error: "Erreur lors de la création de l'employé." });
    }
  }
);

commercialBackofficeRouter.post(
  '/hr/shifts',
  requireModule('hr'),
  requirePermission('create'),
  async (req: AuthRequest, res) => {
    try {
      const { employeeId, departmentId, buildingId, shiftDate, startTime, endTime, shiftLabel } = req.body;
      if (!employeeId || !shiftDate) return res.status(400).json({ error: 'Collaborateur et date requis.' });

      const [created] = await db
        .insert(shifts)
        .values({
          employeeId: Number(employeeId),
          departmentId: departmentId ? Number(departmentId) : null,
          buildingId: buildingId ? Number(buildingId) : null,
          shiftDate,
          startTime: startTime || '07:00',
          endTime: endTime || '15:00',
          shiftLabel: shiftLabel || 'Matin',
          status: 'scheduled',
        })
        .returning();

      res.status(201).json(created);
    } catch (err) {
      console.error('POST /hr/shifts error:', err);
      res.status(500).json({ error: 'Erreur lors de la création du shift.' });
    }
  }
);

commercialBackofficeRouter.patch(
  '/hr/shifts/:id',
  requireModule('hr'),
  requirePermission('edit'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { status } = req.body;
      const [updated] = await db.update(shifts).set({ status }).where(eq(shifts.id, id)).returning();
      if (!updated) return res.status(404).json({ error: 'Shift introuvable.' });
      res.json(updated);
    } catch (err) {
      console.error('PATCH /hr/shifts/:id error:', err);
      res.status(500).json({ error: 'Erreur lors du pointage shift.' });
    }
  }
);

commercialBackofficeRouter.post(
  '/hr/leaves',
  requireModule('hr'),
  requirePermission('create'),
  async (req: AuthRequest, res) => {
    try {
      const { employeeId, leaveType, startDate, endDate, reason } = req.body;
      if (!employeeId || !startDate || !endDate) {
        return res.status(400).json({ error: 'Collaborateur et dates requis.' });
      }
      const [created] = await db
        .insert(leaveRequests)
        .values({
          employeeId: Number(employeeId),
          leaveType: leaveType || 'annual',
          startDate,
          endDate,
          reason: reason || '',
          status: 'pending',
        })
        .returning();
      res.status(201).json(created);
    } catch (err) {
      console.error('POST /hr/leaves error:', err);
      res.status(500).json({ error: 'Erreur lors de la création de la demande de congé.' });
    }
  }
);

commercialBackofficeRouter.patch(
  '/hr/leaves/:id',
  requireModule('hr'),
  requirePermission('approve'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { status } = req.body;
      const [updated] = await db
        .update(leaveRequests)
        .set({ status, approvedByUid: req.authUser?.uid || 'system' })
        .where(eq(leaveRequests.id, id))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Demande de congé introuvable.' });

      await recordAudit(db, req, {
        action: 'hr.leave_decide',
        entityType: 'leave_request',
        entityId: id,
        afterState: { status },
      });

      res.json(updated);
    } catch (err) {
      console.error('PATCH /hr/leaves/:id error:', err);
      res.status(500).json({ error: 'Erreur lors de la décision congé.' });
    }
  }
);

// ---------------------------------------------------------------------------
// FINANCE, CAISSES, DÉPENSES & NIGHT AUDIT
// ---------------------------------------------------------------------------

commercialBackofficeRouter.get('/finance/data', requireModule('finance'), async (req: AuthRequest, res) => {
  try {
    const buildingId = req.query.buildingId ? Number(req.query.buildingId) : null;
    const [allBuildings, allDepts, allOutlets, allSessions, allPayments, allInvoices, allExpenses, allAudits, allFolios] =
      await Promise.all([
        db.select().from(buildings).orderBy(asc(buildings.code)),
        db.select().from(departments).orderBy(asc(departments.name)),
        db.select().from(outlets).orderBy(asc(outlets.name)),
        db.select().from(cashSessions).orderBy(desc(cashSessions.openedAt)),
        db.select().from(payments).orderBy(desc(payments.createdAt)),
        db.select().from(invoices).orderBy(desc(invoices.issuedAt)),
        db.select().from(expenses).orderBy(desc(expenses.createdAt)),
        db.select().from(nightAudits).orderBy(desc(nightAudits.auditDate)),
        db.select().from(folios),
      ]);

    res.json({
      buildings: allBuildings,
      departments: allDepts,
      outlets: allOutlets,
      cashSessions: allSessions,
      payments: allPayments,
      invoices: allInvoices,
      expenses: buildingId ? allExpenses.filter((e) => e.buildingId === buildingId) : allExpenses,
      nightAudits: allAudits,
      openReceivablesXaf: allFolios.filter((f) => f.balanceXaf > 0).reduce((s, f) => s + f.balanceXaf, 0),
    });
  } catch (err) {
    console.error('GET /finance/data error:', err);
    res.status(500).json({ error: 'Erreur lors du chargement finance.' });
  }
});

commercialBackofficeRouter.post(
  '/finance/cash-sessions/open',
  requireModule('finance'),
  requirePermission('create'),
  async (req: AuthRequest, res) => {
    try {
      const { departmentId, outletId, openingFloatXaf } = req.body;
      const sessionCode = `CS-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
      const floatAmt = Math.max(0, Number(openingFloatXaf || 0));

      const [created] = await db
        .insert(cashSessions)
        .values({
          sessionCode,
          departmentId: departmentId ? Number(departmentId) : null,
          outletId: outletId ? Number(outletId) : null,
          userIdUid: req.authUser?.uid || 'system',
          userName: req.authUser?.displayName || 'Caissier',
          openingFloatXaf: floatAmt,
          expectedCashXaf: floatAmt,
          status: 'open',
        })
        .returning();

      await recordAudit(db, req, {
        action: 'cash_session.open',
        entityType: 'cash_session',
        entityId: created.id,
        afterState: created,
      });

      res.status(201).json(created);
    } catch (err) {
      console.error('POST /finance/cash-sessions/open error:', err);
      res.status(500).json({ error: "Erreur lors de l'ouverture de caisse." });
    }
  }
);

commercialBackofficeRouter.post(
  '/finance/cash-sessions/:id/close',
  requireModule('finance'),
  requirePermission('edit'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { countedCashXaf, varianceReason } = req.body;
      const [cs] = await db.select().from(cashSessions).where(eq(cashSessions.id, id));
      if (!cs) return res.status(404).json({ error: 'Session de caisse introuvable.' });
      if (cs.status === 'closed') return res.status(400).json({ error: 'Session déjà clôturée.' });

      const counted = Number(countedCashXaf);
      if (Number.isNaN(counted) || counted < 0) {
        return res.status(400).json({ error: 'Montant compté invalide.' });
      }
      const variance = counted - cs.expectedCashXaf;
      if (variance !== 0 && (!varianceReason || String(varianceReason).trim().length < 3)) {
        return res.status(400).json({
          error: `Écart de caisse détecté (${variance} XAF) : motif explicatif obligatoire.`,
        });
      }

      const canCloseDirectly = hasActionPerm(req.effectiveRole || 'auditor', 'close_cash');
      const nextStatus = variance !== 0 && !canCloseDirectly ? 'pending_approval' : 'closed';

      const [updated] = await db
        .update(cashSessions)
        .set({
          countedCashXaf: counted,
          varianceXaf: variance,
          varianceReason: varianceReason || '',
          status: nextStatus,
          approvedByUid: nextStatus === 'closed' ? req.authUser?.uid : null,
          closedAt: nextStatus === 'closed' ? new Date() : null,
        })
        .where(eq(cashSessions.id, id))
        .returning();

      await recordAudit(db, req, {
        action: 'cash_session.close',
        entityType: 'cash_session',
        entityId: id,
        reason: varianceReason || '',
        beforeState: cs,
        afterState: updated,
      });

      res.json(updated);
    } catch (err) {
      console.error('POST /finance/cash-sessions/:id/close error:', err);
      res.status(500).json({ error: 'Erreur lors de la clôture de caisse.' });
    }
  }
);

commercialBackofficeRouter.post(
  '/finance/expenses',
  requireModule('finance'),
  requirePermission('create'),
  async (req: AuthRequest, res) => {
    try {
      const { supplierName, category, departmentId, buildingId, costCenter, description, amountXaf, receiptRef, expenseDate } = req.body;
      if (!supplierName || !description || !amountXaf) {
        return res.status(400).json({ error: 'Fournisseur, libellé et montant obligatoires.' });
      }
      const expenseCode = `DEP-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;

      const [created] = await db
        .insert(expenses)
        .values({
          expenseCode,
          supplierName,
          category: category || 'Fournitures',
          departmentId: departmentId ? Number(departmentId) : null,
          buildingId: buildingId ? Number(buildingId) : null,
          costCenter: costCenter || '',
          description,
          amountXaf: Number(amountXaf),
          status: 'pending',
          receiptRef: receiptRef || '',
          requestedByUid: req.authUser?.uid || 'system',
          expenseDate: expenseDate || new Date().toISOString().slice(0, 10),
        })
        .returning();

      await recordAudit(db, req, {
        action: 'expense.create',
        entityType: 'expense',
        entityId: created.id,
        buildingId: created.buildingId,
        afterState: created,
      });

      res.status(201).json(created);
    } catch (err) {
      console.error('POST /finance/expenses error:', err);
      res.status(500).json({ error: 'Erreur lors de la saisie de dépense.' });
    }
  }
);

commercialBackofficeRouter.patch(
  '/finance/expenses/:id',
  requireModule('finance'),
  requirePermission('approve'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { status } = req.body;
      const [updated] = await db
        .update(expenses)
        .set({
          status,
          approvedByUid: req.authUser?.uid || 'system',
        })
        .where(eq(expenses.id, id))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Dépense introuvable.' });

      await recordAudit(db, req, {
        action: 'expense.status',
        entityType: 'expense',
        entityId: id,
        afterState: { status },
      });

      res.json(updated);
    } catch (err) {
      console.error('PATCH /finance/expenses/:id error:', err);
      res.status(500).json({ error: 'Erreur lors de la mise à jour de dépense.' });
    }
  }
);

commercialBackofficeRouter.post(
  '/finance/night-audit',
  requireModule('finance'),
  requirePermission('close_cash'),
  async (req: AuthRequest, res) => {
    try {
      const auditDate = (req.body.auditDate as string) || new Date().toISOString().slice(0, 10);
      const [existing] = await db.select().from(nightAudits).where(eq(nightAudits.auditDate, auditDate));
      if (existing) {
        return res.status(400).json({ error: `Clôture journalière déjà effectuée pour le ${auditDate}.` });
      }

      const [allSpaces, inHouseRes, allPos, allPayments, openSessions, departuresToday] = await Promise.all([
        db.select().from(spaces).where(eq(spaces.spaceKind, 'room')),
        db.select().from(reservations).where(eq(reservations.status, 'checked_in')),
        db.select().from(posOrders),
        db.select().from(payments),
        db.select().from(cashSessions).where(eq(cashSessions.status, 'open')),
        db.select().from(reservations).where(and(eq(reservations.checkOutDate, auditDate), eq(reservations.status, 'checked_in'))),
      ]);

      const sellable = allSpaces.filter((s) => s.isActive && s.hkStatus !== 'out_of_service').length;
      const roomsSold = inHouseRes.length;
      const occPct = sellable > 0 ? Math.round((roomsSold / sellable) * 100) : 0;
      const roomRev = inHouseRes.reduce((s, r) => s + r.nightlyRateXaf, 0);
      const posRev = allPos
        .filter((o) => o.status === 'paid' || o.status === 'charged_to_folio')
        .reduce((s, o) => s + o.totalXaf, 0);
      const confPay = allPayments
        .filter((p) => p.status === 'confirmed' || p.status === 'reconciled')
        .reduce((s, p) => s + p.amountXaf, 0);

      const [created] = await db
        .insert(nightAudits)
        .values({
          auditDate,
          totalRoomsSold: roomsSold,
          occupancyRatePct: occPct,
          roomRevenueXaf: roomRev,
          posRevenueXaf: posRev,
          confirmedPaymentsXaf: confPay,
          openCashSessionsCount: openSessions.length,
          departuresPendingCount: departuresToday.length,
          notes: req.body.notes || 'Clôture journalière exécutée.',
          closedByUid: req.authUser?.uid || 'system',
          closedByName: req.authUser?.displayName || 'Auditeur / Réception',
        })
        .returning();

      await recordAudit(db, req, {
        action: 'finance.night_audit',
        entityType: 'night_audit',
        entityId: created.id,
        afterState: created,
      });

      res.status(201).json(created);
    } catch (err) {
      console.error('POST /finance/night-audit error:', err);
      res.status(500).json({ error: 'Erreur lors de la clôture journalière.' });
    }
  }
);

// ---------------------------------------------------------------------------
// RAPPORTS BI & EXPORTS OHADA / CSV
// ---------------------------------------------------------------------------

commercialBackofficeRouter.get('/reports/summary', requireModule('reports'), async (req: AuthRequest, res) => {
  try {
    const buildingId = req.query.buildingId ? Number(req.query.buildingId) : null;
    const [allBuildings, allSpaces, allRes, allPayments, allExpenses, allOrders, allWorkOrders, allHk, allStocks, allBalances] =
      await Promise.all([
        db.select().from(buildings).orderBy(asc(buildings.code)),
        db.select().from(spaces),
        db.select().from(reservations),
        db.select().from(payments),
        db.select().from(expenses),
        db.select().from(posOrders),
        db.select().from(workOrders),
        db.select().from(housekeepingTasks),
        db.select().from(stockItems),
        db.select().from(stockBalances),
      ]);

    const filteredSpaces = buildingId ? allSpaces.filter((s) => s.buildingId === buildingId) : allSpaces;
    const filteredRes = buildingId ? allRes.filter((r) => r.buildingId === buildingId) : allRes;
    const filteredExp = buildingId ? allExpenses.filter((e) => e.buildingId === buildingId) : allExpenses;

    const bySource: Record<string, number> = {};
    for (const r of filteredRes) {
      bySource[r.source] = (bySource[r.source] || 0) + 1;
    }

    const byPayMethod: Record<string, number> = {};
    for (const p of allPayments.filter((x) => x.status === 'confirmed' || x.status === 'reconciled')) {
      byPayMethod[p.method] = (byPayMethod[p.method] || 0) + p.amountXaf;
    }

    const buildingPerf = allBuildings.map((b) => {
      const bRooms = allSpaces.filter((s) => s.buildingId === b.id && s.spaceKind === 'room');
      const occ = bRooms.filter((r) => r.occupancyStatus === 'occupied').length;
      const rev = allRes
        .filter((r) => r.buildingId === b.id && ['checked_in', 'checked_out'].includes(r.status))
        .reduce((s, r) => s + r.nightlyRateXaf, 0);
      const woOpen = allWorkOrders.filter(
        (w) => w.buildingId === b.id && !['resolved', 'verified', 'closed'].includes(w.status)
      ).length;
      return {
        buildingId: b.id,
        code: b.code,
        name: b.name,
        totalRooms: bRooms.length,
        occupiedRooms: occ,
        occupancyPct: bRooms.length > 0 ? Math.round((occ / bRooms.length) * 100) : 0,
        roomRevenueXaf: rev,
        openWorkOrders: woOpen,
      };
    });

    const stockValuationXaf = allBalances.reduce((sum, bal) => {
      const item = allStocks.find((i) => i.id === bal.itemId);
      return sum + Math.round(bal.quantity * (item?.lastUnitCostXaf || 0));
    }, 0);

    res.json({
      buildingPerformance: buildingPerf,
      reservationsBySource: bySource,
      paymentsByMethod: byPayMethod,
      totalRooms: filteredSpaces.filter((s) => s.spaceKind === 'room').length,
      totalPosRevenueXaf: allOrders
        .filter((o) => o.status === 'paid' || o.status === 'charged_to_folio')
        .reduce((s, o) => s + o.totalXaf, 0),
      totalExpensesXaf: filteredExp.reduce((s, e) => s + e.amountXaf, 0),
      stockValuationXaf,
      housekeepingTotal: allHk.length,
      housekeepingInspected: allHk.filter((h) => h.status === 'inspected').length,
      maintenanceOpen: allWorkOrders.filter((w) => !['resolved', 'verified', 'closed'].includes(w.status)).length,
    });
  } catch (err) {
    console.error('GET /reports/summary error:', err);
    res.status(500).json({ error: 'Erreur lors du calcul des rapports.' });
  }
});

commercialBackofficeRouter.get(
  '/reports/export',
  requireModule('reports'),
  requirePermission('export_data'),
  async (req: AuthRequest, res) => {
    try {
      const exportType = String(req.query.type || 'ohada_journal');
      let csv = '\uFEFF'; // UTF-8 BOM for Excel

      if (exportType === 'ohada_journal') {
        csv += 'Date;Reference;Type;Methode;Statut;Montant_XAF;Libelle\n';
        const pays = await db.select().from(payments).orderBy(desc(payments.createdAt));
        for (const p of pays) {
          csv += `${p.createdAt.toISOString().slice(0, 10)};${p.paymentRef};Encaissement;${p.method};${p.status};${p.amountXaf};"${(p.reason || '').replace(/"/g, '""')}"\n`;
        }
        const exps = await db.select().from(expenses).orderBy(desc(expenses.createdAt));
        for (const e of exps) {
          csv += `${e.expenseDate};${e.expenseCode};Depense;${e.category};${e.status};-${e.amountXaf};"${e.supplierName} - ${e.description.replace(/"/g, '""')}"\n`;
        }
      } else if (exportType === 'reservations') {
        csv += 'Code;CheckIn;CheckOut;Statut;Source;Tarif_Nuitee_XAF\n';
        const resRows = await db.select().from(reservations).orderBy(desc(reservations.checkInDate));
        for (const r of resRows) {
          csv += `${r.code};${r.checkInDate};${r.checkOutDate};${r.status};${r.source};${r.nightlyRateXaf}\n`;
        }
      } else {
        csv += 'SKU;Article;Famille;Unite;Seuil_Min;Cout_Unitaire_XAF\n';
        const items = await db.select().from(stockItems).orderBy(asc(stockItems.sku));
        for (const i of items) {
          csv += `${i.sku};"${i.name.replace(/"/g, '""')}";${i.family};${i.unit};${i.minThreshold};${i.lastUnitCostXaf}\n`;
        }
      }

      await recordAudit(db, req, {
        action: 'report.export_csv',
        entityType: 'export',
        entityId: exportType,
      });

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="xaviera-${exportType}-${new Date().toISOString().slice(0, 10)}.csv"`);
      res.send(csv);
    } catch (err) {
      console.error('GET /reports/export error:', err);
      res.status(500).json({ error: "Erreur lors de l'export CSV." });
    }
  }
);

// ---------------------------------------------------------------------------
// ADMINISTRATION, RBAC, AUDIT, INTÉGRATIONS & VALIDATION / PURGE
// ---------------------------------------------------------------------------

commercialBackofficeRouter.get('/admin/overview', requireModule('admin'), async (_req: AuthRequest, res) => {
  try {
    const [allUsers, allAudits, allIntegrations, [settings], allBuildings, allDepts, allOutlets, verif] =
      await Promise.all([
        db.select().from(users).orderBy(asc(users.email)),
        db.select().from(auditEvents).orderBy(desc(auditEvents.createdAt)).limit(100),
        db.select().from(integrationConfigs).orderBy(asc(integrationConfigs.key)),
        db.select().from(hotelSettings).limit(1),
        db.select().from(buildings).orderBy(asc(buildings.code)),
        db.select().from(departments).orderBy(asc(departments.name)),
        db.select().from(outlets).orderBy(asc(outlets.code)),
        verifyValidationBatch(DEFAULT_SEED_BATCH_ID),
      ]);

    res.json({
      users: allUsers,
      auditEvents: allAudits,
      integrations: allIntegrations,
      settings,
      buildings: allBuildings,
      departments: allDepts,
      outlets: allOutlets,
      validationSummary: verif,
      availableRoles: ROLES,
    });
  } catch (err) {
    console.error('GET /admin/overview error:', err);
    res.status(500).json({ error: "Erreur lors du chargement de l'administration." });
  }
});

commercialBackofficeRouter.patch(
  '/admin/users/:id',
  requireModule('admin'),
  requirePermission('manage_users'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { role, isActive, buildingId, departmentId, isTemporary, accessExpiresAt } = req.body;
      const [existing] = await db.select().from(users).where(eq(users.id, id));
      if (!existing) return res.status(404).json({ error: 'Utilisateur introuvable.' });

      if (role && !(ROLES as readonly string[]).includes(role)) {
        return res.status(400).json({ error: 'Rôle invalide.' });
      }

      const [updated] = await db
        .update(users)
        .set({
          role: role ?? existing.role,
          isActive: isActive !== undefined ? Boolean(isActive) : existing.isActive,
          buildingId: buildingId !== undefined ? (buildingId ? Number(buildingId) : null) : existing.buildingId,
          departmentId: departmentId !== undefined ? (departmentId ? Number(departmentId) : null) : existing.departmentId,
          isTemporary: isTemporary !== undefined ? Boolean(isTemporary) : existing.isTemporary,
          accessExpiresAt: accessExpiresAt ? new Date(accessExpiresAt) : existing.accessExpiresAt,
          updatedAt: new Date(),
        })
        .where(eq(users.id, id))
        .returning();

      await recordAudit(db, req, {
        action: 'admin.user_update',
        entityType: 'user',
        entityId: id,
        beforeState: { role: existing.role, isActive: existing.isActive },
        afterState: { role: updated.role, isActive: updated.isActive },
      });

      res.json(updated);
    } catch (err) {
      console.error('PATCH /admin/users/:id error:', err);
      res.status(500).json({ error: "Erreur lors de la modification de l'utilisateur." });
    }
  }
);

commercialBackofficeRouter.post(
  '/admin/validation/seed',
  requireModule('admin'),
  requirePermission('manage_users'),
  async (req: AuthRequest, res) => {
    try {
      const result = await seedValidationDataset(DEFAULT_SEED_BATCH_ID);
      await recordAudit(db, req, {
        action: 'admin.validation_seed',
        entityType: 'validation_batch',
        entityId: DEFAULT_SEED_BATCH_ID,
      });
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Erreur lors de la génération du jeu de validation.' });
    }
  }
);

commercialBackofficeRouter.post(
  '/admin/validation/verify',
  requireModule('admin'),
  async (_req: AuthRequest, res) => {
    try {
      const result = await verifyValidationBatch(DEFAULT_SEED_BATCH_ID);
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Erreur lors de la vérification.' });
    }
  }
);

commercialBackofficeRouter.post(
  '/admin/validation/purge',
  requireModule('admin'),
  requirePermission('manage_users'),
  async (req: AuthRequest, res) => {
    try {
      const { confirmText } = req.body;
      if (confirmText !== 'PURGER-VALIDATION') {
        return res.status(400).json({ error: 'Saisissez "PURGER-VALIDATION" pour confirmer la purge.' });
      }
      const result = await purgeValidationDataset(DEFAULT_SEED_BATCH_ID);
      await recordAudit(db, req, {
        action: 'admin.validation_purge',
        entityType: 'validation_batch',
        entityId: DEFAULT_SEED_BATCH_ID,
        reason: 'Purge explicite administrateur avant mise en production',
      });
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Erreur lors de la purge.' });
    }
  }
);

commercialBackofficeRouter.get(
  '/admin/backup',
  requireModule('admin'),
  requirePermission('export_data'),
  async (req: AuthRequest, res) => {
    try {
      const [settings, bldgs, flrs, spcs, rts, resRows, gstRows, flRows] = await Promise.all([
        db.select().from(hotelSettings),
        db.select().from(buildings),
        db.select().from(floors),
        db.select().from(spaces),
        db.select().from(roomTypes),
        db.select().from(reservations),
        db.select().from(guests),
        db.select().from(folios),
      ]);

      await recordAudit(db, req, {
        action: 'admin.backup_export',
        entityType: 'backup',
        entityId: crypto.randomUUID(),
      });

      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="xaviera-backup-${new Date().toISOString().slice(0, 10)}.json"`
      );
      res.send(
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            hotelSettings: settings,
            buildings: bldgs,
            floors: flrs,
            spaces: spcs,
            roomTypes: rts,
            reservations: resRows,
            guests: gstRows,
            folios: flRows,
          },
          null,
          2
        )
      );
    } catch (err) {
      console.error('GET /admin/backup error:', err);
      res.status(500).json({ error: 'Erreur lors de la sauvegarde JSON.' });
    }
  }
);
