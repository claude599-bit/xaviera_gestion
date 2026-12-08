import { and, count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  assets,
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
  guestComplaints,
  guestRequests,
  guests,
  handovers,
  hotelSettings,
  housekeepingTasks,
  incidents,
  integrationConfigs,
  internalTasks,
  invoices,
  leaveRequests,
  lostItems,
  maintenancePlans,
  menuItems,
  nightAudits,
  notifications,
  outlets,
  payments,
  posOrderLines,
  posOrders,
  procedures,
  purchaseOrders,
  purchaseRequests,
  reservations,
  roomTypes,
  shifts,
  spaces,
  stays,
  stockBalances,
  stockItems,
  stockLocations,
  stockMovements,
  suppliers,
  workOrders,
  zones,
} from './schema.ts';

export const DEFAULT_SEED_BATCH_ID = 'XAVIERA_VAL_2026_01';

function isoDateOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export async function ensureBaseConfiguration() {
  const existingSettings = await db.select().from(hotelSettings).limit(1);
  if (existingSettings.length === 0) {
    await db.insert(hotelSettings).values({
      name: 'Xaviera Hôtel',
      city: 'Yaoundé',
      country: 'Cameroun',
      address: 'Carrefour Tropicana, Yaoundé',
      timezone: 'Africa/Douala',
      currency: 'XAF',
      defaultLanguage: 'fr',
      legalEntity: 'Xaviera Hôtel SARL (à confirmer)',
      taxIdNumber: 'NIU à confirmer par le conseil fiscal',
      invoicePrefix: 'XH-FAC',
      checkInTime: '14:00',
      checkOutTime: '12:00',
      taxConfig: {
        vatRatePct: 19.25,
        touristTaxXafPerNight: 1000,
        vatValidatedByAccountant: false,
        cgiArticle150Fields: ['Raison sociale', 'NIU', 'RCCM', 'Régime fiscal', 'Date émission', 'Montant HT/TVA/TTC'],
      },
      activeModules: {
        restaurant: false,
        bar: false,
        roomService: false,
        minibar: false,
        laundry: false,
        spa: false,
        events: true,
        parking: false,
      },
      environmentMode: 'validation',
    });
  }

  const existingBuildings = await db.select().from(buildings);
  if (existingBuildings.length === 0) {
    await db.insert(buildings).values([
      {
        code: 'BAT-01',
        name: 'Bâtiment 01',
        description: 'Corps principal paramétrable — accueil et hébergement',
        managerName: 'À désigner',
        status: 'active',
        isActive: true,
        conceptualLayout: { x: -7, z: 1.5, width: 4.8, depth: 3.6, height: 4.6, accentOrder: 1 },
        isSeeded: false,
      },
      {
        code: 'BAT-02',
        name: 'Bâtiment 02',
        description: 'Second bâtiment paramétrable — hébergement et espaces',
        managerName: 'À désigner',
        status: 'active',
        isActive: true,
        conceptualLayout: { x: 0, z: -2.5, width: 5.4, depth: 3.8, height: 5.4, accentOrder: 2 },
        isSeeded: false,
      },
      {
        code: 'BAT-03',
        name: 'Bâtiment 03',
        description: 'Troisième bâtiment paramétrable — annexe, salles ou services',
        managerName: 'À désigner',
        status: 'active',
        isActive: true,
        conceptualLayout: { x: 7, z: 1.5, width: 4.6, depth: 3.5, height: 3.9, accentOrder: 3 },
        isSeeded: false,
      },
    ]);
  }

  const existingIntegrations = await db.select().from(integrationConfigs);
  if (existingIntegrations.length === 0) {
    await db.insert(integrationConfigs).values([
      {
        key: 'public_site',
        name: 'Site public Xaviera & moteur de réservation',
        category: 'Distribution',
        status: 'not_configured',
        ownerRole: 'head_reception',
        externalBlockingReason: 'Endpoint API public et clé partenaire à connecter après validation des tarifs officiels.',
        documentation: {
          sourceSystem: 'Site web Xaviera',
          targetSystem: 'PMS Réservations (/api/integrations/booking)',
          authMode: 'Clé API HMAC + TLS',
          exchangedFields: ['roomTypeCode', 'checkIn', 'checkOut', 'guestContact', 'availability'],
          retryStrategy: 'File idempotente avec journal IntegrationEvent',
        },
      },
      {
        key: 'ota_channel_manager',
        name: 'Channel Manager / OTA (Booking, Expedia)',
        category: 'Distribution',
        status: 'contract_pending',
        ownerRole: 'head_reception',
        externalBlockingReason: 'Contrat channel manager et identifiants API OTA requis avant synchronisation.',
        documentation: {
          sourceSystem: 'Channel Manager externe',
          targetSystem: 'Inventaire & Réservations Xaviera',
          authMode: 'OAuth2 / API Key partenaire',
          exchangedFields: ['ARI (Availability, Rates, Inventory)', 'ReservationPush', 'Cancellation'],
          retryStrategy: 'Backoff exponentiel + alerte réception en cas de conflit',
        },
      },
      {
        key: 'mtn_momo',
        name: 'MTN Mobile Money (Compte Marchand)',
        category: 'Paiements',
        status: 'contract_pending',
        ownerRole: 'finance_accounting',
        externalBlockingReason: 'Contrat marchand MTN MoMo Cameroun, API User, Subscription Key et webhook de confirmation requis.',
        documentation: {
          sourceSystem: 'Xaviera Caisse / PMS',
          targetSystem: 'MTN MoMo Collection API',
          authMode: 'Subscription-Key + Bearer OAuth2',
          exchangedFields: ['amountXaf', 'externalId', 'payerMsisdn', 'status', 'financialTransactionId'],
          retryStrategy: 'Clé d’idempotence unique ; solde folio mis à jour uniquement sur webhook confirmé',
        },
      },
      {
        key: 'orange_money',
        name: 'Orange Money (Compte Marchand)',
        category: 'Paiements',
        status: 'contract_pending',
        ownerRole: 'finance_accounting',
        externalBlockingReason: 'Contrat marchand Orange Money Cameroun ou agrégateur agréé requis.',
        documentation: {
          sourceSystem: 'Xaviera Caisse / PMS',
          targetSystem: 'Orange Money WebPay / Merchant API',
          authMode: 'OAuth2 Client Credentials + Signature Webhook',
          exchangedFields: ['orderId', 'amountXaf', 'notifToken', 'txnid', 'status'],
          retryStrategy: 'Idempotence sur orderId ; aucune confirmation optimiste hors ligne',
        },
      },
      {
        key: 'bank_card',
        name: 'Passerelle Carte Bancaire / TPE',
        category: 'Paiements',
        status: 'not_configured',
        ownerRole: 'finance_accounting',
        externalBlockingReason: 'Contrat monétique banque / prestataire PCI-DSS requis (aucune donnée carte stockée localement).',
        documentation: {
          sourceSystem: 'TPE / Passerelle PCI-DSS',
          targetSystem: 'Paiements Folio',
          authMode: 'Tokenisation prestataire + Webhook HMAC',
          exchangedFields: ['paymentIntentId', 'authorizationCode', 'maskedLast4', 'amountXaf'],
          retryStrategy: 'Réconciliation manuelle par référence TPE autorisée avec justificatif',
        },
      },
      {
        key: 'messaging',
        name: 'E-mail / SMS / WhatsApp Business',
        category: 'Communication',
        status: 'not_configured',
        ownerRole: 'admin_system',
        externalBlockingReason: 'Désactivé dans l’environnement de validation. Requiert fournisseur SMTP/SMS/Meta WhatsApp approuvé.',
        documentation: {
          sourceSystem: 'Xaviera Notifications',
          targetSystem: 'Passerelle SMTP / SMS / WhatsApp',
          authMode: 'API Key / SMTP TLS',
          exchangedFields: ['recipient', 'templateCode', 'consentVerified', 'deliveryStatus'],
          retryStrategy: 'Blocage dur en environnement de validation pour éviter tout envoi accidentel',
        },
      },
      {
        key: 'ohada_accounting',
        name: 'Export Comptabilité OHADA / Cabinet',
        category: 'Finance',
        status: 'ready_for_test',
        ownerRole: 'finance_accounting',
        externalBlockingReason: 'Export CSV OHADA opérationnel ; plan de comptes définitif à valider par l’expert-comptable.',
        documentation: {
          sourceSystem: 'Factures, Encaissements, Dépenses Xaviera',
          targetSystem: 'Logiciel comptable OHADA (Sage / Ciel)',
          authMode: 'Export fichier structuré UTF-8 / API future',
          exchangedFields: ['journalCode', 'datePiece', 'compteGeneral', 'libelle', 'debit', 'credit'],
          retryStrategy: 'Journalisation de chaque export avec horodatage et auteur',
        },
      },
      {
        key: 'biometrics',
        name: 'Pointeuse & Présence Personnel',
        category: 'Ressources Humaines',
        status: 'not_configured',
        ownerRole: 'hr_manager',
        externalBlockingReason: 'Modèle de pointeuse de l’hôtel à identifier lors de la visite technique.',
        documentation: {
          sourceSystem: 'Terminal pointeuse',
          targetSystem: 'RH Présences',
          authMode: 'Import CSV ou API locale sécurisée',
          exchangedFields: ['matricule', 'timestamp', 'direction'],
          retryStrategy: 'Aucune donnée biométrique brute stockée dans l’application',
        },
      },
      {
        key: 'smart_locks',
        name: 'Serrures électroniques & cartes d’accès',
        category: 'Matériel',
        status: 'not_configured',
        ownerRole: 'ops_manager',
        externalBlockingReason: 'Hors périmètre tant que le matériel et le SDK fournisseur ne sont pas confirmés.',
        documentation: {
          sourceSystem: 'PMS Check-in / Check-out',
          targetSystem: 'Encodeur serrures fournisseur',
          authMode: 'Passerelle locale sécurisée',
          exchangedFields: ['roomCode', 'validFrom', 'validTo', 'keyAction'],
          retryStrategy: 'Procédure manuelle de remise des clés active par défaut',
        },
      },
      {
        key: 'pos_kds',
        name: 'Imprimantes tickets & écrans cuisine (KDS)',
        category: 'Matériel',
        status: 'ready_for_test',
        ownerRole: 'fnb_manager',
        externalBlockingReason: 'Vue KDS web opérationnelle ; imprimantes thermiques ESC/POS à raccorder sur site.',
        documentation: {
          sourceSystem: 'POS Commandes',
          targetSystem: 'Écran KDS Web / Imprimante réseau',
          authMode: 'Session authentifiée / Print Bridge local',
          exchangedFields: ['orderNumber', 'tableLabel', 'items', 'notes'],
          retryStrategy: 'Impression navigateur disponible immédiatement',
        },
      },
    ]);
  }
}

