import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  doublePrecision,
} from 'drizzle-orm/pg-core';

// ---------------------------------------------------------------------------
// 1. STRUCTURE & PARAMÉTRAGE HÔTELIER
// ---------------------------------------------------------------------------

export const hotelSettings = pgTable('hotel_settings', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().default('Xaviera Hôtel'),
  city: text('city').notNull().default('Yaoundé'),
  country: text('country').notNull().default('Cameroun'),
  address: text('address').notNull().default('Carrefour Tropicana, Yaoundé'),
  timezone: text('timezone').notNull().default('Africa/Douala'),
  currency: text('currency').notNull().default('XAF'),
  defaultLanguage: text('default_language').notNull().default('fr'),
  legalEntity: text('legal_entity').notNull().default('À confirmer par la direction'),
  taxIdNumber: text('tax_id_number').notNull().default('NIU à confirmer'),
  invoicePrefix: text('invoice_prefix').notNull().default('XH-FAC'),
  checkInTime: text('check_in_time').notNull().default('14:00'),
  checkOutTime: text('check_out_time').notNull().default('12:00'),
  taxConfig: jsonb('tax_config').$type<{
    vatRatePct: number;
    touristTaxXafPerNight: number;
    vatValidatedByAccountant: boolean;
    cgiArticle150Fields: string[];
  }>().notNull(),
  activeModules: jsonb('active_modules').$type<{
    restaurant: boolean;
    bar: boolean;
    roomService: boolean;
    minibar: boolean;
    laundry: boolean;
    spa: boolean;
    events: boolean;
    parking: boolean;
  }>().notNull(),
  environmentMode: text('environment_mode').notNull().default('validation'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const buildings = pgTable('buildings', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').default(''),
  managerName: text('manager_name').default(''),
  status: text('status').notNull().default('active'), // active | partial | maintenance | closed
  isActive: boolean('is_active').notNull().default(true),
  conceptualLayout: jsonb('conceptual_layout').$type<{
    x: number;
    z: number;
    width: number;
    depth: number;
    height: number;
    accentOrder: number;
  }>().notNull(),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const floors = pgTable('floors', {
  id: serial('id').primaryKey(),
  buildingId: integer('building_id').references(() => buildings.id).notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const zones = pgTable('zones', {
  id: serial('id').primaryKey(),
  buildingId: integer('building_id').references(() => buildings.id).notNull(),
  floorId: integer('floor_id').references(() => floors.id),
  code: text('code').notNull(),
  name: text('name').notNull(),
  zoneType: text('zone_type').notNull().default('wing'), // wing | corridor | reception | storage | kitchen | technical | common | parking
  isActive: boolean('is_active').notNull().default(true),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const departments = pgTable('departments', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  buildingId: integer('building_id').references(() => buildings.id),
  headName: text('head_name').default(''),
  costCenterCode: text('cost_center_code').default(''),
  isActive: boolean('is_active').notNull().default(true),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
});

export const outlets = pgTable('outlets', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  outletType: text('outlet_type').notNull(), // restaurant | bar | room_service | minibar | laundry | spa | parking | transport
  departmentId: integer('department_id').references(() => departments.id),
  buildingId: integer('building_id').references(() => buildings.id),
  isEnabled: boolean('is_enabled').notNull().default(false),
  confirmedByHotel: boolean('confirmed_by_hotel').notNull().default(false),
  costCenterCode: text('cost_center_code').default(''),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
});

export const roomTypes = pgTable('room_types', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  baseRateXaf: integer('base_rate_xaf').notNull().default(0),
  maxOccupancy: integer('max_occupancy').notNull().default(2),
  bedConfig: text('bed_config').default(''),
  isRateValidated: boolean('is_rate_validated').notNull().default(false),
  amenities: jsonb('amenities').$type<string[]>().notNull().default([]),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
});

export const spaces = pgTable('spaces', {
  id: serial('id').primaryKey(),
  stableCode: text('stable_code').notNull().unique(),
  name: text('name').notNull(),
  buildingId: integer('building_id').references(() => buildings.id).notNull(),
  floorId: integer('floor_id').references(() => floors.id),
  zoneId: integer('zone_id').references(() => zones.id),
  spaceKind: text('space_kind').notNull().default('room'), // room | meeting_room | office | outlet | storage | technical | common
  roomTypeId: integer('room_type_id').references(() => roomTypes.id),
  hkStatus: text('hk_status').notNull().default('inspected'), // clean | dirty | in_progress | inspected | occupied | dnd | to_check | out_of_service
  occupancyStatus: text('occupancy_status').notNull().default('vacant'), // vacant | occupied | reserved | blocked
  capacity: integer('capacity').notNull().default(2),
  notes: text('notes').default(''),
  isActive: boolean('is_active').notNull().default(true),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ---------------------------------------------------------------------------
// 2. UTILISATEURS & SÉCURITÉ RBAC
// ---------------------------------------------------------------------------

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  role: text('role').notNull().default('auditor'),
  // Roles: admin_system | direction_generale | ops_manager | head_reception | receptionist |
  //        head_housekeeping | housekeeping_staff | maintenance_tech | fnb_manager |
  //        cashier_server | storekeeper | procurement | hr_manager | finance_accounting | auditor
  departmentId: integer('department_id').references(() => departments.id),
  buildingId: integer('building_id').references(() => buildings.id),
  isActive: boolean('is_active').notNull().default(true),
  isTemporary: boolean('is_temporary').notNull().default(false),
  accessExpiresAt: timestamp('access_expires_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const auditEvents = pgTable('audit_events', {
  id: serial('id').primaryKey(),
  actorUid: text('actor_uid').notNull(),
  actorName: text('actor_name').notNull(),
  actorRole: text('actor_role').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  buildingId: integer('building_id'),
  reason: text('reason').default(''),
  beforeState: jsonb('before_state'),
  afterState: jsonb('after_state'),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  targetRole: text('target_role').notNull().default('all'),
  targetUid: text('target_uid'),
  severity: text('severity').notNull().default('info'), // info | warning | critical
  title: text('title').notNull(),
  message: text('message').notNull(),
  recommendedAction: text('recommended_action').default(''),
  responsibleRole: text('responsible_role').default(''),
  linkedModule: text('linked_module').default(''),
  linkedId: text('linked_id').default(''),
  buildingId: integer('building_id'),
  isRead: boolean('is_read').notNull().default(false),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ---------------------------------------------------------------------------
// 3. CLIENTS, SOCIÉTÉS & CRM
// ---------------------------------------------------------------------------

export const companies = pgTable('companies', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  taxId: text('tax_id').default(''),
  contactName: text('contact_name').default(''),
  email: text('email').default(''),
  phone: text('phone').default(''),
  address: text('address').default(''),
  creditLimitXaf: integer('credit_limit_xaf').notNull().default(0),
  paymentTermsDays: integer('payment_terms_days').notNull().default(30),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const guests = pgTable('guests', {
  id: serial('id').primaryKey(),
  fullName: text('full_name').notNull(),
  email: text('email').default(''),
  phone: text('phone').default(''),
  nationality: text('nationality').default('Camerounaise'),
  idType: text('id_type').default('CNI'),
  idNumberMasked: text('id_number_masked').default(''),
  companyId: integer('company_id').references(() => companies.id),
  language: text('language').notNull().default('fr'),
  vipStatus: text('vip_status').notNull().default('standard'), // standard | corporate | recurrent | vip | partner
  preferences: jsonb('preferences').$type<string[]>().notNull().default([]),
  consentMarketing: boolean('consent_marketing').notNull().default(false),
  consentUpdatedAt: timestamp('consent_updated_at'),
  notes: text('notes').default(''),
  isMerged: boolean('is_merged').notNull().default(false),
  mergedIntoId: integer('merged_into_id'),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const guestComplaints = pgTable('guest_complaints', {
  id: serial('id').primaryKey(),
  guestId: integer('guest_id').references(() => guests.id).notNull(),
  buildingId: integer('building_id').references(() => buildings.id),
  spaceId: integer('space_id').references(() => spaces.id),
  category: text('category').notNull(),
  urgency: text('urgency').notNull().default('normal'), // low | normal | high | critical
  assignedRole: text('assigned_role').notNull().default('head_reception'),
  targetResolutionAt: timestamp('target_resolution_at'),
  description: text('description').notNull(),
  resolutionNotes: text('resolution_notes').default(''),
  status: text('status').notNull().default('open'), // open | in_progress | resolved | closed
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ---------------------------------------------------------------------------
// 4. PMS : RÉSERVATIONS, SÉJOURS, FOLIOS, PAIEMENTS, FACTURES & CAISSE
// ---------------------------------------------------------------------------

export const reservations = pgTable('reservations', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  guestId: integer('guest_id').references(() => guests.id).notNull(),
  companyId: integer('company_id').references(() => companies.id),
  roomTypeId: integer('room_type_id').references(() => roomTypes.id).notNull(),
  spaceId: integer('space_id').references(() => spaces.id),
  buildingId: integer('building_id').references(() => buildings.id),
  source: text('source').notNull().default('direct'), // direct | phone | whatsapp | email | website | walk_in | agency | ota | corporate
  status: text('status').notNull().default('confirmed'), // request | option | confirmed | guaranteed | prepaid | checked_in | checked_out | cancelled | no_show | closed
  checkInDate: text('check_in_date').notNull(), // YYYY-MM-DD
  checkOutDate: text('check_out_date').notNull(), // YYYY-MM-DD
  adults: integer('adults').notNull().default(1),
  children: integer('children').notNull().default(0),
  nightlyRateXaf: integer('nightly_rate_xaf').notNull().default(0),
  depositRequiredXaf: integer('deposit_required_xaf').notNull().default(0),
  depositPaidXaf: integer('deposit_paid_xaf').notNull().default(0),
  cancellationPolicy: text('cancellation_policy').default('Flexible 24h'),
  specialRequests: text('special_requests').default(''),
  groupName: text('group_name').default(''),
  createdByUid: text('created_by_uid').notNull(),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const stays = pgTable('stays', {
  id: serial('id').primaryKey(),
  reservationId: integer('reservation_id').references(() => reservations.id).notNull(),
  spaceId: integer('space_id').references(() => spaces.id).notNull(),
  guestId: integer('guest_id').references(() => guests.id).notNull(),
  actualCheckInAt: timestamp('actual_check_in_at').defaultNow().notNull(),
  actualCheckOutAt: timestamp('actual_check_out_at'),
  keyCardCount: integer('key_card_count').notNull().default(1),
  status: text('status').notNull().default('active'), // active | completed
  notes: text('notes').default(''),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
});

export const folios = pgTable('folios', {
  id: serial('id').primaryKey(),
  folioNumber: text('folio_number').notNull().unique(),
  reservationId: integer('reservation_id').references(() => reservations.id).notNull(),
  stayId: integer('stay_id').references(() => stays.id),
  guestId: integer('guest_id').references(() => guests.id).notNull(),
  companyId: integer('company_id').references(() => companies.id),
  status: text('status').notNull().default('open'), // open | settled | closed | split
  totalChargesXaf: integer('total_charges_xaf').notNull().default(0),
  totalPaymentsXaf: integer('total_payments_xaf').notNull().default(0),
  balanceXaf: integer('balance_xaf').notNull().default(0),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const folioLines = pgTable('folio_lines', {
  id: serial('id').primaryKey(),
  folioId: integer('folio_id').references(() => folios.id).notNull(),
  lineType: text('line_type').notNull(), // room | tax | pos | service | discount | adjustment | deposit
  description: text('description').notNull(),
  quantity: doublePrecision('quantity').notNull().default(1),
  unitPriceXaf: integer('unit_price_xaf').notNull(),
  taxRatePct: doublePrecision('tax_rate_pct').notNull().default(19.25),
  totalXaf: integer('total_xaf').notNull(),
  sourceModule: text('source_module').notNull().default('pms'),
  sourceRefId: text('source_ref_id').default(''),
  splitTarget: text('split_target').notNull().default('guest'), // guest | company | agency
  reason: text('reason').default(''),
  postedByUid: text('posted_by_uid').notNull(),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  postedAt: timestamp('posted_at').defaultNow().notNull(),
});

export const cashSessions = pgTable('cash_sessions', {
  id: serial('id').primaryKey(),
  sessionCode: text('session_code').notNull().unique(),
  departmentId: integer('department_id').references(() => departments.id),
  outletId: integer('outlet_id').references(() => outlets.id),
  userIdUid: text('user_id_uid').notNull(),
  userName: text('user_name').notNull(),
  openingFloatXaf: integer('opening_float_xaf').notNull().default(0),
  expectedCashXaf: integer('expected_cash_xaf').notNull().default(0),
  countedCashXaf: integer('counted_cash_xaf'),
  varianceXaf: integer('variance_xaf').default(0),
  varianceReason: text('variance_reason').default(''),
  status: text('status').notNull().default('open'), // open | pending_approval | closed
  approvedByUid: text('approved_by_uid'),
  openedAt: timestamp('opened_at').defaultNow().notNull(),
  closedAt: timestamp('closed_at'),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
});

export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  paymentRef: text('payment_ref').notNull().unique(),
  folioId: integer('folio_id').references(() => folios.id),
  cashSessionId: integer('cash_session_id').references(() => cashSessions.id),
  method: text('method').notNull(), // cash | card | bank_transfer | mtn_momo | orange_money | cheque
  status: text('status').notNull().default('confirmed'), // initiated | pending | confirmed | failed | cancelled | refunded | reconciled
  amountXaf: integer('amount_xaf').notNull(),
  externalRef: text('external_ref').default(''),
  idempotencyKey: text('idempotency_key').unique(),
  reason: text('reason').default(''),
  receivedByUid: text('received_by_uid').notNull(),
  confirmedAt: timestamp('confirmed_at'),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const invoices = pgTable('invoices', {
  id: serial('id').primaryKey(),
  invoiceNumber: text('invoice_number').notNull().unique(),
  docType: text('doc_type').notNull().default('invoice'), // invoice | proforma | credit_note | receipt
  folioId: integer('folio_id').references(() => folios.id).notNull(),
  guestId: integer('guest_id').references(() => guests.id).notNull(),
  companyId: integer('company_id').references(() => companies.id),
  subtotalHtXaf: integer('subtotal_ht_xaf').notNull(),
  taxAmountXaf: integer('tax_amount_xaf').notNull(),
  totalTtcXaf: integer('total_ttc_xaf').notNull(),
  status: text('status').notNull().default('finalized'), // draft | finalized | credited
  fiscalSnapshot: jsonb('fiscal_snapshot'),
  issuedByUid: text('issued_by_uid').notNull(),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  issuedAt: timestamp('issued_at').defaultNow().notNull(),
});

export const expenses = pgTable('expenses', {
  id: serial('id').primaryKey(),
  expenseCode: text('expense_code').notNull().unique(),
  supplierName: text('supplier_name').notNull(),
  category: text('category').notNull(),
  departmentId: integer('department_id').references(() => departments.id),
  buildingId: integer('building_id').references(() => buildings.id),
  costCenter: text('cost_center').default(''),
  description: text('description').notNull(),
  amountXaf: integer('amount_xaf').notNull(),
  status: text('status').notNull().default('pending'), // pending | approved | paid | rejected
  receiptRef: text('receipt_ref').default(''),
  requestedByUid: text('requested_by_uid').notNull(),
  approvedByUid: text('approved_by_uid'),
  expenseDate: text('expense_date').notNull(),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ---------------------------------------------------------------------------
// 5. HOUSEKEEPING, DEMANDES CLIENTS, TÂCHES, PASSATION, SÉCURITÉ, PROCÉDURES
// ---------------------------------------------------------------------------

export const housekeepingTasks = pgTable('housekeeping_tasks', {
  id: serial('id').primaryKey(),
  spaceId: integer('space_id').references(() => spaces.id).notNull(),
  buildingId: integer('building_id').references(() => buildings.id).notNull(),
  taskType: text('task_type').notNull().default('checkout_clean'), // checkout_clean | stayover_clean | deep_clean | inspection | linen_delivery
  assignedToUid: text('assigned_to_uid').default(''),
  assignedToName: text('assigned_to_name').default('Équipe Étage'),
  priority: text('priority').notNull().default('normal'), // low | normal | high | urgent
  status: text('status').notNull().default('pending'), // pending | in_progress | completed | inspected | issue_flagged
  checklist: jsonb('checklist').$type<{
    bedLinen: boolean;
    bathroom: boolean;
    amenities: boolean;
    equipmentCheck: boolean;
  }>().notNull(),
  notes: text('notes').default(''),
  scheduledDate: text('scheduled_date').notNull(),
  startedAt: timestamp('started_at'),
  completedAt: timestamp('completed_at'),
  inspectedByUid: text('inspected_by_uid'),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const guestRequests = pgTable('guest_requests', {
  id: serial('id').primaryKey(),
  reservationId: integer('reservation_id').references(() => reservations.id),
  guestId: integer('guest_id').references(() => guests.id),
  spaceId: integer('space_id').references(() => spaces.id),
  buildingId: integer('building_id').references(() => buildings.id),
  category: text('category').notNull(), // linen | repair | wakeup | transport | dining | housekeeping | other
  description: text('description').notNull(),
  priority: text('priority').notNull().default('normal'),
  status: text('status').notNull().default('open'), // open | assigned | completed | billed
  assignedRole: text('assigned_role').notNull().default('head_housekeeping'),
  chargeXaf: integer('charge_xaf').notNull().default(0),
  createdByUid: text('created_by_uid').notNull(),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const internalTasks = pgTable('internal_tasks', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description').default(''),
  departmentId: integer('department_id').references(() => departments.id),
  buildingId: integer('building_id').references(() => buildings.id),
  spaceId: integer('space_id').references(() => spaces.id),
  linkedEntityType: text('linked_entity_type').default(''),
  linkedEntityId: text('linked_entity_id').default(''),
  assignedToName: text('assigned_to_name').default(''),
  priority: text('priority').notNull().default('normal'), // low | normal | high | critical
  status: text('status').notNull().default('open'), // open | in_progress | blocked | done | escalated
  dueAt: timestamp('due_at'),
  createdByUid: text('created_by_uid').notNull(),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const handovers = pgTable('handovers', {
  id: serial('id').primaryKey(),
  departmentId: integer('department_id').references(() => departments.id),
  buildingId: integer('building_id').references(() => buildings.id),
  shiftName: text('shift_name').notNull(), // Matin | Après-midi | Nuit
  summary: text('summary').notNull(),
  openIssues: text('open_issues').default(''),
  pendingFollowUps: text('pending_follow_ups').default(''),
  createdByUid: text('created_by_uid').notNull(),
  createdByName: text('created_by_name').notNull(),
  acknowledgedByUid: text('acknowledged_by_uid'),
  acknowledgedByName: text('acknowledged_by_name'),
  acknowledgedAt: timestamp('acknowledged_at'),
  shiftDate: text('shift_date').notNull(),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const incidents = pgTable('incidents', {
  id: serial('id').primaryKey(),
  incidentCode: text('incident_code').notNull().unique(),
  category: text('category').notNull(), // security | technical | guest | staff | loss | damage | hse | supplier | event
  severity: text('severity').notNull().default('medium'), // low | medium | high | critical
  isConfidential: boolean('is_confidential').notNull().default(false),
  buildingId: integer('building_id').references(() => buildings.id),
  spaceId: integer('space_id').references(() => spaces.id),
  title: text('title').notNull(),
  description: text('description').notNull(),
  immediateActions: text('immediate_actions').default(''),
  status: text('status').notNull().default('open'), // open | investigating | resolved | closed
  reportedByUid: text('reported_by_uid').notNull(),
  reportedByName: text('reported_by_name').notNull(),
  occurredAt: timestamp('occurred_at').defaultNow().notNull(),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
});

export const lostItems = pgTable('lost_items', {
  id: serial('id').primaryKey(),
  itemCode: text('item_code').notNull().unique(),
  buildingId: integer('building_id').references(() => buildings.id),
  spaceId: integer('space_id').references(() => spaces.id),
  description: text('description').notNull(),
  foundByName: text('found_by_name').notNull(),
  storageLocation: text('storage_location').notNull().default('Coffre Réception'),
  status: text('status').notNull().default('stored'), // recorded | stored | claimed | returned | transferred | destroyed
  claimantName: text('claimant_name').default(''),
  claimantIdVerified: boolean('claimant_id_verified').notNull().default(false),
  foundAt: timestamp('found_at').defaultNow().notNull(),
  returnedAt: timestamp('returned_at'),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
});

export const procedures = pgTable('procedures', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  title: text('title').notNull(),
  departmentId: integer('department_id').references(() => departments.id),
  version: text('version').notNull().default('1.0'),
  effectiveDate: text('effective_date').notNull(),
  ownerName: text('owner_name').notNull(),
  content: text('content').notNull(),
  isRestricted: boolean('is_restricted').notNull().default(false),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
});

// ---------------------------------------------------------------------------
// 6. POINTS DE VENTE (POS) & SERVICES ACTIVABLES
// ---------------------------------------------------------------------------

export const menuItems = pgTable('menu_items', {
  id: serial('id').primaryKey(),
  outletId: integer('outlet_id').references(() => outlets.id).notNull(),
  category: text('category').notNull(),
  name: text('name').notNull(),
  description: text('description').default(''),
  priceXaf: integer('price_xaf').notNull(),
  taxRatePct: doublePrecision('tax_rate_pct').notNull().default(19.25),
  isAvailable: boolean('is_available').notNull().default(true),
  linkedStockItemId: integer('linked_stock_item_id'),
  stockQtyPerUnit: doublePrecision('stock_qty_per_unit').default(0),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
});

export const posOrders = pgTable('pos_orders', {
  id: serial('id').primaryKey(),
  orderNumber: text('order_number').notNull().unique(),
  outletId: integer('outlet_id').references(() => outlets.id).notNull(),
  tableLabel: text('table_label').default('Comptoir'),
  reservationId: integer('reservation_id').references(() => reservations.id),
  folioId: integer('folio_id').references(() => folios.id),
  cashSessionId: integer('cash_session_id').references(() => cashSessions.id),
  status: text('status').notNull().default('open'), // open | kitchen | served | paid | charged_to_folio | cancelled
  subtotalXaf: integer('subtotal_xaf').notNull().default(0),
  taxXaf: integer('tax_xaf').notNull().default(0),
  totalXaf: integer('total_xaf').notNull().default(0),
  serverUid: text('server_uid').notNull(),
  cancelReason: text('cancel_reason').default(''),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const posOrderLines = pgTable('pos_order_lines', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id').references(() => posOrders.id).notNull(),
  menuItemId: integer('menu_item_id').references(() => menuItems.id).notNull(),
  itemName: text('item_name').notNull(),
  quantity: integer('quantity').notNull().default(1),
  unitPriceXaf: integer('unit_price_xaf').notNull(),
  totalXaf: integer('total_xaf').notNull(),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
});

// ---------------------------------------------------------------------------
// 7. STOCKS, ACHATS & FOURNISSEURS
// ---------------------------------------------------------------------------

export const stockItems = pgTable('stock_items', {
  id: serial('id').primaryKey(),
  sku: text('sku').notNull().unique(),
  name: text('name').notNull(),
  family: text('family').notNull(), // food | beverage | linen | cleaning | hygiene | consumable | technical_part | supplies
  unit: text('unit').notNull().default('unité'),
  minThreshold: doublePrecision('min_threshold').notNull().default(5),
  targetStock: doublePrecision('target_stock').notNull().default(20),
  lastUnitCostXaf: integer('last_unit_cost_xaf').notNull().default(0),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
});

export const stockLocations = pgTable('stock_locations', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  buildingId: integer('building_id').references(() => buildings.id),
  departmentId: integer('department_id').references(() => departments.id),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
});

export const stockBalances = pgTable('stock_balances', {
  id: serial('id').primaryKey(),
  itemId: integer('item_id').references(() => stockItems.id).notNull(),
  locationId: integer('location_id').references(() => stockLocations.id).notNull(),
  quantity: doublePrecision('quantity').notNull().default(0),
  batchCode: text('batch_code').default(''),
  expiryDate: text('expiry_date').default(''),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const stockMovements = pgTable('stock_movements', {
  id: serial('id').primaryKey(),
  itemId: integer('item_id').references(() => stockItems.id).notNull(),
  fromLocationId: integer('from_location_id').references(() => stockLocations.id),
  toLocationId: integer('to_location_id').references(() => stockLocations.id),
  movementType: text('movement_type').notNull(), // receipt | transfer | issue | recipe_deduction | loss | breakage | adjustment | return
  quantityDelta: doublePrecision('quantity_delta').notNull(),
  unitCostXaf: integer('unit_cost_xaf').notNull().default(0),
  reason: text('reason').notNull(),
  referenceType: text('reference_type').default(''),
  referenceId: text('reference_id').default(''),
  performedByUid: text('performed_by_uid').notNull(),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const suppliers = pgTable('suppliers', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  taxId: text('tax_id').default(''),
  contactName: text('contact_name').default(''),
  phone: text('phone').default(''),
  email: text('email').default(''),
  address: text('address').default(''),
  paymentTerms: text('payment_terms').default('30 jours'),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
});

export const purchaseRequests = pgTable('purchase_requests', {
  id: serial('id').primaryKey(),
  requestCode: text('request_code').notNull().unique(),
  departmentId: integer('department_id').references(() => departments.id),
  buildingId: integer('building_id').references(() => buildings.id),
  itemId: integer('item_id').references(() => stockItems.id).notNull(),
  quantity: doublePrecision('quantity').notNull(),
  priority: text('priority').notNull().default('normal'),
  reason: text('reason').notNull(),
  status: text('status').notNull().default('pending_approval'), // draft | pending_approval | approved | rejected | ordered
  requestedByUid: text('requested_by_uid').notNull(),
  approvedByUid: text('approved_by_uid'),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const purchaseOrders = pgTable('purchase_orders', {
  id: serial('id').primaryKey(),
  poNumber: text('po_number').notNull().unique(),
  purchaseRequestId: integer('purchase_request_id').references(() => purchaseRequests.id),
  supplierId: integer('supplier_id').references(() => suppliers.id).notNull(),
  itemId: integer('item_id').references(() => stockItems.id).notNull(),
  quantity: doublePrecision('quantity').notNull(),
  unitCostXaf: integer('unit_cost_xaf').notNull(),
  totalXaf: integer('total_xaf').notNull(),
  status: text('status').notNull().default('issued'), // issued | received | invoiced | reconciled | cancelled
  expectedDate: text('expected_date').default(''),
  supplierInvoiceRef: text('supplier_invoice_ref').default(''),
  createdByUid: text('created_by_uid').notNull(),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ---------------------------------------------------------------------------
// 8. MAINTENANCE & ACTIFS TECHNIQUES
// ---------------------------------------------------------------------------

export const assets = pgTable('assets', {
  id: serial('id').primaryKey(),
  assetCode: text('asset_code').notNull().unique(),
  name: text('name').notNull(),
  category: text('category').notNull(), // hvac | generator | pump | elevator | kitchen | fire_safety | network | security | furniture
  buildingId: integer('building_id').references(() => buildings.id).notNull(),
  floorId: integer('floor_id').references(() => floors.id),
  zoneId: integer('zone_id').references(() => zones.id),
  spaceId: integer('space_id').references(() => spaces.id),
  brand: text('brand').default(''),
  model: text('model').default(''),
  serialNumber: text('serial_number').default(''),
  warrantyUntil: text('warranty_until').default(''),
  status: text('status').notNull().default('operational'), // operational | degraded | down | retired
  qrToken: text('qr_token').notNull().unique(),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const workOrders = pgTable('work_orders', {
  id: serial('id').primaryKey(),
  ticketCode: text('ticket_code').notNull().unique(),
  assetId: integer('asset_id').references(() => assets.id),
  buildingId: integer('building_id').references(() => buildings.id).notNull(),
  spaceId: integer('space_id').references(() => spaces.id),
  reportedByUid: text('reported_by_uid').notNull(),
  assignedToName: text('assigned_to_name').default('Service Technique'),
  priority: text('priority').notNull().default('normal'), // low | normal | high | critical
  blockSpace: boolean('block_space').notNull().default(false),
  description: text('description').notNull(),
  status: text('status').notNull().default('new'), // new | assigned | in_progress | waiting_part | waiting_vendor | resolved | verified | closed
  partsCostXaf: integer('parts_cost_xaf').notNull().default(0),
  laborMinutes: integer('labor_minutes').notNull().default(0),
  resolutionReport: text('resolution_report').default(''),
  verifiedByUid: text('verified_by_uid'),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const maintenancePlans = pgTable('maintenance_plans', {
  id: serial('id').primaryKey(),
  assetId: integer('asset_id').references(() => assets.id),
  buildingId: integer('building_id').references(() => buildings.id).notNull(),
  title: text('title').notNull(),
  frequency: text('frequency').notNull().default('monthly'), // daily | weekly | monthly | quarterly
  nextDueDate: text('next_due_date').notNull(),
  lastCompletedAt: timestamp('last_completed_at'),
  checklist: jsonb('checklist').$type<string[]>().notNull().default([]),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
});

// ---------------------------------------------------------------------------
// 9. ÉVÉNEMENTIEL & GROUPES
// ---------------------------------------------------------------------------

export const events = pgTable('events', {
  id: serial('id').primaryKey(),
  eventCode: text('event_code').notNull().unique(),
  companyId: integer('company_id').references(() => companies.id),
  contactName: text('contact_name').notNull(),
  contactPhone: text('contact_phone').default(''),
  title: text('title').notNull(),
  eventType: text('event_type').notNull(), // conference | banquet | seminar | reception | group_stay
  spaceId: integer('space_id').references(() => spaces.id),
  buildingId: integer('building_id').references(() => buildings.id),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  expectedGuests: integer('expected_guests').notNull().default(20),
  status: text('status').notNull().default('quote_sent'), // lead | quote_sent | option_held | confirmed | in_progress | completed | cancelled
  optionExpiresAt: text('option_expires_at').default(''),
  quoteVersion: integer('quote_version').notNull().default(1),
  quotedTotalXaf: integer('quoted_total_xaf').notNull().default(0),
  depositPaidXaf: integer('deposit_paid_xaf').notNull().default(0),
  extraChargesXaf: integer('extra_charges_xaf').notNull().default(0),
  functionSheet: jsonb('function_sheet').$type<{
    setupStyle: string;
    avNeeds: string;
    cateringNotes: string;
    schedule: string;
  }>().notNull(),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ---------------------------------------------------------------------------
// 10. RESSOURCES HUMAINES (ACCÈS RESTREINT)
// ---------------------------------------------------------------------------

export const employees = pgTable('employees', {
  id: serial('id').primaryKey(),
  matricule: text('matricule').notNull().unique(),
  fullName: text('full_name').notNull(),
  roleTitle: text('role_title').notNull(),
  departmentId: integer('department_id').references(() => departments.id),
  buildingId: integer('building_id').references(() => buildings.id),
  supervisorName: text('supervisor_name').default(''),
  hireDate: text('hire_date').notNull(),
  contractType: text('contract_type').notNull().default('CDI'),
  status: text('status').notNull().default('active'), // active | on_leave | suspended | terminated
  phone: text('phone').default(''),
  baseSalaryIndicativeXaf: integer('base_salary_indicative_xaf').notNull().default(0),
  variableBonusXaf: integer('variable_bonus_xaf').notNull().default(0),
  trainingsCompleted: jsonb('trainings_completed').$type<string[]>().notNull().default([]),
  confidentialNotes: text('confidential_notes').default(''),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
});

export const shifts = pgTable('shifts', {
  id: serial('id').primaryKey(),
  employeeId: integer('employee_id').references(() => employees.id).notNull(),
  departmentId: integer('department_id').references(() => departments.id),
  buildingId: integer('building_id').references(() => buildings.id),
  shiftDate: text('shift_date').notNull(),
  startTime: text('start_time').notNull(),
  endTime: text('end_time').notNull(),
  shiftLabel: text('shift_label').notNull(), // Matin | Après-midi | Nuit
  status: text('status').notNull().default('scheduled'), // scheduled | present | late | absent | excused
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
});

export const leaveRequests = pgTable('leave_requests', {
  id: serial('id').primaryKey(),
  employeeId: integer('employee_id').references(() => employees.id).notNull(),
  leaveType: text('leave_type').notNull().default('annual'), // annual | sick | exceptional | unpaid
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  reason: text('reason').default(''),
  status: text('status').notNull().default('pending'), // pending | approved | rejected
  approvedByUid: text('approved_by_uid'),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ---------------------------------------------------------------------------
// 11. ADAPTATEURS D'INTÉGRATION DOCUMENTÉS & NIGHT AUDIT
// ---------------------------------------------------------------------------

export const integrationConfigs = pgTable('integration_configs', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  status: text('status').notNull().default('not_configured'), // not_configured | contract_pending | ready_for_test
  ownerRole: text('owner_role').notNull(),
  externalBlockingReason: text('external_blocking_reason').notNull(),
  documentation: jsonb('documentation').$type<{
    sourceSystem: string;
    targetSystem: string;
    authMode: string;
    exchangedFields: string[];
    retryStrategy: string;
  }>().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const nightAudits = pgTable('night_audits', {
  id: serial('id').primaryKey(),
  auditDate: text('audit_date').notNull().unique(),
  totalRoomsSold: integer('total_rooms_sold').notNull(),
  occupancyRatePct: doublePrecision('occupancy_rate_pct').notNull(),
  roomRevenueXaf: integer('room_revenue_xaf').notNull(),
  posRevenueXaf: integer('pos_revenue_xaf').notNull(),
  confirmedPaymentsXaf: integer('confirmed_payments_xaf').notNull(),
  openCashSessionsCount: integer('open_cash_sessions_count').notNull(),
  departuresPendingCount: integer('departures_pending_count').notNull(),
  notes: text('notes').default(''),
  closedByUid: text('closed_by_uid').notNull(),
  closedByName: text('closed_by_name').notNull(),
  isSeeded: boolean('is_seeded').notNull().default(false),
  seedBatchId: text('seed_batch_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
