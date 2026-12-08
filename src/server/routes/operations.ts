import { Router } from 'express';
import { asc, desc, eq } from 'drizzle-orm';
import crypto from 'crypto';
import { db } from '../../db/index.ts';
import {
  assets,
  buildings,
  departments,
  floors,
  folioLines,
  folios,
  guestRequests,
  guests,
  handovers,
  housekeepingTasks,
  incidents,
  internalTasks,
  lostItems,
  maintenancePlans,
  notifications,
  procedures,
  reservations,
  spaces,
  workOrders,
  zones,
} from '../../db/schema.ts';
import { recordAudit, requireModule, requirePermission, type AuthRequest } from '../../middleware/auth.ts';
import { hasActionPerm } from '../../shared/rbac.ts';

export const operationsRouter = Router();

// ---------------------------------------------------------------------------
// HOUSEKEEPING & DEMANDES CLIENTS
// ---------------------------------------------------------------------------

operationsRouter.get('/housekeeping/data', requireModule('housekeeping'), async (req: AuthRequest, res) => {
  try {
    const buildingId = req.query.buildingId ? Number(req.query.buildingId) : null;
    const [allBuildings, allFloors, allSpaces, allTasks, allRequests] = await Promise.all([
      db.select().from(buildings).orderBy(asc(buildings.code)),
      db.select().from(floors).orderBy(asc(floors.sortOrder)),
      db.select().from(spaces).orderBy(asc(spaces.stableCode)),
      db.select().from(housekeepingTasks).orderBy(desc(housekeepingTasks.createdAt)),
      db.select().from(guestRequests).orderBy(desc(guestRequests.createdAt)),
    ]);

    res.json({
      buildings: allBuildings,
      floors: buildingId ? allFloors.filter((f) => f.buildingId === buildingId) : allFloors,
      spaces: buildingId
        ? allSpaces.filter((s) => s.buildingId === buildingId && s.spaceKind === 'room')
        : allSpaces.filter((s) => s.spaceKind === 'room'),
      tasks: buildingId ? allTasks.filter((t) => t.buildingId === buildingId) : allTasks,
      guestRequests: buildingId ? allRequests.filter((r) => r.buildingId === buildingId) : allRequests,
    });
  } catch (err) {
    console.error('GET /housekeeping/data error:', err);
    res.status(500).json({ error: 'Erreur lors du chargement du module hébergement.' });
  }
});

operationsRouter.post(
  '/housekeeping/tasks',
  requireModule('housekeeping'),
  requirePermission('create'),
  async (req: AuthRequest, res) => {
    try {
      const { spaceId, taskType, assignedToName, priority, notes, scheduledDate } = req.body;
      const [space] = await db.select().from(spaces).where(eq(spaces.id, Number(spaceId)));
      if (!space) return res.status(404).json({ error: 'Espace introuvable.' });

      const [created] = await db
        .insert(housekeepingTasks)
        .values({
          spaceId: space.id,
          buildingId: space.buildingId,
          taskType: taskType || 'checkout_clean',
          assignedToName: assignedToName || 'Équipe Étage',
          priority: priority || 'normal',
          status: 'pending',
          checklist: { bedLinen: false, bathroom: false, amenities: false, equipmentCheck: false },
          notes: notes || '',
          scheduledDate: scheduledDate || new Date().toISOString().slice(0, 10),
        })
        .returning();

      await recordAudit(db, req, {
        action: 'hk.task_create',
        entityType: 'housekeeping_task',
        entityId: created.id,
        buildingId: space.buildingId,
        afterState: created,
      });

      res.status(201).json(created);
    } catch (err) {
      console.error('POST /housekeeping/tasks error:', err);
      res.status(500).json({ error: 'Erreur lors de la création de la tâche étages.' });
    }
  }
);