export async function seedValidationDataset(batchId = DEFAULT_SEED_BATCH_ID) {
  await ensureBaseConfiguration();

  const [settings] = await db.select().from(hotelSettings).limit(1);
  if (settings?.environmentMode === 'production') {
    throw new Error('Injection de données de présentation interdite en mode production.');
  }

  const existingSeeded = await db
    .select({ value: count() })
    .from(spaces)
    .where(eq(spaces.seedBatchId, batchId));

  if (Number(existingSeeded[0]?.value ?? 0) > 0) {
    return { skipped: true, message: `Le lot de validation ${batchId} est déjà présent.`, batchId };
  }

  const blds = await db.select().from(buildings);
  const b1 = blds.find((b) => b.code === 'BAT-01') || blds[0];
  const b2 = blds.find((b) => b.code === 'BAT-02') || blds[1] || b1;
  const b3 = blds.find((b) => b.code === 'BAT-03') || blds[2] || b1;

  // Enable validation POS outlets on hotelSettings for demonstration without claiming real services
  await db
    .update(hotelSettings)
    .set({
      activeModules: {
        restaurant: true,
        bar: true,
        roomService: true,
        minibar: false,
        laundry: true,
        spa: false,
        events: true,
        parking: false,
      },
      updatedAt: new Date(),
    })
    .where(eq(hotelSettings.id, settings.id));

  // Floors
  const insertedFloors = await db
    .insert(floors)
    .values([
      { buildingId: b1.id, code: 'B1-RDC', name: 'Rez-de-chaussée (Exemple)', sortOrder: 0, isSeeded: true, seedBatchId: batchId },
      { buildingId: b1.id, code: 'B1-N1', name: 'Niveau 1 (Exemple)', sortOrder: 1, isSeeded: true, seedBatchId: batchId },
      { buildingId: b2.id, code: 'B2-RDC', name: 'Rez-de-chaussée (Exemple)', sortOrder: 0, isSeeded: true, seedBatchId: batchId },
      { buildingId: b2.id, code: 'B2-N1', name: 'Niveau 1 (Exemple)', sortOrder: 1, isSeeded: true, seedBatchId: batchId },
      { buildingId: b3.id, code: 'B3-RDC', name: 'Rez-de-chaussée (Exemple)', sortOrder: 0, isSeeded: true, seedBatchId: batchId },
    ])
    .returning();

  // Zones
  const insertedZones = await db
    .insert(zones)
    .values([
      { buildingId: b1.id, floorId: insertedFloors[0].id, code: 'Z-B1-REC', name: 'Accueil & Réception', zoneType: 'reception', isSeeded: true, seedBatchId: batchId },
      { buildingId: b1.id, floorId: insertedFloors[1].id, code: 'Z-B1-A', name: 'Aile Hébergement 01', zoneType: 'wing', isSeeded: true, seedBatchId: batchId },
      { buildingId: b2.id, floorId: insertedFloors[3].id, code: 'Z-B2-A', name: 'Aile Hébergement 02', zoneType: 'wing', isSeeded: true, seedBatchId: batchId },
      { buildingId: b2.id, floorId: insertedFloors[2].id, code: 'Z-B2-RES', name: 'Espace Restauration & Réserve', zoneType: 'kitchen', isSeeded: true, seedBatchId: batchId },
      { buildingId: b3.id, floorId: insertedFloors[4].id, code: 'Z-B3-EV', name: 'Salles & Annexe Technique', zoneType: 'common', isSeeded: true, seedBatchId: batchId },
    ])
    .returning();

  // Departments
  const insertedDepts = await db
    .insert(departments)
    .values([
      { code: 'DEP-REC', name: 'Réception & Accueil', buildingId: b1.id, headName: 'Nadia Mballa (Exemple)', costCenterCode: 'CC-100', isSeeded: true, seedBatchId: batchId },
      { code: 'DEP-HK', name: 'Hébergement & Étages', buildingId: b1.id, headName: 'Clarisse Ngo (Exemple)', costCenterCode: 'CC-200', isSeeded: true, seedBatchId: batchId },
      { code: 'DEP-FNB', name: 'Restauration & Bar', buildingId: b2.id, headName: 'Fabrice Essomba (Exemple)', costCenterCode: 'CC-300', isSeeded: true, seedBatchId: batchId },
      { code: 'DEP-TECH', name: 'Maintenance & Technique', buildingId: b3.id, headName: 'Alain Tchoumi (Exemple)', costCenterCode: 'CC-400', isSeeded: true, seedBatchId: batchId },
      { code: 'DEP-STK', name: 'Économat & Achats', buildingId: b2.id, headName: 'Hervé Kamga (Exemple)', costCenterCode: 'CC-500', isSeeded: true, seedBatchId: batchId },
      { code: 'DEP-FIN', name: 'Finance, Caisse & RH', buildingId: b1.id, headName: 'Solange Fotso (Exemple)', costCenterCode: 'CC-600', isSeeded: true, seedBatchId: batchId },
    ])
    .returning();

  // Outlets (configurable)
  const insertedOutlets = await db
    .insert(outlets)
    .values([
      { code: 'POS-REST', name: 'Restaurant Principal (Config.)', outletType: 'restaurant', departmentId: insertedDepts[2].id, buildingId: b2.id, isEnabled: true, confirmedByHotel: false, costCenterCode: 'CC-301', isSeeded: true, seedBatchId: batchId },
      { code: 'POS-BAR', name: 'Lounge Bar (Config.)', outletType: 'bar', departmentId: insertedDepts[2].id, buildingId: b1.id, isEnabled: true, confirmedByHotel: false, costCenterCode: 'CC-302', isSeeded: true, seedBatchId: batchId },
      { code: 'POS-LAUNDRY', name: 'Blanchisserie Client (Config.)', outletType: 'laundry', departmentId: insertedDepts[1].id, buildingId: b3.id, isEnabled: true, confirmedByHotel: false, costCenterCode: 'CC-201', isSeeded: true, seedBatchId: batchId },
      { code: 'POS-SPA', name: 'Espace Bien-être (Non confirmé)', outletType: 'spa', departmentId: insertedDepts[1].id, buildingId: b3.id, isEnabled: false, confirmedByHotel: false, costCenterCode: 'CC-202', isSeeded: true, seedBatchId: batchId },
    ])
    .returning();

  // Room types (rates explicitly flagged isRateValidated: false)
  const insertedRoomTypes = await db
    .insert(roomTypes)
    .values([
      { code: 'STD', name: 'Chambre Standard (Tarif exemple)', baseRateXaf: 45000, maxOccupancy: 2, bedConfig: '1 Lit Queen', isRateValidated: false, amenities: ['Wi-Fi', 'Climatisation', 'TV'], isSeeded: true, seedBatchId: batchId },
      { code: 'DLX', name: 'Chambre Deluxe (Tarif exemple)', baseRateXaf: 65000, maxOccupancy: 2, bedConfig: '1 Lit King', isRateValidated: false, amenities: ['Wi-Fi', 'Climatisation', 'Bureau', 'Coffre'], isSeeded: true, seedBatchId: batchId },
      { code: 'STE', name: 'Suite Exécutive (Tarif exemple)', baseRateXaf: 110000, maxOccupancy: 3, bedConfig: '1 Lit King + Salon', isRateValidated: false, amenities: ['Wi-Fi', 'Salon privé', 'Machine café', 'Balcon'], isSeeded: true, seedBatchId: batchId },
    ])
    .returning();

  // Spaces across the 3 buildings
  const insertedSpaces = await db
    .insert(spaces)
    .values([
      { stableCode: 'XH-B1-101', name: 'Chambre 101', buildingId: b1.id, floorId: insertedFloors[1].id, zoneId: insertedZones[1].id, spaceKind: 'room', roomTypeId: insertedRoomTypes[0].id, hkStatus: 'occupied', occupancyStatus: 'occupied', capacity: 2, isSeeded: true, seedBatchId: batchId },
      { stableCode: 'XH-B1-102', name: 'Chambre 102', buildingId: b1.id, floorId: insertedFloors[1].id, zoneId: insertedZones[1].id, spaceKind: 'room', roomTypeId: insertedRoomTypes[0].id, hkStatus: 'inspected', occupancyStatus: 'vacant', capacity: 2, isSeeded: true, seedBatchId: batchId },
      { stableCode: 'XH-B1-103', name: 'Chambre 103', buildingId: b1.id, floorId: insertedFloors[1].id, zoneId: insertedZones[1].id, spaceKind: 'room', roomTypeId: insertedRoomTypes[1].id, hkStatus: 'dirty', occupancyStatus: 'vacant', capacity: 2, isSeeded: true, seedBatchId: batchId },
      { stableCode: 'XH-B1-104', name: 'Suite 104', buildingId: b1.id, floorId: insertedFloors[1].id, zoneId: insertedZones[1].id, spaceKind: 'room', roomTypeId: insertedRoomTypes[2].id, hkStatus: 'inspected', occupancyStatus: 'reserved', capacity: 3, isSeeded: true, seedBatchId: batchId },
      { stableCode: 'XH-B2-201', name: 'Chambre 201', buildingId: b2.id, floorId: insertedFloors[3].id, zoneId: insertedZones[2].id, spaceKind: 'room', roomTypeId: insertedRoomTypes[1].id, hkStatus: 'occupied', occupancyStatus: 'occupied', capacity: 2, isSeeded: true, seedBatchId: batchId },
      { stableCode: 'XH-B2-202', name: 'Chambre 202', buildingId: b2.id, floorId: insertedFloors[3].id, zoneId: insertedZones[2].id, spaceKind: 'room', roomTypeId: insertedRoomTypes[1].id, hkStatus: 'in_progress', occupancyStatus: 'vacant', capacity: 2, isSeeded: true, seedBatchId: batchId },
      { stableCode: 'XH-B2-203', name: 'Chambre 203', buildingId: b2.id, floorId: insertedFloors[3].id, zoneId: insertedZones[2].id, spaceKind: 'room', roomTypeId: insertedRoomTypes[0].id, hkStatus: 'out_of_service', occupancyStatus: 'blocked', capacity: 2, notes: 'Climatiseur en intervention technique', isSeeded: true, seedBatchId: batchId },
      { stableCode: 'XH-B2-204', name: 'Suite 204', buildingId: b2.id, floorId: insertedFloors[3].id, zoneId: insertedZones[2].id, spaceKind: 'room', roomTypeId: insertedRoomTypes[2].id, hkStatus: 'clean', occupancyStatus: 'vacant', capacity: 3, isSeeded: true, seedBatchId: batchId },
      { stableCode: 'XH-B3-301', name: 'Chambre 301', buildingId: b3.id, floorId: insertedFloors[4].id, zoneId: insertedZones[4].id, spaceKind: 'room', roomTypeId: insertedRoomTypes[0].id, hkStatus: 'inspected', occupancyStatus: 'vacant', capacity: 2, isSeeded: true, seedBatchId: batchId },
      { stableCode: 'XH-B3-302', name: 'Chambre 302', buildingId: b3.id, floorId: insertedFloors[4].id, zoneId: insertedZones[4].id, spaceKind: 'room', roomTypeId: insertedRoomTypes[1].id, hkStatus: 'to_check', occupancyStatus: 'vacant', capacity: 2, isSeeded: true, seedBatchId: batchId },
      { stableCode: 'XH-B3-SAL01', name: 'Salle Mfoundi (Exemple)', buildingId: b3.id, floorId: insertedFloors[4].id, zoneId: insertedZones[4].id, spaceKind: 'meeting_room', capacity: 60, isSeeded: true, seedBatchId: batchId },
      { stableCode: 'XH-B2-MAG01', name: 'Économat Central (Exemple)', buildingId: b2.id, floorId: insertedFloors[2].id, zoneId: insertedZones[3].id, spaceKind: 'storage', capacity: 0, isSeeded: true, seedBatchId: batchId },
      { stableCode: 'XH-B3-TECH01', name: 'Local Groupe & Pompes', buildingId: b3.id, floorId: insertedFloors[4].id, zoneId: insertedZones[4].id, spaceKind: 'technical', capacity: 0, isSeeded: true, seedBatchId: batchId },
    ])
    .returning();

  // Companies & Guests (100% fictional)
  const insertedCompanies = await db
    .insert(companies)
    .values([
      { name: 'Société Atlantique Conseils (Fictif)', taxId: 'VAL-NIU-001', contactName: 'M. Jean-Paul Ndongo', email: 'contact@atlantique-conseils.invalid', phone: '+237 600 00 01 01', address: 'Quartier Bastos, Yaoundé', creditLimitXaf: 2500000, paymentTermsDays: 30, isSeeded: true, seedBatchId: batchId },
      { name: 'Agence Horizon Voyages (Fictif)', taxId: 'VAL-NIU-002', contactName: 'Mme Mireille Atangana', email: 'resa@horizon-voyages.invalid', phone: '+237 600 00 01 02', address: 'Bonanjo, Douala', creditLimitXaf: 1500000, paymentTermsDays: 15, isSeeded: true, seedBatchId: batchId },
    ])
    .returning();

  const insertedGuests = await db
    .insert(guests)
    .values([
      { fullName: 'M. Samuel Etoa-Bikim', email: 's.etoa@exemple.invalid', phone: '+237 600 00 10 01', nationality: 'Camerounaise', idType: 'CNI', idNumberMasked: 'VAL-CNI-****101', companyId: insertedCompanies[0].id, vipStatus: 'corporate', preferences: ['Étage calme', 'Facture société'], consentMarketing: true, isSeeded: true, seedBatchId: batchId },
      { fullName: 'Mme Claire-Lise Ndi', email: 'cl.ndi@exemple.invalid', phone: '+237 600 00 10 02', nationality: 'Française', idType: 'Passeport', idNumberMasked: 'VAL-PP-****202', vipStatus: 'vip', preferences: ['Oreiller ferme', 'Eau minérale chambre'], consentMarketing: true, isSeeded: true, seedBatchId: batchId },
      { fullName: 'Dr. Olivier Biya-Mekongo', email: 'o.mekongo@exemple.invalid', phone: '+237 600 00 10 03', nationality: 'Camerounaise', idType: 'CNI', idNumberMasked: 'VAL-CNI-****303', vipStatus: 'recurrent', preferences: ['Départ tardif 14h'], consentMarketing: false, isSeeded: true, seedBatchId: batchId },
      { fullName: 'Mme Aminata Diallo', email: 'a.diallo@exemple.invalid', phone: '+237 600 00 10 04', nationality: 'Sénégalaise', idType: 'Passeport', idNumberMasked: 'VAL-PP-****404', companyId: insertedCompanies[1].id, vipStatus: 'standard', preferences: ['Transfert aéroport à confirmer'], consentMarketing: true, isSeeded: true, seedBatchId: batchId },
    ])
    .returning();

  // Reservations across yesterday, today, tomorrow
  const today = isoDateOffset(0);
  const yesterday = isoDateOffset(-1);
  const tomorrow = isoDateOffset(1);
  const plus2 = isoDateOffset(2);
  const plus3 = isoDateOffset(3);

  const insertedReservations = await db
    .insert(reservations)
    .values([
      {
        code: 'RES-2026-0101',
        guestId: insertedGuests[0].id,
        companyId: insertedCompanies[0].id,
        roomTypeId: insertedRoomTypes[0].id,
        spaceId: insertedSpaces[0].id,
        buildingId: b1.id,
        source: 'corporate',
        status: 'checked_in',
        checkInDate: yesterday,
        checkOutDate: tomorrow,
        adults: 1,
        children: 0,
        nightlyRateXaf: 45000,
        depositRequiredXaf: 45000,
        depositPaidXaf: 45000,
        specialRequests: 'Facturation entreprise fin de séjour',
        createdByUid: 'seed-system',
        isSeeded: true,
        seedBatchId: batchId,
      },
      {
        code: 'RES-2026-0102',
        guestId: insertedGuests[1].id,
        roomTypeId: insertedRoomTypes[2].id,
        spaceId: insertedSpaces[3].id,
        buildingId: b1.id,
        source: 'direct',
        status: 'confirmed',
        checkInDate: today,
        checkOutDate: plus3,
        adults: 2,
        children: 0,
        nightlyRateXaf: 110000,
        depositRequiredXaf: 110000,
        depositPaidXaf: 110000,
        specialRequests: 'Arrivée prévue 16h00 — accueil VIP',
        createdByUid: 'seed-system',
        isSeeded: true,
        seedBatchId: batchId,
      },
      {
        code: 'RES-2026-0103',
        guestId: insertedGuests[2].id,
        roomTypeId: insertedRoomTypes[1].id,
        spaceId: insertedSpaces[4].id,
        buildingId: b2.id,
        source: 'phone',
        status: 'checked_in',
        checkInDate: yesterday,
        checkOutDate: today,
        adults: 1,
        children: 0,
        nightlyRateXaf: 65000,
        depositRequiredXaf: 65000,
        depositPaidXaf: 30000,
        specialRequests: 'Départ aujourd’hui',
        createdByUid: 'seed-system',
        isSeeded: true,
        seedBatchId: batchId,
      },
      {
        code: 'RES-2026-0104',
        guestId: insertedGuests[3].id,
        companyId: insertedCompanies[1].id,
        roomTypeId: insertedRoomTypes[0].id,
        spaceId: insertedSpaces[8].id,
        buildingId: b3.id,
        source: 'agency',
        status: 'option',
        checkInDate: tomorrow,
        checkOutDate: plus3,
        adults: 1,
        children: 0,
        nightlyRateXaf: 45000,
        depositRequiredXaf: 45000,
        depositPaidXaf: 0,
        specialRequests: 'En attente de confirmation agence',
        createdByUid: 'seed-system',
        isSeeded: true,
        seedBatchId: batchId,
      },
    ])
    .returning();

  const insertedStays = await db
    .insert(stays)
    .values([
      { reservationId: insertedReservations[0].id, spaceId: insertedSpaces[0].id, guestId: insertedGuests[0].id, keyCardCount: 1, status: 'active', isSeeded: true, seedBatchId: batchId },
      { reservationId: insertedReservations[2].id, spaceId: insertedSpaces[4].id, guestId: insertedGuests[2].id, keyCardCount: 2, status: 'active', isSeeded: true, seedBatchId: batchId },
    ])
    .returning();

  // Cash Session
  const insertedSessions = await db
    .insert(cashSessions)
    .values([
      {
        sessionCode: 'CAISSE-REC-01',
        departmentId: insertedDepts[0].id,
        userIdUid: 'seed-system',
        userName: 'Nadia Mballa (Exemple)',
        openingFloatXaf: 100000,
        expectedCashXaf: 175000,
        status: 'open',
        isSeeded: true,
        seedBatchId: batchId,
      },
    ])
    .returning();

  // Folios, Folio Lines, Payments, Invoices
  const insertedFolios = await db
    .insert(folios)
    .values([
      {
        folioNumber: 'FOL-2026-0101',
        reservationId: insertedReservations[0].id,
        stayId: insertedStays[0].id,
        guestId: insertedGuests[0].id,
        companyId: insertedCompanies[0].id,
        status: 'open',
        totalChargesXaf: 92000,
        totalPaymentsXaf: 45000,
        balanceXaf: 47000,
        isSeeded: true,
        seedBatchId: batchId,
      },
      {
        folioNumber: 'FOL-2026-0102',
        reservationId: insertedReservations[1].id,
        guestId: insertedGuests[1].id,
        status: 'open',
        totalChargesXaf: 333000,
        totalPaymentsXaf: 110000,
        balanceXaf: 223000,
        isSeeded: true,
        seedBatchId: batchId,
      },
      {
        folioNumber: 'FOL-2026-0103',
        reservationId: insertedReservations[2].id,
        stayId: insertedStays[1].id,
        guestId: insertedGuests[2].id,
        status: 'open',
        totalChargesXaf: 66000,
        totalPaymentsXaf: 30000,
        balanceXaf: 36000,
        isSeeded: true,
        seedBatchId: batchId,
      },
    ])
    .returning();

  await db.insert(folioLines).values([
    { folioId: insertedFolios[0].id, lineType: 'room', description: 'Hébergement Chambre 101 (2 nuitées)', quantity: 2, unitPriceXaf: 45000, taxRatePct: 19.25, totalXaf: 90000, sourceModule: 'pms', splitTarget: 'company', postedByUid: 'seed-system', isSeeded: true, seedBatchId: batchId },
    { folioId: insertedFolios[0].id, lineType: 'tax', description: 'Taxe de séjour (2 nuitées)', quantity: 2, unitPriceXaf: 1000, taxRatePct: 0, totalXaf: 2000, sourceModule: 'pms', splitTarget: 'company', postedByUid: 'seed-system', isSeeded: true, seedBatchId: batchId },
    { folioId: insertedFolios[1].id, lineType: 'room', description: 'Suite 104 (3 nuitées prévues)', quantity: 3, unitPriceXaf: 110000, taxRatePct: 19.25, totalXaf: 330000, sourceModule: 'pms', splitTarget: 'guest', postedByUid: 'seed-system', isSeeded: true, seedBatchId: batchId },
    { folioId: insertedFolios[1].id, lineType: 'tax', description: 'Taxe de séjour (3 nuitées)', quantity: 3, unitPriceXaf: 1000, taxRatePct: 0, totalXaf: 3000, sourceModule: 'pms', splitTarget: 'guest', postedByUid: 'seed-system', isSeeded: true, seedBatchId: batchId },
    { folioId: insertedFolios[2].id, lineType: 'room', description: 'Hébergement Chambre 201 (1 nuitée)', quantity: 1, unitPriceXaf: 65000, taxRatePct: 19.25, totalXaf: 65000, sourceModule: 'pms', splitTarget: 'guest', postedByUid: 'seed-system', isSeeded: true, seedBatchId: batchId },
    { folioId: insertedFolios[2].id, lineType: 'tax', description: 'Taxe de séjour (1 nuitée)', quantity: 1, unitPriceXaf: 1000, taxRatePct: 0, totalXaf: 1000, sourceModule: 'pms', splitTarget: 'guest', postedByUid: 'seed-system', isSeeded: true, seedBatchId: batchId },
  ]);

  await db.insert(payments).values([
    { paymentRef: 'PAY-2026-0001', folioId: insertedFolios[0].id, cashSessionId: insertedSessions[0].id, method: 'cash', status: 'confirmed', amountXaf: 45000, idempotencyKey: `seed-pay-1-${batchId}`, reason: 'Acompte arrivée', receivedByUid: 'seed-system', confirmedAt: new Date(), isSeeded: true, seedBatchId: batchId },
    { paymentRef: 'PAY-2026-0002', folioId: insertedFolios[1].id, method: 'bank_transfer', status: 'confirmed', amountXaf: 110000, externalRef: 'VIR-VAL-881', idempotencyKey: `seed-pay-2-${batchId}`, reason: 'Acompte virement 1ère nuit', receivedByUid: 'seed-system', confirmedAt: new Date(), isSeeded: true, seedBatchId: batchId },
    { paymentRef: 'PAY-2026-0003', folioId: insertedFolios[2].id, cashSessionId: insertedSessions[0].id, method: 'cash', status: 'confirmed', amountXaf: 30000, idempotencyKey: `seed-pay-3-${batchId}`, reason: 'Arrhes réception', receivedByUid: 'seed-system', confirmedAt: new Date(), isSeeded: true, seedBatchId: batchId },
  ]);

  await db.insert(invoices).values([
    {
      invoiceNumber: 'XH-FAC-2026-0001',
      docType: 'proforma',
      folioId: insertedFolios[0].id,
      guestId: insertedGuests[0].id,
      companyId: insertedCompanies[0].id,
      subtotalHtXaf: 77149,
      taxAmountXaf: 14851,
      totalTtcXaf: 92000,
      status: 'draft',
      fiscalSnapshot: { currency: 'XAF', vatRatePct: 19.25, note: 'Document de présentation' },
      issuedByUid: 'seed-system',
      isSeeded: true,
      seedBatchId: batchId,
    },
  ]);

  // Housekeeping Tasks & Guest Requests
  await db.insert(housekeepingTasks).values([
    {
      spaceId: insertedSpaces[2].id,
      buildingId: b1.id,
      taskType: 'checkout_clean',
      assignedToName: 'Solène Mbarga',
      priority: 'high',
      status: 'pending',
      checklist: { bedLinen: false, bathroom: false, amenities: false, equipmentCheck: false },
      notes: 'Départ effectué, remise en état prioritaire.',
      scheduledDate: today,
      isSeeded: true,
      seedBatchId: batchId,
    },
    {
      spaceId: insertedSpaces[5].id,
      buildingId: b2.id,
      taskType: 'checkout_clean',
      assignedToName: 'Benoît Onana',
      priority: 'normal',
      status: 'in_progress',
      checklist: { bedLinen: true, bathroom: true, amenities: false, equipmentCheck: false },
      notes: 'Nettoyage en cours.',
      scheduledDate: today,
      startedAt: new Date(),
      isSeeded: true,
      seedBatchId: batchId,
    },
    {
      spaceId: insertedSpaces[9].id,
      buildingId: b3.id,
      taskType: 'inspection',
      assignedToName: 'Clarisse Ngo',
      priority: 'normal',
      status: 'completed',
      checklist: { bedLinen: true, bathroom: true, amenities: true, equipmentCheck: true },
      notes: 'Contrôle qualité gouvernante requis.',
      scheduledDate: today,
      isSeeded: true,
      seedBatchId: batchId,
    },
  ]);

  await db.insert(guestRequests).values([
    {
      reservationId: insertedReservations[0].id,
      guestId: insertedGuests[0].id,
      spaceId: insertedSpaces[0].id,
      buildingId: b1.id,
      category: 'linen',
      description: 'Demande de deux serviettes supplémentaires et oreiller hypoallergénique.',
      priority: 'normal',
      status: 'assigned',
      assignedRole: 'head_housekeeping',
      chargeXaf: 0,
      createdByUid: 'seed-system',
      isSeeded: true,
      seedBatchId: batchId,
    },
  ]);

  // Stock Items, Locations, Balances, Movements, Suppliers, PR/PO
  const insertedItems = await db
    .insert(stockItems)
    .values([
      { sku: 'STK-BOIS-01', name: 'Eau minérale 1.5L (Pack 6)', family: 'beverage', unit: 'pack', minThreshold: 15, targetStock: 60, lastUnitCostXaf: 2400, isSeeded: true, seedBatchId: batchId },
      { sku: 'STK-HYG-01', name: 'Kit accueil salle de bain Xaviera', family: 'hygiene', unit: 'coffret', minThreshold: 30, targetStock: 150, lastUnitCostXaf: 850, isSeeded: true, seedBatchId: batchId },
      { sku: 'STK-ENT-01', name: 'Détergent multi-surfaces 5L', family: 'cleaning', unit: 'bidon', minThreshold: 6, targetStock: 20, lastUnitCostXaf: 6500, isSeeded: true, seedBatchId: batchId },
      { sku: 'STK-TEC-01', name: 'Condensateur climatisation split', family: 'technical_part', unit: 'pièce', minThreshold: 4, targetStock: 12, lastUnitCostXaf: 14500, isSeeded: true, seedBatchId: batchId },
      { sku: 'STK-ALI-01', name: 'Riz parfumé 25kg', family: 'food', unit: 'sac', minThreshold: 4, targetStock: 15, lastUnitCostXaf: 18500, isSeeded: true, seedBatchId: batchId },
    ])
    .returning();

  const insertedLocations = await db
    .insert(stockLocations)
    .values([
      { code: 'MAG-CENTRAL', name: 'Économat Central (Bât. 02)', buildingId: b2.id, departmentId: insertedDepts[4].id, isSeeded: true, seedBatchId: batchId },
      { code: 'RES-B1-HK', name: 'Réserve Étage Bâtiment 01', buildingId: b1.id, departmentId: insertedDepts[1].id, isSeeded: true, seedBatchId: batchId },
      { code: 'RES-B3-TECH', name: 'Magasin Technique Bâtiment 03', buildingId: b3.id, departmentId: insertedDepts[3].id, isSeeded: true, seedBatchId: batchId },
    ])
    .returning();

  await db.insert(stockBalances).values([
    { itemId: insertedItems[0].id, locationId: insertedLocations[0].id, quantity: 42, batchCode: 'LOT-26-01', expiryDate: plus3, isSeeded: true, seedBatchId: batchId },
    { itemId: insertedItems[1].id, locationId: insertedLocations[1].id, quantity: 18, batchCode: 'LOT-26-02', isSeeded: true, seedBatchId: batchId }, // Sous seuil -> alerte!
    { itemId: insertedItems[2].id, locationId: insertedLocations[0].id, quantity: 11, batchCode: 'LOT-26-03', isSeeded: true, seedBatchId: batchId },
    { itemId: insertedItems[3].id, locationId: insertedLocations[2].id, quantity: 3, batchCode: 'LOT-26-04', isSeeded: true, seedBatchId: batchId }, // Sous seuil -> alerte!
    { itemId: insertedItems[4].id, locationId: insertedLocations[0].id, quantity: 9, batchCode: 'LOT-26-05', isSeeded: true, seedBatchId: batchId },
  ]);

  await db.insert(stockMovements).values([
    { itemId: insertedItems[0].id, toLocationId: insertedLocations[0].id, movementType: 'receipt', quantityDelta: 42, unitCostXaf: 2400, reason: 'Stock initial de présentation', performedByUid: 'seed-system', isSeeded: true, seedBatchId: batchId },
    { itemId: insertedItems[1].id, fromLocationId: insertedLocations[0].id, toLocationId: insertedLocations[1].id, movementType: 'transfer', quantityDelta: 18, unitCostXaf: 850, reason: 'Dotation étage Bâtiment 01', performedByUid: 'seed-system', isSeeded: true, seedBatchId: batchId },
  ]);

  const insertedSuppliers = await db
    .insert(suppliers)
    .values([
      { name: 'Distribution Centrale Mfoundi (Fictif)', category: 'Alimentaire & Boissons', taxId: 'VAL-FOUR-01', contactName: 'M. Gaston Kengne', phone: '+237 600 00 20 01', email: 'commandes@mfoundi-distrib.invalid', address: 'Yaoundé', paymentTerms: '30 jours', isSeeded: true, seedBatchId: batchId },
      { name: 'TechClima Cameroun (Fictif)', category: 'Pièces techniques & CVC', taxId: 'VAL-FOUR-02', contactName: 'Mme Béatrice Owona', phone: '+237 600 00 20 02', email: 'sav@techclima.invalid', address: 'Douala / Yaoundé', paymentTerms: 'Comptant livraison', isSeeded: true, seedBatchId: batchId },
    ])
    .returning();

  const insertedPRs = await db
    .insert(purchaseRequests)
    .values([
      { requestCode: 'DA-2026-001', departmentId: insertedDepts[1].id, buildingId: b1.id, itemId: insertedItems[1].id, quantity: 100, priority: 'high', reason: 'Seuil critique atteint sur Bâtiment 01', status: 'pending_approval', requestedByUid: 'seed-system', isSeeded: true, seedBatchId: batchId },
    ])
    .returning();

  await db.insert(purchaseOrders).values([
    { poNumber: 'BC-2026-001', purchaseRequestId: insertedPRs[0].id, supplierId: insertedSuppliers[1].id, itemId: insertedItems[3].id, quantity: 6, unitCostXaf: 14500, totalXaf: 87000, status: 'issued', expectedDate: tomorrow, createdByUid: 'seed-system', isSeeded: true, seedBatchId: batchId },
  ]);

  // Menu Items & POS Order
  const insertedMenu = await db
    .insert(menuItems)
    .values([
      { outletId: insertedOutlets[0].id, category: 'Plats', name: 'Poulet DG Maison (Exemple)', description: 'Plat signature accompagné de plantains mûrs', priceXaf: 9500, taxRatePct: 19.25, isAvailable: true, isSeeded: true, seedBatchId: batchId },
      { outletId: insertedOutlets[0].id, category: 'Plats', name: 'Filet de capitaine grillé (Exemple)', description: 'Sauce citronnelle & riz parfumé', priceXaf: 12000, taxRatePct: 19.25, isAvailable: true, linkedStockItemId: insertedItems[4].id, stockQtyPerUnit: 0.02, isSeeded: true, seedBatchId: batchId },
      { outletId: insertedOutlets[1].id, category: 'Boissons', name: 'Eau minérale fraîche 1.5L (Exemple)', description: 'Service lounge ou chambre', priceXaf: 1500, taxRatePct: 19.25, isAvailable: true, linkedStockItemId: insertedItems[0].id, stockQtyPerUnit: 0.16, isSeeded: true, seedBatchId: batchId },
      { outletId: insertedOutlets[2].id, category: 'Blanchisserie', name: 'Pressing costume complet (Exemple)', description: 'Nettoyage et repassage express', priceXaf: 5000, taxRatePct: 19.25, isAvailable: true, isSeeded: true, seedBatchId: batchId },
    ])
    .returning();

  const insertedOrder = await db
    .insert(posOrders)
    .values([
      { orderNumber: 'POS-2026-0001', outletId: insertedOutlets[0].id, tableLabel: 'Table 04', status: 'kitchen', subtotalXaf: 11000, taxXaf: 1775, totalXaf: 11000, serverUid: 'seed-system', isSeeded: true, seedBatchId: batchId },
    ])
    .returning();

  await db.insert(posOrderLines).values([
    { orderId: insertedOrder[0].id, menuItemId: insertedMenu[0].id, itemName: 'Poulet DG Maison (Exemple)', quantity: 1, unitPriceXaf: 9500, totalXaf: 9500, isSeeded: true, seedBatchId: batchId },
    { orderId: insertedOrder[0].id, menuItemId: insertedMenu[2].id, itemName: 'Eau minérale fraîche 1.5L (Exemple)', quantity: 1, unitPriceXaf: 1500, totalXaf: 1500, isSeeded: true, seedBatchId: batchId },
  ]);

  // Maintenance Assets, Work Orders & Preventive Plans
  const insertedAssets = await db
    .insert(assets)
    .values([
      { assetCode: 'ACT-CVC-203', name: 'Split Climatiseur Chambre 203', category: 'hvac', buildingId: b2.id, floorId: insertedFloors[3].id, zoneId: insertedZones[2].id, spaceId: insertedSpaces[6].id, brand: 'Catégorie CVC (Exemple)', model: '18000 BTU', serialNumber: 'VAL-SN-203', status: 'down', qrToken: `QR-XH-CVC-203-${batchId}`, isSeeded: true, seedBatchId: batchId },
      { assetCode: 'ACT-GE-01', name: 'Groupe Électrogène Principal', category: 'generator', buildingId: b3.id, floorId: insertedFloors[4].id, zoneId: insertedZones[4].id, spaceId: insertedSpaces[12].id, brand: 'Catégorie Énergie (Exemple)', model: '250 kVA', serialNumber: 'VAL-SN-GE01', status: 'operational', qrToken: `QR-XH-GE-01-${batchId}`, isSeeded: true, seedBatchId: batchId },
      { assetCode: 'ACT-PMP-01', name: 'Surpresseur Eau Potable', category: 'pump', buildingId: b3.id, floorId: insertedFloors[4].id, zoneId: insertedZones[4].id, spaceId: insertedSpaces[12].id, brand: 'Catégorie Hydraulique (Exemple)', model: 'Bi-pompe', serialNumber: 'VAL-SN-PMP01', status: 'operational', qrToken: `QR-XH-PMP-01-${batchId}`, isSeeded: true, seedBatchId: batchId },
    ])
    .returning();

  await db.insert(workOrders).values([
    {
      ticketCode: 'OT-2026-001',
      assetId: insertedAssets[0].id,
      buildingId: b2.id,
      spaceId: insertedSpaces[6].id,
      reportedByUid: 'seed-system',
      assignedToName: 'Alain Tchoumi (Exemple)',
      priority: 'critical',
      blockSpace: true,
      description: 'Défaut compresseur climatisation Chambre 203 — chambre bloquée hors vente.',
      status: 'in_progress',
      partsCostXaf: 14500,
      laborMinutes: 45,
      isSeeded: true,
      seedBatchId: batchId,
    },
  ]);

  await db.insert(maintenancePlans).values([
    {
      assetId: insertedAssets[1].id,
      buildingId: b3.id,
      title: 'Contrôle hebdomadaire niveaux huile, liquide et test charge groupe',
      frequency: 'weekly',
      nextDueDate: tomorrow,
      checklist: ['Niveau huile moteur', 'Tension batteries 24V', 'Niveau carburant cuve', 'Test démarrage à vide'],
      isSeeded: true,
      seedBatchId: batchId,
    },
  ]);

  // Events
  await db.insert(events).values([
    {
      eventCode: 'EVT-2026-01',
      companyId: insertedCompanies[0].id,
      contactName: 'M. Jean-Paul Ndongo',
      contactPhone: '+237 600 00 01 01',
      title: 'Séminaire Direction Atlantique Conseils (Exemple)',
      eventType: 'seminar',
      spaceId: insertedSpaces[10].id,
      buildingId: b3.id,
      startDate: plus2,
      endDate: plus2,
      expectedGuests: 45,
      status: 'confirmed',
      optionExpiresAt: tomorrow,
      quoteVersion: 2,
      quotedTotalXaf: 680000,
      depositPaidXaf: 250000,
      extraChargesXaf: 0,
      functionSheet: {
        setupStyle: 'En U — 45 places',
        avNeeds: 'Vidéoprojecteur, 2 micros sans fil, sonorisation salle',
        cateringNotes: '2 pauses café + déjeuner buffet',
        schedule: '08h30 Accueil · 10h30 Pause · 12h45 Déjeuner · 17h00 Clôture',
      },
      isSeeded: true,
      seedBatchId: batchId,
    },
  ]);

  // Employees, Shifts, Leaves
  const insertedEmployees = await db
    .insert(employees)
    .values([
      { matricule: 'XH-EMP-001', fullName: 'Nadia Mballa (Exemple)', roleTitle: 'Chef de réception', departmentId: insertedDepts[0].id, buildingId: b1.id, supervisorName: 'Direction Exploitation', hireDate: '2024-03-01', contractType: 'CDI', status: 'active', phone: '+237 600 00 30 01', baseSalaryIndicativeXaf: 280000, variableBonusXaf: 25000, trainingsCompleted: ['Accueil Xaviera', 'Procédure caisse'], isSeeded: true, seedBatchId: batchId },
      { matricule: 'XH-EMP-002', fullName: 'Clarisse Ngo (Exemple)', roleTitle: 'Responsable hébergement', departmentId: insertedDepts[1].id, buildingId: b1.id, supervisorName: 'Direction Exploitation', hireDate: '2024-04-15', contractType: 'CDI', status: 'active', phone: '+237 600 00 30 02', baseSalaryIndicativeXaf: 240000, variableBonusXaf: 20000, trainingsCompleted: ['Standards chambre', 'Hygiène & sécurité'], isSeeded: true, seedBatchId: batchId },
      { matricule: 'XH-EMP-003', fullName: 'Alain Tchoumi (Exemple)', roleTitle: 'Technicien maintenance', departmentId: insertedDepts[3].id, buildingId: b3.id, supervisorName: 'Direction Exploitation', hireDate: '2024-06-01', contractType: 'CDI', status: 'active', phone: '+237 600 00 30 03', baseSalaryIndicativeXaf: 210000, variableBonusXaf: 15000, trainingsCompleted: ['Sécurité électrique', 'Habilitation CVC'], isSeeded: true, seedBatchId: batchId },
    ])
    .returning();

  await db.insert(shifts).values([
    { employeeId: insertedEmployees[0].id, departmentId: insertedDepts[0].id, buildingId: b1.id, shiftDate: today, startTime: '07:00', endTime: '15:00', shiftLabel: 'Matin', status: 'present', isSeeded: true, seedBatchId: batchId },
    { employeeId: insertedEmployees[1].id, departmentId: insertedDepts[1].id, buildingId: b1.id, shiftDate: today, startTime: '08:00', endTime: '16:00', shiftLabel: 'Matin', status: 'present', isSeeded: true, seedBatchId: batchId },
    { employeeId: insertedEmployees[2].id, departmentId: insertedDepts[3].id, buildingId: b3.id, shiftDate: today, startTime: '08:00', endTime: '17:00', shiftLabel: 'Matin', status: 'present', isSeeded: true, seedBatchId: batchId },
  ]);

  await db.insert(leaveRequests).values([
    { employeeId: insertedEmployees[1].id, leaveType: 'annual', startDate: plus3, endDate: isoDateOffset(6), reason: 'Congé annuel planifié', status: 'pending', isSeeded: true, seedBatchId: batchId },
  ]);

  // Expenses, Handovers, Internal Tasks, Incidents, Lost Items, Procedures, Complaints
  await db.insert(expenses).values([
    { expenseCode: 'DEP-2026-001', supplierName: 'TechClima Cameroun (Fictif)', category: 'Maintenance', departmentId: insertedDepts[3].id, buildingId: b2.id, costCenter: 'CC-400', description: 'Pièces détachées climatisation Bâtiment 02', amountXaf: 42000, status: 'approved', receiptRef: 'FAC-F-884', requestedByUid: 'seed-system', expenseDate: today, isSeeded: true, seedBatchId: batchId },
  ]);

  await db.insert(handovers).values([
    { departmentId: insertedDepts[0].id, buildingId: b1.id, shiftName: 'Nuit', summary: 'Nuit calme sur les 3 bâtiments. Arrivée VIP Suite 104 prévue à 16h00.', openIssues: 'Chambre 203 bloquée maintenance CVC.', pendingFollowUps: 'Vérifier départ Chambre 201 avant 12h00.', createdByUid: 'seed-system', createdByName: 'Équipe Nuit (Exemple)', shiftDate: today, isSeeded: true, seedBatchId: batchId },
  ]);

  await db.insert(internalTasks).values([
    { title: 'Préparer accueil VIP Suite 104', description: 'Vérifier corbeille d’accueil et fiche client avant 15h30', departmentId: insertedDepts[1].id, buildingId: b1.id, spaceId: insertedSpaces[3].id, linkedEntityType: 'reservation', linkedEntityId: 'RES-2026-0102', assignedToName: 'Clarisse Ngo (Exemple)', priority: 'high', status: 'open', createdByUid: 'seed-system', isSeeded: true, seedBatchId: batchId },
    { title: 'Installation salle Mfoundi — Séminaire', description: 'Mise en place configuration U pour 45 personnes', departmentId: insertedDepts[2].id, buildingId: b3.id, spaceId: insertedSpaces[10].id, linkedEntityType: 'event', linkedEntityId: 'EVT-2026-01', assignedToName: 'Fabrice Essomba (Exemple)', priority: 'normal', status: 'open', createdByUid: 'seed-system', isSeeded: true, seedBatchId: batchId },
  ]);

  await db.insert(incidents).values([
    { incidentCode: 'INC-2026-001', category: 'technical', severity: 'high', isConfidential: false, buildingId: b2.id, spaceId: insertedSpaces[6].id, title: 'Coupure disjoncteur climatisation aile 200', description: 'Disjoncteur déclenché sur le circuit CVC de la chambre 203.', immediateActions: 'Chambre isolée hors vente et ticket OT-2026-001 ouvert.', status: 'investigating', reportedByUid: 'seed-system', reportedByName: 'Alain Tchoumi (Exemple)', isSeeded: true, seedBatchId: batchId },
  ]);

  await db.insert(lostItems).values([
    { itemCode: 'OBJ-2026-001', buildingId: b1.id, spaceId: insertedSpaces[2].id, description: 'Chargeur USB-C noir trouvé sur table de chevet', foundByName: 'Solène Mbarga', storageLocation: 'Coffre Réception Bât. 01', status: 'stored', isSeeded: true, seedBatchId: batchId },
  ]);

  await db.insert(procedures).values([
    { code: 'SOP-REC-01', title: 'Procédure d’accueil, check-in et dépôt de garantie', departmentId: insertedDepts[0].id, version: '1.0', effectiveDate: '2026-12-01', ownerName: 'Chef de réception', content: '1. Vérifier identité et réservation.\n2. Confirmer chambre inspectée/prête.\n3. Encaisser acompte ou garantie.\n4. Remettre clé et informer des horaires.', isRestricted: false, isSeeded: true, seedBatchId: batchId },
    { code: 'SOP-CAI-01', title: 'Clôture de caisse et justification des écarts', departmentId: insertedDepts[5].id, version: '1.0', effectiveDate: '2026-12-01', ownerName: 'Finance', content: '1. Compter espèces et pièces justificatives.\n2. Rapprocher avec total théorique.\n3. Tout écart nécessite un motif écrit et validation du responsable.', isRestricted: true, isSeeded: true, seedBatchId: batchId },
  ]);

  await db.insert(guestComplaints).values([
    { guestId: insertedGuests[2].id, buildingId: b2.id, spaceId: insertedSpaces[4].id, category: 'Confort thermique', urgency: 'normal', assignedRole: 'maintenance_tech', description: 'Température un peu élevée à l’arrivée, réglage effectué par technicien.', resolutionNotes: 'Thermostat recalibré.', status: 'resolved', isSeeded: true, seedBatchId: batchId },
  ]);

  await db.insert(notifications).values([
    { targetRole: 'direction_generale', severity: 'critical', title: 'Chambre 203 hors service (Bâtiment 02)', message: 'Incident CVC critique sur Chambre 203. Inventaire bloqué à la vente.', recommendedAction: 'Suivre ordre de travail OT-2026-001', responsibleRole: 'Maintenance', linkedModule: 'maintenance', linkedId: 'OT-2026-001', buildingId: b2.id, isSeeded: true, seedBatchId: batchId },
    { targetRole: 'storekeeper', severity: 'warning', title: 'Stock critique : Kit accueil & Condensateurs', message: '2 références sont sous leur seuil minimum configuré.', recommendedAction: 'Valider demande d’achat DA-2026-001', responsibleRole: 'Achats', linkedModule: 'stocks', linkedId: 'DA-2026-001', buildingId: b1.id, isSeeded: true, seedBatchId: batchId },
  ]);

  await db.insert(nightAudits).values([
    { auditDate: yesterday, totalRoomsSold: 2, occupancyRatePct: 20, roomRevenueXaf: 110000, posRevenueXaf: 0, confirmedPaymentsXaf: 185000, openCashSessionsCount: 1, departuresPendingCount: 0, notes: 'Clôture de validation initiale', closedByUid: 'seed-system', closedByName: 'Système validation', isSeeded: true, seedBatchId: batchId },
  ]);

  await db.insert(auditEvents).values([
    { actorUid: 'seed-system', actorName: 'Initialisation Validation', actorRole: 'admin_system', action: 'VALIDATION_SEED_INIT', entityType: 'system', entityId: batchId, reason: 'Initialisation du jeu de présentation isolé', isSeeded: true, seedBatchId: batchId },
  ]);

  return { skipped: false, message: `Jeu de présentation ${batchId} généré avec succès.`, batchId };
}

