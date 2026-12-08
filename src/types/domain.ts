export type DataMode = 'personal' | 'demo';

export type MembershipCategory =
  | 'airlines'
  | 'hotels'
  | 'cards'
  | 'lounge'
  | 'insurance'
  | 'shopping'
  | 'dining'
  | 'subscription'
  | 'custom';

export type ExpiryRuleType = 'fixed_date' | 'inactivity_months' | 'no_expiry';

export type DataSourceChannel =
  | 'manual'
  | 'email_review'
  | 'document_import'
  | 'demo_seed';

export interface FamilyMember {
  id: string;
  fullName: string;
  relationship: 'self' | 'spouse' | 'child' | 'parent' | 'sibling' | 'other';
  email?: string;
  avatarColor: string;
  isPrimary: boolean;
  createdAt: string;
}

export interface MembershipAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl?: string;
  note?: string;
  uploadedAt: string;
}

export interface MembershipAccount {
  id: string;
  programmeId?: string;
  programmeName: string;
  category: MembershipCategory;
  customCategoryLabel?: string;
  membershipNumber: string;
  accountHolderName: string;
  familyMemberId: string;
  tierStatus: string;
  currencyUnit: string;
  openingBalance: number;
  earningRules: string;
  joiningDate?: string;
  renewalDate?: string;
  statusExpiryDate?: string;
  expiryRuleType: ExpiryRuleType;
  inactivityMonths?: number;
  officialWebsite?: string;
  isFamilyPooled: boolean;
  poolGroupName?: string;
  estimatedInrPerUnit: number;
  conversionNotes?: string;
  isArchived: boolean;
  source: DataSourceChannel;
  lastUpdatedAt: string;
  lastSyncedAt?: string;
  notes?: string;
  attachments: MembershipAttachment[];
}

export type TransactionType =
  | 'earned'
  | 'redeemed'
  | 'transferred_in'
  | 'transferred_out'
  | 'adjustment';

export interface PointsTransaction {
  id: string;
  membershipId: string;
  contributedByFamilyMemberId?: string;
  date: string; // YYYY-MM-DD
  type: TransactionType;
  pointsDelta: number; // positive for earned/transferred_in, negative for redeemed/transferred_out, +/- for adjustment
  relatedActivity?: string; // e.g., Flight EK 501 BOM-DXB, Stay at JW Marriott Goa
  earningSource?: string; // e.g., Flight Activity, Card Spend, Partner Transfer, Bonus Offer
  sourceChannel: DataSourceChannel;
  linkedTransferMembershipId?: string;
  conversionRatio?: string; // e.g. "1:1" or "5:4"
  notes?: string;
  createdAt: string;
}

export interface PointsExpiryBatch {
  id: string;
  membershipId: string;
  sourceTransactionId?: string;
  label: string;
  initialPoints: number;
  remainingPoints: number;
  earnedDate: string; // YYYY-MM-DD
  expiryDate: string; // YYYY-MM-DD
  status: 'active' | 'depleted' | 'expired';
  notes?: string;
  createdAt: string;
}

export type VoucherBenefitCategory =
  | 'free_night'
  | 'flight_voucher'
  | 'hotel_voucher'
  | 'lounge_pass'
  | 'room_upgrade'
  | 'priority_boarding'
  | 'complimentary_baggage'
  | 'dining_discount'
  | 'flight_upgrade'
  | 'gift_voucher'
  | 'other';

export interface VoucherBenefit {
  id: string;
  membershipId?: string;
  familyMemberId?: string;
  isSharedFamily: boolean;
  recordKind: 'voucher' | 'benefit';
  category: VoucherBenefitCategory;
  name: string;
  issuingProgramme: string;
  code?: string;
  monetaryValueInr?: number;
  isGuaranteedCashValue: boolean; // true for fixed cash/gift vouchers, false for estimated benefit value
  issueDate?: string;
  expiryDate: string;
  conditions?: string;
  status: 'available' | 'partially_used' | 'redeemed' | 'expired';
  totalUses: number;
  remainingUses: number;
  source: DataSourceChannel;
  lastUpdatedAt: string;
}

