import type {
  AdminNotice,
  AppConfigSettings,
  GymSubscriptionRecord,
  OwnerSession,
  SaasSubscriptionPlan,
  SellerRecord,
  SellerSaleRecord,
  SubscriptionStatus,
  WithdrawalRecord,
} from '../types';
import { addDaysToISO, daysUntil, getTodayISO } from './utils';
import { SUPER_ADMIN_EMAIL } from './adminAuth';

/**
 * Firebase-ready localStorage repository mirroring:
 *  - gyms/{gymId}
 *  - gyms/{gymId}/notices/{noticeId}
 *  - sellers/{sellerId}
 *  - sellerSales/{saleId}
 *  - withdrawals/{withdrawalId}
 *  - appConfig/settings
 *
 * When connecting to live Firestore later, swap the read/write functions
 * in this file with Firestore doc/collection calls using the same shapes.
 */

export const SAAS_STORAGE_KEY = 'irondesk_saas_store_v1';
export const APP_CONFIG_KEY = 'gymAppConfig';
export const OWNER_SESSION_KEY = 'irondesk_owner_session_v1';
export const SELLER_SESSION_KEY = 'irondesk_seller_session_v1';
export const REFERRAL_STORAGE_KEY = 'irondesk_ref_seller_id';
export const SHOWCASE_CACHE_KEY = 'irondesk_showcase_cache_v1';
const REFERRAL_TRACKED_PREFIX = 'irondesk_ref_tracked_';

export interface SaaSStoreSnapshot {
  gyms: Record<string, GymSubscriptionRecord>;
  noticesByGym: Record<string, AdminNotice[]>;
  appConfig: AppConfigSettings;
  sellers: Record<string, SellerRecord>;
  sellerSales: SellerSaleRecord[];
  withdrawals: WithdrawalRecord[];
}

export interface ShowcaseCache {
  sellers: Record<string, SellerRecord>;
  sellerSales: SellerSaleRecord[];
  withdrawals: WithdrawalRecord[];
}

export function readShowcaseCache(): ShowcaseCache {
  try {
    const raw = localStorage.getItem(SHOWCASE_CACHE_KEY);
    if (!raw) return { sellers: {}, sellerSales: [], withdrawals: [] };
    const parsed = JSON.parse(raw) as Partial<ShowcaseCache>;
    return {
      sellers: parsed.sellers && typeof parsed.sellers === 'object' ? parsed.sellers : {},
      sellerSales: Array.isArray(parsed.sellerSales) ? parsed.sellerSales : [],
      withdrawals: Array.isArray(parsed.withdrawals) ? parsed.withdrawals : [],
    };
  } catch {
    return { sellers: {}, sellerSales: [], withdrawals: [] };
  }
}