operationsRouter.patch(
  '/housekeeping/tasks/:id',
  requireModule('housekeeping'),
  requirePermission('edit'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { status, checklist, notes, assignedToName } = req.body;
      const [existing] = await db.select().from(housekeepingTasks).where(eq(housekeepingTasks.id, id));
      if (!existing) return res.status(404).json({ error: 'Tâche introuvable.' });

      const nextChecklist = checklist ?? existing.checklist;
      const nextStatus = status ?? existing.status;

      if (nextStatus === 'inspected') {
        if (!hasActionPerm(req.effectiveRole || 'auditor', 'approve') && req.effectiveRole !== 'head_reception') {
          return res.status(403).json({
            error: "Seul le responsable hébergement ou chef de réception peut valider l'inspection finale.",
          });
        }
        const allChecked =
          nextChecklist.bedLinen &&
          nextChecklist.bathroom &&
          nextChecklist.amenities &&
          nextChecklist.equipmentCheck;
        if (!allChecked) {
          return res.status(400).json({
            error: "Les 4 points de la checklist (literie, salle d'eau, produits d'accueil, équipements) doivent être cochés avant validation.",
          });
        }
      }

      const updated = await db.transaction(async (tx) => {
        const patch: Record<string, unknown> = {
          status: nextStatus,
          checklist: nextChecklist,
          notes: notes !== undefined ? notes : existing.notes,
          assignedToName: assignedToName !== undefined ? assignedToName : existing.assignedToName,
        };
        if (nextStatus === 'in_progress' && !existing.startedAt) patch.startedAt = new Date();
        if (nextStatus === 'completed' || nextStatus === 'inspected') patch.completedAt = new Date();
        if (nextStatus === 'inspected') patch.inspectedByUid = req.authUser?.uid;

        const [row] = await tx
          .update(housekeepingTasks)
          .set(patch)
          .where(eq(housekeepingTasks.id, id))
          .returning();

        // Synchronize space housekeeping status
        const [sp] = await tx.select().from(spaces).where(eq(spaces.id, existing.spaceId));
        if (sp && sp.hkStatus !== 'out_of_service') {
          let newHkStatus = sp.hkStatus;
          if (nextStatus === 'in_progress') newHkStatus = 'in_progress';
          else if (nextStatus === 'completed') newHkStatus = 'clean';
          else if (nextStatus === 'inspected') newHkStatus = sp.occupancyStatus === 'occupied' ? 'occupied' : 'inspected';
          else if (nextStatus === 'issue_flagged') newHkStatus = 'to_check';

          if (newHkStatus !== sp.hkStatus) {
            await tx.update(spaces).set({ hkStatus: newHkStatus, updatedAt: new Date() }).where(eq(spaces.id, sp.id));
          }
        }

        await recordAudit(tx, req, {
          action: 'hk.task_update',
          entityType: 'housekeeping_task',
          entityId: id,
          buildingId: existing.buildingId,
          beforeState: existing,
          afterState: row,
        });
        return row;
      });

      res.json(updated);
    } catch (err) {
      console.error('PATCH /housekeeping/tasks/:id error:', err);
      res.status(500).json({ error: 'Erreur lors de la mise à jour de la tâche étages.' });
    }
  }
);

operationsRouter.patch(
  '/housekeeping/spaces/:id/status',
  requireModule('housekeeping'),
  requirePermission('edit'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { hkStatus, reason } = req.body;
      const allowed = ['clean', 'dirty', 'in_progress', 'inspected', 'occupied', 'dnd', 'to_check', 'out_of_service'];
      if (!allowed.includes(hkStatus)) {
        return res.status(400).json({ error: 'Statut de chambre invalide.' });
      }
      const [existing] = await db.select().from(spaces).where(eq(spaces.id, id));
      if (!existing) return res.status(404).json({ error: 'Espace introuvable.' });

      if (hkStatus === 'inspected' && !hasActionPerm(req.effectiveRole || 'auditor', 'approve')) {
        return res.status(403).json({ error: 'Validation inspectée réservée à la supervision.' });
      }

      const [updated] = await db
        .update(spaces)
        .set({ hkStatus, updatedAt: new Date() })
        .where(eq(spaces.id, id))
        .returning();

      await recordAudit(db, req, {
        action: 'space.hk_status_change',
        entityType: 'space',
        entityId: id,
        buildingId: existing.buildingId,
        reason: reason || '',
        beforeState: { hkStatus: existing.hkStatus },
        afterState: { hkStatus },
      });

      res.json(updated);
    } catch (err) {
      console.error('PATCH /housekeeping/spaces/:id/status error:', err);
      res.status(500).json({ error: 'Erreur lors du changement de statut chambre.' });
    }
  }
);