export async function verifyValidationBatch(batchId = DEFAULT_SEED_BATCH_ID) {
  const [spacesSeeded] = await db.select({ value: count() }).from(spaces).where(and(eq(spaces.isSeeded, true), eq(spaces.seedBatchId, batchId)));
  const [resSeeded] = await db.select({ value: count() }).from(reservations).where(and(eq(reservations.isSeeded, true), eq(reservations.seedBatchId, batchId)));
  const [guestsSeeded] = await db.select({ value: count() }).from(guests).where(and(eq(guests.isSeeded, true), eq(guests.seedBatchId, batchId)));
  const [realSpaces] = await db.select({ value: count() }).from(spaces).where(eq(spaces.isSeeded, false));
  const [settings] = await db.select().from(hotelSettings).limit(1);

  return {
    batchId,
    environmentMode: settings?.environmentMode || 'validation',
    seededCounts: {
      spaces: Number(spacesSeeded?.value ?? 0),
      reservations: Number(resSeeded?.value ?? 0),
      guests: Number(guestsSeeded?.value ?? 0),
    },
    productionSpacesCount: Number(realSpaces?.value ?? 0),
  };
}

export async function purgeValidationDataset(batchId = DEFAULT_SEED_BATCH_ID) {
  const [settings] = await db.select().from(hotelSettings).limit(1);
  if (settings?.environmentMode === 'production') {
    throw new Error('Sécurité : purge automatique bloquée en mode production. Basculez en mode préparation contrôlé pour nettoyer un lot.');
  }

  return await db.transaction(async (tx) => {
    const cond = (table: any) => and(eq(table.isSeeded, true), eq(table.seedBatchId, batchId));

    // Delete in strict reverse foreign-key order, strictly matching isSeeded = true AND seedBatchId = batchId
    await tx.delete(posOrderLines).where(cond(posOrderLines));
    await tx.delete(posOrders).where(cond(posOrders));
    await tx.delete(menuItems).where(cond(menuItems));
    await tx.delete(invoices).where(cond(invoices));
    await tx.delete(payments).where(cond(payments));
    await tx.delete(folioLines).where(cond(folioLines));
    await tx.delete(folios).where(cond(folios));
    await tx.delete(stays).where(cond(stays));
    await tx.delete(guestRequests).where(cond(guestRequests));
    await tx.delete(guestComplaints).where(cond(guestComplaints));
    await tx.delete(reservations).where(cond(reservations));
    await tx.delete(housekeepingTasks).where(cond(housekeepingTasks));
    await tx.delete(workOrders).where(cond(workOrders));
    await tx.delete(maintenancePlans).where(cond(maintenancePlans));
    await tx.delete(assets).where(cond(assets));
    await tx.delete(purchaseOrders).where(cond(purchaseOrders));
    await tx.delete(purchaseRequests).where(cond(purchaseRequests));
    await tx.delete(stockMovements).where(cond(stockMovements));
    await tx.delete(stockBalances).where(cond(stockBalances));
    await tx.delete(stockLocations).where(cond(stockLocations));
    await tx.delete(stockItems).where(cond(stockItems));
    await tx.delete(suppliers).where(cond(suppliers));
    await tx.delete(events).where(cond(events));
    await tx.delete(leaveRequests).where(cond(leaveRequests));
    await tx.delete(shifts).where(cond(shifts));
    await tx.delete(employees).where(cond(employees));
    await tx.delete(expenses).where(cond(expenses));
    await tx.delete(cashSessions).where(cond(cashSessions));
    await tx.delete(handovers).where(cond(handovers));
    await tx.delete(internalTasks).where(cond(internalTasks));
    await tx.delete(incidents).where(cond(incidents));
    await tx.delete(lostItems).where(cond(lostItems));
    await tx.delete(procedures).where(cond(procedures));
    await tx.delete(notifications).where(cond(notifications));
    await tx.delete(nightAudits).where(cond(nightAudits));
    await tx.delete(guests).where(cond(guests));
    await tx.delete(companies).where(cond(companies));
    await tx.delete(spaces).where(cond(spaces));
    await tx.delete(roomTypes).where(cond(roomTypes));
    await tx.delete(outlets).where(cond(outlets));
    await tx.delete(zones).where(cond(zones));
    await tx.delete(floors).where(cond(floors));
    await tx.delete(departments).where(cond(departments));
    await tx.delete(auditEvents).where(cond(auditEvents));

    return { purged: true, batchId };
  });
}
