export type MembershipPlan = string;
export type PaymentMode = 'UPI' | 'Cash' | 'Card';
export type SalaryPaymentMode = 'UPI' | 'Cash' | 'Bank Transfer';
export type SalaryPaymentKind = 'Advance' | 'Settlement';
export type LeadGoal = 'Weight Loss' | 'Muscle Gain' | 'General Fitness' | 'PT';
export type LeadStatus = 'New' | 'Follow-up' | 'Converted' | 'Lost';
export type AttendanceStatus = 'Present' | 'Half-Day' | 'Absent';
export type CommissionType = 'percent' | 'fixed';
export type TemplateCategory = 'Workout' | 'Diet';
export type NavTab = 'home' | 'members' | 'leads' | 'staff' | 'tools';
export type StaffSubTab = 'attendance' | 'pt' | 'rules' | 'payouts';
export type MemberFilter = 'all' | 'active' | 'expiring' | 'expired' | 'overdue';
export type MemberGender = 'male' | 'female';

export interface GymProfile {
  ownerId: string;
  gymName: string;
  tagline: string;
  address: string;
  ownerPhone: string;
  upiId: string;
  paymentPhone: string;
  qrCodeUrl: string;
  logoUrl: string;
  receiptCounter: number;
}

export interface Member {
  id: string;
  ownerId: string;
  name: string;
  phone: string;
  gender?: MemberGender;
  plan: MembershipPlan;
  totalFee: number;
  amountPaid: number;
  startDate: string;
  expiryDate: string;
  notes: string;
}

export interface Payment {
  id: string;
  ownerId: string;
  memberId: string;
  memberName: string;
  memberPhone: string;
  receiptNo: string;
  date: string;
  plan: string;
  expiryDate: string;
  totalFee: number;
  amountPaidNow: number;
  remainingBalance: number;
  paymentMode: PaymentMode;
}

export interface Lead {
  id: string;
  ownerId: string;
  name: string;
  phone: string;
  goal: LeadGoal;
  status: LeadStatus;
  nextFollowUpDate: string;
  notes: string;
}

export interface Trainer {
  id: string;
  ownerId: string;
  name: string;
  phone: string;
  role: string;
  baseSalary: number;
  workingDaysPerMonth: number;
  joiningDate: string;
}

export interface AttendanceRecord {
  id: string;
  ownerId: string;
  trainerId: string;
  date: string;
  month: string;
  status: AttendanceStatus;
}

export interface PTAssignment {
  id: string;
  ownerId: string;
  trainerId: string;
  clientName: string;
  month: string;
  ptFee: number;
  commissionType: CommissionType;
  commissionValue: number;
  sessionsCount: number;
}

export interface SalaryPayment {
  id: string;
  ownerId: string;
  trainerId: string;
  trainerName: string;
  month: string;
  date: string;
  amount: number;
  paymentMode: SalaryPaymentMode;
  kind: SalaryPaymentKind;
  notes: string;
}

export interface CustomPlan {
  id: string;
  ownerId: string;
  name: string;
  durationDays: number;
  price: number;
  tag: string;
  description: string;
}

export interface PlanTemplate {
  id: string;
  ownerId: string;
  title: string;
  category: TemplateCategory;
  goal: string;
  content: string;
  isCustom: boolean;
}

export type StorageMode = 'cloud' | 'local';
export type SubscriptionStatus = 'trial' | 'active' | 'expired';
export type SubscriptionPlanType = 'trial' | 'monthly' | 'yearly' | 'custom';
export type NoticeTone = 'info' | 'warning' | 'success';
export type CommissionTypeMode = 'percent' | 'fixed';
export type WithdrawalStatus = 'pending' | 'paid' | 'rejected';
export type WithdrawalMethod = 'phonepe' | 'gpay' | 'paytm' | 'bank';

/** Signed-in gym owner session (mirrors Firebase Auth user bound to gymId) */
export interface OwnerSession {
  email: string;
  phone?: string;
  name: string;
  gymName: string;
  gymId: string;
  signedInAt: string;
  authMethod: 'local' | 'firebase';
}

/** Mirrors Firestore doc: gyms/{gymId} */
export interface GymSubscriptionRecord {
  gymId: string;
  gymName: string;
  ownerName: string;
  phone: string;
  email: string;
  /** Strictly lowercase Gmail/Email this subscription or trial is locked to */
  boundEmail?: string;
  /** Simple hash for preview phone+password login (swap with Firebase Auth in production) */
  passwordHash?: string;
  /** Permanent affiliate referral attribution (e.g., 'SLR101') */
  referredBySellerId?: string;
  totalMembers: number;
  planType: SubscriptionPlanType;
  subscriptionStatus: SubscriptionStatus;
  trialStartDate: string;
  expiryDate: string;
  activationRequested: boolean;
  activationRequestedPlan?: string;
  activationRequestedPlanName?: string;
  activationRequestedPlanPrice?: number;
  activationRequestedPlanDays?: number;
  activationRequestedAt?: string;
  activationRequestedTxnId?: string;
  activePlanName?: string;
  updatedAt: string;
  isCurrentOwner?: boolean;
}