operationsRouter.post(
  '/guest-requests',
  requireModule('housekeeping'),
  requirePermission('create'),
  async (req: AuthRequest, res) => {
    try {
      const { reservationId, guestId, spaceId, category, description, priority, assignedRole, chargeXaf } = req.body;
      if (!description) return res.status(400).json({ error: 'Description de la demande obligatoire.' });

      let buildingId: number | null = null;
      if (spaceId) {
        const [sp] = await db.select().from(spaces).where(eq(spaces.id, Number(spaceId)));
        if (sp) buildingId = sp.buildingId;
      }

      const [created] = await db
        .insert(guestRequests)
        .values({
          reservationId: reservationId ? Number(reservationId) : null,
          guestId: guestId ? Number(guestId) : null,
          spaceId: spaceId ? Number(spaceId) : null,
          buildingId,
          category: category || 'housekeeping',
          description,
          priority: priority || 'normal',
          assignedRole: assignedRole || 'head_housekeeping',
          chargeXaf: Number(chargeXaf || 0),
          status: 'open',
          createdByUid: req.authUser?.uid || 'system',
        })
        .returning();

      await recordAudit(db, req, {
        action: 'guest_request.create',
        entityType: 'guest_request',
        entityId: created.id,
        buildingId,
        afterState: created,
      });

      res.status(201).json(created);
    } catch (err) {
      console.error('POST /guest-requests error:', err);
      res.status(500).json({ error: 'Erreur lors de la création de la demande client.' });
    }
  }
);

operationsRouter.patch(
  '/guest-requests/:id',
  requireModule('housekeeping'),
  requirePermission('edit'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { status, chargeXaf } = req.body;
      const [existing] = await db.select().from(guestRequests).where(eq(guestRequests.id, id));
      if (!existing) return res.status(404).json({ error: 'Demande introuvable.' });

      const updated = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(guestRequests)
          .set({
            status: status ?? existing.status,
            chargeXaf: chargeXaf !== undefined ? Number(chargeXaf) : existing.chargeXaf,
          })
          .where(eq(guestRequests.id, id))
          .returning();

        // Post billable charge to open folio if requested and linked to a reservation
        const finalCharge = chargeXaf !== undefined ? Number(chargeXaf) : existing.chargeXaf;
        if (status === 'billed' && existing.status !== 'billed' && finalCharge > 0 && existing.reservationId) {
          const [folio] = await tx
            .select()
            .from(folios)
            .where(eq(folios.reservationId, existing.reservationId));
          if (folio) {
            await tx.insert(folioLines).values({
              folioId: folio.id,
              lineType: 'service',
              description: `Service client : ${existing.description}`,
              quantity: 1,
              unitPriceXaf: finalCharge,
              taxRatePct: 19.25,
              totalXaf: finalCharge,
              sourceModule: 'housekeeping',
              sourceRefId: `REQ-${existing.id}`,
              splitTarget: 'guest',
              postedByUid: req.authUser?.uid || 'system',
            });
            const newCharges = folio.totalChargesXaf + finalCharge;
            await tx
              .update(folios)
              .set({
                totalChargesXaf: newCharges,
                balanceXaf: newCharges - folio.totalPaymentsXaf,
                updatedAt: new Date(),
              })
              .where(eq(folios.id, folio.id));
          }
        }

        await recordAudit(tx, req, {
          action: 'guest_request.update',
          entityType: 'guest_request',
          entityId: id,
          buildingId: existing.buildingId,
          beforeState: existing,
          afterState: row,
        });
        return row;
      });

      res.json(updated);
    } catch (err) {
      console.error('PATCH /guest-requests/:id error:', err);
      res.status(500).json({ error: 'Erreur lors de la mise à jour de la demande.' });
    }
  }
);

