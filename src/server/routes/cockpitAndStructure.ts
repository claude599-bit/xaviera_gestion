import { Router } from 'express';
import { asc, desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  buildings,
  departments,
  floors,
  folios,
  hotelSettings,
  housekeepingTasks,
  internalTasks,
  notifications,
  outlets,
  payments,
  reservations,
  roomTypes,
  shifts,
  spaces,
  stockBalances,
  stockItems,
  users,
  workOrders,
  zones,
} from '../../db/schema.ts';
import { recordAudit, requireModule, requirePermission, type AuthRequest } from '../../middleware/auth.ts';
import { ROLE_ACTION_PERMS, ROLE_LABELS, ROLE_MODULE_ACCESS, type UserRole } from '../../shared/rbac.ts';

export const cockpitStructureRouter = Router();

cockpitStructureRouter.get('/me', async (req: AuthRequest, res) => {
  try {
    const role = (req.effectiveRole || req.authUser?.role || 'auditor') as UserRole;
    const [settings] = await db.select().from(hotelSettings).limit(1);
    const notifs = await db
      .select()
      .from(notifications)
      .orderBy(desc(notifications.createdAt))
      .limit(20);

    res.json({
      user: req.authUser,
      effectiveRole: role,
      roleLabel: ROLE_LABELS[role] || role,
      allowedModules: ROLE_MODULE_ACCESS[role] || [],
      allowedActions: ROLE_ACTION_PERMS[role] || [],
      settings,
      unreadNotificationsCount: notifs.filter((n) => !n.isRead).length,
      notifications: notifs,
    });
  } catch (err) {
    console.error('/api/me error:', err);
    res.status(500).json({ error: 'Erreur lors du chargement du profil utilisateur.' });
  }
});