export function writeShowcaseCache(cache: ShowcaseCache): void {
  try {
    localStorage.setItem(SHOWCASE_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore quota errors
  }
}

export function upsertShowcaseSellerInCache(record: SellerRecord, renameFromId?: string): void {
  const cache = readShowcaseCache();
  if (renameFromId && renameFromId !== record.sellerId) {
    delete cache.sellers[renameFromId];
    cache.sellerSales = cache.sellerSales.map((s) =>
      s.sellerId === renameFromId ? { ...s, sellerId: record.sellerId } : s,
    );
    cache.withdrawals = cache.withdrawals.map((w) =>
      w.sellerId === renameFromId
        ? { ...w, sellerId: record.sellerId, sellerName: record.name }
        : w,
    );
  }
  cache.sellers[record.sellerId] = record;
  writeShowcaseCache(cache);
}

export function upsertShowcaseSaleInCache(record: SellerSaleRecord): void {
  const cache = readShowcaseCache();
  const exists = cache.sellerSales.some((s) => s.id === record.id);
  cache.sellerSales = exists
    ? cache.sellerSales.map((s) => (s.id === record.id ? record : s))
    : [record, ...cache.sellerSales];
  writeShowcaseCache(cache);
}

export function deleteShowcaseSaleFromCache(saleId: string): void {
  const cache = readShowcaseCache();
  cache.sellerSales = cache.sellerSales.filter((s) => s.id !== saleId);
  writeShowcaseCache(cache);
}

export function replaceShowcaseSalesInCache(sellerId: string, entries: SellerSaleRecord[]): void {
  const cache = readShowcaseCache();
  const kept = cache.sellerSales.filter((s) => s.sellerId !== sellerId);
  cache.sellerSales = [...entries, ...kept];
  writeShowcaseCache(cache);
}

export function upsertShowcaseWithdrawalInCache(record: WithdrawalRecord): void {
  const cache = readShowcaseCache();
  const exists = cache.withdrawals.some((w) => w.id === record.id);
  cache.withdrawals = exists
    ? cache.withdrawals.map((w) => (w.id === record.id ? record : w))
    : [record, ...cache.withdrawals];
  writeShowcaseCache(cache);
}

export function deleteShowcaseWithdrawalFromCache(withdrawalId: string): void {
  const cache = readShowcaseCache();
  cache.withdrawals = cache.withdrawals.filter((w) => w.id !== withdrawalId);
  writeShowcaseCache(cache);
}

export const DEFAULT_APP_CONFIG: AppConfigSettings = {
  trialDays: 15,
  monthlyPrice: 499,
  yearlyPrice: 4999,
  adminUpiId: '',
  adminPhone: '',
  adminName: 'IronDesk Support',
  adminEmail: SUPER_ADMIN_EMAIL,
  commissionType: 'percent',
  monthlyCommission: 20,
  yearlyCommission: 20,
  apkDownloadUrl: '',
  appVersion: '1.0.0',
  latestVersion: '1.0.0',
  minSupportedVersion: '',
  updateMessage: '',
  updateReleaseNotes: '',
  isForceUpdate: false,
  subscriptionPlans: [],
};

export function getEffectivePlans(config: Pick<AppConfigSettings, 'subscriptionPlans'>): SaasSubscriptionPlan[] {
  return Array.isArray(config.subscriptionPlans) ? config.subscriptionPlans : [];
}

export function getActiveSaasPlans(config: Pick<AppConfigSettings, 'subscriptionPlans'>): SaasSubscriptionPlan[] {
  return getEffectivePlans(config).filter((p) => p.active !== false);
}

export function getPrimaryPlanPrice(config: Pick<AppConfigSettings, 'subscriptionPlans' | 'monthlyPrice'>): number {
  const active = getActiveSaasPlans(config);
  if (active.length > 0) {
    return active.reduce((min, p) => (p.price < min ? p.price : min), active[0].price);
  }
  return config.monthlyPrice || 0;
}

export interface SubscriptionHealth {
  status: SubscriptionStatus;
  daysLeft: number;
  isExpired: boolean;
  isExpiringSoon: boolean;
  label: string;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(email));
}

export function emailToGymId(email: string): string {
  const clean = normalizeEmail(email).replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  return `gmail-${clean || 'owner'}`;
}

