import {
  PLAN_DURATION_DAYS,
  type AttendanceRecord,
  type GymProfile,
  type Member,
  type MembershipPlan,
  type PTAssignment,
  type Payment,
  type SalaryPayment,
  type Trainer,
} from '../types';

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function getTodayISO(): string {
  const d = new Date();
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 10);
}

export function getCurrentMonthISO(): string {
  return getTodayISO().slice(0, 7);
}

export function formatShortDate(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatMonthLabel(isoMonth: string): string {
  if (!isoMonth || !/^\d{4}-\d{2}$/.test(isoMonth)) return isoMonth;
  const [y, m] = isoMonth.split('-').map(Number);
  const dt = new Date(y, m - 1, 1);
  return dt.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export function addDaysToISO(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  const offset = dt.getTimezoneOffset() * 60000;
  return new Date(dt.getTime() - offset).toISOString().slice(0, 10);
}

export function computeExpiryDate(
  startDate: string,
  plan: MembershipPlan,
  customDurationDays?: number,
): string {
  const days =
    typeof customDurationDays === 'number' && customDurationDays > 0
      ? Math.round(customDurationDays)
      : PLAN_DURATION_DAYS[plan] || 30;
  return addDaysToISO(startDate, days);
}

export function formatDurationLabel(days: number): string {
  const safe = Math.max(1, Math.round(days));
  if (safe === 365 || safe === 360) return `${safe} days (1 Year)`;
  if (safe % 30 === 0 && safe >= 30) {
    const months = safe / 30;
    return `${safe} days (${months} ${months === 1 ? 'Month' : 'Months'})`;
  }
  return `${safe} ${safe === 1 ? 'day' : 'days'}`;
}

export function daysUntil(isoDate: string): number {
  if (!isoDate || typeof isoDate !== 'string') return 0;
  const dateOnly = isoDate.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOnly)) return 0;
  const today = getTodayISO();
  const [y1, m1, d1] = today.split('-').map(Number);
  const [y2, m2, d2] = dateOnly.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86400000);
}

export function getMemberPending(member: Pick<Member, 'totalFee' | 'amountPaid'>): number {
  return Math.max(0, Math.round(member.totalFee - member.amountPaid));
}

export type MemberHealth = 'active' | 'expiring' | 'expired' | 'overdue';

export function getMemberHealth(member: Member): {
  status: MemberHealth;
  label: string;
  daysLeft: number;
  pending: number;
} {
  const daysLeft = daysUntil(member.expiryDate);
  const pending = getMemberPending(member);

  if (daysLeft < 0) {
    return { status: 'expired', label: 'Expired', daysLeft, pending };
  }
  if (pending > 0) {
    return { status: 'overdue', label: 'Pending Due', daysLeft, pending };
  }
  if (daysLeft <= 3) {
    return {
      status: 'expiring',
      label: daysLeft === 0 ? 'Expires Today' : `${daysLeft}d left`,
      daysLeft,
      pending,
    };
  }
  return { status: 'active', label: 'Active', daysLeft, pending };
}

export function sanitizePhone(phone: string): string {
  return phone.replace(/\D/g, '').slice(-10);
}

export function isValidIndianPhone(phone: string): boolean {
  return /^[0-9]{10}$/.test(phone);
}

export function buildWhatsAppUrl(phone: string, text: string): string {
  const clean = sanitizePhone(phone);
  return `https://wa.me/91${clean}?text=${encodeURIComponent(text)}`;
}

export function buildFeeReminderMessage(member: Member, gym: GymProfile): string {
  const { daysLeft, pending } = getMemberHealth(member);
  const gymName = gym.gymName || 'our gym';
  const planName = member.plan || 'Gym';
  const paymentLines: string[] = [];
  if (gym.upiId?.trim()) paymentLines.push(`UPI ID: ${gym.upiId.trim()}`);
  if (gym.paymentPhone?.trim()) paymentLines.push(`PhonePe/GPay/Paytm: +91 ${gym.paymentPhone.trim()}`);
  const paymentBlock = paymentLines.length > 0 ? `\n\nPayment Details:\n${paymentLines.join('\n')}` : '';

  if (daysLeft < 0) {
    return `Hi ${member.name}, aapka ${planName} membership (${gymName}) ${formatShortDate(member.expiryDate)} ko expire ho chuka hai. Pending fee: ${formatINR(pending > 0 ? pending : member.totalFee)}. Kindly renew karke seamless workout continue karein!${paymentBlock}`;
  }
  if (daysLeft <= 3 && pending === 0) {
    return `Hi ${member.name}, aapka ${planName} membership (${gymName}) ${formatShortDate(member.expiryDate)} ko expire hone wala hai. Seamless workout ke liye jaldi renew karein! Pending: ${formatINR(pending)}.${paymentBlock}`;
  }
  return `Hi ${member.name}, reminder from ${gymName} regarding your ${planName} membership pending fee of ${formatINR(pending)}. Kindly clear it on your next visit or via UPI. Thank you!${paymentBlock}`;
}