cockpitStructureRouter.get('/cockpit', requireModule('cockpit'), async (req: AuthRequest, res) => {
  try {
    const buildingFilter = req.query.buildingId ? Number(req.query.buildingId) : null;
    const today = new Date().toISOString().slice(0, 10);

    const [
      allBuildings,
      allSpaces,
      allRes,
      allFolios,
      allPayments,
      allHkTasks,
      allWorkOrders,
      allItems,
      allBalances,
      allShifts,
      allTasks,
      allNotifs,
      settingsRows,
    ] = await Promise.all([
      db.select().from(buildings).orderBy(asc(buildings.code)),
      db.select().from(spaces),
      db.select().from(reservations),
      db.select().from(folios),
      db.select().from(payments),
      db.select().from(housekeepingTasks),
      db.select().from(workOrders),
      db.select().from(stockItems),
      db.select().from(stockBalances),
      db.select().from(shifts).where(eq(shifts.shiftDate, today)),
      db.select().from(internalTasks),
      db.select().from(notifications).orderBy(desc(notifications.createdAt)).limit(15),
      db.select().from(hotelSettings).limit(1),
    ]);

    const filteredSpaces = buildingFilter
      ? allSpaces.filter((s) => s.buildingId === buildingFilter)
      : allSpaces;
    const rooms = filteredSpaces.filter((s) => s.spaceKind === 'room' && s.isActive);
    const sellableRooms = rooms.filter((r) => r.hkStatus !== 'out_of_service');
    const occupiedRooms = rooms.filter((r) => r.occupancyStatus === 'occupied');

    const filteredRes = buildingFilter
      ? allRes.filter((r) => r.buildingId === buildingFilter)
      : allRes;

    const arrivalsToday = filteredRes.filter(
      (r) => r.checkInDate === today && !['cancelled', 'no_show'].includes(r.status)
    );
    const departuresToday = filteredRes.filter(
      (r) => r.checkOutDate === today && ['checked_in', 'checked_out'].includes(r.status)
    );
    const inHouse = filteredRes.filter((r) => r.status === 'checked_in');

    const roomRevenueXaf = inHouse.reduce((sum, r) => sum + (r.nightlyRateXaf || 0), 0);
    const occupancyPct = sellableRooms.length > 0 ? Math.round((occupiedRooms.length / sellableRooms.length) * 100) : 0;
    const adrXaf = occupiedRooms.length > 0 ? Math.round(roomRevenueXaf / occupiedRooms.length) : 0;
    const revParXaf = sellableRooms.length > 0 ? Math.round(roomRevenueXaf / sellableRooms.length) : 0;

    const confirmedPaymentsXaf = allPayments
      .filter((p) => p.status === 'confirmed' || p.status === 'reconciled')
      .reduce((sum, p) => sum + p.amountXaf, 0);

    const receivablesXaf = allFolios
      .filter((f) => f.balanceXaf > 0)
      .reduce((sum, f) => sum + f.balanceXaf, 0);

    const totalChargesXaf = allFolios.reduce((sum, f) => sum + f.totalChargesXaf, 0);

    // Critical stock alerts
    const stockTotalsByItem = new Map<number, number>();
    for (const b of allBalances) {
      stockTotalsByItem.set(b.itemId, (stockTotalsByItem.get(b.itemId) || 0) + b.quantity);
    }
    const criticalStockItems = allItems
      .map((item) => ({
        ...item,
        totalQty: stockTotalsByItem.get(item.id) || 0,
      }))
      .filter((item) => item.totalQty <= item.minThreshold);

    const openWorkOrders = allWorkOrders.filter(
      (w) => !['resolved', 'verified', 'closed'].includes(w.status) && (!buildingFilter || w.buildingId === buildingFilter)
    );

    const openHkTasks = allHkTasks.filter(
      (t) => t.status !== 'inspected' && (!buildingFilter || t.buildingId === buildingFilter)
    );

    const overdueOrCriticalTasks = allTasks.filter(
      (t) => t.status !== 'done' && (!buildingFilter || t.buildingId === buildingFilter)
    );

    const byBuilding = allBuildings.map((b) => {
      const bRooms = allSpaces.filter((s) => s.buildingId === b.id && s.spaceKind === 'room' && s.isActive);
      const bOcc = bRooms.filter((r) => r.occupancyStatus === 'occupied').length;
      const bOos = bRooms.filter((r) => r.hkStatus === 'out_of_service').length;
      const bDirty = bRooms.filter((r) => r.hkStatus === 'dirty' || r.hkStatus === 'in_progress').length;
      const bReady = bRooms.filter((r) => r.hkStatus === 'inspected' || r.hkStatus === 'clean').length;
      const bTickets = allWorkOrders.filter((w) => w.buildingId === b.id && !['resolved', 'verified', 'closed'].includes(w.status)).length;
      return {
        id: b.id,
        code: b.code,
        name: b.name,
        status: b.status,
        totalRooms: bRooms.length,
        occupiedRooms: bOcc,
        readyRooms: bReady,
        dirtyRooms: bDirty,
        outOfServiceRooms: bOos,
        openWorkOrders: bTickets,
        occupancyPct: bRooms.length - bOos > 0 ? Math.round((bOcc / (bRooms.length - bOos)) * 100) : 0,
      };
    });

    const roomStatusBreakdown = {
      inspected: rooms.filter((r) => r.hkStatus === 'inspected').length,
      clean: rooms.filter((r) => r.hkStatus === 'clean').length,
      occupied: rooms.filter((r) => r.hkStatus === 'occupied').length,
      dirty: rooms.filter((r) => r.hkStatus === 'dirty').length,
      in_progress: rooms.filter((r) => r.hkStatus === 'in_progress').length,
      to_check: rooms.filter((r) => r.hkStatus === 'to_check').length,
      dnd: rooms.filter((r) => r.hkStatus === 'dnd').length,
      out_of_service: rooms.filter((r) => r.hkStatus === 'out_of_service').length,
    };

    res.json({
      settings: settingsRows[0],
      kpis: {
        occupancyPct,
        occupiedCount: occupiedRooms.length,
        sellableCount: sellableRooms.length,
        totalRoomsCount: rooms.length,
        adrXaf,
        revParXaf,
        totalChargesXaf,
        confirmedPaymentsXaf,
        receivablesXaf,
        arrivalsTodayCount: arrivalsToday.length,
        departuresTodayCount: departuresToday.length,
        inHouseCount: inHouse.length,
        openWorkOrdersCount: openWorkOrders.length,
        openHkTasksCount: openHkTasks.length,
        criticalStockCount: criticalStockItems.length,
        staffScheduledToday: allShifts.length,
        staffPresentToday: allShifts.filter((s) => s.status === 'present').length,
        openTasksCount: overdueOrCriticalTasks.length,
      },
      byBuilding,
      roomStatusBreakdown,
      criticalStockItems,
      openWorkOrders,
      alerts: allNotifs,
    });
  } catch (err) {
    console.error('/api/cockpit error:', err);
    res.status(500).json({ error: 'Erreur lors du calcul des indicateurs du cockpit.' });
  }
});