/** Mirrors Firestore doc: gyms/{gymId}/notices/{noticeId} */
export interface AdminNotice {
  id: string;
  gymId: string;
  title: string;
  message: string;
  tone: NoticeTone;
  read: boolean;
  createdAt: string;
  isBroadcast?: boolean;
}

/** Dynamic SaaS subscription plan configured by Super Admin */
export interface SaasSubscriptionPlan {
  id: string;
  name: string;
  price: number;
  durationDays: number;
  badge?: string;
  description?: string;
  active: boolean;
}

/** Mirrors Firestore doc: appConfig/settings */
export interface AppConfigSettings {
  trialDays: number;
  monthlyPrice: number;
  yearlyPrice: number;
  adminUpiId: string;
  adminPhone: string;
  adminName: string;
  adminEmail: string;
  commissionType: CommissionTypeMode;
  monthlyCommission: number;
  yearlyCommission: number;
  apkDownloadUrl?: string;
  appVersion?: string;
  latestVersion?: string;
  minSupportedVersion?: string;
  updateMessage?: string;
  updateReleaseNotes?: string;
  isForceUpdate?: boolean;
  subscriptionPlans?: SaasSubscriptionPlan[];
}

export interface SellerPaymentDetails {
  upiId: string;
  phone: string;
  holderName: string;
  bankName: string;
  accountNo: string;
  ifsc: string;
}

/** Mirrors Firestore doc: sellers/{sellerId} */
export interface SellerRecord {
  sellerId: string;
  name: string;
  phone: string;
  email?: string;
  username: string;
  passwordHash: string;
  referralCode: string;
  customCommissionType?: CommissionTypeMode | '';
  customMonthlyCommission?: number;
  customYearlyCommission?: number;
  paymentDetails: SellerPaymentDetails;
  totalInstalls: number;
  totalSales: number;
  totalCommission: number;
  totalWithdrawn: number;
  /** Flag marking an Admin-managed personal seller account */
  isPersonalShowcase?: boolean;
  /** Optional showcase overrides displayed inside the Seller Portal for personal showcase accounts */
  showcaseRevenue?: number;
  showcaseAvailableBalance?: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Mirrors Firestore doc: sellerSales/{saleId} */
export interface SellerSaleRecord {
  id: string;
  sellerId: string;
  gymId: string;
  gymName: string;
  ownerName?: string;
  ownerPhone?: string;
  membersCount?: number;
  planType: string;
  saleAmount: number;
  commissionAmount: number;
  paymentTxnId?: string;
  status?: 'paid' | 'trial';
  isShowcaseEntry?: boolean;
  createdAt: string;
}

/** Mirrors Firestore doc: withdrawals/{withdrawalId} */
export interface WithdrawalRecord {
  id: string;
  sellerId: string;
  sellerName: string;
  amount: number;
  paymentMethod?: WithdrawalMethod;
  paymentDetailsSnapshot: SellerPaymentDetails;
  status: WithdrawalStatus;
  txnRef: string;
  isShowcaseEntry?: boolean;
  requestedAt: string;
  paidAt?: string;
}


export const DEFAULT_GYM_LOGO_PATH = '/src/assets/images/gym_default_logo_1797852796355.jpg';
export const GYM_HERO_BANNER_PATH = '/src/assets/images/gym_hero_banner_1797852796832.jpg';

// Synced verbatim with firebase-blueprint.json constraints
export const SCHEMA_LIMITS = {
  GYM_NAME_MAX: 80,
  TAGLINE_MAX: 100,
  ADDRESS_MAX: 220,
  OWNER_PHONE_MAX: 15,
  UPI_ID_MAX: 80,
  PAYMENT_PHONE_MAX: 15,
  QR_CODE_URL_MAX: 180000,
  LOGO_URL_MAX: 40000,
  NAME_MAX: 80,
  NOTES_MAX: 300,
  SHORT_NOTES_MAX: 200,
  ROLE_MAX: 50,
  TEMPLATE_TITLE_MAX: 100,
  TEMPLATE_GOAL_MAX: 60,
  TEMPLATE_CONTENT_MAX: 6000,
  PLAN_NAME_MAX: 50,
  PLAN_TAG_MAX: 40,
  PLAN_DESC_MAX: 160,
  NOTICE_TITLE_MAX: 80,
  NOTICE_MESSAGE_MAX: 500,
  PHONE_REGEX: /^[0-9]{10}$/,
  DATE_REGEX: /^\d{4}-\d{2}-\d{2}$/,
  MONTH_REGEX: /^\d{4}-\d{2}$/,
} as const;

export const PLAN_DURATION_DAYS: Record<string, number> = {
  Monthly: 30,
  Quarterly: 90,
  'Half-Yearly': 180,
  Yearly: 365,
};

export const DEFAULT_MEMBERSHIP_PLANS: Omit<CustomPlan, 'ownerId'>[] = [];
