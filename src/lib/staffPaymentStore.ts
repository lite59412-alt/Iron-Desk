import type { MemberGender, SalaryPaymentMode, Trainer } from '../types';

export type StaffPaymentMethod =
  | 'UPI'
  | 'GPay'
  | 'PhonePe'
  | 'Paytm'
  | 'Bank Transfer'
  | 'Cash';

export const STAFF_PAYMENT_METHODS: StaffPaymentMethod[] = [
  'UPI',
  'PhonePe',
  'GPay',
  'Paytm',
  'Bank Transfer',
  'Cash',
];

export interface StaffPaymentProfile {
  trainerId: string;
  gender: MemberGender;
  preferredMethod: StaffPaymentMethod;
  upiId: string;
  paymentPhone: string;
  bankDetails: string;
  qrCodeUrl: string;
}

const STORAGE_KEY = 'irondesk_staff_payment_profiles_v1';

const FEMALE_NAME_HINTS = new Set([
  'ananya', 'priya', 'sneha', 'neha', 'kavya', 'pooja', 'divya', 'meera',
  'aarti', 'ritu', 'nidhi', 'shreya', 'tanvi', 'nisha', 'isha', 'simran',
  'swati', 'aditi', 'sonali', 'kiran', 'komal', 'muskan', 'radhika', 'sakshi',
  'anjali', 'deepika', 'rashmi', 'sunita', 'rekha', 'jyoti', 'manisha', 'payal',
  'pallavi', 'ruchika', 'saumya', 'khushi', 'tanya', 'aishwarya', 'bhavna',
  'monika', 'archana', 'sapna', 'suman', 'megha', 'preeti', 'sheetal',
]);

export function resolveStaffGender(
  trainer: Pick<Trainer, 'name'>,
  profile?: Partial<StaffPaymentProfile>,
): MemberGender {
  if (profile?.gender === 'male' || profile?.gender === 'female') {
    return profile.gender;
  }
  const firstWord = (trainer.name || '').trim().toLowerCase().split(/\s+/)[0] || '';
  return FEMALE_NAME_HINTS.has(firstWord) ? 'female' : 'male';
}

export function defaultStaffPaymentProfile(trainer: Trainer): StaffPaymentProfile {
  return {
    trainerId: trainer.id,
    gender: resolveStaffGender(trainer),
    preferredMethod: 'UPI',
    upiId: '',
    paymentPhone: trainer.phone || '',
    bankDetails: '',
    qrCodeUrl: '',
  };
}

export function readStaffPaymentProfiles(): Record<string, StaffPaymentProfile> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, StaffPaymentProfile>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function writeStaffPaymentProfiles(
  profiles: Record<string, StaffPaymentProfile>,
): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));
  } catch {
    // Ignore storage quota errors
  }
}

export function mapMethodToSalaryMode(method: StaffPaymentMethod): SalaryPaymentMode {
  if (method === 'Bank Transfer') return 'Bank Transfer';
  if (method === 'Cash') return 'Cash';
  return 'UPI';
}

export function isUpiAppMethod(method: StaffPaymentMethod): boolean {
  return method === 'UPI' || method === 'GPay' || method === 'PhonePe' || method === 'Paytm';
}

/**
 * Builds direct payment app deep-link URLs for mobile & UPI intent handlers.
 * Uses standard UPI spec query params (`pa`, `pn`, `am`, `cu`, `tn`).
 */
export function buildStaffPaymentUrl(
  method: StaffPaymentMethod,
  upiId: string,
  payeeName: string,
  amount: number,
  note: string,
): string | null {
  const cleanUpi = upiId.trim();
  if (!cleanUpi || !isUpiAppMethod(method)) return null;

  const params = new URLSearchParams();
  params.set('pa', cleanUpi);
  params.set('pn', payeeName.trim() || 'Gym Staff');
  if (Number.isFinite(amount) && amount > 0) {
    params.set('am', String(Math.round(amount)));
  }
  params.set('cu', 'INR');
  if (note.trim()) {
    params.set('tn', note.trim().slice(0, 50));
  }

  const query = params.toString();
  switch (method) {
    case 'GPay':
      return `tez://upi/pay?${query}`;
    case 'PhonePe':
      return `phonepe://pay?${query}`;
    case 'Paytm':
      return `paytmmp://pay?${query}`;
    default:
      return `upi://pay?${query}`;
  }
}

export function buildGenericUpiUrl(
  upiId: string,
  payeeName: string,
  amount: number,
  note: string,
): string | null {
  return buildStaffPaymentUrl('UPI', upiId, payeeName, amount, note);
}