// ---------------------------------------------------------------------------
// MAINTENANCE, ACTIFS & QR CODES
// ---------------------------------------------------------------------------

operationsRouter.get('/maintenance/data', requireModule('maintenance'), async (req: AuthRequest, res) => {
  try {
    const buildingId = req.query.buildingId ? Number(req.query.buildingId) : null;
    const [allBuildings, allFloors, allZones, allSpaces, allAssets, allOrders, allPlans] = await Promise.all([
      db.select().from(buildings).orderBy(asc(buildings.code)),
      db.select().from(floors).orderBy(asc(floors.sortOrder)),
      db.select().from(zones),
      db.select().from(spaces).orderBy(asc(spaces.stableCode)),
      db.select().from(assets).orderBy(asc(assets.assetCode)),
      db.select().from(workOrders).orderBy(desc(workOrders.createdAt)),
      db.select().from(maintenancePlans).orderBy(asc(maintenancePlans.nextDueDate)),
    ]);

    res.json({
      buildings: allBuildings,
      floors: buildingId ? allFloors.filter((f) => f.buildingId === buildingId) : allFloors,
      zones: buildingId ? allZones.filter((z) => z.buildingId === buildingId) : allZones,
      spaces: buildingId ? allSpaces.filter((s) => s.buildingId === buildingId) : allSpaces,
      assets: buildingId ? allAssets.filter((a) => a.buildingId === buildingId) : allAssets,
      workOrders: buildingId ? allOrders.filter((w) => w.buildingId === buildingId) : allOrders,
      plans: buildingId ? allPlans.filter((p) => p.buildingId === buildingId) : allPlans,
    });
  } catch (err) {
    console.error('GET /maintenance/data error:', err);
    res.status(500).json({ error: 'Erreur lors du chargement de la maintenance.' });
  }
});

operationsRouter.post(
  '/maintenance/assets',
  requireModule('maintenance'),
  requirePermission('create'),
  async (req: AuthRequest, res) => {
    try {
      const { assetCode, name, category, buildingId, floorId, zoneId, spaceId, brand, model, serialNumber, warrantyUntil } = req.body;
      if (!assetCode || !name || !buildingId) {
        return res.status(400).json({ error: 'Code actif, nom et bâtiment obligatoires.' });
      }
      const qrToken = `XAV-AST-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const [created] = await db
        .insert(assets)
        .values({
          assetCode,
          name,
          category: category || 'hvac',
          buildingId: Number(buildingId),
          floorId: floorId ? Number(floorId) : null,
          zoneId: zoneId ? Number(zoneId) : null,
          spaceId: spaceId ? Number(spaceId) : null,
          brand: brand || '',
          model: model || '',
          serialNumber: serialNumber || '',
          warrantyUntil: warrantyUntil || '',
          status: 'operational',
          qrToken,
        })
        .returning();

      await recordAudit(db, req, {
        action: 'asset.create',
        entityType: 'asset',
        entityId: created.id,
        buildingId: created.buildingId,
        afterState: created,
      });

      res.status(201).json(created);
    } catch (err) {
      console.error('POST /maintenance/assets error:', err);
      res.status(500).json({ error: "Erreur lors de la création de l'équipement." });
    }
  }
);

operationsRouter.post(
  '/maintenance/work-orders',
  requireModule('maintenance'),
  requirePermission('create'),
  async (req: AuthRequest, res) => {
    try {
      const { assetId, buildingId, spaceId, assignedToName, priority, blockSpace, description } = req.body;
      if (!buildingId || !description) {
        return res.status(400).json({ error: 'Bâtiment et description du ticket obligatoires.' });
      }
      const ticketCode = `OT-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;

      const created = await db.transaction(async (tx) => {
        const [wo] = await tx
          .insert(workOrders)
          .values({
            ticketCode,
            assetId: assetId ? Number(assetId) : null,
            buildingId: Number(buildingId),
            spaceId: spaceId ? Number(spaceId) : null,
            reportedByUid: req.authUser?.uid || 'system',
            assignedToName: assignedToName || 'Service Technique',
            priority: priority || 'normal',
            blockSpace: Boolean(blockSpace),
            description,
            status: 'new',
          })
          .returning();

        if (blockSpace && spaceId) {
          await tx
            .update(spaces)
            .set({ hkStatus: 'out_of_service', occupancyStatus: 'blocked', updatedAt: new Date() })
            .where(eq(spaces.id, Number(spaceId)));
        }

        if (priority === 'critical' || blockSpace) {
          await tx.insert(notifications).values({
            targetRole: 'ops_manager',
            severity: 'critical',
            title: `Ticket technique ${ticketCode}`,
            message: `${description}${blockSpace ? ' (Espace bloqué hors service)' : ''}`,
            recommendedAction: 'Affecter technicien et vérifier impact hébergement',
            responsibleRole: 'maintenance_tech',
            linkedModule: 'maintenance',
            linkedId: String(wo.id),
            buildingId: Number(buildingId),
          });
        }

        await recordAudit(tx, req, {
          action: 'work_order.create',
          entityType: 'work_order',
          entityId: wo.id,
          buildingId: Number(buildingId),
          afterState: wo,
        });
        return wo;
      });

      res.status(201).json(created);
    } catch (err) {
      console.error('POST /maintenance/work-orders error:', err);
      res.status(500).json({ error: "Erreur lors de la création de l'ordre de travail." });
    }
  }
);