/** Simple deterministic preview hash (replace with Firebase Auth / server hashing in production). */
export function simpleHashPassword(raw: string): string {
  const str = `id_salt_v1:${raw}`;
  let h1 = 0xdeadbeef ^ str.length;
  let h2 = 0x41c6ce57 ^ str.length;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `h_${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export function verifyPassword(raw: string, storedHash: string): boolean {
  if (!storedHash) return false;
  return simpleHashPassword(raw) === storedHash;
}

export function readOwnerSession(): OwnerSession | null {
  try {
    const raw = localStorage.getItem(OWNER_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OwnerSession>;
    if (!parsed.email || !parsed.gymId) return null;
    return {
      email: normalizeEmail(parsed.email),
      name: parsed.name || 'Gym Owner',
      gymName: parsed.gymName || 'My Fitness Club',
      gymId: parsed.gymId,
      signedInAt: parsed.signedInAt || new Date().toISOString(),
      authMethod: parsed.authMethod === 'firebase' ? 'firebase' : 'local',
    };
  } catch {
    return null;
  }
}

export function writeOwnerSession(session: OwnerSession): void {
  try {
    localStorage.setItem(OWNER_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearOwnerSession(): void {
  try {
    localStorage.removeItem(OWNER_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getStoredReferralSellerId(): string {
  try {
    return (localStorage.getItem(REFERRAL_STORAGE_KEY) || '').trim().toUpperCase();
  } catch {
    return '';
  }
}

export function clearStoredReferralSellerId(): void {
  try {
    localStorage.removeItem(REFERRAL_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Pure read-only check for `?ref=SELLER_ID` in the current URL query string.
 * Returns normalized code only when actively present in the URL (never from localStorage).
 */
export function getReferralCodeFromUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('ref');
    if (!raw) return '';
    return raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  } catch {
    return '';
  }
}

/**
 * Inspects URL query `?ref=SELLER_ID` on app load.
 * Stores the code in localStorage and returns `{ code, isNewVisit }` so installs
 * are counted at most once per referral code on a given browser.
 */
export function captureReferralFromUrl(): { code: string; isNewVisit: boolean } | null {
  try {
    const code = getReferralCodeFromUrl();
    if (!code) return null;

    localStorage.setItem(REFERRAL_STORAGE_KEY, code);

    const trackedKey = `${REFERRAL_TRACKED_PREFIX}${code}`;
    const alreadyTracked = localStorage.getItem(trackedKey) === '1';
    if (!alreadyTracked) {
      localStorage.setItem(trackedKey, '1');
    }

    return { code, isNewVisit: !alreadyTracked };
  } catch {
    return null;
  }
}

/**
 * Normalizes and validates an external APK download link (e.g. MediaFire).
 * Automatically prepends `https://` if the admin pasted a link without protocol.
 * Rejects unsafe schemes like `javascript:` or `data:`.
 */
export function normalizeApkUrl(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return '';
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    if (!parsed.hostname || !parsed.hostname.includes('.')) return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

export function buildSellerReferralUrl(
  referralCode: string,
  apkDownloadUrl?: string,
  appVersion?: string,
): string {
  const code = referralCode.trim().toUpperCase();
  const isLocal =
    typeof window !== 'undefined' &&
    window.location?.origin &&
    (window.location.origin.includes('localhost') ||
      window.location.origin.includes('127.0.0.1') ||
      window.location.origin.startsWith('capacitor://'));

  const origin =
    typeof window !== 'undefined' && window.location?.origin && !isLocal
      ? window.location.origin
      : 'https://beamish-pudding-b10b60.netlify.app';

  const params = new URLSearchParams();
  params.set('ref', code);
  const safeApk = normalizeApkUrl(apkDownloadUrl);
  if (safeApk) {
    params.set('apk', safeApk);
  }
  const cleanVer = (appVersion || '').trim();
  if (cleanVer && safeApk) {
    params.set('v', cleanVer);
  }
  return `${origin}/?${params.toString()}`;
}

export function calculateSellerCommission(
  seller: Pick<
    SellerRecord,
    'customCommissionType' | 'customMonthlyCommission' | 'customYearlyCommission'
  >,
  config: Pick<AppConfigSettings, 'commissionType' | 'monthlyCommission' | 'yearlyCommission'>,
  planTypeOrDays: string | number,
  saleAmount: number,
): number {
  const isLongTerm =
    typeof planTypeOrDays === 'number'
      ? planTypeOrDays >= 180
      : planTypeOrDays.toLowerCase().includes('year') || planTypeOrDays.toLowerCase().includes('annual');
  const mode = seller.customCommissionType || config.commissionType || 'percent';
  const customRate = isLongTerm ? seller.customYearlyCommission : seller.customMonthlyCommission;
  const globalRate = isLongTerm ? config.yearlyCommission : config.monthlyCommission;
  const rate =
    typeof customRate === 'number' && !Number.isNaN(customRate) && customRate >= 0
      ? customRate
      : Math.max(0, Number(globalRate) || 0);

  if (mode === 'fixed') {
    return Math.round(rate);
  }
  return Math.round((Math.max(0, saleAmount) * Math.min(100, rate)) / 100);
}

export function getSellerPendingWithdrawals(
  sellerId: string,
  withdrawals: WithdrawalRecord[],
): number {
  return withdrawals
    .filter((w) => w.sellerId === sellerId && w.status === 'pending')
    .reduce((sum, w) => sum + (Number(w.amount) || 0), 0);
}

export function getSellerAvailableBalance(
  seller: Pick<
    SellerRecord,
    'sellerId' | 'totalCommission' | 'totalWithdrawn' | 'isPersonalShowcase' | 'showcaseAvailableBalance'
  >,
  withdrawals: WithdrawalRecord[],
): number {
  if (seller.isPersonalShowcase && typeof seller.showcaseAvailableBalance === 'number') {
    return Math.max(0, seller.showcaseAvailableBalance);
  }
  const pending = getSellerPendingWithdrawals(seller.sellerId, withdrawals);
  return Math.max(0, (seller.totalCommission || 0) - (seller.totalWithdrawn || 0) - pending);
}

export function buildSellerShareWhatsAppMessage(
  sellerName: string,
  referralUrl: string,
  monthlyPrice: number,
  trialDays: number,
): string {
  return `Manage your Gym easily with *IronDesk*! Members, Fee Reminders with QR, Attendance Calendar, Staff Salary & Receipts — all in one app.\n\nStart your *${trialDays}-day FREE trial* (then just ₹${monthlyPrice}/month):\n${referralUrl}\n\n— ${sellerName}, IronDesk Partner`;
}

export function getSubscriptionHealth(
  record: Pick<GymSubscriptionRecord, 'subscriptionStatus' | 'expiryDate'>,
): SubscriptionHealth {
  const daysLeft = daysUntil(record.expiryDate);

  if (record.subscriptionStatus === 'expired' || daysLeft < 0) {
    return {
      status: 'expired',
      daysLeft,
      isExpired: true,
      isExpiringSoon: false,
      label: daysLeft < 0 ? `Expired ${Math.abs(daysLeft)}d ago` : 'Expired',
    };
  }

  if (record.subscriptionStatus === 'trial') {
    const isExpiringSoon = daysLeft < 5;
    return {
      status: 'trial',
      daysLeft,
      isExpired: false,
      isExpiringSoon,
      label:
        daysLeft === 0
          ? 'Trial ends today'
          : daysLeft === 1
            ? 'Trial · 1 day left'
            : `Trial · ${daysLeft} days left`,
    };
  }

  const isExpiringSoon = daysLeft < 5;
  return {
    status: 'active',
    daysLeft,
    isExpired: false,
    isExpiringSoon,
    label:
      daysLeft === 0
        ? 'Renews today'
        : daysLeft === 1
          ? 'Active · 1 day left'
          : `Active · ${daysLeft} days left`,
  };
}

export function createInitialSaaSStore(
  currentGymId: string,
  seedProfile?: { gymName?: string; ownerName?: string; phone?: string; email?: string; totalMembers?: number; referredBySellerId?: string },
): SaaSStoreSnapshot {
  const today = getTodayISO();
  const config = { ...DEFAULT_APP_CONFIG };
  const ownerEmail = normalizeEmail(seedProfile?.email || '');

  const gyms: Record<string, GymSubscriptionRecord> = {};
  const noticesByGym: Record<string, AdminNotice[]> = {};

  if (currentGymId && ownerEmail) {
    gyms[currentGymId] = {
      gymId: currentGymId,
      gymName: seedProfile?.gymName || 'My Fitness Club',
      ownerName: seedProfile?.ownerName || 'Gym Owner',
      phone: seedProfile?.phone || '',
      email: ownerEmail,
      boundEmail: ownerEmail,
      referredBySellerId: seedProfile?.referredBySellerId || undefined,
      totalMembers: seedProfile?.totalMembers ?? 0,
      planType: 'trial',
      subscriptionStatus: 'trial',
      trialStartDate: today,
      expiryDate: addDaysToISO(today, config.trialDays),
      activationRequested: false,
      updatedAt: new Date().toISOString(),
      isCurrentOwner: true,
    };
  }

  return {
    gyms,
    noticesByGym,
    appConfig: config,
    sellers: {},
    sellerSales: [],
    withdrawals: [],
  };
}

export function readSaaSStore(
  currentGymId: string,
  seedProfile?: { gymName?: string; ownerName?: string; phone?: string; email?: string; totalMembers?: number; referredBySellerId?: string },
): SaaSStoreSnapshot {
  try {
    const raw = localStorage.getItem(SAAS_STORAGE_KEY);
    if (!raw) {
      return createInitialSaaSStore(currentGymId, seedProfile);
    }

    const parsed = JSON.parse(raw) as Partial<SaaSStoreSnapshot>;
    let standaloneConfig: Partial<AppConfigSettings> = {};
    try {
      const rawCfg = localStorage.getItem(APP_CONFIG_KEY);
      if (rawCfg) {
        standaloneConfig = JSON.parse(rawCfg) as Partial<AppConfigSettings>;
      }
    } catch {
      standaloneConfig = {};
    }
    const mergedConfig: AppConfigSettings = {
      ...DEFAULT_APP_CONFIG,
      ...(parsed.appConfig || {}),
      ...standaloneConfig,
      adminEmail: SUPER_ADMIN_EMAIL,
    };
    const appConfig: AppConfigSettings = {
      ...mergedConfig,
      apkDownloadUrl: normalizeApkUrl(mergedConfig.apkDownloadUrl),
      appVersion: (mergedConfig.latestVersion || mergedConfig.appVersion || '1.0.0').trim() || '1.0.0',
      latestVersion: (mergedConfig.latestVersion || mergedConfig.appVersion || '1.0.0').trim() || '1.0.0',
    };

    return {
      gyms: parsed.gyms && typeof parsed.gyms === 'object' ? { ...parsed.gyms } : {},
      noticesByGym:
        parsed.noticesByGym && typeof parsed.noticesByGym === 'object'
          ? { ...parsed.noticesByGym }
          : {},
      appConfig,
      sellers: parsed.sellers && typeof parsed.sellers === 'object' ? { ...parsed.sellers } : {},
      sellerSales: Array.isArray(parsed.sellerSales) ? [...parsed.sellerSales] : [],
      withdrawals: Array.isArray(parsed.withdrawals) ? [...parsed.withdrawals] : [],
    };
  } catch {
    return createInitialSaaSStore(currentGymId, seedProfile);
  }
}

export function writeSaaSStore(snapshot: SaaSStoreSnapshot): void {
  try {
    localStorage.setItem(SAAS_STORAGE_KEY, JSON.stringify(snapshot));
    localStorage.setItem(APP_CONFIG_KEY, JSON.stringify(snapshot.appConfig));
  } catch {
    // Ignore storage quota errors
  }
}

export function buildPaymentProofWhatsAppMessage(
  gym: GymSubscriptionRecord,
  planLabel: string,
  price: number,
  durationDays?: number,
  upiTxnId?: string,
): string {
  const formattedLabel = durationDays ? `${planLabel} (${durationDays} days)` : planLabel;
  const lockedEmail = gym.boundEmail || gym.email || 'N/A';
  const cleanTxn = (upiTxnId || gym.activationRequestedTxnId || '').trim();
  return `Hi Admin, I have paid ₹${price} for the *${formattedLabel}* plan.\n\nGym Name: ${gym.gymName}\nOwner: ${gym.ownerName || 'Owner'}\nLocked Gmail: ${lockedEmail}\nPhone: ${gym.phone ? `+91 ${gym.phone}` : 'N/A'}\nGym ID: ${gym.gymId}${cleanTxn ? `\nUPI Transaction ID (UTR): ${cleanTxn}` : ''}${gym.referredBySellerId ? `\nReferred By: ${gym.referredBySellerId}` : ''}\n\nPlease verify my payment and activate my subscription. Thank you!`;
}
