import type { SellerSaleRecord } from '../types';
import { addDaysToISO, getTodayISO } from './utils';

const GYM_CITY_POOL: Array<{ gymName: string; city: string }> = [
  { gymName: 'Iron Zone Fitness', city: 'Pune' },
  { gymName: 'Powerhouse Gym', city: 'Indore' },
  { gymName: 'Titan Strength Studio', city: 'Ahmedabad' },
  { gymName: 'Royal Iron Club', city: 'Jaipur' },
  { gymName: 'Apex Muscle Hub', city: 'Surat' },
  { gymName: 'FitCore Arena', city: 'Nagpur' },
  { gymName: 'Gold Peak Fitness', city: 'Lucknow' },
  { gymName: 'BeastMode Health Club', city: 'Bhopal' },
  { gymName: 'Metro Fit Gym', city: 'Nashik' },
  { gymName: 'Alpha Barbell Club', city: 'Chandigarh' },
  { gymName: 'Muscle Factory Pro', city: 'Noida' },
  { gymName: 'Pulse Fitness Den', city: 'Vadodara' },
  { gymName: 'Spartan Fitness Hub', city: 'Kochi' },
  { gymName: 'CoreX Gym & Cardio', city: 'Coimbatore' },
  { gymName: 'SteelBody Gym', city: 'Patna' },
  { gymName: 'Prime Athletics', city: 'Raipur' },
  { gymName: 'Vortex Strength Lab', city: 'Thane' },
  { gymName: 'Kinetics Fitness Studio', city: 'Mysuru' },
  { gymName: 'Raw Iron Arena', city: 'Kanpur' },
  { gymName: 'Elevate Fitness Club', city: 'Visakhapatnam' },
  { gymName: 'Forge Gym & Wellness', city: 'Ludhiana' },
  { gymName: 'Urban Muscle Co.', city: 'Gurugram' },
  { gymName: 'Peak Performance Gym', city: 'Dehradun' },
  { gymName: 'IronPulse Studio', city: 'Rajkot' },
  { gymName: 'RepMax Fitness', city: 'Udaipur' },
  { gymName: 'FlexZone Gym', city: 'Gwalior' },
  { gymName: 'Zenith Barbell Club', city: 'Amritsar' },
  { gymName: 'Momentum Fitness', city: 'Ranchi' },
  { gymName: 'Gravity Gym', city: 'Bhubaneswar' },
  { gymName: 'BodyCraft Fitness', city: 'Jodhpur' },
  { gymName: 'ProFit Strength Club', city: 'Meerut' },
  { gymName: 'Endurance Arena', city: 'Aurangabad' },
  { gymName: 'Hustle Gym & Crossfit', city: 'Agra' },
  { gymName: 'Grip & Lift Fitness', city: 'Guwahati' },
  { gymName: 'OneMoreRep Studio', city: 'Mangaluru' },
  { gymName: 'Barbell Nation', city: 'Faridabad' },
];

const OWNER_NAMES = [
  'Vikram Singh',
  'Amit Patel',
  'Rohan Sharma',
  'Suresh Yadav',
  'Deepak Verma',
  'Karan Mehta',
  'Nitin Joshi',
  'Sanjay Gupta',
  'Arjun Nair',
  'Harsh Tiwari',
  'Pradeep Kumar',
  'Manish Rajput',
  'Rahul Deshmukh',
  'Ankit Agarwal',
  'Gaurav Chauhan',
  'Pankaj Mishra',
  'Siddharth Kulkarni',
  'Vivek Reddy',
  'Rakesh Bansal',
  'Tushar Patil',
  'Varun Kapoor',
  'Ashish Jain',
  'Mayank Soni',
  'Kunal Malhotra',
  'Abhishek Pandey',
  'Mohit Rana',
  'Neeraj Tomar',
  'Sumit Saxena',
  'Dinesh Gowda',
  'Tarun Khanna',
];

const PHONE_PREFIXES = ['9820', '9871', '9765', '9911', '9898', '9811', '9833', '9755', '9644', '9988', '9866', '9844'];