operationsRouter.patch(
  '/maintenance/work-orders/:id',
  requireModule('maintenance'),
  requirePermission('edit'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { status, assignedToName, partsCostXaf, laborMinutes, resolutionReport, blockSpace } = req.body;
      const [existing] = await db.select().from(workOrders).where(eq(workOrders.id, id));
      if (!existing) return res.status(404).json({ error: 'Ordre de travail introuvable.' });

      const nextStatus = status ?? existing.status;
      if (nextStatus === 'verified' && !hasActionPerm(req.effectiveRole || 'auditor', 'approve')) {
        return res.status(403).json({ error: 'Vérification finale réservée à la supervision technique ou exploitation.' });
      }

      const updated = await db.transaction(async (tx) => {
        const [wo] = await tx
          .update(workOrders)
          .set({
            status: nextStatus,
            assignedToName: assignedToName ?? existing.assignedToName,
            partsCostXaf: partsCostXaf !== undefined ? Number(partsCostXaf) : existing.partsCostXaf,
            laborMinutes: laborMinutes !== undefined ? Number(laborMinutes) : existing.laborMinutes,
            resolutionReport: resolutionReport ?? existing.resolutionReport,
            blockSpace: blockSpace !== undefined ? Boolean(blockSpace) : existing.blockSpace,
            verifiedByUid: nextStatus === 'verified' ? req.authUser?.uid : existing.verifiedByUid,
            updatedAt: new Date(),
          })
          .where(eq(workOrders.id, id))
          .returning();

        // Synchronize space out_of_service / reopening
        if (wo.spaceId) {
          if (wo.blockSpace && !['verified', 'closed'].includes(nextStatus)) {
            await tx
              .update(spaces)
              .set({ hkStatus: 'out_of_service', occupancyStatus: 'blocked', updatedAt: new Date() })
              .where(eq(spaces.id, wo.spaceId));
          } else if (existing.blockSpace && ['verified', 'closed'].includes(nextStatus)) {
            await tx
              .update(spaces)
              .set({ hkStatus: 'to_check', occupancyStatus: 'vacant', updatedAt: new Date() })
              .where(eq(spaces.id, wo.spaceId));
          }
        }

        await recordAudit(tx, req, {
          action: 'work_order.update',
          entityType: 'work_order',
          entityId: id,
          buildingId: existing.buildingId,
          beforeState: existing,
          afterState: wo,
        });
        return wo;
      });

      res.json(updated);
    } catch (err) {
      console.error('PATCH /maintenance/work-orders/:id error:', err);
      res.status(500).json({ error: "Erreur lors de la mise à jour de l'ordre de travail." });
    }
  }
);

