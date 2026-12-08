import { Router } from 'express';
import { and, asc, desc, eq, ne } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  cashSessions,
  companies,
  folioLines,
  folios,
  guestComplaints,
  guests,
  housekeepingTasks,
  invoices,
  notifications,
  payments,
  reservations,
  roomTypes,
  spaces,
  stays,
} from '../../db/schema.ts';
import { recordAudit, requireModule, requirePermission, type AuthRequest } from '../../middleware/auth.ts';

export const pmsCrmRouter = Router();

function computeNights(checkIn: string, checkOut: string): number {
  const a = new Date(`${checkIn}T00:00:00Z`).getTime();
  const b = new Date(`${checkOut}T00:00:00Z`).getTime();
  const diff = Math.round((b - a) / (1000 * 60 * 60 * 24));
  return Math.max(1, diff);
}

async function recalculateFolio(tx: any, folioId: number) {
  const lines = await tx.select().from(folioLines).where(eq(folioLines.folioId, folioId));
  const payRows = await tx.select().from(payments).where(eq(payments.folioId, folioId));

  const totalCharges = lines.reduce((sum: number, l: any) => sum + Number(l.totalXaf || 0), 0);
  const totalConfirmedPayments = payRows
    .filter((p: any) => p.status === 'confirmed' || p.status === 'reconciled')
    .reduce((sum: number, p: any) => sum + Number(p.amountXaf || 0), 0);
  const refundedTotal = payRows
    .filter((p: any) => p.status === 'refunded')
    .reduce((sum: number, p: any) => sum + Number(p.amountXaf || 0), 0);

  const netPaid = totalConfirmedPayments - refundedTotal;
  const balance = totalCharges - netPaid;

  const [updated] = await tx
    .update(folios)
    .set({
      totalChargesXaf: totalCharges,
      totalPaymentsXaf: netPaid,
      balanceXaf: balance,
      status: balance <= 0 && totalCharges > 0 ? 'settled' : 'open',
      updatedAt: new Date(),
    })
    .where(eq(folios.id, folioId))
    .returning();
  return updated;
}