export function buildJoiningNoticeMessage(member: Member, gym: GymProfile): string {
  const gymName = gym.gymName || 'My Fitness Club';
  const pending = getMemberPending(member);
  const contactLines: string[] = [];
  if (gym.ownerPhone?.trim()) contactLines.push(`Contact: +91 ${gym.ownerPhone.trim()}`);
  if (gym.upiId?.trim()) contactLines.push(`UPI ID: ${gym.upiId.trim()}`);
  if (gym.paymentPhone?.trim()) contactLines.push(`PhonePe/GPay: +91 ${gym.paymentPhone.trim()}`);
  const footerInfo = contactLines.length > 0 ? `\n--------------------------\n${contactLines.join('\n')}` : '';

  return `*Welcome to ${gymName}!*
Hi ${member.name}, aapki membership successfully confirm ho gayi hai.
--------------------------
Plan: ${member.plan}
Joining Date: ${formatShortDate(member.startDate)}
Expiry Date: ${formatShortDate(member.expiryDate)}
--------------------------
Total Fee: ${formatINR(member.totalFee)}
Paid Amount: ${formatINR(member.amountPaid)}
Pending Balance: ${formatINR(pending)}${footerInfo}

Stay consistent & Stay Fit!`;
}

export function buildReceiptWhatsAppMessage(payment: Payment, gym: GymProfile): string {
  const gymName = gym.gymName || 'My Fitness Club';
  return `*${gymName.toUpperCase()} — FEE RECEIPT*
Receipt No: ${payment.receiptNo}
Date: ${formatShortDate(payment.date)}
--------------------------
Member: ${payment.memberName}
Phone: +91 ${payment.memberPhone}
Plan: ${payment.plan}
Valid Till: ${formatShortDate(payment.expiryDate)}
--------------------------
Total Fee: ${formatINR(payment.totalFee)}
Paid Now: ${formatINR(payment.amountPaidNow)} (${payment.paymentMode})
Remaining Due: ${formatINR(payment.remainingBalance)}
--------------------------
Powered by ${gymName} — Stay Fit!${gym.ownerPhone ? `\nContact: +91 ${gym.ownerPhone}` : ''}`;
}

export function calculatePTCommission(pt: PTAssignment): number {
  if (pt.commissionType === 'percent') {
    return Math.round((pt.ptFee * pt.commissionValue) / 100);
  }
  return Math.round(pt.commissionValue * pt.sessionsCount);
}

export interface TrainerPayrollSummary {
  presentDays: number;
  halfDays: number;
  absentDays: number;
  effectiveDays: number;
  dailyRate: number;
  baseEarned: number;
  ptCommission: number;
  grossEarned: number;
  advancesPaid: number;
  netPayable: number;
}

/**
 * Strict rule: No pre-joining ghost data; if attendance is 0, attendance-based salary earned is ₹0.
 * Attendance entries strictly before joiningDate are ignored.
 */