operationsRouter.post(
  '/maintenance/plans/:id/complete',
  requireModule('maintenance'),
  requirePermission('edit'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const [plan] = await db.select().from(maintenancePlans).where(eq(maintenancePlans.id, id));
      if (!plan) return res.status(404).json({ error: 'Plan préventif introuvable.' });

      const nextDate = new Date();
      if (plan.frequency === 'daily') nextDate.setDate(nextDate.getDate() + 1);
      else if (plan.frequency === 'weekly') nextDate.setDate(nextDate.getDate() + 7);
      else if (plan.frequency === 'quarterly') nextDate.setMonth(nextDate.getMonth() + 3);
      else nextDate.setMonth(nextDate.getMonth() + 1);

      const [updated] = await db
        .update(maintenancePlans)
        .set({
          lastCompletedAt: new Date(),
          nextDueDate: nextDate.toISOString().slice(0, 10),
        })
        .where(eq(maintenancePlans.id, id))
        .returning();

      await recordAudit(db, req, {
        action: 'maintenance_plan.complete',
        entityType: 'maintenance_plan',
        entityId: id,
        buildingId: plan.buildingId,
        afterState: updated,
      });

      res.json(updated);
    } catch (err) {
      console.error('POST /maintenance/plans/:id/complete error:', err);
      res.status(500).json({ error: 'Erreur lors de la validation du plan préventif.' });
    }
  }
);

// ---------------------------------------------------------------------------
// SÉCURITÉ, OBJETS TROUVÉS, PASSATION, TÂCHES INTERNES & PROCÉDURES
// ---------------------------------------------------------------------------

operationsRouter.get('/security-comms/data', requireModule('comms'), async (req: AuthRequest, res) => {
  try {
    const buildingId = req.query.buildingId ? Number(req.query.buildingId) : null;
    const role = req.effectiveRole || 'auditor';
    const canSeeConfidential = hasActionPerm(role, 'view_confidential_incidents');

    const [allBuildings, allDepartments, allSpaces, allIncidents, allLost, allHandovers, allTasks, allProcs] =
      await Promise.all([
        db.select().from(buildings).orderBy(asc(buildings.code)),
        db.select().from(departments).orderBy(asc(departments.name)),
        db.select().from(spaces).orderBy(asc(spaces.stableCode)),
        db.select().from(incidents).orderBy(desc(incidents.occurredAt)),
        db.select().from(lostItems).orderBy(desc(lostItems.foundAt)),
        db.select().from(handovers).orderBy(desc(handovers.createdAt)),
        db.select().from(internalTasks).orderBy(desc(internalTasks.createdAt)),
        db.select().from(procedures).orderBy(asc(procedures.code)),
      ]);

    const filteredIncidents = (buildingId ? allIncidents.filter((i) => i.buildingId === buildingId) : allIncidents)
      .filter((i) => !i.isConfidential || canSeeConfidential);

    res.json({
      buildings: allBuildings,
      departments: allDepartments,
      spaces: allSpaces,
      incidents: filteredIncidents,
      lostItems: buildingId ? allLost.filter((l) => l.buildingId === buildingId) : allLost,
      handovers: buildingId ? allHandovers.filter((h) => h.buildingId === buildingId) : allHandovers,
      tasks: buildingId ? allTasks.filter((t) => t.buildingId === buildingId) : allTasks,
      procedures: allProcs.filter((p) => !p.isRestricted || canSeeConfidential),
      canSeeConfidential,
    });
  } catch (err) {
    console.error('GET /security-comms/data error:', err);
    res.status(500).json({ error: 'Erreur lors du chargement sécurité et consignes.' });
  }
});