cockpitStructureRouter.get('/structure', async (_req: AuthRequest, res) => {
  try {
    const [blds, flrs, zns, spcs, rTypes, depts, outs, settingsRows] = await Promise.all([
      db.select().from(buildings).orderBy(asc(buildings.code)),
      db.select().from(floors).orderBy(asc(floors.sortOrder)),
      db.select().from(zones).orderBy(asc(zones.code)),
      db.select().from(spaces).orderBy(asc(spaces.stableCode)),
      db.select().from(roomTypes).orderBy(asc(roomTypes.code)),
      db.select().from(departments).orderBy(asc(departments.code)),
      db.select().from(outlets).orderBy(asc(outlets.code)),
      db.select().from(hotelSettings).limit(1),
    ]);
    res.json({
      settings: settingsRows[0],
      buildings: blds,
      floors: flrs,
      zones: zns,
      spaces: spcs,
      roomTypes: rTypes,
      departments: depts,
      outlets: outs,
    });
  } catch (err) {
    console.error('/api/structure error:', err);
    res.status(500).json({ error: 'Erreur lors du chargement de la structure des bâtiments.' });
  }
});

cockpitStructureRouter.patch(
  '/structure/buildings/:id',
  requirePermission('manage_structure'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { name, description, managerName, status, isActive } = req.body;
      const [before] = await db.select().from(buildings).where(eq(buildings.id, id));
      if (!before) return res.status(404).json({ error: 'Bâtiment introuvable.' });

      const updated = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(buildings)
          .set({
            name: name ?? before.name,
            description: description ?? before.description,
            managerName: managerName ?? before.managerName,
            status: status ?? before.status,
            isActive: isActive ?? before.isActive,
            updatedAt: new Date(),
          })
          .where(eq(buildings.id, id))
          .returning();

        await recordAudit(tx, req, {
          action: 'BUILDING_UPDATED',
          entityType: 'building',
          entityId: id,
          buildingId: id,
          beforeState: before,
          afterState: row,
        });
        return row;
      });
      res.json(updated);
    } catch (err) {
      console.error('PATCH /structure/buildings/:id error:', err);
      res.status(500).json({ error: 'Impossible de mettre à jour le bâtiment.' });
    }
  }
);

cockpitStructureRouter.post(
  '/structure/floors',
  requirePermission('manage_structure'),
  async (req: AuthRequest, res) => {
    try {
      const { buildingId, code, name, sortOrder } = req.body;
      if (!buildingId || !code || !name) {
        return res.status(400).json({ error: 'Bâtiment, code et libellé du niveau requis.' });
      }
      const created = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(floors)
          .values({
            buildingId: Number(buildingId),
            code: String(code).trim(),
            name: String(name).trim(),
            sortOrder: Number(sortOrder || 0),
          })
          .returning();
        await recordAudit(tx, req, {
          action: 'FLOOR_CREATED',
          entityType: 'floor',
          entityId: row.id,
          buildingId: row.buildingId,
          afterState: row,
        });
        return row;
      });
      res.status(201).json(created);
    } catch (err) {
      console.error('POST /structure/floors error:', err);
      res.status(500).json({ error: 'Impossible de créer le niveau.' });
    }
  }
);

cockpitStructureRouter.post(
  '/structure/zones',
  requirePermission('manage_structure'),
  async (req: AuthRequest, res) => {
    try {
      const { buildingId, floorId, code, name, zoneType } = req.body;
      if (!buildingId || !code || !name) {
        return res.status(400).json({ error: 'Bâtiment, code et nom de zone requis.' });
      }
      const created = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(zones)
          .values({
            buildingId: Number(buildingId),
            floorId: floorId ? Number(floorId) : null,
            code: String(code).trim(),
            name: String(name).trim(),
            zoneType: zoneType || 'wing',
          })
          .returning();
        await recordAudit(tx, req, {
          action: 'ZONE_CREATED',
          entityType: 'zone',
          entityId: row.id,
          buildingId: row.buildingId,
          afterState: row,
        });
        return row;
      });
      res.status(201).json(created);
    } catch (err) {
      console.error('POST /structure/zones error:', err);
      res.status(500).json({ error: 'Impossible de créer la zone.' });
    }
  }
);