const MONTHLY_PRICE = 499;
const YEARLY_PRICE = 3999;

export interface AutoCalcInput {
  sellerId: string;
  paidGyms: number;
  totalRevenue: number;
  totalCommission: number;
  totalDownloads?: number;
}

export interface AutoCalcResult {
  entries: SellerSaleRecord[];
  totalDownloads: number;
  totalPaidGyms: number;
  totalRevenue: number;
  totalCommission: number;
}

/**
 * Generates an exact-sum realistic sales breakdown matching:
 * - entries.length === paidGyms
 * - SUM(saleAmount) === Math.round(totalRevenue)
 * - SUM(commissionAmount) === Math.round(totalCommission)
 */
export function generateRealisticShowcaseBreakdown(input: AutoCalcInput): AutoCalcResult {
  const n = Math.max(1, Math.min(100, Math.round(Number(input.paidGyms) || 1)));
  const targetRevenue = Math.max(0, Math.round(Number(input.totalRevenue) || 0));
  const targetCommission = Math.max(0, Math.round(Number(input.totalCommission) || 0));
  const autoMultiplier = 4 + (Math.random() * 2); // ~4x to 6x paid gyms
  const suggestedDownloads = Math.max(n, Math.round(n * autoMultiplier));
  const totalDownloads =
    typeof input.totalDownloads === 'number' && input.totalDownloads > 0
      ? Math.max(n, Math.round(input.totalDownloads))
      : suggestedDownloads;

  // Shuffle gym pool cleanly so each generation feels fresh
  const pool = [...GYM_CITY_POOL];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const owners = [...OWNER_NAMES];
  for (let i = owners.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [owners[i], owners[j]] = [owners[j], owners[i]];
  }

  // 1) Allocate exact sale amounts mixing Monthly (₹499) and Yearly (₹3,999)
  const amounts: number[] = [];
  const planLabels: string[] = [];

  if (targetRevenue === 0) {
    for (let i = 0; i < n; i += 1) {
      amounts.push(0);
      planLabels.push('Monthly — ₹0');
    }
  } else if (targetRevenue < MONTHLY_PRICE * n) {
    // Even split with exact remainder distributed smoothly
    const base = Math.floor(targetRevenue / n);
    let rem = targetRevenue - base * n;
    for (let i = 0; i < n; i += 1) {
      const amt = base + (rem > 0 ? 1 : 0);
      if (rem > 0) rem -= 1;
      amounts.push(amt);
      planLabels.push(`Monthly — ₹${amt.toLocaleString('en-IN')}`);
    }
  } else {
    // Solve how many Yearly (₹3,999) plans fit cleanly alongside Monthly (₹499)
    const diff = YEARLY_PRICE - MONTHLY_PRICE; // 3500
    const leftoverAboveAllMonthly = targetRevenue - MONTHLY_PRICE * n;
    let yearlyCount = Math.floor(leftoverAboveAllMonthly / diff);
    yearlyCount = Math.max(0, Math.min(n, yearlyCount));

    // If leftover is non-zero and yearlyCount === n, adjust final entry smoothly
    const monthlyCount = n - yearlyCount;
    for (let i = 0; i < yearlyCount; i += 1) {
      amounts.push(YEARLY_PRICE);
      planLabels.push(`Yearly — ₹${YEARLY_PRICE.toLocaleString('en-IN')}`);
    }
    for (let i = 0; i < monthlyCount; i += 1) {
      amounts.push(MONTHLY_PRICE);
      planLabels.push(`Monthly — ₹${MONTHLY_PRICE.toLocaleString('en-IN')}`);
    }

    // Apply exact remainder cleanly onto the last entry so SUM === targetRevenue
    const currentSum = amounts.reduce((s, v) => s + v, 0);
    const exactDelta = targetRevenue - currentSum;
    if (exactDelta !== 0) {
      const lastIdx = amounts.length - 1;
      amounts[lastIdx] += exactDelta;
      const adjusted = amounts[lastIdx];
      const formatted = adjusted.toLocaleString('en-IN');
      planLabels[lastIdx] =
        adjusted >= 2800
          ? `Yearly — ₹${formatted}`
          : adjusted >= 1500
            ? `Half-Yearly — ₹${formatted}`
            : adjusted >= 850
              ? `Quarterly — ₹${formatted}`
              : `Monthly — ₹${formatted}`;
    }

    // Shuffle plan order naturally so yearly & monthly entries mix across dates
    for (let i = amounts.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [amounts[i], amounts[j]] = [amounts[j], amounts[i]];
      [planLabels[i], planLabels[j]] = [planLabels[j], planLabels[i]];
    }
  }

  // 2) Distribute exact commission proportionally to saleAmount (SUM === targetCommission)
  const commissions: number[] = [];
  if (targetCommission === 0) {
    for (let i = 0; i < n; i += 1) commissions.push(0);
  } else if (targetRevenue > 0) {
    let allocated = 0;
    const rawShares = amounts.map((amt) => (amt / targetRevenue) * targetCommission);
    const floored = rawShares.map((s) => Math.floor(s));
    allocated = floored.reduce((s, v) => s + v, 0);
    let rem = targetCommission - allocated;

    // Give leftover ₹1s to entries with the largest fractional parts
    const indicesByFrac = rawShares
      .map((s, idx) => ({ idx, frac: s - Math.floor(s) }))
      .sort((a, b) => b.frac - a.frac);
    for (let k = 0; k < rem; k += 1) {
      floored[indicesByFrac[k % n].idx] += 1;
    }
    commissions.push(...floored);
  } else {
    const base = Math.floor(targetCommission / n);
    let rem = targetCommission - base * n;
    for (let i = 0; i < n; i += 1) {
      commissions.push(base + (rem > 0 ? 1 : 0));
      if (rem > 0) rem -= 1;
    }
  }

  // 3) Spread dates naturally across the past 30–90 days (newest first)
  const today = getTodayISO();
  const maxSpanDays = n <= 4 ? 32 : n <= 10 ? 58 : 88;
  const daysOffsets: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const ratio = n === 1 ? 0 : i / (n - 1);
    const jitter = n > 2 ? Math.floor(Math.random() * 3) - 1 : 0;
    const offset = Math.max(1, Math.min(89, Math.round(1 + ratio * maxSpanDays) + jitter));
    daysOffsets.push(offset);
  }
  daysOffsets.sort((a, b) => a - b); // ascending daysAgo => newest first

  const stamp = Date.now().toString(36);
  const entries: SellerSaleRecord[] = Array.from({ length: n }).map((_, idx) => {
    const baseGym = pool[idx % pool.length];
    const citySuffix = idx >= pool.length ? ` ${Math.floor(idx / pool.length) + 1}` : '';
    const gymDisplayName = `${baseGym.gymName}${citySuffix}, ${baseGym.city}`;
    const ownerName = owners[idx % owners.length];
    const prefix = PHONE_PREFIXES[idx % PHONE_PREFIXES.length];
    const tail = String(100000 + Math.floor(Math.random() * 899999));
    const membersCount = 30 + Math.floor(Math.random() * 221); // 30 to 250 members
    const dateIso = `${addDaysToISO(today, -daysOffsets[idx])}T12:00:00.000Z`;
    const id = `sc-${input.sellerId}-${stamp}-${idx + 1}`;

    return {
      id,
      sellerId: input.sellerId,
      gymId: `sc-gym-${input.sellerId}-${stamp}-${idx + 1}`,
      gymName: gymDisplayName,
      ownerName,
      ownerPhone: `${prefix}${tail}`,
      membersCount,
      planType: planLabels[idx],
      saleAmount: amounts[idx],
      commissionAmount: commissions[idx],
      status: 'paid',
      isShowcaseEntry: true,
      createdAt: dateIso,
    };
  });

  return {
    entries,
    totalDownloads,
    totalPaidGyms: n,
    totalRevenue: targetRevenue,
    totalCommission: targetCommission,
  };
}