operationsRouter.post(
  '/incidents',
  requireModule('security'),
  requirePermission('create'),
  async (req: AuthRequest, res) => {
    try {
      const { category, severity, isConfidential, buildingId, spaceId, title, description, immediateActions } = req.body;
      if (!title || !description) return res.status(400).json({ error: 'Titre et description obligatoires.' });
      const incidentCode = `INC-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;

      const [created] = await db
        .insert(incidents)
        .values({
          incidentCode,
          category: category || 'security',
          severity: severity || 'medium',
          isConfidential: Boolean(isConfidential),
          buildingId: buildingId ? Number(buildingId) : null,
          spaceId: spaceId ? Number(spaceId) : null,
          title,
          description,
          immediateActions: immediateActions || '',
          status: 'open',
          reportedByUid: req.authUser?.uid || 'system',
          reportedByName: req.authUser?.displayName || 'Collaborateur',
        })
        .returning();

      await recordAudit(db, req, {
        action: 'incident.create',
        entityType: 'incident',
        entityId: created.id,
        buildingId: created.buildingId,
        afterState: { incidentCode, severity, isConfidential: created.isConfidential },
      });

      res.status(201).json(created);
    } catch (err) {
      console.error('POST /incidents error:', err);
      res.status(500).json({ error: "Erreur lors de l'enregistrement de l'incident." });
    }
  }
);

operationsRouter.patch(
  '/incidents/:id',
  requireModule('security'),
  requirePermission('edit'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { status, immediateActions } = req.body;
      const [existing] = await db.select().from(incidents).where(eq(incidents.id, id));
      if (!existing) return res.status(404).json({ error: 'Incident introuvable.' });

      if (existing.isConfidential && !hasActionPerm(req.effectiveRole || 'auditor', 'view_confidential_incidents')) {
        return res.status(403).json({ error: 'Accès confidentiel requis.' });
      }

      const [updated] = await db
        .update(incidents)
        .set({
          status: status ?? existing.status,
          immediateActions: immediateActions ?? existing.immediateActions,
        })
        .where(eq(incidents.id, id))
        .returning();

      await recordAudit(db, req, {
        action: 'incident.update',
        entityType: 'incident',
        entityId: id,
        buildingId: existing.buildingId,
        beforeState: existing,
        afterState: updated,
      });

      res.json(updated);
    } catch (err) {
      console.error('PATCH /incidents/:id error:', err);
      res.status(500).json({ error: "Erreur lors de la mise à jour de l'incident." });
    }
  }
);

operationsRouter.post(
  '/lost-items',
  requireModule('security'),
  requirePermission('create'),
  async (req: AuthRequest, res) => {
    try {
      const { buildingId, spaceId, description, foundByName, storageLocation } = req.body;
      if (!description) return res.status(400).json({ error: "Description de l'objet obligatoire." });
      const itemCode = `OBJ-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;

      const [created] = await db
        .insert(lostItems)
        .values({
          itemCode,
          buildingId: buildingId ? Number(buildingId) : null,
          spaceId: spaceId ? Number(spaceId) : null,
          description,
          foundByName: foundByName || req.authUser?.displayName || 'Équipe',
          storageLocation: storageLocation || 'Coffre Réception',
          status: 'stored',
        })
        .returning();

      await recordAudit(db, req, {
        action: 'lost_item.create',
        entityType: 'lost_item',
        entityId: created.id,
        buildingId: created.buildingId,
        afterState: created,
      });

      res.status(201).json(created);
    } catch (err) {
      console.error('POST /lost-items error:', err);
      res.status(500).json({ error: "Erreur lors de l'enregistrement de l'objet trouvé." });
    }
  }
);

operationsRouter.patch(
  '/lost-items/:id',
  requireModule('security'),
  requirePermission('edit'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { status, claimantName, claimantIdVerified, storageLocation } = req.body;
      const [existing] = await db.select().from(lostItems).where(eq(lostItems.id, id));
      if (!existing) return res.status(404).json({ error: 'Objet introuvable.' });

      if (status === 'returned' && (!claimantName || !claimantIdVerified)) {
        return res.status(400).json({
          error: "La restitution exige le nom du bénéficiaire et la vérification de sa pièce d'identité.",
        });
      }

      const [updated] = await db
        .update(lostItems)
        .set({
          status: status ?? existing.status,
          claimantName: claimantName ?? existing.claimantName,
          claimantIdVerified: claimantIdVerified !== undefined ? Boolean(claimantIdVerified) : existing.claimantIdVerified,
          storageLocation: storageLocation ?? existing.storageLocation,
          returnedAt: status === 'returned' ? new Date() : existing.returnedAt,
        })
        .where(eq(lostItems.id, id))
        .returning();

      await recordAudit(db, req, {
        action: 'lost_item.update',
        entityType: 'lost_item',
        entityId: id,
        buildingId: existing.buildingId,
        beforeState: existing,
        afterState: updated,
      });

      res.json(updated);
    } catch (err) {
      console.error('PATCH /lost-items/:id error:', err);
      res.status(500).json({ error: "Erreur lors de la mise à jour de l'objet." });
    }
  }
);