cockpitStructureRouter.post(
  '/structure/spaces',
  requirePermission('manage_structure'),
  async (req: AuthRequest, res) => {
    try {
      const { stableCode, name, buildingId, floorId, zoneId, spaceKind, roomTypeId, capacity, notes } = req.body;
      if (!stableCode || !name || !buildingId) {
        return res.status(400).json({ error: 'Code stable, nom et bâtiment requis.' });
      }
      const created = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(spaces)
          .values({
            stableCode: String(stableCode).trim().toUpperCase(),
            name: String(name).trim(),
            buildingId: Number(buildingId),
            floorId: floorId ? Number(floorId) : null,
            zoneId: zoneId ? Number(zoneId) : null,
            spaceKind: spaceKind || 'room',
            roomTypeId: roomTypeId ? Number(roomTypeId) : null,
            capacity: Number(capacity || 2),
            notes: notes || '',
            hkStatus: 'inspected',
            occupancyStatus: 'vacant',
          })
          .returning();
        await recordAudit(tx, req, {
          action: 'SPACE_CREATED',
          entityType: 'space',
          entityId: row.id,
          buildingId: row.buildingId,
          afterState: row,
        });
        return row;
      });
      res.status(201).json(created);
    } catch (err) {
      console.error('POST /structure/spaces error:', err);
      res.status(500).json({ error: 'Impossible de créer cet espace (code stable déjà utilisé ?).' });
    }
  }
);

cockpitStructureRouter.patch(
  '/structure/spaces/:id',
  requirePermission('manage_structure'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const [before] = await db.select().from(spaces).where(eq(spaces.id, id));
      if (!before) return res.status(404).json({ error: 'Espace introuvable.' });

      const { name, buildingId, floorId, zoneId, spaceKind, roomTypeId, capacity, isActive, notes, reason } = req.body;
      const updated = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(spaces)
          .set({
            name: name ?? before.name,
            buildingId: buildingId ? Number(buildingId) : before.buildingId,
            floorId: floorId !== undefined ? (floorId ? Number(floorId) : null) : before.floorId,
            zoneId: zoneId !== undefined ? (zoneId ? Number(zoneId) : null) : before.zoneId,
            spaceKind: spaceKind ?? before.spaceKind,
            roomTypeId: roomTypeId !== undefined ? (roomTypeId ? Number(roomTypeId) : null) : before.roomTypeId,
            capacity: capacity !== undefined ? Number(capacity) : before.capacity,
            isActive: isActive !== undefined ? Boolean(isActive) : before.isActive,
            notes: notes !== undefined ? notes : before.notes,
            updatedAt: new Date(),
          })
          .where(eq(spaces.id, id))
          .returning();

        await recordAudit(tx, req, {
          action: buildingId && Number(buildingId) !== before.buildingId ? 'SPACE_MOVED' : 'SPACE_UPDATED',
          entityType: 'space',
          entityId: id,
          buildingId: row.buildingId,
          reason: reason || 'Modification structurelle',
          beforeState: before,
          afterState: row,
        });
        return row;
      });
      res.json(updated);
    } catch (err) {
      console.error('PATCH /structure/spaces/:id error:', err);
      res.status(500).json({ error: 'Impossible de modifier cet espace.' });
    }
  }
);

cockpitStructureRouter.patch(
  '/structure/outlets/:id',
  requirePermission('manage_structure'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const [before] = await db.select().from(outlets).where(eq(outlets.id, id));
      if (!before) return res.status(404).json({ error: 'Point de vente introuvable.' });

      const { isEnabled, confirmedByHotel, name } = req.body;
      const updated = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(outlets)
          .set({
            isEnabled: isEnabled !== undefined ? Boolean(isEnabled) : before.isEnabled,
            confirmedByHotel: confirmedByHotel !== undefined ? Boolean(confirmedByHotel) : before.confirmedByHotel,
            name: name ?? before.name,
          })
          .where(eq(outlets.id, id))
          .returning();
        await recordAudit(tx, req, {
          action: 'OUTLET_TOGGLED',
          entityType: 'outlet',
          entityId: id,
          buildingId: row.buildingId,
          beforeState: before,
          afterState: row,
        });
        return row;
      });
      res.json(updated);
    } catch (err) {
      console.error('PATCH /structure/outlets/:id error:', err);
      res.status(500).json({ error: 'Erreur lors de la configuration du point de vente.' });
    }
  }
);

