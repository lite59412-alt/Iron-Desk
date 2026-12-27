import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  type AdminNotice,
  type AppConfigSettings,
  type CommissionTypeMode,
  type GymSubscriptionRecord,
  type NoticeTone,
  type OwnerSession,
  type SaasSubscriptionPlan,
  type SellerPaymentDetails,
  type SellerRecord,
  type SellerSaleRecord,
  type WithdrawalMethod,
  type WithdrawalRecord,
} from '../types';
import { useGym } from './GymContext';
import {
  db,
  getFirestoreErrorCode,
  isPermissionDeniedError,
  logFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  APP_CONFIG_KEY,
  calculateSellerCommission,
  captureReferralFromUrl,
  clearOwnerSession,
  DEFAULT_APP_CONFIG,
  emailToGymId,
  getReferralCodeFromUrl,
  getSellerAvailableBalance,
  getStoredReferralSellerId,
  getSubscriptionHealth,
  isValidEmail,
  normalizeApkUrl,
  normalizeEmail,
  createInitialSaaSStore,
  deleteShowcaseSaleFromCache,
  deleteShowcaseWithdrawalFromCache,
  readOwnerSession,
  readSaaSStore,
  readShowcaseCache,
  replaceShowcaseSalesInCache,
  SELLER_SESSION_KEY,
  simpleHashPassword,
  upsertShowcaseSaleInCache,
  upsertShowcaseSellerInCache,
  upsertShowcaseWithdrawalInCache,
  verifyPassword,
  writeOwnerSession,
  type SaaSStoreSnapshot,
  type SubscriptionHealth,
} from '../lib/subscriptionStore';
import {
  generateRealisticShowcaseBreakdown,
  type AutoCalcInput,
} from '../lib/showcaseGenerator';
import {
  CURRENT_APP_VERSION,
  isNewerVersion,
  normalizeVersionString,
} from '../lib/appVersion';
import { isSuperAdminEmail, SUPER_ADMIN_EMAIL } from '../lib/adminAuth';
import { addDaysToISO, generateId, getTodayISO, sanitizePhone } from '../lib/utils';

export interface SaveSellerInput {
  existingSellerId?: string;
  sellerId: string;
  name: string;
  phone: string;
  username: string;
  password?: string;
  customCommissionType?: CommissionTypeMode | '';
  customMonthlyCommission?: number;
  customYearlyCommission?: number;
}

export interface SavePersonalSellerInput {
  existingSellerId?: string;
  sellerId: string;
  name: string;
  phone?: string;
  email?: string;
  password?: string;
  paymentDetails?: Partial<SellerPaymentDetails>;
  totalInstalls?: number;
  totalSales?: number;
  showcaseRevenue?: number;
  totalCommission?: number;
  totalWithdrawn?: number;
  showcaseAvailableBalance?: number;
}

export interface SaveShowcaseSaleInput {
  id?: string;
  sellerId: string;
  gymName: string;
  ownerName?: string;
  ownerPhone?: string;
  membersCount?: number;
  planType: string;
  saleAmount: number;
  commissionAmount: number;
  status: 'paid' | 'trial';
  date: string; // YYYY-MM-DD or ISO
}

export interface SaveShowcaseWithdrawalInput {
  id?: string;
  sellerId: string;
  sellerName: string;
  date: string; // YYYY-MM-DD or ISO
  amount: number;
  paymentMethod: WithdrawalMethod;
  upiOrBankDetail: string;
  status: 'paid' | 'pending';
  txnRef: string;
}