pmsCrmRouter.get('/pms/reservations', requireModule('pms'), async (req: AuthRequest, res) => {
  try {
    const [allRes, allGuests, allCompanies, allSpaces, allRoomTypes, allFolios] = await Promise.all([
      db.select().from(reservations).orderBy(desc(reservations.createdAt)),
      db.select().from(guests),
      db.select().from(companies),
      db.select().from(spaces),
      db.select().from(roomTypes),
      db.select().from(folios),
    ]);

    const guestMap = new Map(allGuests.map((g) => [g.id, g]));
    const compMap = new Map(allCompanies.map((c) => [c.id, c]));
    const spaceMap = new Map(allSpaces.map((s) => [s.id, s]));
    const rtMap = new Map(allRoomTypes.map((r) => [r.id, r]));
    const folioMap = new Map(allFolios.map((f) => [f.reservationId, f]));

    const q = String(req.query.q || '').trim().toLowerCase();
    const status = String(req.query.status || '');
    const buildingId = req.query.buildingId ? Number(req.query.buildingId) : null;

    const enriched = allRes
      .map((r) => {
        const guest = guestMap.get(r.guestId);
        const company = r.companyId ? compMap.get(r.companyId) : null;
        const space = r.spaceId ? spaceMap.get(r.spaceId) : null;
        const roomType = rtMap.get(r.roomTypeId);
        const folio = folioMap.get(r.id);
        return {
          ...r,
          guestName: guest?.fullName || 'Client inconnu',
          guestPhone: guest?.phone || '',
          guestVip: guest?.vipStatus || 'standard',
          companyName: company?.name || null,
          spaceName: space?.name || 'Non attribuée',
          spaceCode: space?.stableCode || null,
          spaceHkStatus: space?.hkStatus || null,
          roomTypeName: roomType?.name || '',
          folioId: folio?.id || null,
          folioNumber: folio?.folioNumber || null,
          folioBalanceXaf: folio?.balanceXaf ?? 0,
          folioTotalXaf: folio?.totalChargesXaf ?? 0,
        };
      })
      .filter((r) => {
        if (buildingId && r.buildingId !== buildingId) return false;
        if (status && r.status !== status) return false;
        if (q) {
          const hay = `${r.code} ${r.guestName} ${r.spaceName} ${r.companyName || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    res.json(enriched);
  } catch (err) {
    console.error('GET /pms/reservations error:', err);
    res.status(500).json({ error: 'Erreur lors du chargement des réservations.' });
  }
});

pmsCrmRouter.post(
  '/pms/reservations',
  requireModule('pms'),
  requirePermission('create'),
  async (req: AuthRequest, res) => {
    try {
      const {
        guestId,
        companyId,
        roomTypeId,
        spaceId,
        source,
        status,
        checkInDate,
        checkOutDate,
        adults,
        children,
        nightlyRateXaf,
        depositRequiredXaf,
        specialRequests,
        groupName,
      } = req.body;

      if (!guestId || !roomTypeId || !checkInDate || !checkOutDate) {
        return res.status(400).json({ error: 'Client, type de chambre et dates obligatoires.' });
      }
      if (checkOutDate <= checkInDate) {
        return res.status(400).json({ error: 'La date de départ doit être postérieure à la date d’arrivée.' });
      }

      const result = await db.transaction(async (tx) => {
        const [rt] = await tx.select().from(roomTypes).where(eq(roomTypes.id, Number(roomTypeId)));
        if (!rt) throw new Error('Catégorie de chambre introuvable.');

        let buildingId: number | null = null;

        if (spaceId) {
          const [spc] = await tx.select().from(spaces).where(eq(spaces.id, Number(spaceId)));
          if (!spc || !spc.isActive) throw new Error('Unité introuvable ou inactive.');
          if (spc.hkStatus === 'out_of_service') {
            throw new Error(`La chambre ${spc.name} est hors service et ne peut pas être attribuée.`);
          }
          buildingId = spc.buildingId;

          // Check date overlap on the same space for active reservations
          const existing = await tx
            .select()
            .from(reservations)
            .where(
              and(
                eq(reservations.spaceId, spc.id),
                ne(reservations.status, 'cancelled'),
                ne(reservations.status, 'no_show'),
                ne(reservations.status, 'checked_out'),
                ne(reservations.status, 'closed')
              )
            );
          const overlap = existing.find(
            (e: any) => e.checkInDate < checkOutDate && e.checkOutDate > checkInDate
          );
          if (overlap) {
            throw new Error(
              `Conflit d’attribution : ${spc.name} est déjà réservée (${overlap.code} du ${overlap.checkInDate} au ${overlap.checkOutDate}).`
            );
          }
        } else {
          // Verify overall roomType availability
          const typeSpaces = await tx
            .select()
            .from(spaces)
            .where(and(eq(spaces.roomTypeId, rt.id), eq(spaces.isActive, true)));
          const sellableCount = typeSpaces.filter((s: any) => s.hkStatus !== 'out_of_service').length;
          const activeTypeRes = await tx
            .select()
            .from(reservations)
            .where(
              and(
                eq(reservations.roomTypeId, rt.id),
                ne(reservations.status, 'cancelled'),
                ne(reservations.status, 'no_show'),
                ne(reservations.status, 'checked_out'),
                ne(reservations.status, 'closed')
              )
            );
          const overlappingCount = activeTypeRes.filter(
            (e: any) => e.checkInDate < checkOutDate && e.checkOutDate > checkInDate
          ).length;
          if (overlappingCount >= sellableCount && sellableCount > 0) {
            throw new Error(`Capacité atteinte pour la catégorie ${rt.name} sur ces dates.`);
          }
        }

        const rate = nightlyRateXaf !== undefined ? Number(nightlyRateXaf) : rt.baseRateXaf;
        const nights = computeNights(checkInDate, checkOutDate);
        const code = `RES-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

        const [createdRes] = await tx
          .insert(reservations)
          .values({
            code,
            guestId: Number(guestId),
            companyId: companyId ? Number(companyId) : null,
            roomTypeId: rt.id,
            spaceId: spaceId ? Number(spaceId) : null,
            buildingId,
            source: source || 'direct',
            status: status || 'confirmed',
            checkInDate,
            checkOutDate,
            adults: Number(adults || 1),
            children: Number(children || 0),
            nightlyRateXaf: rate,
            depositRequiredXaf: depositRequiredXaf !== undefined ? Number(depositRequiredXaf) : rate,
            specialRequests: specialRequests || '',
            groupName: groupName || '',
            createdByUid: req.firebaseUid || 'system',
          })
          .returning();

        const folioNumber = `FOL-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
        const [folio] = await tx
          .insert(folios)
          .values({
            folioNumber,
            reservationId: createdRes.id,
            guestId: createdRes.guestId,
            companyId: createdRes.companyId,
            status: 'open',
          })
          .returning();

        await tx.insert(folioLines).values([
          {
            folioId: folio.id,
            lineType: 'room',
            description: `Hébergement ${rt.name} (${nights} nuit${nights > 1 ? 's' : ''})`,
            quantity: nights,
            unitPriceXaf: rate,
            taxRatePct: 19.25,
            totalXaf: nights * rate,
            sourceModule: 'pms',
            sourceRefId: createdRes.code,
            splitTarget: createdRes.companyId ? 'company' : 'guest',
            postedByUid: req.firebaseUid || 'system',
          },
          {
            folioId: folio.id,
            lineType: 'tax',
            description: `Taxe de séjour (${nights} nuit${nights > 1 ? 's' : ''})`,
            quantity: nights,
            unitPriceXaf: 1000,
            taxRatePct: 0,
            totalXaf: nights * 1000,
            sourceModule: 'pms',
            sourceRefId: createdRes.code,
            splitTarget: createdRes.companyId ? 'company' : 'guest',
            postedByUid: req.firebaseUid || 'system',
          },
        ]);

        await recalculateFolio(tx, folio.id);

        if (createdRes.spaceId && createdRes.status === 'confirmed') {
          await tx
            .update(spaces)
            .set({ occupancyStatus: 'reserved', updatedAt: new Date() })
            .where(and(eq(spaces.id, createdRes.spaceId), eq(spaces.occupancyStatus, 'vacant')));
        }

        await recordAudit(tx, req, {
          action: 'RESERVATION_CREATED',
          entityType: 'reservation',
          entityId: createdRes.code,
          buildingId,
          afterState: createdRes,
        });

        return { reservation: createdRes, folio };
      });

      res.status(201).json(result);
    } catch (err: any) {
      console.error('POST /pms/reservations error:', err);
      res.status(400).json({ error: err.message || 'Impossible de créer la réservation.' });
    }
  }
);

pmsCrmRouter.post(
  '/pms/reservations/:id/check-in',
  requireModule('pms'),
  requirePermission('edit'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { spaceId, keyCardCount } = req.body;

      const updated = await db.transaction(async (tx) => {
        const [r] = await tx.select().from(reservations).where(eq(reservations.id, id));
        if (!r) throw new Error('Réservation introuvable.');
        if (r.status === 'checked_in') throw new Error('Le client est déjà en séjour.');
        if (['cancelled', 'no_show', 'checked_out', 'closed'].includes(r.status)) {
          throw new Error(`Check-in impossible sur statut "${r.status}".`);
        }

        const targetSpaceId = spaceId ? Number(spaceId) : r.spaceId;
        if (!targetSpaceId) throw new Error('Veuillez attribuer une chambre avant le check-in.');

        const [spc] = await tx.select().from(spaces).where(eq(spaces.id, targetSpaceId));
        if (!spc || !spc.isActive) throw new Error('Chambre introuvable.');
        if (spc.hkStatus === 'out_of_service') throw new Error('Chambre hors service.');
        if (spc.occupancyStatus === 'occupied') throw new Error('Cette chambre est déjà occupée.');
        if (spc.hkStatus === 'dirty' || spc.hkStatus === 'in_progress') {
          throw new Error(`La chambre ${spc.name} n’est pas encore prête (statut : ${spc.hkStatus}).`);
        }

        // Prevent overlap on chosen space
        const others = await tx
          .select()
          .from(reservations)
          .where(and(eq(reservations.spaceId, spc.id), ne(reservations.id, r.id)));
        const conflict = others.find(
          (o: any) =>
            !['cancelled', 'no_show', 'checked_out', 'closed'].includes(o.status) &&
            o.checkInDate < r.checkOutDate &&
            o.checkOutDate > r.checkInDate
        );
        if (conflict) {
          throw new Error(`Conflit avec la réservation ${conflict.code} sur ${spc.name}.`);
        }

        const [resUpdated] = await tx
          .update(reservations)
          .set({
            spaceId: spc.id,
            buildingId: spc.buildingId,
            status: 'checked_in',
            updatedAt: new Date(),
          })
          .where(eq(reservations.id, id))
          .returning();

        await tx
          .update(spaces)
          .set({ occupancyStatus: 'occupied', hkStatus: 'occupied', updatedAt: new Date() })
          .where(eq(spaces.id, spc.id));

        const [stay] = await tx
          .insert(stays)
          .values({
            reservationId: r.id,
            spaceId: spc.id,
            guestId: r.guestId,
            keyCardCount: Number(keyCardCount || 1),
            status: 'active',
          })
          .returning();

        await tx
          .update(folios)
          .set({ stayId: stay.id, updatedAt: new Date() })
          .where(eq(folios.reservationId, r.id));

        await recordAudit(tx, req, {
          action: 'CHECK_IN_COMPLETED',
          entityType: 'reservation',
          entityId: r.code,
          buildingId: spc.buildingId,
          afterState: { spaceId: spc.id, stayId: stay.id },
        });

        return { reservation: resUpdated, stay };
      });

      res.json(updated);
    } catch (err: any) {
      console.error('Check-in error:', err);
      res.status(400).json({ error: err.message || 'Échec du check-in.' });
    }
  }
);

pmsCrmRouter.post(
  '/pms/reservations/:id/check-out',
  requireModule('pms'),
  requirePermission('edit'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { allowCorporateBalance, notes } = req.body;

      const updated = await db.transaction(async (tx) => {
        const [r] = await tx.select().from(reservations).where(eq(reservations.id, id));
        if (!r) throw new Error('Réservation introuvable.');
        if (r.status !== 'checked_in') throw new Error('Le séjour n’est pas actif.');

        const [folio] = await tx.select().from(folios).where(eq(folios.reservationId, r.id));
        if (folio && folio.balanceXaf > 0 && !allowCorporateBalance) {
          throw new Error(
            `Solde client impayé (${folio.balanceXaf.toLocaleString('fr-FR')} FCFA). Encaissez le règlement ou cochez le report facture société.`
          );
        }

        const [resUpdated] = await tx
          .update(reservations)
          .set({ status: 'checked_out', updatedAt: new Date() })
          .where(eq(reservations.id, id))
          .returning();

        await tx
          .update(stays)
          .set({ status: 'completed', actualCheckOutAt: new Date(), notes: notes || '' })
          .where(and(eq(stays.reservationId, r.id), eq(stays.status, 'active')));

        if (r.spaceId) {
          await tx
            .update(spaces)
            .set({ occupancyStatus: 'vacant', hkStatus: 'dirty', updatedAt: new Date() })
            .where(eq(spaces.id, r.spaceId));

          // Automated workflow: trigger housekeeping checkout clean task
          await tx.insert(housekeepingTasks).values({
            spaceId: r.spaceId,
            buildingId: r.buildingId || 1,
            taskType: 'checkout_clean',
            priority: 'high',
            status: 'pending',
            checklist: { bedLinen: false, bathroom: false, amenities: false, equipmentCheck: false },
            notes: `Départ dossier ${r.code} — nettoyage complet requis avant remise en vente.`,
            scheduledDate: new Date().toISOString().slice(0, 10),
          });
        }

        await recordAudit(tx, req, {
          action: 'CHECK_OUT_COMPLETED',
          entityType: 'reservation',
          entityId: r.code,
          buildingId: r.buildingId,
          reason: allowCorporateBalance ? 'Check-out avec facturation société différée' : 'Solde réglé',
        });

        return resUpdated;
      });

      res.json(updated);
    } catch (err: any) {
      console.error('Check-out error:', err);
      res.status(400).json({ error: err.message || 'Échec du check-out.' });
    }
  }
);

pmsCrmRouter.patch(
  '/pms/reservations/:id/status',
  requireModule('pms'),
  requirePermission('cancel'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { status, reason } = req.body;
      if (!status) return res.status(400).json({ error: 'Statut requis.' });
      if (['cancelled', 'no_show'].includes(status) && !String(reason || '').trim()) {
        return res.status(400).json({ error: 'Un motif écrit est obligatoire pour toute annulation ou no-show.' });
      }

      const updated = await db.transaction(async (tx) => {
        const [before] = await tx.select().from(reservations).where(eq(reservations.id, id));
        if (!before) throw new Error('Réservation introuvable.');

        const [row] = await tx
          .update(reservations)
          .set({ status, updatedAt: new Date() })
          .where(eq(reservations.id, id))
          .returning();

        if (before.spaceId && ['cancelled', 'no_show'].includes(status)) {
          await tx
            .update(spaces)
            .set({ occupancyStatus: 'vacant', updatedAt: new Date() })
            .where(and(eq(spaces.id, before.spaceId), eq(spaces.occupancyStatus, 'reserved')));
        }

        await recordAudit(tx, req, {
          action: 'RESERVATION_STATUS_CHANGED',
          entityType: 'reservation',
          entityId: before.code,
          buildingId: before.buildingId,
          reason: reason || '',
          beforeState: { status: before.status },
          afterState: { status },
        });
        return row;
      });

      res.json(updated);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Impossible de modifier le statut.' });
    }
  }
);

pmsCrmRouter.post(
  '/pms/reservations/:id/change-room',
  requireModule('pms'),
  requirePermission('edit'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { newSpaceId, reason } = req.body;
      if (!newSpaceId || !String(reason || '').trim()) {
        return res.status(400).json({ error: 'Nouvelle chambre et motif requis.' });
      }

      const updated = await db.transaction(async (tx) => {
        const [r] = await tx.select().from(reservations).where(eq(reservations.id, id));
        if (!r) throw new Error('Réservation introuvable.');
        const [newSpc] = await tx.select().from(spaces).where(eq(spaces.id, Number(newSpaceId)));
        if (!newSpc || newSpc.hkStatus === 'out_of_service' || newSpc.occupancyStatus === 'occupied') {
          throw new Error('La chambre cible n’est pas disponible.');
        }

        if (r.spaceId && r.status === 'checked_in') {
          await tx
            .update(spaces)
            .set({ occupancyStatus: 'vacant', hkStatus: 'dirty', updatedAt: new Date() })
            .where(eq(spaces.id, r.spaceId));
          await tx
            .update(spaces)
            .set({ occupancyStatus: 'occupied', hkStatus: 'occupied', updatedAt: new Date() })
            .where(eq(spaces.id, newSpc.id));
          await tx
            .update(stays)
            .set({ spaceId: newSpc.id })
            .where(and(eq(stays.reservationId, r.id), eq(stays.status, 'active')));
        }

        const [row] = await tx
          .update(reservations)
          .set({ spaceId: newSpc.id, buildingId: newSpc.buildingId, updatedAt: new Date() })
          .where(eq(reservations.id, id))
          .returning();

        await recordAudit(tx, req, {
          action: 'ROOM_CHANGED',
          entityType: 'reservation',
          entityId: r.code,
          buildingId: newSpc.buildingId,
          reason,
          beforeState: { spaceId: r.spaceId },
          afterState: { spaceId: newSpc.id },
        });
        return row;
      });
      res.json(updated);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Impossible de changer la chambre.' });
    }
  }
);

pmsCrmRouter.get('/pms/folios/:reservationId', requireModule('pms'), async (req: AuthRequest, res) => {
  try {
    const reservationId = Number(req.params.reservationId);
    const [folio] = await db.select().from(folios).where(eq(folios.reservationId, reservationId));
    if (!folio) return res.status(404).json({ error: 'Folio introuvable.' });

    const [lines, payRows, invRows] = await Promise.all([
      db.select().from(folioLines).where(eq(folioLines.folioId, folio.id)).orderBy(asc(folioLines.postedAt)),
      db.select().from(payments).where(eq(payments.folioId, folio.id)).orderBy(desc(payments.createdAt)),
      db.select().from(invoices).where(eq(invoices.folioId, folio.id)).orderBy(desc(invoices.issuedAt)),
    ]);

    res.json({ folio, lines, payments: payRows, invoices: invRows });
  } catch (err) {
    res.status(500).json({ error: 'Erreur lors du chargement du folio.' });
  }
});

pmsCrmRouter.post(
  '/pms/folios/:folioId/lines',
  requireModule('pms'),
  requirePermission('create'),
  async (req: AuthRequest, res) => {
    try {
      const folioId = Number(req.params.folioId);
      const { lineType, description, quantity, unitPriceXaf, splitTarget, reason } = req.body;
      if (!description || unitPriceXaf === undefined) {
        return res.status(400).json({ error: 'Libellé et montant requis.' });
      }
      if (['discount', 'adjustment'].includes(lineType)) {
        if (!['admin_system', 'direction_generale', 'ops_manager', 'head_reception', 'fnb_manager'].includes(req.effectiveRole || '')) {
          return res.status(403).json({ error: 'Remise ou ajustement réservé à un profil autorisé.' });
        }
        if (!String(reason || '').trim()) {
          return res.status(400).json({ error: 'Motif obligatoire pour toute remise ou ajustement.' });
        }
      }

      const qty = Number(quantity || 1);
      const unit = Number(unitPriceXaf);
      const rawTotal = Math.round(qty * unit);
      const total = lineType === 'discount' ? -Math.abs(rawTotal) : rawTotal;

      const updated = await db.transaction(async (tx) => {
        await tx.insert(folioLines).values({
          folioId,
          lineType: lineType || 'service',
          description,
          quantity: qty,
          unitPriceXaf: unit,
          taxRatePct: 19.25,
          totalXaf: total,
          sourceModule: 'pms',
          splitTarget: splitTarget || 'guest',
          reason: reason || '',
          postedByUid: req.firebaseUid || 'system',
        });
        const fol = await recalculateFolio(tx, folioId);
        await recordAudit(tx, req, {
          action: 'FOLIO_LINE_POSTED',
          entityType: 'folio',
          entityId: folioId,
          reason: reason || description,
          afterState: { lineType, description, totalXaf: total },
        });
        return fol;
      });
      res.status(201).json(updated);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Erreur imputation folio.' });
    }
  }
);

pmsCrmRouter.post(
  '/pms/folios/:folioId/payments',
  requireModule('pms'),
  requirePermission('create'),
  async (req: AuthRequest, res) => {
    try {
      const folioId = Number(req.params.folioId);
      const { method, amountXaf, externalRef, idempotencyKey, status, reason } = req.body;
      const amount = Number(amountXaf);
      if (!method || !amount || amount <= 0) {
        return res.status(400).json({ error: 'Mode de paiement et montant positif requis.' });
      }

      // Guard: Mobile Money / card external gateways must not fake settlement without provider confirmation
      const effectiveStatus = status || 'confirmed';
      if (['mtn_momo', 'orange_money', 'card'].includes(method) && effectiveStatus === 'confirmed' && !externalRef) {
        return res.status(400).json({
          error: 'Pour Mobile Money ou carte, renseignez la référence de confirmation du prestataire ou enregistrez en statut "En attente".',
        });
      }

      const key = idempotencyKey || `pay-${folioId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      const result = await db.transaction(async (tx) => {
        const existingIdem = await tx.select().from(payments).where(eq(payments.idempotencyKey, key));
        if (existingIdem.length > 0) {
          const [fol] = await tx.select().from(folios).where(eq(folios.id, folioId));
          return { payment: existingIdem[0], folio: fol, deduplicated: true };
        }

        // Attach open cash session if paying cash
        let cashSessionId: number | null = null;
        if (method === 'cash' && effectiveStatus === 'confirmed') {
          const openSessions = await tx
            .select()
            .from(cashSessions)
            .where(eq(cashSessions.status, 'open'))
            .limit(1);
          if (openSessions.length > 0) {
            cashSessionId = openSessions[0].id;
            await tx
              .update(cashSessions)
              .set({ expectedCashXaf: openSessions[0].expectedCashXaf + amount })
              .where(eq(cashSessions.id, cashSessionId));
          }
        }

        const paymentRef = `PAY-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
        const [pay] = await tx
          .insert(payments)
          .values({
            paymentRef,
            folioId,
            cashSessionId,
            method,
            status: effectiveStatus,
            amountXaf: amount,
            externalRef: externalRef || '',
            idempotencyKey: key,
            reason: reason || 'Encaissement folio',
            receivedByUid: req.firebaseUid || 'system',
            confirmedAt: effectiveStatus === 'confirmed' ? new Date() : null,
          })
          .returning();

        const fol = await recalculateFolio(tx, folioId);
        await recordAudit(tx, req, {
          action: 'PAYMENT_RECORDED',
          entityType: 'payment',
          entityId: paymentRef,
          reason: reason || method,
          afterState: pay,
        });
        return { payment: pay, folio: fol, deduplicated: false };
      });

      res.status(201).json(result);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Erreur lors de l’enregistrement du paiement.' });
    }
  }
);

pmsCrmRouter.post(
  '/pms/folios/:folioId/refund',
  requirePermission('refund'),
  async (req: AuthRequest, res) => {
    try {
      const folioId = Number(req.params.folioId);
      const { amountXaf, method, reason } = req.body;
      const amount = Number(amountXaf);
      if (!amount || amount <= 0 || !String(reason || '').trim()) {
        return res.status(400).json({ error: 'Montant positif et motif écrit obligatoire pour tout remboursement.' });
      }

      const result = await db.transaction(async (tx) => {
        const paymentRef = `RMB-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
        const [pay] = await tx
          .insert(payments)
          .values({
            paymentRef,
            folioId,
            method: method || 'cash',
            status: 'refunded',
            amountXaf: amount,
            idempotencyKey: `ref-${folioId}-${Date.now()}`,
            reason,
            receivedByUid: req.firebaseUid || 'system',
            confirmedAt: new Date(),
          })
          .returning();
        const fol = await recalculateFolio(tx, folioId);
        await recordAudit(tx, req, {
          action: 'REFUND_ISSUED',
          entityType: 'payment',
          entityId: paymentRef,
          reason,
          afterState: pay,
        });
        return { payment: pay, folio: fol };
      });

      res.status(201).json(result);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Erreur remboursement.' });
    }
  }
);

pmsCrmRouter.post(
  '/pms/folios/:folioId/invoices',
  requireModule('pms'),
  requirePermission('create'),
  async (req: AuthRequest, res) => {
    try {
      const folioId = Number(req.params.folioId);
      const docType = req.body.docType || 'invoice';
      const [folio] = await db.select().from(folios).where(eq(folios.id, folioId));
      if (!folio) return res.status(404).json({ error: 'Folio introuvable.' });

      const ttc = folio.totalChargesXaf;
      const ht = Math.round(ttc / 1.1925);
      const tax = ttc - ht;
      const prefix = docType === 'proforma' ? 'PRO' : docType === 'credit_note' ? 'AVO' : 'FAC';
      const invoiceNumber = `XH-${prefix}-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

      const created = await db.transaction(async (tx) => {
        const [inv] = await tx
          .insert(invoices)
          .values({
            invoiceNumber,
            docType,
            folioId,
            guestId: folio.guestId,
            companyId: folio.companyId,
            subtotalHtXaf: docType === 'credit_note' ? -Math.abs(ht) : ht,
            taxAmountXaf: docType === 'credit_note' ? -Math.abs(tax) : tax,
            totalTtcXaf: docType === 'credit_note' ? -Math.abs(ttc) : ttc,
            status: docType === 'proforma' ? 'draft' : 'finalized',
            fiscalSnapshot: {
              currency: 'XAF',
              cgiReference: 'CGI Cameroun Art. 150 (paramétrage à valider par conseil fiscal)',
              issuedAt: new Date().toISOString(),
            },
            issuedByUid: req.firebaseUid || 'system',
          })
          .returning();

        await recordAudit(tx, req, {
          action: 'INVOICE_GENERATED',
          entityType: 'invoice',
          entityId: invoiceNumber,
          afterState: inv,
        });
        return inv;
      });
      res.status(201).json(created);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Impossible de générer la facture.' });
    }
  }
);

// ---------------------------------------------------------------------------
// CRM : CLIENTS, SOCIÉTÉS, DOUBLONS & RÉCLAMATIONS
// ---------------------------------------------------------------------------

pmsCrmRouter.get('/crm/data', requireModule('crm'), async (_req: AuthRequest, res) => {
  try {
    const [allGuests, allCompanies, allComplaints, allRes] = await Promise.all([
      db.select().from(guests).where(eq(guests.isMerged, false)).orderBy(desc(guests.createdAt)),
      db.select().from(companies).orderBy(asc(companies.name)),
      db.select().from(guestComplaints).orderBy(desc(guestComplaints.createdAt)),
      db.select().from(reservations),
    ]);

    const enrichedGuests = allGuests.map((g) => {
      const staysCount = allRes.filter((r) => r.guestId === g.id && r.status !== 'cancelled').length;
      return { ...g, staysCount };
    });

    res.json({
      guests: enrichedGuests,
      companies: allCompanies,
      complaints: allComplaints,
    });
  } catch (err) {
    res.status(500).json({ error: 'Erreur lors du chargement CRM.' });
  }
});

pmsCrmRouter.post('/crm/guests', requireModule('crm'), requirePermission('create'), async (req: AuthRequest, res) => {
  try {
    const { fullName, email, phone, nationality, idType, idNumberMasked, companyId, vipStatus, preferences, consentMarketing, notes } = req.body;
    if (!fullName) return res.status(400).json({ error: 'Nom complet du client requis.' });

    const [created] = await db
      .insert(guests)
      .values({
        fullName: String(fullName).trim(),
        email: email || '',
        phone: phone || '',
        nationality: nationality || 'Camerounaise',
        idType: idType || 'CNI',
        idNumberMasked: idNumberMasked || '',
        companyId: companyId ? Number(companyId) : null,
        vipStatus: vipStatus || 'standard',
        preferences: Array.isArray(preferences) ? preferences : [],
        consentMarketing: Boolean(consentMarketing),
        consentUpdatedAt: new Date(),
        notes: notes || '',
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: 'Erreur création fiche client.' });
  }
});

pmsCrmRouter.post('/crm/guests/merge', requireModule('crm'), requirePermission('approve'), async (req: AuthRequest, res) => {
  try {
    const { primaryGuestId, duplicateGuestId, reason } = req.body;
    if (!primaryGuestId || !duplicateGuestId || primaryGuestId === duplicateGuestId || !String(reason || '').trim()) {
      return res.status(400).json({ error: 'Sélectionnez deux fiches distinctes et saisissez un motif.' });
    }
    const pId = Number(primaryGuestId);
    const dId = Number(duplicateGuestId);

    await db.transaction(async (tx) => {
      await tx.update(reservations).set({ guestId: pId }).where(eq(reservations.guestId, dId));
      await tx.update(folios).set({ guestId: pId }).where(eq(folios.guestId, dId));
      await tx.update(stays).set({ guestId: pId }).where(eq(stays.guestId, dId));
      await tx.update(guestComplaints).set({ guestId: pId }).where(eq(guestComplaints.guestId, dId));
      await tx
        .update(guests)
        .set({ isMerged: true, mergedIntoId: pId, updatedAt: new Date() })
        .where(eq(guests.id, dId));
      await recordAudit(tx, req, {
        action: 'GUEST_PROFILE_MERGED',
        entityType: 'guest',
        entityId: `${dId}->${pId}`,
        reason,
      });
    });

    res.json({ merged: true, primaryGuestId: pId, duplicateGuestId: dId });
  } catch (err) {
    res.status(500).json({ error: 'Erreur lors de la fusion des doublons.' });
  }
});

pmsCrmRouter.post('/crm/companies', requireModule('crm'), requirePermission('create'), async (req: AuthRequest, res) => {
  try {
    const { name, taxId, contactName, email, phone, address, creditLimitXaf, paymentTermsDays } = req.body;
    if (!name) return res.status(400).json({ error: 'Raison sociale requise.' });
    const [created] = await db
      .insert(companies)
      .values({
        name,
        taxId: taxId || '',
        contactName: contactName || '',
        email: email || '',
        phone: phone || '',
        address: address || '',
        creditLimitXaf: Number(creditLimitXaf || 0),
        paymentTermsDays: Number(paymentTermsDays || 30),
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: 'Erreur création société.' });
  }
});

pmsCrmRouter.post('/crm/complaints', requireModule('crm'), requirePermission('create'), async (req: AuthRequest, res) => {
  try {
    const { guestId, buildingId, spaceId, category, urgency, description } = req.body;
    if (!guestId || !category || !description) {
      return res.status(400).json({ error: 'Client, catégorie et description requis.' });
    }
    const [created] = await db
      .insert(guestComplaints)
      .values({
        guestId: Number(guestId),
        buildingId: buildingId ? Number(buildingId) : null,
        spaceId: spaceId ? Number(spaceId) : null,
        category,
        urgency: urgency || 'normal',
        description,
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: 'Erreur enregistrement réclamation.' });
  }
});

pmsCrmRouter.patch('/crm/complaints/:id', requireModule('crm'), requirePermission('edit'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { status, resolutionNotes } = req.body;
    const [updated] = await db
      .update(guestComplaints)
      .set({ status: status || 'resolved', resolutionNotes: resolutionNotes || '' })
      .where(eq(guestComplaints.id, id))
      .returning();
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Erreur mise à jour réclamation.' });
  }
});