cockpitStructureRouter.patch(
  '/structure/room-types/:id',
  requirePermission('manage_structure'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const [before] = await db.select().from(roomTypes).where(eq(roomTypes.id, id));
      if (!before) return res.status(404).json({ error: 'Catégorie introuvable.' });
      const { name, baseRateXaf, maxOccupancy, isRateValidated } = req.body;

      const updated = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(roomTypes)
          .set({
            name: name ?? before.name,
            baseRateXaf: baseRateXaf !== undefined ? Number(baseRateXaf) : before.baseRateXaf,
            maxOccupancy: maxOccupancy !== undefined ? Number(maxOccupancy) : before.maxOccupancy,
            isRateValidated: isRateValidated !== undefined ? Boolean(isRateValidated) : before.isRateValidated,
          })
          .where(eq(roomTypes.id, id))
          .returning();
        await recordAudit(tx, req, {
          action: 'ROOM_TYPE_UPDATED',
          entityType: 'room_type',
          entityId: id,
          beforeState: before,
          afterState: row,
        });
        return row;
      });
      res.json(updated);
    } catch (err) {
      console.error('PATCH /structure/room-types/:id error:', err);
      res.status(500).json({ error: 'Impossible de modifier la catégorie de chambre.' });
    }
  }
);

cockpitStructureRouter.patch(
  '/settings',
  requirePermission('manage_structure'),
  async (req: AuthRequest, res) => {
    try {
      const [before] = await db.select().from(hotelSettings).limit(1);
      if (!before) return res.status(404).json({ error: 'Paramètres introuvables.' });
      const {
        name,
        address,
        legalEntity,
        taxIdNumber,
        checkInTime,
        checkOutTime,
        taxConfig,
        activeModules,
        environmentMode,
      } = req.body;

      const updated = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(hotelSettings)
          .set({
            name: name ?? before.name,
            address: address ?? before.address,
            legalEntity: legalEntity ?? before.legalEntity,
            taxIdNumber: taxIdNumber ?? before.taxIdNumber,
            checkInTime: checkInTime ?? before.checkInTime,
            checkOutTime: checkOutTime ?? before.checkOutTime,
            taxConfig: taxConfig ?? before.taxConfig,
            activeModules: activeModules ?? before.activeModules,
            environmentMode: environmentMode ?? before.environmentMode,
            updatedAt: new Date(),
          })
          .where(eq(hotelSettings.id, before.id))
          .returning();
        await recordAudit(tx, req, {
          action: 'SETTINGS_UPDATED',
          entityType: 'hotel_settings',
          entityId: before.id,
          beforeState: before,
          afterState: row,
        });
        return row;
      });
      res.json(updated);
    } catch (err) {
      console.error('PATCH /settings error:', err);
      res.status(500).json({ error: 'Impossible de mettre à jour les paramètres.' });
    }
  }
);

cockpitStructureRouter.patch('/notifications/:id/read', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [row] = await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.id, id))
      .returning();
    res.json(row);
  } catch (err) {
    console.error('PATCH /notifications/:id/read error:', err);
    res.status(500).json({ error: 'Erreur lors de la mise à jour de la notification.' });
  }
});

// Expose authorized user list for UI assignment dropdowns
cockpitStructureRouter.get('/staff-directory', async (_req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        id: users.id,
        uid: users.uid,
        displayName: users.displayName,
        role: users.role,
        departmentId: users.departmentId,
        buildingId: users.buildingId,
      })
      .from(users)
      .where(eq(users.isActive, true));
    res.json(rows);
  } catch (err) {
    console.error('GET /staff-directory error:', err);
    res.status(500).json({ error: 'Erreur chargement annuaire interne.' });
  }
});