operationsRouter.post(
  '/handovers',
  requireModule('comms'),
  requirePermission('create'),
  async (req: AuthRequest, res) => {
    try {
      const { departmentId, buildingId, shiftName, summary, openIssues, pendingFollowUps } = req.body;
      if (!summary) return res.status(400).json({ error: 'Synthèse de passation obligatoire.' });

      const [created] = await db
        .insert(handovers)
        .values({
          departmentId: departmentId ? Number(departmentId) : null,
          buildingId: buildingId ? Number(buildingId) : null,
          shiftName: shiftName || 'Matin',
          summary,
          openIssues: openIssues || '',
          pendingFollowUps: pendingFollowUps || '',
          createdByUid: req.authUser?.uid || 'system',
          createdByName: req.authUser?.displayName || 'Collaborateur',
          shiftDate: new Date().toISOString().slice(0, 10),
        })
        .returning();

      await recordAudit(db, req, {
        action: 'handover.create',
        entityType: 'handover',
        entityId: created.id,
        buildingId: created.buildingId,
      });

      res.status(201).json(created);
    } catch (err) {
      console.error('POST /handovers error:', err);
      res.status(500).json({ error: 'Erreur lors de la création de la passation.' });
    }
  }
);

operationsRouter.post(
  '/handovers/:id/ack',
  requireModule('comms'),
  requirePermission('edit'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const [updated] = await db
        .update(handovers)
        .set({
          acknowledgedByUid: req.authUser?.uid || 'system',
          acknowledgedByName: req.authUser?.displayName || 'Collaborateur',
          acknowledgedAt: new Date(),
        })
        .where(eq(handovers.id, id))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Passation introuvable.' });
      res.json(updated);
    } catch (err) {
      console.error('POST /handovers/:id/ack error:', err);
      res.status(500).json({ error: 'Erreur lors de la validation de lecture.' });
    }
  }
);

operationsRouter.post(
  '/tasks',
  requireModule('comms'),
  requirePermission('create'),
  async (req: AuthRequest, res) => {
    try {
      const { title, description, departmentId, buildingId, spaceId, assignedToName, priority } = req.body;
      if (!title) return res.status(400).json({ error: 'Titre de tâche obligatoire.' });

      const [created] = await db
        .insert(internalTasks)
        .values({
          title,
          description: description || '',
          departmentId: departmentId ? Number(departmentId) : null,
          buildingId: buildingId ? Number(buildingId) : null,
          spaceId: spaceId ? Number(spaceId) : null,
          assignedToName: assignedToName || 'Équipe concernée',
          priority: priority || 'normal',
          status: 'open',
          createdByUid: req.authUser?.uid || 'system',
        })
        .returning();

      res.status(201).json(created);
    } catch (err) {
      console.error('POST /tasks error:', err);
      res.status(500).json({ error: 'Erreur lors de la création de la tâche.' });
    }
  }
);

operationsRouter.patch(
  '/tasks/:id',
  requireModule('comms'),
  requirePermission('edit'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { status } = req.body;
      const [updated] = await db
        .update(internalTasks)
        .set({ status })
        .where(eq(internalTasks.id, id))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Tâche introuvable.' });
      res.json(updated);
    } catch (err) {
      console.error('PATCH /tasks/:id error:', err);
      res.status(500).json({ error: 'Erreur lors de la mise à jour de la tâche.' });
    }
  }
);