export interface TravelRecord {
  id: string;
  kind: 'flight' | 'hotel';
  membershipId?: string;
  familyMemberId?: string;
  passengerName: string;
  loyaltyProgrammeUsed?: string;
  bookingReference?: string;
  pointsEarned: number;
  pointsRedeemed: number;
  // Flight fields
  airline?: string;
  flightNumber?: string;
  departureAirport?: string;
  arrivalAirport?: string;
  travelDate?: string;
  // Hotel fields
  hotelName?: string;
  checkInDate?: string;
  checkOutDate?: string;
  nightsStayed?: number;
  notes?: string;
  source: DataSourceChannel;
  importedAt?: string;
  createdAt: string;
}

export type ReminderTargetType =
  | 'loyalty_points'
  | 'airline_miles'
  | 'hotel_points'
  | 'membership_status'
  | 'credit_card_rewards'
  | 'free_night_certificate'
  | 'flight_voucher'
  | 'hotel_voucher'
  | 'lounge_pass'
  | 'other_benefit';

export interface ReminderOverride {
  id: string; // deterministic key (e.g. "batch:xyz", "voucher:abc", "renewal:def", or "custom:uuid")
  isCustom: boolean;
  targetType: ReminderTargetType;
  targetId?: string;
  title: string;
  programmeName: string;
  expiryRuleKind: 'fixed_date' | 'inactivity';
  expiryDate: string; // YYYY-MM-DD
  amountLabel?: string;
  leadDays: number[];
  status: 'active' | 'snoozed' | 'completed' | 'dismissed';
  snoozedUntil?: string;
  completedAt?: string;
  notes?: string;
  updatedAt: string;
}

export interface ReminderHistoryEntry {
  id: string;
  reminderId: string;
  title: string;
  programmeName: string;
  action: 'triggered' | 'snoozed' | 'completed' | 'reopened' | 'calendar_exported' | 'push_tested';
  channel: 'in_app' | 'push' | 'email_digest' | 'calendar_ics';
  detail: string;
  timestamp: string;
}

export interface ValuationSnapshot {
  id: string;
  membershipId: string;
  programmeName: string;
  previousInrPerUnit: number;
  newInrPerUnit: number;
  changedAt: string;
  note?: string;
}

export type DocumentImportCategory =
  | 'email_eml'
  | 'statement_pdf'
  | 'booking_confirmation'
  | 'membership_card'
  | 'reward_certificate'
  | 'screenshot';

export interface ExtractedImportDraft {
  detectedKind: 'flight_booking' | 'hotel_booking' | 'points_statement' | 'voucher' | 'membership_card';
  confidenceNote: string;
  programmeName: string;
  membershipNumber?: string;
  bookingReference?: string;
  airlineOrHotelName?: string;
  flightNumber?: string;
  departureAirport?: string;
  arrivalAirport?: string;
  travelOrCheckInDate?: string;
  checkOutDate?: string;
  passengerName?: string;
  pointsDelta?: number;
  voucherName?: string;
  voucherValueInr?: number;
  expiryDate?: string;
  summaryNotes: string;
}

export interface ImportedDocumentLog {
  id: string;
  fileName: string;
  documentCategory: DocumentImportCategory;
  sourceChannel: 'email_review' | 'document_import';
  extractedDraft: ExtractedImportDraft;
  reviewStatus: 'pending_review' | 'confirmed' | 'discarded';
  createdRecordSummary?: string;
  uploadedAt: string;
  reviewedAt?: string;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  entityType:
    | 'membership'
    | 'transaction'
    | 'batch'
    | 'voucher'
    | 'travel'
    | 'reminder'
    | 'family'
    | 'valuation'
    | 'import'
    | 'system';
  entityId?: string;
  summary: string;
  timestamp: string;
}

export interface AppPreferences {
  id: 'prefs';
  ownerDisplayName: string;
  defaultLeadDays: number[];
  maskSensitiveNumbers: boolean;
  pushNotificationsEnabled: boolean;
  emailDigestEnabled: boolean;
  emailDigestAddress: string;
  updatedAt: string;
}