export function calculateTrainerPayroll(
  trainer: Trainer,
  month: string,
  attendance: AttendanceRecord[],
  ptAssignments: PTAssignment[],
  salaryPayments: SalaryPayment[],
): TrainerPayrollSummary {
  const monthAtt = attendance.filter(
    (a) =>
      a.trainerId === trainer.id &&
      a.month === month &&
      a.date >= trainer.joiningDate,
  );

  const presentDays = monthAtt.filter((a) => a.status === 'Present').length;
  const halfDays = monthAtt.filter((a) => a.status === 'Half-Day').length;
  const absentDays = monthAtt.filter((a) => a.status === 'Absent').length;
  const effectiveDays = presentDays + halfDays * 0.5;

  const workingDays = Math.max(1, trainer.workingDaysPerMonth || 26);
  const dailyRate = trainer.baseSalary / workingDays;
  const baseEarned = effectiveDays > 0 ? Math.round(effectiveDays * dailyRate) : 0;

  const ptCommission = ptAssignments
    .filter((p) => p.trainerId === trainer.id && p.month === month)
    .reduce((sum, p) => sum + calculatePTCommission(p), 0);

  const grossEarned = baseEarned + ptCommission;

  const advancesPaid = salaryPayments
    .filter((s) => s.trainerId === trainer.id && s.month === month)
    .reduce((sum, s) => sum + s.amount, 0);

  const netPayable = grossEarned - advancesPaid;

  return {
    presentDays,
    halfDays,
    absentDays,
    effectiveDays,
    dailyRate: Math.round(dailyRate),
    baseEarned,
    ptCommission,
    grossEarned,
    advancesPaid,
    netPayable,
  };
}