interface SubscriptionContextValue {
  appConfig: AppConfigSettings;
  gyms: GymSubscriptionRecord[];
  currentGym: GymSubscriptionRecord;
  currentGymId: string;
  ownerSession: OwnerSession | null;
  ownerEmail: string;
  isOwnerAuthenticated: boolean;
  capturedReferralCode: string;
  referralLandingOpen: boolean;
  dismissReferralLanding: () => void;
  trackApkDownloadClick: () => void;
  subscriptionHealth: SubscriptionHealth;
  notices: AdminNotice[];
  allNotices: AdminNotice[];
  unreadNoticesCount: number;
  readOnlyMode: boolean;
  paywallPreviewOpen: boolean;
  noticesDrawerOpen: boolean;
  adminViewOpen: boolean;
  isAdminAuthenticated: boolean;
  isFirebaseAdminEmail: boolean;
  // Seller Partner state
  sellers: SellerRecord[];
  sellerSales: SellerSaleRecord[];
  withdrawals: WithdrawalRecord[];
  activeSeller: SellerRecord | null;
  sellerLoginOpen: boolean;
  sellerViewOpen: boolean;
  // In-app update checker state
  latestAppVersion: string;
  isUpdateAvailable: boolean;
  isForceUpdateRequired: boolean;
  updateModalOpen: boolean;
  checkingForUpdates: boolean;
  dismissUpdateModal: () => void;
  checkForUpdates: (showFeedback?: boolean) => Promise<void>;
  // Owner Auth actions
  registerOwnerAccount: (
    email: string,
    phone: string,
    password: string,
    referralCode?: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  loginWithPhoneOrSeller: (
    phoneOrSellerId: string,
    password: string,
  ) => Promise<{ ok: boolean; error?: string; role?: 'owner' | 'seller' }>;
  resetOwnerPassword: (email: string) => Promise<{ ok: boolean; error?: string }>;
  logoutOwner: () => Promise<void>;
  // UI Controls
  setReadOnlyMode: (val: boolean) => void;
  openPaywallPreview: () => void;
  closePaywallPreview: () => void;
  openNoticesDrawer: () => void;
  closeNoticesDrawer: () => void;
  openAdminPanel: () => void;
  closeAdminPanel: () => void;
  loginAsAdminWithFirebaseEmail: () => boolean;
  logoutAdmin: () => void;
  // Seller Auth & Portal actions
  openSellerLogin: () => void;
  closeSellerLogin: () => void;
  loginAsSeller: (usernameOrId: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  logoutSeller: () => void;
  updateSellerPaymentDetails: (details: SellerPaymentDetails) => void;
  requestSellerWithdrawal: (
    amount: number,
    method: WithdrawalMethod,
    details: Partial<SellerPaymentDetails>,
  ) => Promise<{ ok: boolean; error?: string }>;
  // Subscription & Notices actions
  requestActivation: (plan: SaasSubscriptionPlan, upiTxnId: string) => void;
  markNoticeAsRead: (noticeId: string) => void;
  markAllNoticesRead: () => void;
  // Super Admin actions
  setGymTrial: (gymId: string, days: number) => void;
  activateGymPlan: (gymId: string, plan: SaasSubscriptionPlan) => void;
  suspendGym: (gymId: string) => void;
  deleteGym: (gymId: string) => Promise<{ ok: boolean; error?: string }>;
  sendNoticeToGym: (gymId: string, title: string, message: string, tone?: NoticeTone) => void;
  broadcastNotice: (title: string, message: string, tone?: NoticeTone) => void;
  updateAppConfig: (patch: Partial<AppConfigSettings>) => void;
  saveSubscriptionPlan: (plan: Omit<SaasSubscriptionPlan, 'id'> & { id?: string }) => void;
  deleteSubscriptionPlan: (planId: string) => void;
  // Super Admin Seller & Payout actions
  saveSeller: (input: SaveSellerInput) => Promise<{ ok: boolean; error?: string; sellerId?: string }>;
  toggleSellerActive: (sellerId: string) => void;
  markWithdrawalPaid: (withdrawalId: string, txnRef?: string) => void;
  rejectWithdrawal: (withdrawalId: string) => void;
  // Personal Seller Showcase Account actions (isolated from real accounting)
  savePersonalShowcaseSeller: (
    input: SavePersonalSellerInput,
  ) => Promise<{ ok: boolean; error?: string; sellerId?: string }>;
  saveShowcaseSale: (input: SaveShowcaseSaleInput) => Promise<{ ok: boolean; error?: string }>;
  deleteShowcaseSale: (saleId: string) => Promise<void>;
  saveShowcaseWithdrawal: (
    input: SaveShowcaseWithdrawalInput,
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteShowcaseWithdrawal: (withdrawalId: string) => Promise<void>;
  generateShowcaseBreakdown: (input: AutoCalcInput) => Promise<{ ok: boolean; error?: string }>;
  previewSellerDashboard: (sellerId: string) => void;
}

const SubscriptionContext = createContext<SubscriptionContextValue | null>(null);

function normalizeSellerLookup(raw: string | undefined): string {
  return (raw || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
}

function findSellerKey(
  sellers: Record<string, SellerRecord>,
  codeOrId: string | undefined,
): string | null {
  if (!codeOrId) return null;
  const target = codeOrId.trim().toUpperCase();
  const compact = normalizeSellerLookup(codeOrId);
  const digits = sanitizePhone(codeOrId);
  if (!target && !compact) return null;
  if (sellers[target]) return target;
  if (compact && sellers[compact]) return compact;
  const found = Object.values(sellers).find(
    (s) =>
      s.sellerId.toUpperCase() === target ||
      normalizeSellerLookup(s.sellerId) === compact ||
      s.referralCode.toUpperCase() === target ||
      normalizeSellerLookup(s.referralCode) === compact ||
      s.username.toUpperCase() === target ||
      normalizeSellerLookup(s.username) === compact ||
      (digits.length === 10 && sanitizePhone(s.phone) === digits),
  );
  return found ? found.sellerId : null;
}

function readCachedAppConfig(): AppConfigSettings {
  try {
    const raw = localStorage.getItem(APP_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_APP_CONFIG };
    const parsed = JSON.parse(raw) as Partial<AppConfigSettings>;
    const resolvedVersion =
      (parsed.latestVersion || parsed.appVersion || CURRENT_APP_VERSION).trim() ||
      CURRENT_APP_VERSION;
    return {
      ...DEFAULT_APP_CONFIG,
      ...parsed,
      apkDownloadUrl: normalizeApkUrl(parsed.apkDownloadUrl),
      appVersion: resolvedVersion,
      latestVersion: resolvedVersion,
      minSupportedVersion:
        typeof parsed.minSupportedVersion === 'string'
          ? normalizeVersionString(parsed.minSupportedVersion)
          : '',
      updateMessage: typeof parsed.updateMessage === 'string' ? parsed.updateMessage : '',
      updateReleaseNotes: typeof parsed.updateReleaseNotes === 'string' ? parsed.updateReleaseNotes : '',
      isForceUpdate: Boolean(parsed.isForceUpdate),
      subscriptionPlans: Array.isArray(parsed.subscriptionPlans)
        ? parsed.subscriptionPlans
        : [],
    };
  } catch {
    return { ...DEFAULT_APP_CONFIG };
  }
}

function writeCachedAppConfig(cfg: AppConfigSettings): void {
  try {
    localStorage.setItem(APP_CONFIG_KEY, JSON.stringify(cfg));
  } catch {
    // ignore quota errors
  }
}

function createEmptyStore(): SaaSStoreSnapshot {
  const cachedShowcase = readShowcaseCache();
  return {
    gyms: {},
    noticesByGym: {},
    appConfig: readCachedAppConfig(),
    sellers: { ...cachedShowcase.sellers },
    sellerSales: [...cachedShowcase.sellerSales],
    withdrawals: [...cachedShowcase.withdrawals],
  };
}

function mergeShowcaseSellers(remote: Record<string, SellerRecord>): Record<string, SellerRecord> {
  const cached = readShowcaseCache().sellers;
  const merged: Record<string, SellerRecord> = { ...remote };
  Object.entries(cached).forEach(([id, localSeller]) => {
    const existing = merged[id];
    if (!existing) {
      merged[id] = localSeller;
    } else {
      const localTs = Date.parse(localSeller.updatedAt || '') || 0;
      const remoteTs = Date.parse(existing.updatedAt || '') || 0;
      if (localTs > remoteTs) {
        merged[id] = localSeller;
      }
    }
  });
  return merged;
}

function mergeShowcaseSales(remote: SellerSaleRecord[]): SellerSaleRecord[] {
  const map = new Map<string, SellerSaleRecord>();
  remote.forEach((r) => map.set(r.id, r));
  readShowcaseCache().sellerSales.forEach((localSale) => {
    if (!map.has(localSale.id)) {
      map.set(localSale.id, localSale);
    }
  });
  return Array.from(map.values()).sort((a, b) =>
    (b.createdAt || '').localeCompare(a.createdAt || ''),
  );
}

function mergeShowcaseWithdrawals(remote: WithdrawalRecord[]): WithdrawalRecord[] {
  const map = new Map<string, WithdrawalRecord>();
  remote.forEach((r) => map.set(r.id, r));
  readShowcaseCache().withdrawals.forEach((localWd) => {
    if (!map.has(localWd.id)) {
      map.set(localWd.id, localWd);
    }
  });
  return Array.from(map.values()).sort((a, b) =>
    (b.requestedAt || '').localeCompare(a.requestedAt || ''),
  );
}

function recalcShowcaseSellerTotals(
  seller: SellerRecord,
  allSales: SellerSaleRecord[],
  allWithdrawals: WithdrawalRecord[],
  keepHigherInstalls = true,
): SellerRecord {
  const sid = seller.sellerId;
  const mySales = allSales.filter((s) => s.sellerId === sid);
  const myPaidSales = mySales.filter((s) => s.status !== 'trial');
  const myWds = allWithdrawals.filter((w) => w.sellerId === sid);

  const totalSales = myPaidSales.length;
  const showcaseRevenue = myPaidSales.reduce((sum, s) => sum + (Number(s.saleAmount) || 0), 0);
  const totalCommission = myPaidSales.reduce(
    (sum, s) => sum + (Number(s.commissionAmount) || 0),
    0,
  );
  const totalWithdrawn = myWds
    .filter((w) => w.status === 'paid')
    .reduce((sum, w) => sum + (Number(w.amount) || 0), 0);
  const pendingAmt = myWds
    .filter((w) => w.status === 'pending')
    .reduce((sum, w) => sum + (Number(w.amount) || 0), 0);
  const totalInstalls = keepHigherInstalls
    ? Math.max(seller.totalInstalls || 0, mySales.length)
    : Math.max(mySales.length, seller.totalInstalls || 0);

  return {
    ...seller,
    isPersonalShowcase: true,
    totalInstalls,
    totalSales,
    showcaseRevenue,
    totalCommission,
    totalWithdrawn,
    showcaseAvailableBalance: Math.max(0, totalCommission - totalWithdrawn - pendingAmt),
    updatedAt: new Date().toISOString(),
  };
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Partial<T> = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (v !== undefined) {
      out[k as keyof T] = v as T[keyof T];
    }
  });
  return out;
}

function toIsoString(val: unknown, fallback?: string): string {
  if (typeof val === 'string' && val) return val;
  if (
    typeof val === 'object' &&
    val !== null &&
    'toDate' in val &&
    typeof (val as { toDate?: unknown }).toDate === 'function'
  ) {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      // fall through
    }
  }
  return fallback || new Date().toISOString();
}

export function SubscriptionProvider({ children }: { children: React.ReactNode }) {
  const {
    gymProfile,
    members,
    user,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
    signOut,
    showToast,
    updateGymProfile,
  } = useGym();

  const [ownerSession, setOwnerSession] = useState<OwnerSession | null>(null);
  const [capturedReferralCode, setCapturedReferralCode] = useState<string>(() => {
    const fromUrl = getReferralCodeFromUrl();
    return fromUrl || getStoredReferralSellerId();
  });
  const [referralLandingOpen, setReferralLandingOpen] = useState<boolean>(() =>
    Boolean(getReferralCodeFromUrl()),
  );
  const [isNewReferralVisit, setIsNewReferralVisit] = useState(false);
  const trackedRefVisit = useRef<string>('');
  const pendingSignupMetaRef = useRef<{ phone?: string; referralCode?: string } | null>(null);
  const initializedGymTrialRef = useRef<Set<string>>(new Set());

  const [store, setStore] = useState<SaaSStoreSnapshot>(() => createEmptyStore());
  const [demoModeActive, setDemoModeActive] = useState(false);

  const [readOnlyMode, setReadOnlyMode] = useState(false);
  const [paywallPreviewOpen, setPaywallPreviewOpen] = useState(false);
  const [noticesDrawerOpen, setNoticesDrawerOpen] = useState(false);
  const [adminManuallyClosed, setAdminManuallyClosed] = useState(false);

  // Strict single-email Super Admin lock via live Firebase Auth (no PIN, no sessionStorage bypass)
  const isFirebaseAdminEmail = Boolean(user?.email && isSuperAdminEmail(user.email));
  const isAdminAuthenticated = isFirebaseAdminEmail;
  const adminViewOpen = isAdminAuthenticated && !adminManuallyClosed;
  const setAdminViewOpen = useCallback((open: boolean) => {
    setAdminManuallyClosed(!open);
  }, []);

  // Remove any legacy local demo owner session so Login Page is always enforced
  useEffect(() => {
    const saved = readOwnerSession();
    if (saved?.authMethod === 'local') {
      clearOwnerSession();
    }
  }, []);

  // Seller Partner isolated session
  const [sellerLoginOpen, setSellerLoginOpen] = useState(false);
  const [sellerViewOpen, setSellerViewOpen] = useState(false);
  const [activeSellerId, setActiveSellerId] = useState<string>(() => {
    try {
      return sessionStorage.getItem(SELLER_SESSION_KEY) || '';
    } catch {
      return '';
    }
  });
  const [dismissedUpdateVersion, setDismissedUpdateVersion] = useState('');
  const [manualUpdateModalOpen, setManualUpdateModalOpen] = useState(false);
  const [checkingForUpdates, setCheckingForUpdates] = useState(false);

  // Strict lowercase Gmail bound to active Firebase Auth session
  const ownerEmail = useMemo(
    () => normalizeEmail(user?.email || ownerSession?.email || ''),
    [ownerSession?.email, user?.email],
  );
  const isOwnerAuthenticated = Boolean(user);

  // Deterministic gymId: Firebase Auth UID for real users
  const currentGymId = useMemo(() => {
    if (user?.uid) return user.uid;
    if (ownerSession?.gymId) return ownerSession.gymId;
    if (ownerEmail) return emailToGymId(ownerEmail);
    return '';
  }, [ownerEmail, ownerSession?.gymId, user?.uid]);

  // Capture ?ref=SELLER_ID on first mount (BEFORE login state is checked)
  useEffect(() => {
    const captured = captureReferralFromUrl();
    if (!captured) return;
    setCapturedReferralCode(captured.code);
    setReferralLandingOpen(true);
    if (captured.isNewVisit) {
      setIsNewReferralVisit(true);
    }
  }, []);

  // 1) LIVE Firestore listener: appConfig/settings (ALWAYS active — including ?ref= APK landing page)
  useEffect(() => {
    if (demoModeActive) return;
    const ref = doc(db, 'appConfig', 'settings');
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Partial<AppConfigSettings>;
        const resolvedVersion =
          (data.latestVersion || data.appVersion || CURRENT_APP_VERSION).trim() ||
          CURRENT_APP_VERSION;
        const nextConfig: AppConfigSettings = {
          ...DEFAULT_APP_CONFIG,
          ...data,
          apkDownloadUrl: normalizeApkUrl(data.apkDownloadUrl),
          appVersion: resolvedVersion,
          latestVersion: resolvedVersion,
          minSupportedVersion:
            typeof data.minSupportedVersion === 'string'
              ? normalizeVersionString(data.minSupportedVersion)
              : '',
          updateMessage: typeof data.updateMessage === 'string' ? data.updateMessage : '',
          updateReleaseNotes: typeof data.updateReleaseNotes === 'string' ? data.updateReleaseNotes : '',
          isForceUpdate: Boolean(data.isForceUpdate),
          subscriptionPlans: Array.isArray(data.subscriptionPlans)
            ? data.subscriptionPlans
            : [],
        };
        writeCachedAppConfig(nextConfig);
        setStore((prev) => ({
          ...prev,
          appConfig: nextConfig,
        }));
      },
      (err) => {
        logFirestoreError(err, OperationType.GET, 'appConfig/settings');
      },
    );
    return unsub;
  }, [demoModeActive]);

  // 2) LIVE Firestore listener: sellers (needed for APK landing seller name, signup code check, login, admin)
  useEffect(() => {
    if (demoModeActive) return;
    const q = query(collection(db, 'sellers'), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const nextSellers: Record<string, SellerRecord> = {};
        snap.docs.forEach((d) => {
          const raw = d.data() as Partial<SellerRecord>;
          const id = raw.sellerId || d.id;
          nextSellers[id] = {
            sellerId: id,
            name: raw.name || id,
            phone: raw.phone || '',
            email: raw.email || '',
            username: raw.username || id,
            passwordHash: raw.passwordHash || '',
            referralCode: raw.referralCode || id,
            customCommissionType: raw.customCommissionType || '',
            customMonthlyCommission: raw.customMonthlyCommission,
            customYearlyCommission: raw.customYearlyCommission,
            paymentDetails: raw.paymentDetails || {
              upiId: '',
              phone: raw.phone || '',
              holderName: raw.name || '',
              bankName: '',
              accountNo: '',
              ifsc: '',
            },
            totalInstalls: Number(raw.totalInstalls) || 0,
            totalSales: Number(raw.totalSales) || 0,
            totalCommission: Number(raw.totalCommission) || 0,
            totalWithdrawn: Number(raw.totalWithdrawn) || 0,
            isPersonalShowcase: Boolean(raw.isPersonalShowcase),
            showcaseRevenue:
              typeof raw.showcaseRevenue === 'number' ? raw.showcaseRevenue : undefined,
            showcaseAvailableBalance:
              typeof raw.showcaseAvailableBalance === 'number'
                ? raw.showcaseAvailableBalance
                : undefined,
            isActive: raw.isActive !== false,
            createdAt: toIsoString(raw.createdAt),
            updatedAt: toIsoString(raw.updatedAt),
          };
        });
        setStore((prev) => ({
          ...prev,
          sellers: mergeShowcaseSellers(nextSellers),
        }));
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, 'sellers');
      },
    );
    return unsub;
  }, [demoModeActive]);

  // Increment seller's click/install count in Firestore once per referral browser visit
  useEffect(() => {
    if (!isNewReferralVisit || !capturedReferralCode) return;
    if (trackedRefVisit.current === capturedReferralCode) return;

    const matchKey = findSellerKey(store.sellers, capturedReferralCode);
    if (!matchKey) return;

    trackedRefVisit.current = capturedReferralCode;
    const sellerRef = doc(db, 'sellers', matchKey);
    void updateDoc(sellerRef, {
      totalInstalls: increment(1),
      updatedAt: new Date().toISOString(),
    }).catch((err) => {
      logFirestoreError(err, OperationType.UPDATE, `sellers/${matchKey}`);
    });
  }, [capturedReferralCode, isNewReferralVisit, store.sellers]);

  const trackApkDownloadClick = useCallback(() => {
    const code = capturedReferralCode.trim().toUpperCase();
    if (!code) return;
    const matchKey = findSellerKey(store.sellers, code);
    if (!matchKey) return;
    const clickKey = `irondesk_apk_dl_${matchKey}`;
    try {
      if (sessionStorage.getItem(clickKey) === '1') return;
      sessionStorage.setItem(clickKey, '1');
    } catch {
      // ignore storage errors
    }
    void updateDoc(doc(db, 'sellers', matchKey), {
      totalInstalls: increment(1),
      updatedAt: new Date().toISOString(),
    }).catch((err) => {
      logFirestoreError(err, OperationType.UPDATE, `sellers/${matchKey}`);
    });
  }, [capturedReferralCode, store.sellers]);

  // Sync Firebase Auth user into ownerSession seamlessly (Google or Email/Password)
  useEffect(() => {
    if (!user?.email) return;
    const normalized = normalizeEmail(user.email);
    setDemoModeActive(false);
    setOwnerSession((prev) => {
      if (
        prev &&
        prev.email === normalized &&
        prev.gymId === user.uid &&
        prev.authMethod === 'firebase'
      ) {
        return prev;
      }
      const next: OwnerSession = {
        email: normalized,
        phone: pendingSignupMetaRef.current?.phone || prev?.phone || '',
        name: user.displayName || prev?.name || 'Gym Owner',
        gymName: gymProfile.gymName || prev?.gymName || 'My Fitness Club',
        gymId: user.uid,
        signedInAt: new Date().toISOString(),
        authMethod: 'firebase',
      };
      writeOwnerSession(next);
      return next;
    });
  }, [gymProfile.gymName, user?.displayName, user?.email, user?.uid]);

  // 3) LIVE Firestore listener: signed-in gym owner's gyms/{uid} + gyms/{uid}/notices
  useEffect(() => {
    if (!user?.uid) return;
    const uid = user.uid;
    const normalizedEmail = normalizeEmail(user.email || '');
    const gymRef = doc(db, 'gyms', uid);

    const unsubGym = onSnapshot(
      gymRef,
      (snap) => {
        const refFromSignup =
          pendingSignupMetaRef.current?.referralCode ||
          capturedReferralCode ||
          getStoredReferralSellerId() ||
          undefined;
        const phoneFromSignup = pendingSignupMetaRef.current?.phone || '';

        if (!snap.exists() || !snap.data()?.subscriptionStatus || !snap.data()?.expiryDate) {
          // Never initialize or overwrite a returning owner's doc from an empty offline cache snapshot
          if (snap.metadata.fromCache && !snap.exists()) {
            return;
          }
          if (!initializedGymTrialRef.current.has(uid)) {
            initializedGymTrialRef.current.add(uid);
            const today = getTodayISO();
            const existingData = (snap.exists() ? snap.data() : {}) as Partial<GymSubscriptionRecord>;
            const trialDays = store.appConfig.trialDays || DEFAULT_APP_CONFIG.trialDays;
            const expiry = existingData.expiryDate || addDaysToISO(today, trialDays);
            const freshRecord = stripUndefined({
              gymId: uid,
              ownerId: uid,
              gymName: existingData.gymName || gymProfile.gymName || 'My Fitness Club',
              ownerName: existingData.ownerName || user.displayName || 'Gym Owner',
              phone: existingData.phone || phoneFromSignup || gymProfile.ownerPhone || '',
              email: normalizedEmail,
              ownerEmail: normalizedEmail,
              boundEmail: normalizedEmail,
              referredBySellerId: existingData.referredBySellerId || refFromSignup,
              totalMembers: members.length,
              planType: existingData.planType || 'trial',
              subscriptionStatus: existingData.subscriptionStatus || 'trial',
              trialStartDate: existingData.trialStartDate || today,
              expiryDate: expiry,
              activationRequested: Boolean(existingData.activationRequested),
              updatedAt: new Date().toISOString(),
            });

            void setDoc(gymRef, { ...freshRecord, createdAt: serverTimestamp() }, { merge: true })
              .then(() => {
                pendingSignupMetaRef.current = null;
                const welcomeRef = doc(db, `gyms/${uid}/notices`, `notice-welcome-${uid}`);
                return setDoc(
                  welcomeRef,
                  {
                    id: `notice-welcome-${uid}`,
                    gymId: uid,
                    title: `Welcome! ${trialDays}-Day Free Trial Active`,
                    message: `Your workspace is locked to ${normalizedEmail}. Enjoy ${trialDays} days of unlimited access!`,
                    tone: 'success',
                    read: false,
                    createdAt: new Date().toISOString(),
                    isBroadcast: false,
                  },
                  { merge: true },
                );
              })
              .catch((err) => {
                logFirestoreError(err, OperationType.WRITE, `gyms/${uid}`);
                const code = getFirestoreErrorCode(err) || 'error';
                const detail = err instanceof Error ? err.message : String(err);
                showToast(`Firestore (${code}) at gyms/${uid}: ${detail}`, 'error');
              });
          }
          if (!snap.exists()) return;
        }

        const data = snap.data() as Partial<GymSubscriptionRecord> & { ownerEmail?: string };
        const record: GymSubscriptionRecord = {
          gymId: uid,
          gymName: data.gymName || gymProfile.gymName || 'My Fitness Club',
          ownerName: data.ownerName || user.displayName || 'Gym Owner',
          phone: data.phone || '',
          email: normalizeEmail(data.ownerEmail || data.email || normalizedEmail),
          boundEmail: normalizeEmail(data.boundEmail || data.ownerEmail || data.email || normalizedEmail),
          referredBySellerId: data.referredBySellerId || undefined,
          totalMembers: typeof data.totalMembers === 'number' ? data.totalMembers : members.length,
          planType: data.planType || 'trial',
          activePlanName: data.activePlanName,
          subscriptionStatus: data.subscriptionStatus || 'trial',
          trialStartDate: data.trialStartDate || getTodayISO(),
          expiryDate: data.expiryDate || addDaysToISO(getTodayISO(), store.appConfig.trialDays),
          activationRequested: Boolean(data.activationRequested),
          activationRequestedPlan: data.activationRequestedPlan,
          activationRequestedPlanName: data.activationRequestedPlanName,
          activationRequestedPlanPrice: data.activationRequestedPlanPrice,
          activationRequestedPlanDays: data.activationRequestedPlanDays,
          activationRequestedAt: data.activationRequestedAt,
          activationRequestedTxnId: data.activationRequestedTxnId,
          updatedAt: toIsoString(data.updatedAt),
          isCurrentOwner: true,
        };

        setStore((prev) => ({
          ...prev,
          gyms: {
            ...prev.gyms,
            [uid]: record,
          },
        }));
      },
      (err) => {
        logFirestoreError(err, OperationType.GET, `gyms/${uid}`);
        const code = getFirestoreErrorCode(err) || 'error';
        const detail = err instanceof Error ? err.message : String(err);
        showToast(`Firestore read (${code}) at gyms/${uid}: ${detail}`, 'error');
      },
    );

    const noticesQ = query(collection(db, `gyms/${uid}/notices`), limit(50));
    const unsubNotices = onSnapshot(
      noticesQ,
      (snap) => {
        const rows: AdminNotice[] = snap.docs.map((d) => {
          const n = d.data() as Partial<AdminNotice>;
          return {
            id: n.id || d.id,
            gymId: n.gymId || uid,
            title: n.title || 'Notice',
            message: n.message || '',
            tone: n.tone || 'info',
            read: Boolean(n.read),
            createdAt: toIsoString(n.createdAt),
            isBroadcast: Boolean(n.isBroadcast),
          };
        });
        setStore((prev) => ({
          ...prev,
          noticesByGym: {
            ...prev.noticesByGym,
            [uid]: rows,
          },
        }));
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, `gyms/${uid}/notices`);
        const code = getFirestoreErrorCode(err) || 'error';
        const detail = err instanceof Error ? err.message : String(err);
        showToast(`Firestore read (${code}) at gyms/${uid}/notices: ${detail}`, 'error');
      },
    );

    return () => {
      unsubGym();
      unsubNotices();
    };
  }, [
    capturedReferralCode,
    gymProfile.gymName,
    gymProfile.ownerPhone,
    members.length,
    showToast,
    store.appConfig.trialDays,
    user,
  ]);

  // Keep gyms/{uid}.totalMembers in sync when member count changes (skip no-op writes)
  const lastSyncedCountRef = useRef<string>('');
  useEffect(() => {
    if (!user?.uid) return;
    const rec = store.gyms[user.uid];
    if (!rec) return;
    const key = `${user.uid}:${members.length}`;
    if (rec.totalMembers === members.length || lastSyncedCountRef.current === key) return;
    lastSyncedCountRef.current = key;
    void updateDoc(doc(db, 'gyms', user.uid), {
      totalMembers: members.length,
      updatedAt: new Date().toISOString(),
    }).catch((err) => {
      logFirestoreError(err, OperationType.UPDATE, `gyms/${user.uid}`);
    });
  }, [members.length, store.gyms, user?.uid]);

  // 4) LIVE Firestore listeners for Super Admin & Seller Portal views
  const shouldWatchAllGyms =
    !demoModeActive && ((adminViewOpen && isAdminAuthenticated) || Boolean(activeSellerId));
  useEffect(() => {
    if (!shouldWatchAllGyms) return;
    const unsubs: Array<() => void> = [];

    const gymsQ =
      adminViewOpen && isAdminAuthenticated
        ? query(collection(db, 'gyms'), limit(200))
        : query(
            collection(db, 'gyms'),
            where('referredBySellerId', '==', activeSellerId),
            limit(200),
          );

    unsubs.push(
      onSnapshot(
        gymsQ,
        (snap) => {
          const nextGyms: Record<string, GymSubscriptionRecord> = {};
          snap.docs.forEach((d) => {
            const raw = d.data() as Partial<GymSubscriptionRecord> & { ownerEmail?: string };
            const gid = raw.gymId || d.id;
            const email = normalizeEmail(raw.ownerEmail || raw.boundEmail || raw.email || '');
            nextGyms[gid] = {
              gymId: gid,
              gymName: raw.gymName || 'My Fitness Club',
              ownerName: raw.ownerName || 'Gym Owner',
              phone: raw.phone || '',
              email,
              boundEmail: email || undefined,
              referredBySellerId: raw.referredBySellerId || undefined,
              totalMembers: Number(raw.totalMembers) || 0,
              planType: raw.planType || 'trial',
              activePlanName: raw.activePlanName,
              subscriptionStatus: raw.subscriptionStatus || 'trial',
              trialStartDate: raw.trialStartDate || getTodayISO(),
              expiryDate: raw.expiryDate || getTodayISO(),
              activationRequested: Boolean(raw.activationRequested),
              activationRequestedPlan: raw.activationRequestedPlan,
              activationRequestedPlanName: raw.activationRequestedPlanName,
              activationRequestedPlanPrice: raw.activationRequestedPlanPrice,
              activationRequestedPlanDays: raw.activationRequestedPlanDays,
              activationRequestedAt: raw.activationRequestedAt,
              activationRequestedTxnId: raw.activationRequestedTxnId,
              updatedAt: toIsoString(raw.updatedAt),
              isCurrentOwner: gid === user?.uid,
            };
          });
          setStore((prev) => ({
            ...prev,
            gyms: {
              ...(user?.uid && prev.gyms[user.uid] ? { [user.uid]: prev.gyms[user.uid] } : {}),
              ...nextGyms,
            },
          }));
        },
        (err) => {
          logFirestoreError(err, OperationType.LIST, 'gyms');
        },
      ),
    );

    const salesQ =
      adminViewOpen && isAdminAuthenticated
        ? query(collection(db, 'sellerSales'), limit(200))
        : query(collection(db, 'sellerSales'), where('sellerId', '==', activeSellerId), limit(200));

    unsubs.push(
      onSnapshot(
        salesQ,
        (snap) => {
          const rows: SellerSaleRecord[] = snap.docs.map((d) => {
            const raw = d.data() as Partial<SellerSaleRecord>;
            return {
              id: raw.id || d.id,
              sellerId: raw.sellerId || '',
              gymId: raw.gymId || '',
              gymName: raw.gymName || 'Gym',
              ownerName: raw.ownerName,
              ownerPhone: raw.ownerPhone,
              membersCount:
                typeof raw.membersCount === 'number' ? raw.membersCount : undefined,
              planType: raw.planType || 'Standard Plan',
              saleAmount: Number(raw.saleAmount) || 0,
              commissionAmount: Number(raw.commissionAmount) || 0,
              paymentTxnId: raw.paymentTxnId,
              status: raw.status === 'trial' ? 'trial' : raw.status === 'paid' ? 'paid' : undefined,
              isShowcaseEntry: Boolean(raw.isShowcaseEntry),
              createdAt: toIsoString(raw.createdAt),
            };
          });
          setStore((prev) => ({ ...prev, sellerSales: mergeShowcaseSales(rows) }));
        },
        (err) => {
          logFirestoreError(err, OperationType.LIST, 'sellerSales');
        },
      ),
    );

    const wdQ =
      adminViewOpen && isAdminAuthenticated
        ? query(collection(db, 'withdrawals'), limit(200))
        : query(collection(db, 'withdrawals'), where('sellerId', '==', activeSellerId), limit(200));

    unsubs.push(
      onSnapshot(
        wdQ,
        (snap) => {
          const rows: WithdrawalRecord[] = snap.docs.map((d) => {
            const raw = d.data() as Partial<WithdrawalRecord>;
            return {
              id: raw.id || d.id,
              sellerId: raw.sellerId || '',
              sellerName: raw.sellerName || '',
              amount: Number(raw.amount) || 0,
              paymentMethod: raw.paymentMethod,
              paymentDetailsSnapshot: raw.paymentDetailsSnapshot || {
                upiId: '',
                phone: '',
                holderName: '',
                bankName: '',
                accountNo: '',
                ifsc: '',
              },
              status: raw.status || 'pending',
              txnRef: raw.txnRef || '',
              isShowcaseEntry: Boolean(raw.isShowcaseEntry),
              requestedAt: toIsoString(raw.requestedAt),
              paidAt: raw.paidAt ? toIsoString(raw.paidAt) : undefined,
            };
          });
          setStore((prev) => ({ ...prev, withdrawals: mergeShowcaseWithdrawals(rows) }));
        },
        (err) => {
          logFirestoreError(err, OperationType.LIST, 'withdrawals');
        },
      ),
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [activeSellerId, adminViewOpen, demoModeActive, isAdminAuthenticated, shouldWatchAllGyms, user?.uid]);

  // Restore active seller view if sessionStorage already holds a sellerId
  useEffect(() => {
    if (activeSellerId && store.sellers[activeSellerId]) {
      setSellerViewOpen(true);
    }
  }, [activeSellerId, store.sellers]);

  // Automatic route logic: grant Super Admin ONLY to lite59412@gmail.com; kick out anyone else
  useEffect(() => {
    if (isAdminAuthenticated) {
      setAdminManuallyClosed(false);
      setPaywallPreviewOpen(false);
      setSellerLoginOpen(false);
      setSellerViewOpen(false);
    } else {
      setAdminManuallyClosed(false);
      if (window.location.hash === '#admin') {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    }
  }, [isAdminAuthenticated]);

  // Support #admin (strictly gated) and #seller URL hash shortcuts
  useEffect(() => {
    const handleHash = () => {
      if (window.location.hash === '#admin') {
        if (isAdminAuthenticated) {
          setAdminManuallyClosed(false);
        } else {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        }
      } else if (window.location.hash === '#seller') {
        if (activeSellerId && store.sellers[activeSellerId]) setSellerViewOpen(true);
        else setSellerLoginOpen(true);
      }
    };
    handleHash();
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, [activeSellerId, isAdminAuthenticated, store.sellers]);

  const currentGym = useMemo<GymSubscriptionRecord>(() => {
    if (currentGymId) {
      const found = store.gyms[currentGymId];
      if (
        found &&
        (!ownerEmail || !found.boundEmail || normalizeEmail(found.boundEmail) === ownerEmail)
      ) {
        return found;
      }
    }
    const today = getTodayISO();
    return {
      gymId: currentGymId || 'guest',
      gymName: ownerSession?.gymName || gymProfile.gymName || 'My Fitness Club',
      ownerName: ownerSession?.name || user?.displayName || 'Gym Owner',
      phone: ownerSession?.phone || gymProfile.ownerPhone || '',
      email: ownerEmail,
      boundEmail: ownerEmail || undefined,
      referredBySellerId: capturedReferralCode || undefined,
      totalMembers: members.length,
      planType: 'trial',
      subscriptionStatus: 'trial',
      trialStartDate: today,
      expiryDate: addDaysToISO(today, store.appConfig.trialDays),
      activationRequested: false,
      updatedAt: new Date().toISOString(),
      isCurrentOwner: true,
    };
  }, [
    capturedReferralCode,
    currentGymId,
    gymProfile.gymName,
    gymProfile.ownerPhone,
    members.length,
    ownerEmail,
    ownerSession?.gymName,
    ownerSession?.name,
    ownerSession?.phone,
    store.appConfig.trialDays,
    store.gyms,
    user?.displayName,
  ]);

  const subscriptionHealth = useMemo(() => getSubscriptionHealth(currentGym), [currentGym]);

  useEffect(() => {
    if (!subscriptionHealth.isExpired && readOnlyMode) {
      setReadOnlyMode(false);
    }
  }, [readOnlyMode, subscriptionHealth.isExpired]);

  const gyms = useMemo(
    () =>
      Object.values(store.gyms).sort((a, b) => {
        if (a.activationRequested !== b.activationRequested) {
          return a.activationRequested ? -1 : 1;
        }
        if (a.isCurrentOwner !== b.isCurrentOwner) {
          return a.isCurrentOwner ? -1 : 1;
        }
        return a.expiryDate.localeCompare(b.expiryDate);
      }),
    [store.gyms],
  );

  const sellers = useMemo(
    () => Object.values(store.sellers).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [store.sellers],
  );

  const sellerSales = useMemo(
    () => [...store.sellerSales].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [store.sellerSales],
  );

  const withdrawals = useMemo(
    () =>
      [...store.withdrawals].sort((a, b) => {
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (b.status === 'pending' && a.status !== 'pending') return 1;
        return b.requestedAt.localeCompare(a.requestedAt);
      }),
    [store.withdrawals],
  );

  const activeSeller = useMemo(
    () => (activeSellerId ? store.sellers[activeSellerId] || null : null),
    [activeSellerId, store.sellers],
  );

  const notices = useMemo(
    () =>
      currentGymId
        ? [...(store.noticesByGym[currentGymId] || [])].sort((a, b) =>
            b.createdAt.localeCompare(a.createdAt),
          )
        : [],
    [currentGymId, store.noticesByGym],
  );

  const allNotices = useMemo(
    () =>
      Object.values(store.noticesByGym)
        .flat()
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [store.noticesByGym],
  );

  const unreadNoticesCount = useMemo(() => notices.filter((n) => !n.read).length, [notices]);

  // ---- Real Firebase Auth Owner Registration ----
  const registerOwnerAccount = useCallback(
    async (
      email: string,
      phone: string,
      password: string,
      referralCode?: string,
    ): Promise<{ ok: boolean; error?: string }> => {
      const normalized = normalizeEmail(email);
      const cleanPhone = sanitizePhone(phone);
      const cleanPw = password.trim();

      if (!isValidEmail(normalized)) {
        return { ok: false, error: 'Enter a valid Gmail address.' };
      }
      if (cleanPhone.length !== 10) {
        return { ok: false, error: 'Enter a valid 10-digit phone number.' };
      }
      if (cleanPw.length < 6) {
        return { ok: false, error: 'Password must be at least 6 characters.' };
      }

      const typedRef = (referralCode ?? '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      let refCode: string | undefined;
      if (typedRef) {
        const matchedKey = findSellerKey(store.sellers, typedRef);
        if (!matchedKey) {
          return {
            ok: false,
            error: 'Partner / Referral Code not found. Please check it or leave blank.',
          };
        }
        refCode = store.sellers[matchedKey].referralCode || store.sellers[matchedKey].sellerId;
        setCapturedReferralCode(refCode);
        try {
          localStorage.setItem('irondesk_ref_seller_id', refCode);
        } catch {
          // ignore
        }
      } else {
        const fallbackRef = capturedReferralCode || getStoredReferralSellerId();
        const fallbackKey = findSellerKey(store.sellers, fallbackRef);
        refCode = fallbackKey
          ? store.sellers[fallbackKey].referralCode || store.sellers[fallbackKey].sellerId
          : fallbackRef || undefined;
      }

      pendingSignupMetaRef.current = { phone: cleanPhone, referralCode: refCode };
      const res = await signUpWithEmail(normalized, cleanPw);
      if (!res.ok) {
        pendingSignupMetaRef.current = null;
        return { ok: false, error: res.error };
      }

      setDemoModeActive(false);
      setReadOnlyMode(false);
      setPaywallPreviewOpen(false);
      setSellerLoginOpen(false);
      setSellerViewOpen(false);
      return { ok: true };
    },
    [capturedReferralCode, signUpWithEmail, store.sellers],
  );

  // ---- Unified Login: Gmail (Firebase Auth), Phone (lookup -> Firebase Auth), or Seller ID ----
  const loginWithPhoneOrSeller = useCallback(
    async (
      identifier: string,
      password: string,
    ): Promise<{ ok: boolean; error?: string; role?: 'owner' | 'seller' }> => {
      const cleanId = identifier.trim();
      const digits = sanitizePhone(cleanId);
      const cleanPw = password.trim();

      if (!cleanId || !cleanPw) {
        return { ok: false, error: 'Enter Gmail / Phone / Seller ID and Password.' };
      }

      // 1) If user enters an email address -> sign in directly with Firebase Auth
      if (cleanId.includes('@')) {
        const res = await signInWithEmail(cleanId, cleanPw);
        if (!res.ok) return { ok: false, error: res.error };
        setDemoModeActive(false);
        setReadOnlyMode(false);
        setPaywallPreviewOpen(false);
        setSellerLoginOpen(false);
        setSellerViewOpen(false);
        return { ok: true, role: 'owner' };
      }

      // 2) Check Seller Partner accounts (live Firestore sellers + local showcase cache)
      const cachedShowcase = readShowcaseCache();
      const combinedSellers: Record<string, SellerRecord> = {
        ...cachedShowcase.sellers,
        ...store.sellers,
      };
      const sellerKey = findSellerKey(combinedSellers, cleanId);
      if (sellerKey) {
        const seller = combinedSellers[sellerKey];
        if (!seller.isActive) {
          return { ok: false, error: 'This seller account is currently disabled.' };
        }
        if (!verifyPassword(cleanPw, seller.passwordHash)) {
          return { ok: false, error: 'Incorrect password.' };
        }
        setStore((prev) => ({
          ...prev,
          sellers: { ...prev.sellers, [seller.sellerId]: seller },
          sellerSales: mergeShowcaseSales(prev.sellerSales),
          withdrawals: mergeShowcaseWithdrawals(prev.withdrawals),
        }));
        setDemoModeActive(false);
        setActiveSellerId(seller.sellerId);
        setSellerLoginOpen(false);
        setSellerViewOpen(true);
        setAdminViewOpen(false);
        try {
          sessionStorage.setItem(SELLER_SESSION_KEY, seller.sellerId);
        } catch {
          // ignore
        }
        showToast(`Welcome back, ${seller.name}!`);
        return { ok: true, role: 'seller' };
      }

      // 3) Check direct seller doc lookup in case sellers list hasn't finished streaming
      const upper = normalizeSellerLookup(cleanId) || cleanId.toUpperCase();
      try {
        const directSnap = await getDoc(doc(db, 'sellers', upper));
        if (directSnap.exists()) {
          const s = directSnap.data() as SellerRecord;
          if (!s.isActive) return { ok: false, error: 'This seller account is currently disabled.' };
          if (!verifyPassword(cleanPw, s.passwordHash)) return { ok: false, error: 'Incorrect password.' };
          const id = s.sellerId || directSnap.id;
          setDemoModeActive(false);
          setActiveSellerId(id);
          setSellerLoginOpen(false);
          setSellerViewOpen(true);
          setAdminViewOpen(false);
          try {
            sessionStorage.setItem(SELLER_SESSION_KEY, id);
          } catch {
            // ignore
          }
          showToast(`Welcome back, ${s.name}!`);
          return { ok: true, role: 'seller' };
        }
      } catch (err) {
        logFirestoreError(err, OperationType.GET, `sellers/${upper}`);
      }

      // 4) 10-digit phone -> look up bound Gmail in Firestore gyms and sign in via Firebase Auth
      if (digits.length === 10) {
        try {
          const q = query(collection(db, 'gyms'), where('phone', '==', digits), limit(1));
          const snap = await getDocs(q);
          if (!snap.empty) {
            const g = snap.docs[0].data() as Partial<GymSubscriptionRecord> & { ownerEmail?: string };
            const email = normalizeEmail(g.ownerEmail || g.boundEmail || g.email || '');
            if (email) {
              const res = await signInWithEmail(email, cleanPw);
              if (!res.ok) return { ok: false, error: res.error };
              setDemoModeActive(false);
              setReadOnlyMode(false);
              setPaywallPreviewOpen(false);
              setSellerLoginOpen(false);
              setSellerViewOpen(false);
              return { ok: true, role: 'owner' };
            }
          }
        } catch (err) {
          logFirestoreError(err, OperationType.LIST, 'gyms');
        }
        return {
          ok: false,
          error: 'No gym found with this phone. Try signing in with your Gmail and password.',
        };
      }

      return { ok: false, error: 'Enter a valid Gmail, 10-digit Phone, or Seller ID.' };
    },
    [showToast, signInWithEmail, store.sellers],
  );

  const resetOwnerPassword = useCallback(
    async (email: string): Promise<{ ok: boolean; error?: string }> => {
      const normalized = normalizeEmail(email);
      if (!isValidEmail(normalized)) {
        return { ok: false, error: 'Enter your registered Gmail address.' };
      }
      return sendPasswordReset(normalized);
    },
    [sendPasswordReset],
  );

  const logoutOwner = useCallback(async () => {
    clearOwnerSession();
    setOwnerSession(null);
    setDemoModeActive(false);
    setReadOnlyMode(false);
    setPaywallPreviewOpen(false);
    setNoticesDrawerOpen(false);
    setAdminManuallyClosed(false);
    setSellerViewOpen(false);
    setSellerLoginOpen(false);
    setActiveSellerId('');
    try {
      sessionStorage.removeItem(SELLER_SESSION_KEY);
    } catch {
      // ignore
    }
    if (window.location.hash === '#admin' || window.location.hash === '#seller') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    await signOut();
  }, [signOut]);

  // ---- Strict Single-Email Admin Auth (lite59412@gmail.com via Firebase Auth ONLY) ----
  const loginAsAdminWithFirebaseEmail = useCallback((): boolean => {
    if (!isFirebaseAdminEmail) return false;
    setAdminManuallyClosed(false);
    setPaywallPreviewOpen(false);
    setSellerViewOpen(false);
    setSellerLoginOpen(false);
    showToast('Verified Super Admin unlocked.');
    return true;
  }, [isFirebaseAdminEmail, showToast]);

  const logoutAdmin = useCallback(() => {
    clearOwnerSession();
    setOwnerSession(null);
    setAdminManuallyClosed(false);
    setDemoModeActive(false);
    setPaywallPreviewOpen(false);
    setNoticesDrawerOpen(false);
    setSellerViewOpen(false);
    setSellerLoginOpen(false);
    setActiveSellerId('');
    try {
      sessionStorage.removeItem(SELLER_SESSION_KEY);
    } catch {
      // ignore
    }
    if (window.location.hash === '#admin' || window.location.hash === '#seller') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    void signOut();
    showToast('Signed out of Super Admin.');
  }, [showToast, signOut]);

  const openAdminPanel = useCallback(() => {
    if (!isAdminAuthenticated) return;
    setAdminManuallyClosed(false);
    setPaywallPreviewOpen(false);
  }, [isAdminAuthenticated]);

  const closeAdminPanel = useCallback(() => {
    setAdminManuallyClosed(true);
    if (window.location.hash === '#admin') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, []);

  // ---- Seller Partner Auth & Portal Actions ----
  const openSellerLogin = useCallback(() => {
    if (activeSellerId && store.sellers[activeSellerId]) {
      setSellerViewOpen(true);
      setSellerLoginOpen(false);
    } else {
      setSellerLoginOpen(true);
    }
  }, [activeSellerId, store.sellers]);

  const closeSellerLogin = useCallback(() => {
    setSellerLoginOpen(false);
    if (window.location.hash === '#seller') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, []);

  const loginAsSeller = useCallback(
    async (usernameOrId: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      const cleanId = usernameOrId.trim();
      const cleanPw = password.trim();
      if (!cleanId || !cleanPw) {
        return { ok: false, error: 'Enter both Seller ID and Password.' };
      }
      const combinedSellers: Record<string, SellerRecord> = {
        ...readShowcaseCache().sellers,
        ...store.sellers,
      };
      const key = findSellerKey(combinedSellers, cleanId);
      let seller = key ? combinedSellers[key] : undefined;

      if (!seller) {
        const upper = normalizeSellerLookup(cleanId) || cleanId.toUpperCase();
        try {
          const snap = await getDoc(doc(db, 'sellers', upper));
          if (snap.exists()) {
            seller = snap.data() as SellerRecord;
          }
        } catch (err) {
          logFirestoreError(err, OperationType.GET, `sellers/${upper}`);
        }
      }

      if (!seller) return { ok: false, error: 'Seller account not found.' };
      if (!seller.isActive) return { ok: false, error: 'This seller account is currently disabled.' };
      if (!verifyPassword(cleanPw, seller.passwordHash)) {
        return { ok: false, error: 'Incorrect password. Please try again.' };
      }
      setStore((prev) => ({
        ...prev,
        sellers: { ...prev.sellers, [seller.sellerId]: seller },
        sellerSales: mergeShowcaseSales(prev.sellerSales),
        withdrawals: mergeShowcaseWithdrawals(prev.withdrawals),
      }));
      setDemoModeActive(false);
      setActiveSellerId(seller.sellerId);
      setSellerLoginOpen(false);
      setSellerViewOpen(true);
      setAdminViewOpen(false);
      try {
        sessionStorage.setItem(SELLER_SESSION_KEY, seller.sellerId);
      } catch {
        // ignore
      }
      showToast(`Welcome back, ${seller.name}!`);
      return { ok: true };
    },
    [showToast, store.sellers],
  );

  const logoutSeller = useCallback(() => {
    setActiveSellerId('');
    setSellerViewOpen(false);
    setSellerLoginOpen(false);
    setAdminManuallyClosed(false);
    setDemoModeActive(false);
    try {
      sessionStorage.removeItem(SELLER_SESSION_KEY);
    } catch {
      // ignore
    }
    if (window.location.hash === '#seller') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    showToast('Signed out of Seller Portal.');
  }, [showToast]);

  const updateSellerPaymentDetails = useCallback(
    (details: SellerPaymentDetails) => {
      if (!activeSellerId) return;
      const sanitized: SellerPaymentDetails = {
        upiId: details.upiId.trim(),
        phone: sanitizePhone(details.phone),
        holderName: details.holderName.trim(),
        bankName: details.bankName.trim(),
        accountNo: details.accountNo.trim(),
        ifsc: details.ifsc.trim().toUpperCase(),
      };
      const updatedAt = new Date().toISOString();
      setStore((prev) => {
        const s = prev.sellers[activeSellerId];
        if (!s) return prev;
        return {
          ...prev,
          sellers: {
            ...prev.sellers,
            [activeSellerId]: { ...s, paymentDetails: sanitized, updatedAt },
          },
        };
      });
      if (!demoModeActive) {
        void updateDoc(doc(db, 'sellers', activeSellerId), {
          paymentDetails: sanitized,
          updatedAt,
        }).catch((err) => {
          logFirestoreError(err, OperationType.UPDATE, `sellers/${activeSellerId}`);
        });
      }
      showToast('Payout details saved.');
    },
    [activeSellerId, demoModeActive, showToast],
  );

  const requestSellerWithdrawal = useCallback(
    async (
      rawAmount: number,
      method: WithdrawalMethod,
      details: Partial<SellerPaymentDetails>,
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!activeSellerId) return { ok: false, error: 'Please log in as a seller first.' };
      const seller = store.sellers[activeSellerId];
      if (!seller) return { ok: false, error: 'Seller not found.' };

      const amount = Math.round(Number(rawAmount) || 0);
      if (amount <= 0) return { ok: false, error: 'Enter a valid withdrawal amount.' };

      const available = getSellerAvailableBalance(seller, store.withdrawals);
      if (amount > available) {
        return { ok: false, error: `Maximum available balance is ₹${available}.` };
      }

      const cleanPhone = sanitizePhone(details.phone ?? seller.paymentDetails.phone ?? '');
      const cleanUpi = (details.upiId ?? '').trim();
      const cleanHolder = (details.holderName ?? seller.paymentDetails.holderName ?? '').trim();
      const cleanBank = (details.bankName ?? seller.paymentDetails.bankName ?? '').trim();
      const cleanAc = (details.accountNo ?? '').trim();
      const cleanIfsc = (details.ifsc ?? '').trim().toUpperCase();

      if (method === 'bank') {
        if (!cleanHolder) return { ok: false, error: 'Enter account holder name.' };
        if (!cleanAc || cleanAc.length < 6) return { ok: false, error: 'Enter a valid bank account number.' };
        if (!cleanIfsc || cleanIfsc.length < 5) return { ok: false, error: 'Enter a valid IFSC code.' };
      } else if (cleanPhone.length !== 10 && !cleanUpi) {
        return {
          ok: false,
          error: `Enter your 10-digit ${method === 'gpay' ? 'GPay' : method === 'paytm' ? 'Paytm' : 'PhonePe'} number or UPI ID.`,
        };
      }

      const mergedDetails: SellerPaymentDetails = {
        upiId: method === 'bank' ? seller.paymentDetails.upiId : cleanUpi,
        phone: method === 'bank' ? seller.paymentDetails.phone : cleanPhone,
        holderName: method === 'bank' ? cleanHolder : seller.paymentDetails.holderName,
        bankName: method === 'bank' ? cleanBank : seller.paymentDetails.bankName,
        accountNo: method === 'bank' ? cleanAc : seller.paymentDetails.accountNo,
        ifsc: method === 'bank' ? cleanIfsc : seller.paymentDetails.ifsc,
      };

      const snapshot: SellerPaymentDetails =
        method === 'bank'
          ? { upiId: '', phone: '', holderName: cleanHolder, bankName: cleanBank, accountNo: cleanAc, ifsc: cleanIfsc }
          : { upiId: cleanUpi, phone: cleanPhone, holderName: seller.name, bankName: '', accountNo: '', ifsc: '' };

      const nowIso = new Date().toISOString();
      const wd: WithdrawalRecord = {
        id: generateId('wd'),
        sellerId: seller.sellerId,
        sellerName: seller.name,
        amount,
        paymentMethod: method,
        paymentDetailsSnapshot: snapshot,
        status: 'pending',
        txnRef: '',
        requestedAt: nowIso,
      };

      if (!demoModeActive) {
        try {
          // Write withdrawal request independently so a seller doc permission restriction never blocks it
          await setDoc(doc(db, 'withdrawals', wd.id), wd);
        } catch (err) {
          logFirestoreError(err, OperationType.WRITE, `withdrawals/${wd.id}`);
          return {
            ok: false,
            error: isPermissionDeniedError(err)
              ? 'Permission denied — publish updated Firestore rules to allow withdrawal requests.'
              : 'Could not submit request. Check connection.',
          };
        }
        // Best-effort update of seller saved payout details (may require admin claim)
        void updateDoc(doc(db, 'sellers', activeSellerId), {
          paymentDetails: mergedDetails,
          updatedAt: nowIso,
        }).catch(() => {
          // Snapshot inside withdrawal doc already carries full payout details for Admin
        });
      }

      setStore((prev) => {
        const cur = prev.sellers[activeSellerId];
        return {
          ...prev,
          withdrawals: [wd, ...prev.withdrawals],
          sellers: cur
            ? { ...prev.sellers, [activeSellerId]: { ...cur, paymentDetails: mergedDetails, updatedAt: nowIso } }
            : prev.sellers,
        };
      });
      showToast(`Withdrawal request of ₹${amount} submitted!`);
      return { ok: true };
    },
    [activeSellerId, demoModeActive, showToast, store.sellers, store.withdrawals],
  );

  // ---- Subscription & Notices ----
  const requestActivation = useCallback(
    (plan: SaasSubscriptionPlan, upiTxnId: string) => {
      if (!currentGymId) return;
      const cleanTxnId = upiTxnId.trim().toUpperCase().replace(/\s+/g, '');
      if (cleanTxnId.length < 6) {
        showToast('Please enter a valid UPI Transaction ID (UTR) as payment proof.', 'warning');
        return;
      }
      const now = new Date().toISOString();
      setStore((prev) => {
        const cur = prev.gyms[currentGymId] || currentGym;
        return {
          ...prev,
          gyms: {
            ...prev.gyms,
            [currentGymId]: {
              ...cur,
              boundEmail: ownerEmail || cur.boundEmail,
              activationRequested: true,
              activationRequestedPlan: plan.id,
              activationRequestedPlanName: plan.name,
              activationRequestedPlanPrice: plan.price,
              activationRequestedPlanDays: plan.durationDays,
              activationRequestedAt: now,
              activationRequestedTxnId: cleanTxnId,
              updatedAt: now,
            },
          },
        };
      });
      if (user?.uid && !demoModeActive) {
        const payload = stripUndefined({
          ownerEmail: ownerEmail || undefined,
          boundEmail: ownerEmail || undefined,
          gymName: currentGym.gymName || undefined,
          ownerName: currentGym.ownerName || undefined,
          phone: currentGym.phone || undefined,
          activationRequested: true,
          activationRequestedPlan: plan.id,
          activationRequestedPlanName: plan.name,
          activationRequestedPlanPrice: plan.price,
          activationRequestedPlanDays: plan.durationDays,
          activationRequestedAt: now,
          activationRequestedTxnId: cleanTxnId,
          updatedAt: now,
        });
        void setDoc(doc(db, 'gyms', user.uid), payload, { merge: true }).catch((err) => {
          logFirestoreError(err, OperationType.UPDATE, `gyms/${user.uid}`);
          showToast('Failed to send request to cloud. Please check connection and retry.', 'error');
        });
      }
      showToast(`Request sent with UTR ${cleanTxnId} for ${plan.name}!`);
    },
    [currentGym, currentGymId, demoModeActive, ownerEmail, showToast, user?.uid],
  );

  const markNoticeAsRead = useCallback(
    (noticeId: string) => {
      if (!currentGymId) return;
      setStore((prev) => ({
        ...prev,
        noticesByGym: {
          ...prev.noticesByGym,
          [currentGymId]: (prev.noticesByGym[currentGymId] || []).map((n) =>
            n.id === noticeId ? { ...n, read: true } : n,
          ),
        },
      }));
      if (user?.uid) {
        void updateDoc(doc(db, `gyms/${user.uid}/notices`, noticeId), { read: true }).catch((err) => {
          logFirestoreError(err, OperationType.UPDATE, `gyms/${user.uid}/notices/${noticeId}`);
          showToast('Could not update notice status in cloud.', 'warning');
        });
      }
    },
    [currentGymId, showToast, user?.uid],
  );

  const markAllNoticesRead = useCallback(() => {
    if (!currentGymId) return;
    const list = store.noticesByGym[currentGymId] || [];
    setStore((prev) => ({
      ...prev,
      noticesByGym: {
        ...prev.noticesByGym,
        [currentGymId]: (prev.noticesByGym[currentGymId] || []).map((n) => ({ ...n, read: true })),
      },
    }));
    if (user?.uid && list.length > 0) {
      const batch = writeBatch(db);
      list.filter((n) => !n.read).forEach((n) => {
        batch.update(doc(db, `gyms/${user.uid}/notices`, n.id), { read: true });
      });
      void batch.commit().catch((err) => {
        logFirestoreError(err, OperationType.UPDATE, `gyms/${user.uid}/notices`);
        showToast('Could not sync read notices to cloud.', 'warning');
      });
    }
    showToast('All notices marked as read.');
  }, [currentGymId, showToast, store.noticesByGym, user?.uid]);

  // ---- Super Admin Subscription Controls ----
  const setGymTrial = useCallback(
    (gymId: string, days: number) => {
      const safeDays = Math.max(1, Math.min(365, Math.round(days)));
      const today = getTodayISO();
      const expiry = addDaysToISO(today, safeDays);
      const nowIso = new Date().toISOString();
      const notice: AdminNotice = {
        id: generateId('notice'),
        gymId,
        title: `${safeDays}-Day Free Trial Granted`,
        message: `Admin has granted a ${safeDays}-day free trial valid until ${expiry}. Enjoy IronDesk!`,
        tone: 'success',
        read: false,
        createdAt: nowIso,
        isBroadcast: false,
      };
      setStore((prev) => {
        const gym = prev.gyms[gymId];
        if (!gym) return prev;
        return {
          ...prev,
          gyms: {
            ...prev.gyms,
            [gymId]: {
              ...gym,
              planType: 'trial',
              subscriptionStatus: 'trial',
              trialStartDate: today,
              expiryDate: expiry,
              activationRequested: false,
              activationRequestedPlan: undefined,
              activationRequestedPlanName: undefined,
              activationRequestedPlanPrice: undefined,
              activationRequestedPlanDays: undefined,
              activationRequestedAt: undefined,
              activationRequestedTxnId: undefined,
              updatedAt: nowIso,
            },
          },
          noticesByGym: {
            ...prev.noticesByGym,
            [gymId]: [notice, ...(prev.noticesByGym[gymId] || [])],
          },
        };
      });
      if (!demoModeActive) {
        const batch = writeBatch(db);
        batch.set(
          doc(db, 'gyms', gymId),
          {
            planType: 'trial',
            subscriptionStatus: 'trial',
            trialStartDate: today,
            expiryDate: expiry,
            activationRequested: false,
            activationRequestedTxnId: deleteField(),
            updatedAt: nowIso,
          },
          { merge: true },
        );
        batch.set(doc(db, `gyms/${gymId}/notices`, notice.id), notice);
        void batch.commit().catch((err) => {
          logFirestoreError(err, OperationType.WRITE, `gyms/${gymId}`);
        });
      }
      showToast(`Free trial set to ${safeDays} days.`);
    },
    [demoModeActive, showToast],
  );

  const activateGymPlan = useCallback(
    (gymId: string, plan: SaasSubscriptionPlan) => {
      const days = Math.max(1, Math.round(plan.durationDays || 30));
      const today = getTodayISO();
      const expiry = addDaysToISO(today, days);
      const price = Math.max(0, Math.round(plan.price || 0));
      const planLabel = plan.name.trim() || 'Custom Plan';
      const nowIso = new Date().toISOString();
      const gym = store.gyms[gymId];
      if (!gym) return;

      const lockedEmail = normalizeEmail(gym.boundEmail || gym.email);
      const notice: AdminNotice = {
        id: generateId('notice'),
        gymId,
        title: `${planLabel} Activated`,
        message: `Your ₹${price} ${planLabel} (${days} days) is now active until ${expiry}${lockedEmail ? ` (locked to ${lockedEmail})` : ''}. Thank you for choosing IronDesk!`,
        tone: 'success',
        read: false,
        createdAt: nowIso,
        isBroadcast: false,
      };

      const sellerKey = findSellerKey(store.sellers, gym.referredBySellerId);
      let saleRecord: SellerSaleRecord | null = null;
      let creditedSellerName = '';
      let creditedAmount = 0;

      const paymentTxnId = gym.activationRequestedTxnId?.trim() || undefined;
      if (price > 0) {
        if (sellerKey) {
          const seller = store.sellers[sellerKey];
          const commissionAmount = calculateSellerCommission(seller, store.appConfig, days, price);
          creditedSellerName = seller.name;
          creditedAmount = commissionAmount;
          saleRecord = {
            id: generateId('sale'),
            sellerId: seller.sellerId,
            gymId: gym.gymId,
            gymName: gym.gymName,
            planType: planLabel,
            saleAmount: price,
            commissionAmount,
            ...(paymentTxnId ? { paymentTxnId } : {}),
            createdAt: nowIso,
          };
        } else {
          // Track direct (non-referred) subscription revenue for Admin Earnings
          saleRecord = {
            id: generateId('sale'),
            sellerId: 'DIRECT',
            gymId: gym.gymId,
            gymName: gym.gymName,
            planType: planLabel,
            saleAmount: price,
            commissionAmount: 0,
            ...(paymentTxnId ? { paymentTxnId } : {}),
            createdAt: nowIso,
          };
        }
      }

      setStore((prev) => ({
        ...prev,
        gyms: {
          ...prev.gyms,
          [gymId]: {
            ...gym,
            boundEmail: lockedEmail || gym.boundEmail,
            planType: 'custom',
            activePlanName: planLabel,
            subscriptionStatus: 'active',
            expiryDate: expiry,
            activationRequested: false,
            activationRequestedPlan: undefined,
            activationRequestedPlanName: undefined,
            activationRequestedPlanPrice: undefined,
            activationRequestedPlanDays: undefined,
            activationRequestedAt: undefined,
            activationRequestedTxnId: undefined,
            updatedAt: nowIso,
          },
        },
        noticesByGym: {
          ...prev.noticesByGym,
          [gymId]: [notice, ...(prev.noticesByGym[gymId] || [])],
        },
        sellerSales: saleRecord ? [saleRecord, ...prev.sellerSales] : prev.sellerSales,
        sellers:
          saleRecord && sellerKey && prev.sellers[sellerKey]
            ? {
                ...prev.sellers,
                [sellerKey]: {
                  ...prev.sellers[sellerKey],
                  totalSales: (prev.sellers[sellerKey].totalSales || 0) + 1,
                  totalCommission: (prev.sellers[sellerKey].totalCommission || 0) + creditedAmount,
                  updatedAt: nowIso,
                },
              }
            : prev.sellers,
      }));

      if (!demoModeActive) {
        const batch = writeBatch(db);
        batch.set(
          doc(db, 'gyms', gymId),
          {
            planType: 'custom',
            activePlanName: planLabel,
            subscriptionStatus: 'active',
            expiryDate: expiry,
            activationRequested: false,
            activationRequestedPlan: deleteField(),
            activationRequestedPlanName: deleteField(),
            activationRequestedPlanPrice: deleteField(),
            activationRequestedPlanDays: deleteField(),
            activationRequestedAt: deleteField(),
            activationRequestedTxnId: deleteField(),
            updatedAt: nowIso,
          },
          { merge: true },
        );
        batch.set(doc(db, `gyms/${gymId}/notices`, notice.id), notice);
        if (saleRecord) {
          batch.set(doc(db, 'sellerSales', saleRecord.id), saleRecord);
          if (sellerKey) {
            batch.update(doc(db, 'sellers', sellerKey), {
              totalSales: increment(1),
              totalCommission: increment(creditedAmount),
              updatedAt: nowIso,
            });
          }
        }
        void batch.commit().catch((err) => {
          logFirestoreError(err, OperationType.WRITE, `gyms/${gymId}`);
        });
      }

      if (creditedSellerName && creditedAmount > 0) {
        showToast(`${planLabel} activated · ₹${creditedAmount} credited to ${creditedSellerName}.`);
      } else {
        showToast(`${planLabel} activated (${days} days).`);
      }
    },
    [demoModeActive, showToast, store.appConfig, store.gyms, store.sellers],
  );

  const suspendGym = useCallback(
    (gymId: string) => {
      const expiredYesterday = addDaysToISO(getTodayISO(), -1);
      const nowIso = new Date().toISOString();
      setStore((prev) => {
        const gym = prev.gyms[gymId];
        if (!gym) return prev;
        return {
          ...prev,
          gyms: {
            ...prev.gyms,
            [gymId]: {
              ...gym,
              subscriptionStatus: 'expired',
              expiryDate: expiredYesterday,
              updatedAt: nowIso,
            },
          },
        };
      });
      if (!demoModeActive) {
        void setDoc(
          doc(db, 'gyms', gymId),
          { subscriptionStatus: 'expired', expiryDate: expiredYesterday, updatedAt: nowIso },
          { merge: true },
        ).catch((err) => {
          logFirestoreError(err, OperationType.UPDATE, `gyms/${gymId}`);
        });
      }
      showToast('Gym access suspended / expired.', 'warning');
    },
    [demoModeActive, showToast],
  );

  const deleteGym = useCallback(
    async (gymId: string): Promise<{ ok: boolean; error?: string }> => {
      if (!isAdminAuthenticated) {
        return { ok: false, error: 'Only Super Admin can delete a gym.' };
      }
      const cleanId = (gymId || '').trim();
      if (!cleanId) {
        return { ok: false, error: 'Invalid gym ID.' };
      }
      const targetName = store.gyms[cleanId]?.gymName || 'Gym';

      if (!demoModeActive) {
        const subcollections = [
          'members',
          'payments',
          'leads',
          'plans',
          'trainers',
          'staff',
          'attendance',
          'ptAssignments',
          'salaryPayments',
          'templates',
          'notices',
        ];
        try {
          const docRefs: ReturnType<typeof doc>[] = [];
          for (const sub of subcollections) {
            const path = `gyms/${cleanId}/${sub}`;
            const snap = await getDocs(collection(db, path));
            snap.docs.forEach((d) => docRefs.push(d.ref));
          }
          // Chunk subcollection deletes into batches of 400 (below Firestore's 500-op limit)
          for (let i = 0; i < docRefs.length; i += 400) {
            const batch = writeBatch(db);
            docRefs.slice(i, i + 400).forEach((ref) => batch.delete(ref));
            await batch.commit();
          }
          await deleteDoc(doc(db, 'gyms', cleanId));
        } catch (err) {
          logFirestoreError(err, OperationType.DELETE, `gyms/${cleanId}`);
          showToast(`Failed to delete ${targetName}. Please check connection/rules.`, 'error');
          return {
            ok: false,
            error: 'Could not delete gym from Firestore. Please check your connection and permissions.',
          };
        }
      }

      setStore((prev) => {
        const nextGyms = { ...prev.gyms };
        delete nextGyms[cleanId];
        const nextNotices = { ...prev.noticesByGym };
        delete nextNotices[cleanId];
        return {
          ...prev,
          gyms: nextGyms,
          noticesByGym: nextNotices,
        };
      });
      showToast(`${targetName} permanently deleted.`);
      return { ok: true };
    },
    [demoModeActive, isAdminAuthenticated, showToast, store.gyms],
  );

  const sendNoticeToGym = useCallback(
    (gymId: string, title: string, message: string, tone: NoticeTone = 'info') => {
      const cleanTitle = title.trim();
      const cleanMsg = message.trim();
      if (!cleanMsg) return;
      const notice: AdminNotice = {
        id: generateId('notice'),
        gymId,
        title: cleanTitle || 'Notice from Admin',
        message: cleanMsg,
        tone,
        read: false,
        createdAt: new Date().toISOString(),
        isBroadcast: false,
      };
      setStore((prev) => ({
        ...prev,
        noticesByGym: {
          ...prev.noticesByGym,
          [gymId]: [notice, ...(prev.noticesByGym[gymId] || [])],
        },
      }));
      if (!demoModeActive) {
        void setDoc(doc(db, `gyms/${gymId}/notices`, notice.id), notice).catch((err) => {
          logFirestoreError(err, OperationType.CREATE, `gyms/${gymId}/notices/${notice.id}`);
        });
      }
      showToast('Message delivered to gym dashboard.');
    },
    [demoModeActive, showToast],
  );

  const broadcastNotice = useCallback(
    (title: string, message: string, tone: NoticeTone = 'info') => {
      const cleanTitle = title.trim();
      const cleanMsg = message.trim();
      if (!cleanMsg) return;
      const createdAt = new Date().toISOString();
      const gymIds = Object.keys(store.gyms);
      const batch = !demoModeActive ? writeBatch(db) : null;

      setStore((prev) => {
        const nextNoticesByGym = { ...prev.noticesByGym };
        gymIds.forEach((gid) => {
          const notice: AdminNotice = {
            id: generateId('bc'),
            gymId: gid,
            title: cleanTitle || 'Announcement',
            message: cleanMsg,
            tone,
            read: false,
            createdAt,
            isBroadcast: true,
          };
          nextNoticesByGym[gid] = [notice, ...(nextNoticesByGym[gid] || [])];
          if (batch) {
            batch.set(doc(db, `gyms/${gid}/notices`, notice.id), notice);
          }
        });
        return { ...prev, noticesByGym: nextNoticesByGym };
      });
      if (batch) {
        void batch.commit().catch((err) => {
          logFirestoreError(err, OperationType.WRITE, 'gyms/*/notices');
        });
      }
      showToast(`Broadcast sent to all ${gymIds.length} gyms.`);
    },
    [demoModeActive, showToast, store.gyms],
  );

  const updateAppConfig = useCallback(
    (patch: Partial<AppConfigSettings>) => {
      const nextPatch: Partial<AppConfigSettings> = { ...patch };
      if (patch.apkDownloadUrl !== undefined) {
        nextPatch.apkDownloadUrl = normalizeApkUrl(patch.apkDownloadUrl);
      }
      if (patch.latestVersion !== undefined || patch.appVersion !== undefined) {
        const cleanVersion =
          normalizeVersionString(patch.latestVersion ?? patch.appVersion) || CURRENT_APP_VERSION;
        nextPatch.appVersion = cleanVersion;
        nextPatch.latestVersion = cleanVersion;
      }
      if (patch.minSupportedVersion !== undefined) {
        nextPatch.minSupportedVersion = normalizeVersionString(patch.minSupportedVersion);
      }
      if (patch.updateMessage !== undefined) {
        nextPatch.updateMessage = patch.updateMessage.trim();
      }
      if (patch.updateReleaseNotes !== undefined) {
        nextPatch.updateReleaseNotes = patch.updateReleaseNotes.trim();
      }
      if (patch.isForceUpdate !== undefined) {
        nextPatch.isForceUpdate = Boolean(patch.isForceUpdate);
      }
      const nextConfig: AppConfigSettings = {
        ...store.appConfig,
        ...nextPatch,
      };
      setStore((prev) => ({
        ...prev,
        appConfig: nextConfig,
      }));
      if (demoModeActive) {
        showToast('Saved in Demo Mode preview.');
        return;
      }
      writeCachedAppConfig(nextConfig);
      void setDoc(
        doc(db, 'appConfig', 'settings'),
        { ...stripUndefined(nextConfig as unknown as Record<string, unknown>), updatedAt: serverTimestamp() },
        { merge: true },
      )
        .then(() => {
          if (patch.apkDownloadUrl !== undefined) {
            showToast(nextPatch.apkDownloadUrl ? 'APK link saved & live!' : 'Global settings saved.');
          } else {
            showToast('Global settings saved.');
          }
        })
        .catch((err) => {
          logFirestoreError(err, OperationType.WRITE, 'appConfig/settings');
          if (isPermissionDeniedError(err)) {
            showToast('Saved locally — publish Firestore rules to sync globally.', 'warning');
          } else {
            showToast('Saved locally — check connection to sync globally.', 'warning');
          }
        });
    },
    [demoModeActive, showToast, store.appConfig],
  );

  const latestAppVersion =
    normalizeVersionString(store.appConfig.latestVersion || store.appConfig.appVersion) ||
    CURRENT_APP_VERSION;
  const minRequiredVersion = normalizeVersionString(store.appConfig.minSupportedVersion);
  const isBelowMinVersion =
    Boolean(minRequiredVersion) && isNewerVersion(minRequiredVersion, CURRENT_APP_VERSION);
  const isUpdateAvailable = isNewerVersion(latestAppVersion, CURRENT_APP_VERSION);
  const isForceUpdateRequired =
    isUpdateAvailable && (Boolean(store.appConfig.isForceUpdate) || isBelowMinVersion);
  const updateModalOpen =
    isForceUpdateRequired ||
    manualUpdateModalOpen ||
    (isUpdateAvailable && dismissedUpdateVersion !== latestAppVersion);

  const dismissUpdateModal = useCallback(() => {
    if (isForceUpdateRequired) return;
    setManualUpdateModalOpen(false);
    setDismissedUpdateVersion(latestAppVersion);
  }, [isForceUpdateRequired, latestAppVersion]);

  const checkForUpdates = useCallback(
    async (showFeedback = true) => {
      setCheckingForUpdates(true);
      try {
        let versionToCheck = latestAppVersion;
        if (!demoModeActive) {
          const snap = await getDoc(doc(db, 'appConfig', 'settings'));
          if (snap.exists()) {
            const data = snap.data() as Partial<AppConfigSettings>;
            const resolvedVersion =
              (data.latestVersion || data.appVersion || CURRENT_APP_VERSION).trim() ||
              CURRENT_APP_VERSION;
            const nextConfig: AppConfigSettings = {
              ...DEFAULT_APP_CONFIG,
              ...data,
              apkDownloadUrl: normalizeApkUrl(data.apkDownloadUrl),
              appVersion: resolvedVersion,
              latestVersion: resolvedVersion,
              minSupportedVersion:
                typeof data.minSupportedVersion === 'string'
                  ? normalizeVersionString(data.minSupportedVersion)
                  : '',
              updateMessage: typeof data.updateMessage === 'string' ? data.updateMessage : '',
              updateReleaseNotes:
                typeof data.updateReleaseNotes === 'string' ? data.updateReleaseNotes : '',
              isForceUpdate: Boolean(data.isForceUpdate),
              subscriptionPlans: Array.isArray(data.subscriptionPlans)
                ? data.subscriptionPlans
                : [],
            };
            writeCachedAppConfig(nextConfig);
            setStore((prev) => ({
              ...prev,
              appConfig: nextConfig,
            }));
            versionToCheck = normalizeVersionString(resolvedVersion) || CURRENT_APP_VERSION;
          }
        }

        if (isNewerVersion(versionToCheck, CURRENT_APP_VERSION)) {
          setDismissedUpdateVersion('');
          setManualUpdateModalOpen(true);
        } else if (showFeedback) {
          showToast(`You're on the latest version (v${CURRENT_APP_VERSION}).`);
        }
      } catch (err) {
        logFirestoreError(err, OperationType.GET, 'appConfig/settings');
        if (isNewerVersion(latestAppVersion, CURRENT_APP_VERSION)) {
          setDismissedUpdateVersion('');
          setManualUpdateModalOpen(true);
        } else if (showFeedback) {
          showToast(`Up to date (v${CURRENT_APP_VERSION}).`, 'info');
        }
      } finally {
        setCheckingForUpdates(false);
      }
    },
    [demoModeActive, latestAppVersion, showToast],
  );

  const saveSubscriptionPlan = useCallback(
    (input: Omit<SaasSubscriptionPlan, 'id'> & { id?: string }) => {
      const existingPlans = Array.isArray(store.appConfig.subscriptionPlans)
        ? store.appConfig.subscriptionPlans
        : [];
      const cleanPlan: SaasSubscriptionPlan = {
        id: input.id || generateId('plan'),
        name: input.name.trim() || 'Subscription Plan',
        price: Math.max(0, Math.round(Number(input.price) || 0)),
        durationDays: Math.max(1, Math.min(3650, Math.round(Number(input.durationDays) || 30))),
        badge: input.badge?.trim() || undefined,
        description: input.description?.trim() || undefined,
        active: input.active !== false,
      };
      const isEdit = Boolean(input.id && existingPlans.some((p) => p.id === input.id));
      const nextPlans = isEdit
        ? existingPlans.map((p) => (p.id === cleanPlan.id ? cleanPlan : p))
        : [...existingPlans, cleanPlan];

      // Sync legacy fallback price fields silently from active plans
      const activeSorted = nextPlans.filter((p) => p.active).sort((a, b) => a.durationDays - b.durationDays);
      const patch: Partial<AppConfigSettings> = {
        subscriptionPlans: nextPlans.map((p) => stripUndefined(p as unknown as Record<string, unknown>) as unknown as SaasSubscriptionPlan),
        ...(activeSorted.length > 0
          ? {
              monthlyPrice: activeSorted[0].price,
              yearlyPrice: activeSorted[activeSorted.length - 1].price,
            }
          : {}),
      };
      updateAppConfig(patch);
      showToast(isEdit ? `Updated plan "${cleanPlan.name}".` : `Added plan "${cleanPlan.name}".`);
    },
    [showToast, store.appConfig.subscriptionPlans, updateAppConfig],
  );

  const deleteSubscriptionPlan = useCallback(
    (planId: string) => {
      const existingPlans = Array.isArray(store.appConfig.subscriptionPlans)
        ? store.appConfig.subscriptionPlans
        : [];
      const nextPlans = existingPlans.filter((p) => p.id !== planId);
      const activeSorted = nextPlans.filter((p) => p.active).sort((a, b) => a.durationDays - b.durationDays);
      const patch: Partial<AppConfigSettings> = {
        subscriptionPlans: nextPlans,
        ...(activeSorted.length > 0
          ? {
              monthlyPrice: activeSorted[0].price,
              yearlyPrice: activeSorted[activeSorted.length - 1].price,
            }
          : {}),
      };
      updateAppConfig(patch);
      showToast('Subscription plan deleted.', 'warning');
    },
    [showToast, store.appConfig.subscriptionPlans, updateAppConfig],
  );

  // ---- Super Admin Seller & Payout Management ----
  const saveSeller = useCallback(
    async (input: SaveSellerInput): Promise<{ ok: boolean; error?: string; sellerId?: string }> => {
      const cleanName = input.name.trim();
      const cleanId = input.sellerId.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      const cleanUsername = (input.username.trim() || cleanId).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      const cleanPhone = sanitizePhone(input.phone);

      if (!cleanName) return { ok: false, error: 'Seller name is required.' };
      if (!cleanId || cleanId.length < 3) {
        return { ok: false, error: 'Seller ID must be at least 3 letters/numbers (e.g., SLR103).' };
      }

      const isEdit = Boolean(input.existingSellerId && store.sellers[input.existingSellerId]);
      if (!isEdit && store.sellers[cleanId]) {
        return { ok: false, error: `Seller ID "${cleanId}" already exists.` };
      }
      if (!isEdit && (!input.password || input.password.trim().length < 4)) {
        return { ok: false, error: 'Password must be at least 4 characters.' };
      }

      const nowIso = new Date().toISOString();
      const existing = input.existingSellerId ? store.sellers[input.existingSellerId] : undefined;
      const targetId = existing ? existing.sellerId : cleanId;
      const nextPasswordHash =
        input.password && input.password.trim().length > 0
          ? simpleHashPassword(input.password.trim())
          : existing?.passwordHash || '';
      if (!nextPasswordHash) {
        return { ok: false, error: 'Please set a password for this seller account.' };
      }

      const record: SellerRecord = {
        sellerId: targetId,
        name: cleanName,
        phone: cleanPhone,
        username: cleanUsername || targetId,
        passwordHash: nextPasswordHash,
        referralCode: existing?.referralCode || targetId,
        customCommissionType: input.customCommissionType || '',
        customMonthlyCommission:
          input.customCommissionType && typeof input.customMonthlyCommission === 'number'
            ? Math.max(0, input.customMonthlyCommission)
            : undefined,
        customYearlyCommission:
          input.customCommissionType && typeof input.customYearlyCommission === 'number'
            ? Math.max(0, input.customYearlyCommission)
            : undefined,
        paymentDetails: existing?.paymentDetails || {
          upiId: '',
          phone: cleanPhone,
          holderName: cleanName,
          bankName: '',
          accountNo: '',
          ifsc: '',
        },
        totalInstalls: existing?.totalInstalls ?? 0,
        totalSales: existing?.totalSales ?? 0,
        totalCommission: existing?.totalCommission ?? 0,
        totalWithdrawn: existing?.totalWithdrawn ?? 0,
        isActive: existing ? existing.isActive : true,
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
      };

      if (!demoModeActive) {
        try {
          await setDoc(
            doc(db, 'sellers', targetId),
            stripUndefined(record as unknown as Record<string, unknown>),
            { merge: true },
          );
        } catch (err) {
          logFirestoreError(err, OperationType.WRITE, `sellers/${targetId}`);
          return { ok: false, error: 'Could not save seller to Firestore. Check rules/connection.' };
        }
      }

      setStore((prev) => ({
        ...prev,
        sellers: { ...prev.sellers, [targetId]: record },
      }));
      showToast(isEdit ? 'Seller updated.' : `Seller ${cleanId} created!`);
      return { ok: true, sellerId: targetId };
    },
    [demoModeActive, showToast, store.sellers],
  );

  const toggleSellerActive = useCallback(
    (sellerId: string) => {
      const target = store.sellers[sellerId];
      if (!target) return;
      const nextActive = !target.isActive;
      const updatedAt = new Date().toISOString();
      setStore((prev) => ({
        ...prev,
        sellers: {
          ...prev.sellers,
          [sellerId]: { ...target, isActive: nextActive, updatedAt },
        },
      }));
      if (!demoModeActive) {
        void updateDoc(doc(db, 'sellers', sellerId), { isActive: nextActive, updatedAt }).catch((err) => {
          logFirestoreError(err, OperationType.UPDATE, `sellers/${sellerId}`);
        });
      }
      showToast('Seller status updated.');
    },
    [demoModeActive, showToast, store.sellers],
  );

  const markWithdrawalPaid = useCallback(
    (withdrawalId: string, txnRef?: string) => {
      const wd = store.withdrawals.find((w) => w.id === withdrawalId);
      if (!wd || wd.status !== 'pending') return;
      const nowIso = new Date().toISOString();
      const ref = (txnRef || '').trim() || `PAID-${Date.now().toString().slice(-6)}`;

      setStore((prev) => {
        const seller = prev.sellers[wd.sellerId];
        return {
          ...prev,
          withdrawals: prev.withdrawals.map((w) =>
            w.id === withdrawalId ? { ...w, status: 'paid', txnRef: ref, paidAt: nowIso } : w,
          ),
          sellers: seller
            ? {
                ...prev.sellers,
                [wd.sellerId]: {
                  ...seller,
                  totalWithdrawn: (seller.totalWithdrawn || 0) + wd.amount,
                  updatedAt: nowIso,
                },
              }
            : prev.sellers,
        };
      });

      if (!demoModeActive) {
        const batch = writeBatch(db);
        batch.update(doc(db, 'withdrawals', withdrawalId), {
          status: 'paid',
          txnRef: ref,
          paidAt: nowIso,
        });
        batch.update(doc(db, 'sellers', wd.sellerId), {
          totalWithdrawn: increment(wd.amount),
          updatedAt: nowIso,
        });
        void batch.commit().catch((err) => {
          logFirestoreError(err, OperationType.WRITE, `withdrawals/${withdrawalId}`);
        });
      }
      showToast('Withdrawal marked as Paid!');
    },
    [demoModeActive, showToast, store.withdrawals],
  );

  const rejectWithdrawal = useCallback(
    (withdrawalId: string) => {
      setStore((prev) => ({
        ...prev,
        withdrawals: prev.withdrawals.map((w) =>
          w.id === withdrawalId && w.status === 'pending' ? { ...w, status: 'rejected' } : w,
        ),
      }));
      if (!demoModeActive) {
        void updateDoc(doc(db, 'withdrawals', withdrawalId), { status: 'rejected' }).catch((err) => {
          logFirestoreError(err, OperationType.UPDATE, `withdrawals/${withdrawalId}`);
        });
      }
      showToast('Withdrawal request rejected.', 'warning');
    },
    [demoModeActive, showToast],
  );

  // ---- Personal Seller Showcase Account (Strictly isolated from real revenue/payouts) ----
  const savePersonalShowcaseSeller = useCallback(
    async (
      input: SavePersonalSellerInput,
    ): Promise<{ ok: boolean; error?: string; sellerId?: string }> => {
      const cleanName = input.name.trim();
      const cleanId = input.sellerId.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      const cleanPhone = sanitizePhone(input.phone || '');
      const cleanEmail = (input.email || '').trim().toLowerCase();

      if (!cleanName) return { ok: false, error: 'Personal Selling Account Name is required.' };
      if (!cleanId || cleanId.length < 3) {
        return { ok: false, error: 'Seller ID must be at least 3 letters/numbers (e.g., VIP101).' };
      }

      const oldId = input.existingSellerId?.trim();
      const existing = oldId ? store.sellers[oldId] : undefined;
      const isRename = Boolean(existing && oldId && oldId !== cleanId);

      if ((!existing || isRename) && store.sellers[cleanId]) {
        return { ok: false, error: `Seller ID "${cleanId}" is already in use.` };
      }
      if (!existing && (!input.password || input.password.trim().length < 4)) {
        return { ok: false, error: 'Password must be at least 4 characters.' };
      }

      const nowIso = new Date().toISOString();
      const nextPasswordHash =
        input.password && input.password.trim().length > 0
          ? simpleHashPassword(input.password.trim())
          : existing?.passwordHash || '';
      if (!nextPasswordHash) {
        return { ok: false, error: 'Please set a password for this Personal Seller account.' };
      }

      const nextPayment: SellerPaymentDetails = {
        upiId: input.paymentDetails?.upiId ?? existing?.paymentDetails.upiId ?? '',
        phone: sanitizePhone(input.paymentDetails?.phone ?? existing?.paymentDetails.phone ?? cleanPhone),
        holderName: input.paymentDetails?.holderName ?? existing?.paymentDetails.holderName ?? cleanName,
        bankName: input.paymentDetails?.bankName ?? existing?.paymentDetails.bankName ?? '',
        accountNo: input.paymentDetails?.accountNo ?? existing?.paymentDetails.accountNo ?? '',
        ifsc: (input.paymentDetails?.ifsc ?? existing?.paymentDetails.ifsc ?? '').toUpperCase(),
      };

      const record: SellerRecord = {
        sellerId: cleanId,
        name: cleanName,
        phone: cleanPhone,
        email: cleanEmail || undefined,
        username: cleanId,
        passwordHash: nextPasswordHash,
        referralCode: cleanId,
        customCommissionType: existing?.customCommissionType || '',
        customMonthlyCommission: existing?.customMonthlyCommission,
        customYearlyCommission: existing?.customYearlyCommission,
        paymentDetails: nextPayment,
        totalInstalls:
          typeof input.totalInstalls === 'number'
            ? Math.max(0, Math.round(input.totalInstalls))
            : existing?.totalInstalls ?? 0,
        totalSales:
          typeof input.totalSales === 'number'
            ? Math.max(0, Math.round(input.totalSales))
            : existing?.totalSales ?? 0,
        totalCommission:
          typeof input.totalCommission === 'number'
            ? Math.max(0, Math.round(input.totalCommission))
            : existing?.totalCommission ?? 0,
        totalWithdrawn:
          typeof input.totalWithdrawn === 'number'
            ? Math.max(0, Math.round(input.totalWithdrawn))
            : existing?.totalWithdrawn ?? 0,
        isPersonalShowcase: true,
        showcaseRevenue:
          typeof input.showcaseRevenue === 'number'
            ? Math.max(0, Math.round(input.showcaseRevenue))
            : existing?.showcaseRevenue,
        showcaseAvailableBalance:
          typeof input.showcaseAvailableBalance === 'number'
            ? Math.max(0, Math.round(input.showcaseAvailableBalance))
            : existing?.showcaseAvailableBalance,
        isActive: true,
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
      };

      // Always persist locally so refresh and seller login work reliably
      upsertShowcaseSellerInCache(record, isRename && oldId ? oldId : undefined);

      let cloudSynced = false;
      let permissionDenied = false;
      if (!demoModeActive) {
        try {
          const batch = writeBatch(db);
          batch.set(
            doc(db, 'sellers', cleanId),
            stripUndefined(record as unknown as Record<string, unknown>),
            { merge: true },
          );
          if (isRename && oldId) {
            batch.delete(doc(db, 'sellers', oldId));
            store.sellerSales
              .filter((s) => s.sellerId === oldId && s.isShowcaseEntry)
              .forEach((s) => {
                batch.update(doc(db, 'sellerSales', s.id), { sellerId: cleanId });
              });
            store.withdrawals
              .filter((w) => w.sellerId === oldId && w.isShowcaseEntry)
              .forEach((w) => {
                batch.update(doc(db, 'withdrawals', w.id), {
                  sellerId: cleanId,
                  sellerName: cleanName,
                });
              });
          }
          await batch.commit();
          cloudSynced = true;
        } catch (err) {
          permissionDenied = isPermissionDeniedError(err);
          logFirestoreError(err, OperationType.WRITE, `sellers/${cleanId}`);
        }
      }

      setStore((prev) => {
        const nextSellers = { ...prev.sellers };
        if (isRename && oldId) {
          delete nextSellers[oldId];
        }
        nextSellers[cleanId] = record;

        const nextSales =
          isRename && oldId
            ? prev.sellerSales.map((s) => (s.sellerId === oldId ? { ...s, sellerId: cleanId } : s))
            : prev.sellerSales;
        const nextWithdrawals =
          isRename && oldId
            ? prev.withdrawals.map((w) =>
                w.sellerId === oldId ? { ...w, sellerId: cleanId, sellerName: cleanName } : w,
              )
            : prev.withdrawals;

        return {
          ...prev,
          sellers: nextSellers,
          sellerSales: nextSales,
          withdrawals: nextWithdrawals,
        };
      });

      if (cloudSynced) {
        showToast(
          existing ? 'Personal Seller Account updated & synced!' : `Personal Seller ${cleanId} created & synced!`,
        );
      } else if (demoModeActive) {
        showToast(
          existing ? 'Personal Seller Account saved on this device.' : `Personal Seller ${cleanId} saved on this device!`,
        );
      } else if (permissionDenied) {
        showToast(
          `Saved on this device (${cleanId}). Sign in with Admin Gmail to sync to cloud.`,
          'warning',
        );
      } else {
        showToast(
          `Saved on this device (${cleanId}). Cloud sync will retry when online.`,
          'warning',
        );
      }
      return { ok: true, sellerId: cleanId };
    },
    [demoModeActive, showToast, store.sellerSales, store.sellers, store.withdrawals],
  );

  const saveShowcaseSale = useCallback(
    async (input: SaveShowcaseSaleInput): Promise<{ ok: boolean; error?: string }> => {
      if (!input.sellerId) return { ok: false, error: 'Seller ID missing.' };
      if (!input.gymName.trim()) return { ok: false, error: 'Gym name is required.' };
      const id = input.id || generateId('showcase-sale');
      const createdAt =
        input.date && input.date.length === 10
          ? `${input.date}T12:00:00.000Z`
          : input.date || new Date().toISOString();
      const cleanOwnerPhone = sanitizePhone(input.ownerPhone || '');
      const record: SellerSaleRecord = {
        id,
        sellerId: input.sellerId,
        gymId: `showcase-${id}`,
        gymName: input.gymName.trim(),
        ownerName: input.ownerName?.trim() || undefined,
        ownerPhone: cleanOwnerPhone || undefined,
        membersCount:
          typeof input.membersCount === 'number' && input.membersCount >= 0
            ? Math.round(input.membersCount)
            : undefined,
        planType: input.planType.trim() || 'Standard 30 Days',
        saleAmount: Math.max(0, Math.round(Number(input.saleAmount) || 0)),
        commissionAmount: Math.max(0, Math.round(Number(input.commissionAmount) || 0)),
        status: input.status,
        isShowcaseEntry: true,
        createdAt,
      };

      upsertShowcaseSaleInCache(record);

      const exists = store.sellerSales.some((s) => s.id === id);
      const nextSalesList = exists
        ? store.sellerSales.map((s) => (s.id === id ? record : s))
        : [record, ...store.sellerSales];
      const existingSeller = store.sellers[input.sellerId];
      const updatedSeller = existingSeller
        ? recalcShowcaseSellerTotals(existingSeller, nextSalesList, store.withdrawals)
        : undefined;
      if (updatedSeller) {
        upsertShowcaseSellerInCache(updatedSeller);
      }

      if (!demoModeActive) {
        try {
          const batch = writeBatch(db);
          batch.set(
            doc(db, 'sellerSales', id),
            stripUndefined(record as unknown as Record<string, unknown>),
          );
          if (updatedSeller) {
            batch.set(
              doc(db, 'sellers', updatedSeller.sellerId),
              stripUndefined(updatedSeller as unknown as Record<string, unknown>),
              { merge: true },
            );
          }
          await batch.commit();
        } catch (err) {
          logFirestoreError(err, OperationType.WRITE, `sellerSales/${id}`);
          showToast('Saved on this device. Sign in as Admin Gmail to sync to cloud.', 'warning');
        }
      }

      setStore((prev) => {
        const has = prev.sellerSales.some((s) => s.id === id);
        const mergedSales = has
          ? prev.sellerSales.map((s) => (s.id === id ? record : s))
          : [record, ...prev.sellerSales];
        const curSeller = prev.sellers[input.sellerId];
        const nextSeller = curSeller
          ? recalcShowcaseSellerTotals(curSeller, mergedSales, prev.withdrawals)
          : undefined;
        return {
          ...prev,
          sellers: nextSeller ? { ...prev.sellers, [nextSeller.sellerId]: nextSeller } : prev.sellers,
          sellerSales: mergedSales.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
        };
      });
      showToast(input.id ? 'Sales entry updated & totals synced.' : 'Sales entry added & totals synced.');
      return { ok: true };
    },
    [demoModeActive, showToast, store.sellerSales, store.sellers, store.withdrawals],
  );

  const deleteShowcaseSale = useCallback(
    async (saleId: string) => {
      const targetSale = store.sellerSales.find((s) => s.id === saleId);
      const nextSalesList = store.sellerSales.filter((s) => s.id !== saleId);
      const existingSeller = targetSale ? store.sellers[targetSale.sellerId] : undefined;
      const updatedSeller = existingSeller
        ? recalcShowcaseSellerTotals(existingSeller, nextSalesList, store.withdrawals)
        : undefined;

      deleteShowcaseSaleFromCache(saleId);
      if (updatedSeller) {
        upsertShowcaseSellerInCache(updatedSeller);
      }

      if (!demoModeActive) {
        try {
          const batch = writeBatch(db);
          batch.delete(doc(db, 'sellerSales', saleId));
          if (updatedSeller) {
            batch.set(
              doc(db, 'sellers', updatedSeller.sellerId),
              stripUndefined(updatedSeller as unknown as Record<string, unknown>),
              { merge: true },
            );
          }
          await batch.commit();
        } catch (err) {
          logFirestoreError(err, OperationType.DELETE, `sellerSales/${saleId}`);
        }
      }
      setStore((prev) => {
        const filtered = prev.sellerSales.filter((s) => s.id !== saleId);
        const curSeller = targetSale ? prev.sellers[targetSale.sellerId] : undefined;
        const nextSeller = curSeller
          ? recalcShowcaseSellerTotals(curSeller, filtered, prev.withdrawals)
          : undefined;
        return {
          ...prev,
          sellers: nextSeller ? { ...prev.sellers, [nextSeller.sellerId]: nextSeller } : prev.sellers,
          sellerSales: filtered,
        };
      });
      showToast('Sales entry deleted & totals updated.');
    },
    [demoModeActive, showToast, store.sellerSales, store.sellers, store.withdrawals],
  );

  const saveShowcaseWithdrawal = useCallback(
    async (input: SaveShowcaseWithdrawalInput): Promise<{ ok: boolean; error?: string }> => {
      if (!input.sellerId) return { ok: false, error: 'Seller ID missing.' };
      const amt = Math.max(0, Math.round(Number(input.amount) || 0));
      if (amt <= 0) return { ok: false, error: 'Amount must be greater than ₹0.' };

      const id = input.id || generateId('showcase-wd');
      const requestedAt =
        input.date && input.date.length === 10
          ? `${input.date}T12:00:00.000Z`
          : input.date || new Date().toISOString();
      const detail = input.upiOrBankDetail.trim();
      const paymentDetailsSnapshot: SellerPaymentDetails =
        input.paymentMethod === 'bank'
          ? {
              upiId: '',
              phone: '',
              holderName: input.sellerName,
              bankName: detail,
              accountNo: '',
              ifsc: '',
            }
          : {
              upiId: detail,
              phone: '',
              holderName: input.sellerName,
              bankName: '',
              accountNo: '',
              ifsc: '',
            };

      const record: WithdrawalRecord = {
        id,
        sellerId: input.sellerId,
        sellerName: input.sellerName,
        amount: amt,
        paymentMethod: input.paymentMethod,
        paymentDetailsSnapshot,
        status: input.status,
        txnRef: input.txnRef.trim(),
        isShowcaseEntry: true,
        requestedAt,
        paidAt: input.status === 'paid' ? requestedAt : undefined,
      };

      upsertShowcaseWithdrawalInCache(record);

      const exists = store.withdrawals.some((w) => w.id === id);
      const nextWdList = exists
        ? store.withdrawals.map((w) => (w.id === id ? record : w))
        : [record, ...store.withdrawals];
      const existingSeller = store.sellers[input.sellerId];
      const updatedSeller = existingSeller
        ? recalcShowcaseSellerTotals(existingSeller, store.sellerSales, nextWdList)
        : undefined;
      if (updatedSeller) {
        upsertShowcaseSellerInCache(updatedSeller);
      }

      if (!demoModeActive) {
        try {
          const batch = writeBatch(db);
          batch.set(
            doc(db, 'withdrawals', id),
            stripUndefined(record as unknown as Record<string, unknown>),
          );
          if (updatedSeller) {
            batch.set(
              doc(db, 'sellers', updatedSeller.sellerId),
              stripUndefined(updatedSeller as unknown as Record<string, unknown>),
              { merge: true },
            );
          }
          await batch.commit();
        } catch (err) {
          logFirestoreError(err, OperationType.WRITE, `withdrawals/${id}`);
          showToast('Saved on this device. Sign in as Admin Gmail to sync to cloud.', 'warning');
        }
      }

      setStore((prev) => {
        const has = prev.withdrawals.some((w) => w.id === id);
        const mergedWds = has
          ? prev.withdrawals.map((w) => (w.id === id ? record : w))
          : [record, ...prev.withdrawals];
        const curSeller = prev.sellers[input.sellerId];
        const nextSeller = curSeller
          ? recalcShowcaseSellerTotals(curSeller, prev.sellerSales, mergedWds)
          : undefined;
        return {
          ...prev,
          sellers: nextSeller ? { ...prev.sellers, [nextSeller.sellerId]: nextSeller } : prev.sellers,
          withdrawals: mergedWds.sort((a, b) => (b.requestedAt || '').localeCompare(a.requestedAt || '')),
        };
      });
      showToast(input.id ? 'Withdrawal entry updated & totals synced.' : 'Withdrawal entry added & totals synced.');
      return { ok: true };
    },
    [demoModeActive, showToast, store.sellerSales, store.sellers, store.withdrawals],
  );

  const deleteShowcaseWithdrawal = useCallback(
    async (withdrawalId: string) => {
      const targetWd = store.withdrawals.find((w) => w.id === withdrawalId);
      const nextWdList = store.withdrawals.filter((w) => w.id !== withdrawalId);
      const existingSeller = targetWd ? store.sellers[targetWd.sellerId] : undefined;
      const updatedSeller = existingSeller
        ? recalcShowcaseSellerTotals(existingSeller, store.sellerSales, nextWdList)
        : undefined;

      deleteShowcaseWithdrawalFromCache(withdrawalId);
      if (updatedSeller) {
        upsertShowcaseSellerInCache(updatedSeller);
      }

      if (!demoModeActive) {
        try {
          const batch = writeBatch(db);
          batch.delete(doc(db, 'withdrawals', withdrawalId));
          if (updatedSeller) {
            batch.set(
              doc(db, 'sellers', updatedSeller.sellerId),
              stripUndefined(updatedSeller as unknown as Record<string, unknown>),
              { merge: true },
            );
          }
          await batch.commit();
        } catch (err) {
          logFirestoreError(err, OperationType.DELETE, `withdrawals/${withdrawalId}`);
        }
      }
      setStore((prev) => {
        const filtered = prev.withdrawals.filter((w) => w.id !== withdrawalId);
        const curSeller = targetWd ? prev.sellers[targetWd.sellerId] : undefined;
        const nextSeller = curSeller
          ? recalcShowcaseSellerTotals(curSeller, prev.sellerSales, filtered)
          : undefined;
        return {
          ...prev,
          sellers: nextSeller ? { ...prev.sellers, [nextSeller.sellerId]: nextSeller } : prev.sellers,
          withdrawals: filtered,
        };
      });
      showToast('Withdrawal entry deleted & totals updated.');
    },
    [demoModeActive, showToast, store.sellerSales, store.sellers, store.withdrawals],
  );

  const generateShowcaseBreakdown = useCallback(
    async (input: AutoCalcInput): Promise<{ ok: boolean; error?: string }> => {
      const target = store.sellers[input.sellerId];
      if (!target) return { ok: false, error: 'Personal Seller Account not found.' };
      if (!input.paidGyms || input.paidGyms < 1) {
        return { ok: false, error: 'Enter at least 1 paid gym.' };
      }

      const sid = target.sellerId;
      const result = generateRealisticShowcaseBreakdown({
        sellerId: sid,
        paidGyms: input.paidGyms,
        totalRevenue: input.totalRevenue,
        totalCommission: input.totalCommission,
        totalDownloads: input.totalDownloads,
      });

      const oldShowcaseSales = store.sellerSales.filter(
        (s) => s.sellerId === sid && s.isShowcaseEntry,
      );
      const myWds = store.withdrawals.filter((w) => w.sellerId === sid);
      const totalWithdrawn = myWds
        .filter((w) => w.status === 'paid')
        .reduce((sum, w) => sum + (Number(w.amount) || 0), 0);
      const pendingAmt = myWds
        .filter((w) => w.status === 'pending')
        .reduce((sum, w) => sum + (Number(w.amount) || 0), 0);

      const updatedSeller: SellerRecord = {
        ...target,
        isPersonalShowcase: true,
        totalInstalls: result.totalDownloads,
        totalSales: result.totalPaidGyms,
        showcaseRevenue: result.totalRevenue,
        totalCommission: result.totalCommission,
        totalWithdrawn,
        showcaseAvailableBalance: Math.max(0, result.totalCommission - totalWithdrawn - pendingAmt),
        updatedAt: new Date().toISOString(),
      };

      // Persist immediately in local showcase cache
      replaceShowcaseSalesInCache(sid, result.entries);
      upsertShowcaseSellerInCache(updatedSeller);

      let synced = false;
      if (!demoModeActive) {
        try {
          const batch = writeBatch(db);
          oldShowcaseSales.forEach((s) => {
            batch.delete(doc(db, 'sellerSales', s.id));
          });
          result.entries.forEach((entry) => {
            batch.set(
              doc(db, 'sellerSales', entry.id),
              stripUndefined(entry as unknown as Record<string, unknown>),
            );
          });
          batch.set(
            doc(db, 'sellers', sid),
            stripUndefined(updatedSeller as unknown as Record<string, unknown>),
            { merge: true },
          );
          await batch.commit();
          synced = true;
        } catch (err) {
          logFirestoreError(err, OperationType.WRITE, `sellers/${sid}`);
        }
      }

      setStore((prev) => {
        const keptSales = prev.sellerSales.filter(
          (s) => !(s.sellerId === sid && s.isShowcaseEntry),
        );
        return {
          ...prev,
          sellers: { ...prev.sellers, [sid]: updatedSeller },
          sellerSales: [...result.entries, ...keptSales].sort((a, b) =>
            (b.createdAt || '').localeCompare(a.createdAt || ''),
          ),
        };
      });

      showToast(
        synced
          ? `Generated ${result.totalPaidGyms} gyms (₹${result.totalRevenue.toLocaleString('en-IN')} / ₹${result.totalCommission.toLocaleString('en-IN')}) & synced!`
          : `Generated ${result.totalPaidGyms} gyms matching exact revenue & commission!`,
      );
      return { ok: true };
    },
    [demoModeActive, showToast, store.sellerSales, store.sellers, store.withdrawals],
  );

  const previewSellerDashboard = useCallback(
    (sellerId: string) => {
      const target = store.sellers[sellerId];
      if (!target) return;
      setActiveSellerId(target.sellerId);
      setAdminViewOpen(false);
      setSellerLoginOpen(false);
      setSellerViewOpen(true);
      setPaywallPreviewOpen(false);
      try {
        sessionStorage.setItem(SELLER_SESSION_KEY, target.sellerId);
      } catch {
        // ignore
      }
      showToast(`Previewing ${target.name} Dashboard`);
    },
    [showToast, store.sellers],
  );

  const value = useMemo<SubscriptionContextValue>(
    () => ({
      appConfig: store.appConfig,
      gyms,
      currentGym,
      currentGymId,
      ownerSession,
      ownerEmail,
      isOwnerAuthenticated,
      capturedReferralCode,
      referralLandingOpen,
      dismissReferralLanding: () => setReferralLandingOpen(false),
      trackApkDownloadClick,
      subscriptionHealth,
      notices,
      allNotices,
      unreadNoticesCount,
      readOnlyMode,
      paywallPreviewOpen,
      noticesDrawerOpen,
      adminViewOpen,
      isAdminAuthenticated,
      isFirebaseAdminEmail,
      sellers,
      sellerSales,
      withdrawals,
      activeSeller,
      sellerLoginOpen,
      sellerViewOpen,
      latestAppVersion,
      isUpdateAvailable,
      isForceUpdateRequired,
      updateModalOpen,
      checkingForUpdates,
      dismissUpdateModal,
      checkForUpdates,
      registerOwnerAccount,
      loginWithPhoneOrSeller,
      resetOwnerPassword,
      logoutOwner,
      setReadOnlyMode,
      openPaywallPreview: () => setPaywallPreviewOpen(true),
      closePaywallPreview: () => setPaywallPreviewOpen(false),
      openNoticesDrawer: () => setNoticesDrawerOpen(true),
      closeNoticesDrawer: () => setNoticesDrawerOpen(false),
      openAdminPanel,
      closeAdminPanel,
      loginAsAdminWithFirebaseEmail,
      logoutAdmin,
      openSellerLogin,
      closeSellerLogin,
      loginAsSeller,
      logoutSeller,
      updateSellerPaymentDetails,
      requestSellerWithdrawal,
      requestActivation,
      markNoticeAsRead,
      markAllNoticesRead,
      setGymTrial,
      activateGymPlan,
      suspendGym,
      deleteGym,
      sendNoticeToGym,
      broadcastNotice,
      updateAppConfig,
      saveSubscriptionPlan,
      deleteSubscriptionPlan,
      saveSeller,
      toggleSellerActive,
      markWithdrawalPaid,
      rejectWithdrawal,
      savePersonalShowcaseSeller,
      saveShowcaseSale,
      deleteShowcaseSale,
      saveShowcaseWithdrawal,
      deleteShowcaseWithdrawal,
      generateShowcaseBreakdown,
      previewSellerDashboard,
    }),
    [
      activateGymPlan,
      activeSeller,
      adminViewOpen,
      allNotices,
      broadcastNotice,
      capturedReferralCode,
      checkForUpdates,
      checkingForUpdates,
      closeAdminPanel,
      closeSellerLogin,
      currentGym,
      currentGymId,
      deleteShowcaseSale,
      deleteShowcaseWithdrawal,
      deleteSubscriptionPlan,
      dismissUpdateModal,
      gyms,
      isAdminAuthenticated,
      isFirebaseAdminEmail,
      isForceUpdateRequired,
      isOwnerAuthenticated,
      isUpdateAvailable,
      latestAppVersion,
      loginAsAdminWithFirebaseEmail,
      loginAsSeller,
      loginWithPhoneOrSeller,
      logoutAdmin,
      logoutOwner,
      logoutSeller,
      markAllNoticesRead,
      markNoticeAsRead,
      markWithdrawalPaid,
      notices,
      noticesDrawerOpen,
      openAdminPanel,
      openSellerLogin,
      ownerEmail,
      ownerSession,
      paywallPreviewOpen,
      generateShowcaseBreakdown,
      previewSellerDashboard,
      readOnlyMode,
      referralLandingOpen,
      registerOwnerAccount,
      rejectWithdrawal,
      requestActivation,
      requestSellerWithdrawal,
      resetOwnerPassword,
      savePersonalShowcaseSeller,
      saveSeller,
      saveShowcaseSale,
      saveShowcaseWithdrawal,
      saveSubscriptionPlan,
      sellerLoginOpen,
      sellerSales,
      sellerViewOpen,
      sellers,
      sendNoticeToGym,
      setGymTrial,
      store.appConfig,
      subscriptionHealth,
      suspendGym,
      deleteGym,
      toggleSellerActive,
      trackApkDownloadClick,
      unreadNoticesCount,
      updateAppConfig,
      updateModalOpen,
      updateSellerPaymentDetails,
      withdrawals,
    ],
  );

  return <SubscriptionContext.Provider value={value}>{children}</SubscriptionContext.Provider>;
}

export function useSubscription(): SubscriptionContextValue {
  const ctx = useContext(SubscriptionContext);
  if (!ctx) throw new Error('useSubscription must be used within SubscriptionProvider');
  return ctx;
}