export function buildPaySlipWhatsAppMessage(
  trainer: Trainer,
  month: string,
  summary: TrainerPayrollSummary,
  gym: GymProfile,
): string {
  const gymName = gym.gymName || 'My Fitness Club';
  return `*${gymName.toUpperCase()} — PAY SLIP*
Month: ${formatMonthLabel(month)}
Trainer: ${trainer.name} (${trainer.role})
--------------------------
Attendance Breakdown:
Present: ${summary.presentDays} | Half-Day: ${summary.halfDays} | Absent: ${summary.absentDays}
Payable Days: ${summary.effectiveDays} / ${trainer.workingDaysPerMonth}
--------------------------
Base Earned: ${formatINR(summary.baseEarned)}
PT Commission: +${formatINR(summary.ptCommission)}
Advances / Paid: -${formatINR(summary.advancesPaid)}
--------------------------
*Net Payable: ${formatINR(summary.netPayable)}*

Issued by ${gymName}`;
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`;
}

export async function compressLogoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not initialize canvas'));
          return;
        }
        ctx.fillStyle = '#0F1115';
        ctx.fillRect(0, 0, size, size);
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

export async function compressQrCodeFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 440;
        const padding = 20;
        const inner = size - padding * 2;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not initialize canvas'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, size, size);
        const scale = Math.min(inner / img.width, inner / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);

        let dataUrl = canvas.toDataURL('image/png');
        if (dataUrl.length > 170000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.86);
        }
        if (dataUrl.length > 170000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        }
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

export async function downloadOrShareQrImage(
  qrCodeUrl: string,
  gymName: string,
): Promise<'shared' | 'downloaded'> {
  const safeName = (gymName || 'Gym').replace(/[^a-zA-Z0-9]+/g, '_');
  const isDataUrl = qrCodeUrl.startsWith('data:');

  if (isDataUrl) {
    const mimeMatch = qrCodeUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const ext = mime.includes('jpeg') || mime.includes('jpg') ? 'jpg' : 'png';
    const filename = `${safeName}-Payment-QR.${ext}`;

    try {
      const res = await fetch(qrCodeUrl);
      const blob = await res.blob();
      const file = new File([blob], filename, { type: mime });
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: `${gymName || 'Gym'} Payment QR Code`,
          text: `Scan to pay ${gymName || 'our gym'}`,
        });
        return 'shared';
      }
    } catch {
      // User dismissed share or share unavailable — fall through to download
    }

    const link = document.createElement('a');
    link.download = filename;
    link.href = qrCodeUrl;
    link.click();
    return 'downloaded';
  }

  try {
    const res = await fetch(qrCodeUrl);
    if (res.ok) {
      const blob = await res.blob();
      const ext = blob.type.includes('jpeg') ? 'jpg' : 'png';
      const filename = `${safeName}-Payment-QR.${ext}`;
      const file = new File([blob], filename, { type: blob.type || 'image/png' });
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: `${gymName || 'Gym'} Payment QR Code`,
        });
        return 'shared';
      }
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = filename;
      link.href = objectUrl;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      return 'downloaded';
    }
  } catch {
    // External URL blocked by CORS — fall back to direct anchor download
  }

  const link = document.createElement('a');
  link.href = qrCodeUrl;
  link.download = `${safeName}-Payment-QR.png`;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.click();
  return 'downloaded';
}

export async function downloadReceiptPng(payment: Payment, gym: GymProfile): Promise<void> {
  const width = 760;
  const height = 980;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Dark obsidian receipt canvas
  ctx.fillStyle = '#0F1115';
  ctx.fillRect(0, 0, width, height);

  // Subtle card frame
  ctx.fillStyle = '#181B22';
  roundRect(ctx, 36, 36, width - 72, height - 72, 24);
  ctx.fill();
  ctx.strokeStyle = '#2A2F3A';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Top lime stripe
  ctx.fillStyle = '#A3E635';
  ctx.fillRect(36, 36, width - 72, 8);

  // Gym Name & details
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(gym.gymName || 'My Fitness Club', 72, 118);

  ctx.fillStyle = '#9CA3AF';
  ctx.font = '500 18px "Plus Jakarta Sans", system-ui, sans-serif';
  if (gym.address) {
    ctx.fillText(gym.address.slice(0, 56), 72, 152);
  }
  if (gym.ownerPhone) {
    ctx.fillText(`Contact: +91 ${gym.ownerPhone}`, 72, 180);
  }

  // Receipt label
  ctx.fillStyle = '#A3E635';
  ctx.font = '700 16px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText('FEE RECEIPT', width - 72, 108);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 20px "JetBrains Mono", monospace';
  ctx.fillText(payment.receiptNo, width - 72, 138);
  ctx.fillStyle = '#9CA3AF';
  ctx.font = '500 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(formatShortDate(payment.date), width - 72, 166);
  ctx.textAlign = 'left';

  // Divider
  ctx.strokeStyle = '#2A2F3A';
  ctx.beginPath();
  ctx.moveTo(72, 218);
  ctx.lineTo(width - 72, 218);
  ctx.stroke();

  // Member details
  const drawRow = (label: string, value: string, y: number, valueColor = '#F4F5F7', bold = false) => {
    ctx.fillStyle = '#9CA3AF';
    ctx.font = '500 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(label, 72, y);
    ctx.fillStyle = valueColor;
    ctx.font = `${bold ? '700' : '600'} 20px "JetBrains Mono", monospace`;
    ctx.textAlign = 'right';
    ctx.fillText(value, width - 72, y);
    ctx.textAlign = 'left';
  };

  drawRow('Member Name', payment.memberName, 276);
  drawRow('Phone Number', `+91 ${payment.memberPhone}`, 326);
  drawRow('Membership Plan', payment.plan, 376);
  drawRow('Valid Till', formatShortDate(payment.expiryDate), 426);
  drawRow('Payment Mode', payment.paymentMode, 476);

  // Divider
  ctx.strokeStyle = '#2A2F3A';
  ctx.beginPath();
  ctx.moveTo(72, 520);
  ctx.lineTo(width - 72, 520);
  ctx.stroke();

  // Fee breakdown
  drawRow('Total Plan Fee', formatINR(payment.totalFee), 576);
  drawRow('Amount Paid Now', formatINR(payment.amountPaidNow), 630, '#A3E635', true);
  drawRow(
    'Remaining Balance',
    formatINR(payment.remainingBalance),
    684,
    payment.remainingBalance > 0 ? '#F59E0B' : '#22C55E',
    true,
  );

  // Summary box
  ctx.fillStyle = '#0F1115';
  roundRect(ctx, 72, 740, width - 144, 96, 16);
  ctx.fill();
  ctx.fillStyle = '#9CA3AF';
  ctx.font = '500 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('STATUS', 100, 780);
  ctx.fillStyle = payment.remainingBalance > 0 ? '#F59E0B' : '#22C55E';
  ctx.font = '800 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    payment.remainingBalance > 0 ? 'PARTIAL PAYMENT RECORDED' : 'PAID IN FULL',
    100,
    814,
  );

  // Footer
  ctx.fillStyle = '#6B7280';
  ctx.font = '500 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Powered by ${gym.gymName || 'My Fitness Club'} — Stay Fit!`, width / 2, 902);
  ctx.textAlign = 'left';

  const link = document.createElement('a');
  link.download = `Receipt-${payment.receiptNo}-${payment.memberName.replace(/\s+/g, '_')}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
