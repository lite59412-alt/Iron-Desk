import { useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Dumbbell,
  ExternalLink,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  QrCode,
  Receipt,
  Search,
  Trash2,
  Upload,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import { useGym } from '../contexts/GymContext';
import {
  SCHEMA_LIMITS,
  type AttendanceStatus,
  type CommissionType,
  type MemberGender,
  type PTAssignment,
  type SalaryPayment,
  type SalaryPaymentKind,
  type Trainer,
} from '../types';
import {
  buildGenericUpiUrl,
  buildStaffPaymentUrl,
  defaultStaffPaymentProfile,
  isUpiAppMethod,
  mapMethodToSalaryMode,
  readStaffPaymentProfiles,
  resolveStaffGender,
  STAFF_PAYMENT_METHODS,
  writeStaffPaymentProfiles,
  type StaffPaymentMethod,
  type StaffPaymentProfile,
} from '../lib/staffPaymentStore';
import {
  buildPaySlipWhatsAppMessage,
  buildWhatsAppUrl,
  calculatePTCommission,
  calculateTrainerPayroll,
  compressQrCodeFile,
  downloadOrShareQrImage,
  formatINR,
  formatMonthLabel,
  formatShortDate,
  getCurrentMonthISO,
  getTodayISO,
  isValidIndianPhone,
  sanitizePhone,
} from '../lib/utils';
import { ConfirmDeleteDrawer, Drawer, FullPageProfile, inputClass, labelClass } from './ui/Primitives';
import { BACK_PRIORITY, useTabHistory } from '../lib/backButtonManager';
import { AttendanceCalendar, AttendanceSegmentedControl } from './AttendanceCalendar';

type CleanStaffTab = 'staff' | 'attendance' | 'pt' | 'history';
type ProfileSection = 'salary' | 'payment' | 'attendance' | 'history' | 'pt';

const STAFF_TABS: { key: CleanStaffTab; label: string }[] = [
  { key: 'staff', label: 'Staff' },
  { key: 'attendance', label: 'Present' },
  { key: 'pt', label: 'PT' },
  { key: 'history', label: 'History' },
];

function formatWeekdayDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function StaffAvatar({
  gender,
  size = 44,
}: {
  gender: MemberGender;
  size?: number;
}) {
  const isFemale = gender === 'female';
  return (
    <div
      style={{ width: size, height: size }}
      className={`rounded-full shrink-0 flex items-center justify-center overflow-hidden border ${
        isFemale
          ? 'bg-[#2B1F2E] border-[#F472B6]/30 text-[#F9A8D4]'
          : 'bg-[#1D2736] border-[#38BDF8]/30 text-[#93C5FD]'
      }`}
      aria-hidden="true"
    >
      {isFemale ? (
        <svg viewBox="0 0 40 40" className="w-full h-full">
          <path
            d="M11.5 18.5c0-6.2 3.8-10.2 8.5-10.2s8.5 4 8.5 10.2v4.5c0 1.3-.9 2.4-2.1 2.6-.7-2.6-2.9-4.6-6.4-4.6s-5.7 2-6.4 4.6c-1.2-.2-2.1-1.3-2.1-2.6v-4.5z"
            fill="currentColor"
            opacity="0.4"
          />
          <circle cx="20" cy="17.2" r="5.5" fill="currentColor" />
          <path
            d="M10.5 34.5c.8-5.4 4.8-8.6 9.5-8.6s8.7 3.2 9.5 8.6"
            fill="currentColor"
          />
        </svg>
      ) : (
        <svg viewBox="0 0 40 40" className="w-full h-full">
          <circle cx="20" cy="16.5" r="6" fill="currentColor" />
          <path
            d="M9.5 34.5c1-5.8 5.2-9 10.5-9s9.5 3.2 10.5 9"
            fill="currentColor"
          />
        </svg>
      )}
    </div>
  );
}

/** Reusable clean dropdown accordion panel */
function DropdownSection({
  title,
  meta,
  icon: Icon,
  open,
  onToggle,
  children,
}: {
  title: string;
  meta?: string;
  icon: typeof Wallet;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-[#0F1115] border border-[#252A35] rounded-2xl">
      <button
        type="button"
        onClick={onToggle}
        className="w-full px-4 py-3.5 flex items-center justify-between gap-2 text-left rounded-2xl hover:bg-white/[0.02] transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Icon className="w-4 h-4 text-[#A3E635] shrink-0" />
          <span className="text-xs font-bold text-[#F4F5F7] uppercase tracking-wide truncate">
            {title}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {meta && (
            <span className="text-[11px] font-mono font-semibold text-zinc-400 tabular-nums">
              {meta}
            </span>
          )}
          <ChevronDown
            className={`w-4 h-4 text-zinc-400 transition-transform duration-150 ${
              open ? 'rotate-180 text-[#A3E635]' : ''
            }`}
          />
        </div>
      </button>
      {open && (
        <div className="px-4 pb-4 pt-2 border-t border-[#252A35] space-y-3">
          {children}
        </div>
      )}
    </div>
  );
}

export function StaffView() {
  const {
    trainers,
    attendance,
    ptAssignments,
    salaryPayments,
    gymProfile,
    saveTrainer,
    deleteTrainer,
    setAttendanceStatus,
    savePTAssignment,
    deletePTAssignment,
    recordSalaryPayment,
    deleteSalaryPayment,
    showToast,
  } = useGym();

  const { tab, setTab } = useTabHistory<CleanStaffTab>('staff', {
    active: true,
    priority: BACK_PRIORITY.PANEL_SUBTAB,
    rootTab: 'staff',
  });
  const [search, setSearch] = useState('');
  const [selectedDate, setSelectedDate] = useState(getTodayISO());
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthISO());
  const [calendarDate, setCalendarDate] = useState(getTodayISO());
  const [profileCalendarDate, setProfileCalendarDate] = useState(getTodayISO());

  // Separate dropdown state inside Attendance (Present) tab
  const [openAttHistoryIds, setOpenAttHistoryIds] = useState<Record<string, boolean>>({});
  const [globalAttHistoryOpen, setGlobalAttHistoryOpen] = useState(false);

  // Per-staff payment profiles (method, UPI ID, payment phone, bank details, QR code)
  const [paymentProfiles, setPaymentProfiles] = useState<Record<string, StaffPaymentProfile>>(
    () => readStaffPaymentProfiles(),
  );

  // Selected staff profile page & separate collapsible sections
  const [selectedTrainer, setSelectedTrainer] = useState<Trainer | null>(null);
  const [deleteTrainerTarget, setDeleteTrainerTarget] = useState<Trainer | null>(null);
  const [openProfileSections, setOpenProfileSections] = useState<Record<ProfileSection, boolean>>({
    salary: true,
    payment: false,
    attendance: false,
    history: false,
    pt: false,
  });
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Add / Edit trainer drawer
  const [trainerDrawerOpen, setTrainerDrawerOpen] = useState(false);
  const [editingTrainer, setEditingTrainer] = useState<Trainer | null>(null);
  const [tGender, setTGender] = useState<MemberGender>('male');
  const [tName, setTName] = useState('');
  const [tPhone, setTPhone] = useState('');
  const [tRole, setTRole] = useState('Floor Trainer');
  const [tSalary, setTSalary] = useState('15000');
  const [tWorkDays, setTWorkDays] = useState('26');
  const [tJoinDate, setTJoinDate] = useState(getTodayISO());
  const [tMethod, setTMethod] = useState<StaffPaymentMethod>('PhonePe');
  const [tUpiId, setTUpiId] = useState('');
  const [tPayPhone, setTPayPhone] = useState('');
  const [tBankDetails, setTBankDetails] = useState('');
  const [tQrUrl, setTQrUrl] = useState('');
  const qrInputRef = useRef<HTMLInputElement | null>(null);

  // PT drawer
  const [ptDrawerOpen, setPtDrawerOpen] = useState(false);
  const [editingPt, setEditingPt] = useState<PTAssignment | null>(null);
  const [ptTrainerId, setPtTrainerId] = useState('');
  const [ptClient, setPtClient] = useState('');
  const [ptFee, setPtFee] = useState('8000');
  const [ptCommType, setPtCommType] = useState<CommissionType>('percent');
  const [ptCommValue, setPtCommValue] = useState('30');
  const [ptSessions, setPtSessions] = useState('12');

  // Salary payout & direct redirect drawer
  const [payoutTarget, setPayoutTarget] = useState<Trainer | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payKind, setPayKind] = useState<SalaryPaymentKind>('Settlement');
  const [payMethod, setPayMethod] = useState<StaffPaymentMethod>('PhonePe');
  const [payUpiDraft, setPayUpiDraft] = useState('');
  const [payDate, setPayDate] = useState(getTodayISO());
  const [payNotes, setPayNotes] = useState('');
  const [redirectTriggered, setRedirectTriggered] = useState(false);

  const toggleProfileSection = (section: ProfileSection) => {
    setOpenProfileSections((prev) => ({ ...prev, [section]: !prev[section] }));
  };

  const toggleAttHistoryRow = (trainerId: string) => {
    setOpenAttHistoryIds((prev) => ({ ...prev, [trainerId]: !prev[trainerId] }));
  };

  const getProfile = (t: Trainer): StaffPaymentProfile =>
    paymentProfiles[t.id] || defaultStaffPaymentProfile(t);

  const persistProfile = (trainerId: string, profile: StaffPaymentProfile) => {
    setPaymentProfiles((prev) => {
      const next = { ...prev, [trainerId]: profile };
      writeStaffPaymentProfiles(next);
      return next;
    });
  };

  const handleCopy = async (label: string, value: string, key: string) => {
    if (!value.trim()) return;
    try {
      await navigator.clipboard.writeText(value.trim());
      setCopiedKey(key);
      showToast(`${label} copied.`);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      showToast(`Could not copy ${label}.`, 'warning');
    }
  };

  const handleQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressQrCodeFile(file);
      if (compressed.length > SCHEMA_LIMITS.QR_CODE_URL_MAX) {
        showToast('QR image is too large. Try cropping closer to the QR code.', 'warning');
        return;
      }
      setTQrUrl(compressed);
      showToast('QR code attached. Save staff to apply.');
    } catch {
      showToast('Could not read that QR image file.', 'error');
    }
  };

  const handleDownloadQr = async (trainer: Trainer, qrUrl: string) => {
    try {
      const outcome = await downloadOrShareQrImage(qrUrl, `${trainer.name}-Salary`);
      showToast(outcome === 'shared' ? 'QR ready to share.' : 'Staff QR downloaded.');
    } catch {
      showToast('Could not download QR image.', 'error');
    }
  };

  const openProfile = (t: Trainer) => {
    setSelectedTrainer(t);
    setOpenProfileSections({
      salary: true,
      payment: false,
      attendance: false,
      history: false,
      pt: false,
    });
  };

  const openAddTrainer = () => {
    setEditingTrainer(null);
    setTGender('male');
    setTName('');
    setTPhone('');
    setTRole('Floor Trainer');
    setTSalary('15000');
    setTWorkDays('26');
    setTJoinDate(getTodayISO());
    setTMethod('PhonePe');
    setTUpiId('');
    setTPayPhone('');
    setTBankDetails('');
    setTQrUrl('');
    setTrainerDrawerOpen(true);
  };

  const openEditTrainer = (t: Trainer) => {
    const prof = getProfile(t);
    setEditingTrainer(t);
    setTGender(resolveStaffGender(t, prof));
    setTName(t.name);
    setTPhone(t.phone);
    setTRole(t.role);
    setTSalary(String(t.baseSalary));
    setTWorkDays(String(t.workingDaysPerMonth));
    setTJoinDate(t.joiningDate);
    setTMethod(prof.preferredMethod);
    setTUpiId(prof.upiId);
    setTPayPhone(prof.paymentPhone || t.phone);
    setTBankDetails(prof.bankDetails);
    setTQrUrl(prof.qrCodeUrl);
    setTrainerDrawerOpen(true);
  };

  const handleSaveTrainer = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = sanitizePhone(tPhone);
    if (!tName.trim()) {
      showToast('Enter staff member name.', 'warning');
      return;
    }
    if (!isValidIndianPhone(cleanPhone)) {
      showToast('Enter a valid 10-digit Indian phone number.', 'warning');
      return;
    }
    const cleanPayPhone = sanitizePhone(tPayPhone);
    if (cleanPayPhone && !isValidIndianPhone(cleanPayPhone)) {
      showToast('Enter a valid 10-digit payment phone number or leave empty.', 'warning');
      return;
    }

    try {
      const saved = await saveTrainer(
        {
          name: tName.trim().slice(0, SCHEMA_LIMITS.NAME_MAX),
          phone: cleanPhone,
          role: tRole.trim().slice(0, SCHEMA_LIMITS.ROLE_MAX) || 'Trainer',
          baseSalary: Math.max(0, Number(tSalary) || 0),
          workingDaysPerMonth: Math.max(1, Math.min(31, Number(tWorkDays) || 26)),
          joiningDate: tJoinDate,
        },
        editingTrainer?.id,
      );

      persistProfile(saved.id, {
        trainerId: saved.id,
        gender: tGender,
        preferredMethod: tMethod,
        upiId: tUpiId.trim(),
        paymentPhone: cleanPayPhone,
        bankDetails: tBankDetails.trim(),
        qrCodeUrl: tQrUrl.trim(),
      });

      setTrainerDrawerOpen(false);
    } catch {
      // Exact Firestore error is already shown visibly by GymContext toast; keep drawer open
    }
  };

  const openAddPT = () => {
    if (trainers.length === 0) {
      showToast('Add a staff member first.', 'warning');
      return;
    }
    setEditingPt(null);
    setPtTrainerId(trainers[0].id);
    setPtClient('');
    setPtFee('8000');
    setPtCommType('percent');
    setPtCommValue('30');
    setPtSessions('12');
    setPtDrawerOpen(true);
  };

  const openEditPT = (p: PTAssignment) => {
    setEditingPt(p);
    setPtTrainerId(p.trainerId);
    setPtClient(p.clientName);
    setPtFee(String(p.ptFee));
    setPtCommType(p.commissionType);
    setPtCommValue(String(p.commissionValue));
    setPtSessions(String(p.sessionsCount));
    setPtDrawerOpen(true);
  };

  const handleSavePT = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ptClient.trim()) {
      showToast('Enter client name.', 'warning');
      return;
    }
    try {
      await savePTAssignment(
        {
          trainerId: ptTrainerId,
          clientName: ptClient.trim().slice(0, SCHEMA_LIMITS.NAME_MAX),
          month: selectedMonth,
          ptFee: Math.max(0, Number(ptFee) || 0),
          commissionType: ptCommType,
          commissionValue: Math.max(0, Number(ptCommValue) || 0),
          sessionsCount: Math.max(1, Number(ptSessions) || 1),
        },
        editingPt?.id,
      );
      setPtDrawerOpen(false);
    } catch {
      // Exact Firestore error is already shown visibly by GymContext toast; keep drawer open
    }
  };

  const launchPaymentApp = (url: string, appLabel: string) => {
    // Allow only safe UPI intent schemes
    if (
      !url.startsWith('upi://') &&
      !url.startsWith('phonepe://') &&
      !url.startsWith('tez://') &&
      !url.startsWith('paytmmp://')
    ) {
      return;
    }
    setRedirectTriggered(true);
    showToast(`Redirecting to ${appLabel} to pay...`);
    // Native anchor click triggers external UPI apps reliably on mobile browsers/WebViews
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  };

  const openPayoutDrawer = (t: Trainer, suggestedAmount: number) => {
    const prof = getProfile(t);
    setPayoutTarget(t);
    setPayAmount(suggestedAmount > 0 ? String(Math.round(suggestedAmount)) : '');
    setPayKind(suggestedAmount > 0 ? 'Settlement' : 'Advance');
    setPayMethod(prof.preferredMethod || 'PhonePe');
    setPayUpiDraft(prof.upiId || '');
    setPayDate(getTodayISO());
    setPayNotes('');
    setRedirectTriggered(false);
  };

  const handlePayAndRedirect = () => {
    if (!payoutTarget || !payoutProfile) return;
    const amt = Math.round(Number(payAmount) || 0);
    if (amt <= 0) {
      showToast('Enter a valid amount greater than ₹0 first.', 'warning');
      return;
    }
    const cleanUpi = payUpiDraft.trim();
    if (!cleanUpi || !cleanUpi.includes('@')) {
      showToast('Enter a valid UPI ID (e.g. 9876543210@ybl) to open ' + payMethod + '.', 'warning');
      return;
    }
    // Persist the UPI ID & preferred method so future payouts are 1-tap
    if (cleanUpi !== payoutProfile.upiId || payMethod !== payoutProfile.preferredMethod) {
      persistProfile(payoutTarget.id, {
        ...payoutProfile,
        preferredMethod: payMethod,
        upiId: cleanUpi,
      });
    }
    const url = buildStaffPaymentUrl(
      payMethod,
      cleanUpi,
      payoutTarget.name,
      amt,
      `${payKind} ${formatMonthLabel(selectedMonth)}`,
    );
    if (url) {
      launchPaymentApp(url, payMethod);
    }
  };

  const handleRecordSalary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutTarget) return;
    const amt = Math.round(Number(payAmount) || 0);
    if (amt <= 0) {
      showToast('Enter a payment amount greater than ₹0.', 'warning');
      return;
    }

    const rawNote = payNotes.trim();
    const methodSuffix =
      payMethod === 'GPay' || payMethod === 'PhonePe' || payMethod === 'Paytm'
        ? `via ${payMethod}`
        : '';
    const finalNote = methodSuffix
      ? rawNote
        ? rawNote.toLowerCase().includes(payMethod.toLowerCase())
          ? rawNote
          : `${rawNote} (${methodSuffix})`
        : `Paid ${methodSuffix}`
      : rawNote;

    try {
      await recordSalaryPayment({
        trainerId: payoutTarget.id,
        trainerName: payoutTarget.name,
        month: selectedMonth,
        date: payDate,
        amount: amt,
        paymentMode: mapMethodToSalaryMode(payMethod),
        kind: payKind,
        notes: finalNote.slice(0, SCHEMA_LIMITS.SHORT_NOTES_MAX),
      });
      setRedirectTriggered(false);
      setPayoutTarget(null);
    } catch {
      // Exact Firestore error is already shown visibly by GymContext toast; keep drawer open
    }
  };

  const getTrainerPayments = (trainerId: string): SalaryPayment[] =>
    salaryPayments
      .filter((s) => s.trainerId === trainerId)
      .sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));

  const getTrainerMonthAttendance = (trainer: Trainer, month: string) =>
    attendance
      .filter(
        (a) =>
          a.trainerId === trainer.id &&
          a.month === month &&
          a.date >= trainer.joiningDate,
      )
      .sort((a, b) => b.date.localeCompare(a.date));

  const getTrainerMonthPT = (trainerId: string, month: string) =>
    ptAssignments.filter((p) => p.trainerId === trainerId && p.month === month);

  const sortedAllSalaryPayments = useMemo(
    () => [...salaryPayments].sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id)),
    [salaryPayments],
  );

  const filteredTrainers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trainers.filter((t) => {
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.role.toLowerCase().includes(q) ||
        t.phone.includes(q)
      );
    });
  }, [search, trainers]);

  const monthPT = useMemo(
    () => ptAssignments.filter((p) => p.month === selectedMonth),
    [ptAssignments, selectedMonth],
  );

  const monthAllAttendance = useMemo(
    () =>
      attendance
        .filter((a) => a.month === selectedMonth)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [attendance, selectedMonth],
  );

  const selectedDayAttendanceCounts = useMemo(() => {
    let p = 0;
    let h = 0;
    let a = 0;
    for (const t of trainers) {
      if (selectedDate < t.joiningDate) continue;
      const rec = attendance.find((x) => x.trainerId === t.id && x.date === selectedDate);
      if (rec?.status === 'Present') p += 1;
      else if (rec?.status === 'Half-Day') h += 1;
      else if (rec?.status === 'Absent') a += 1;
    }
    return { p, h, a };
  }, [attendance, selectedDate, trainers]);

  const getAttForDate = (trainerId: string, date = selectedDate): AttendanceStatus | null => {
    const rec = attendance.find((a) => a.trainerId === trainerId && a.date === date);
    return rec ? rec.status : null;
  };

  const trainerNameById = (id: string) =>
    trainers.find((t) => t.id === id)?.name || 'Unknown';

  const liveSelectedTrainer = selectedTrainer
    ? trainers.find((t) => t.id === selectedTrainer.id) || null
    : null;

  const payoutProfile = payoutTarget ? getProfile(payoutTarget) : null;
  const payoutNumericAmount = Math.max(0, Math.round(Number(payAmount) || 0));
  const activePayUpi = (payUpiDraft || payoutProfile?.upiId || '').trim();
  const payoutHasValidUpi = Boolean(activePayUpi && activePayUpi.includes('@'));
  const payoutRedirectUrl =
    payoutTarget && payoutHasValidUpi
      ? buildStaffPaymentUrl(
          payMethod,
          activePayUpi,
          payoutTarget.name,
          payoutNumericAmount,
          `${payKind} ${formatMonthLabel(selectedMonth)}`,
        )
      : null;
  const payoutFallbackUpiUrl =
    payoutTarget && payoutHasValidUpi && payMethod !== 'UPI' && isUpiAppMethod(payMethod)
      ? buildGenericUpiUrl(
          activePayUpi,
          payoutTarget.name,
          payoutNumericAmount,
          `${payKind} ${formatMonthLabel(selectedMonth)}`,
        )
      : null;
  const payoutPhoneSeed = sanitizePhone(payoutProfile?.paymentPhone || payoutTarget?.phone || '');

  const allTimePaidTotal = useMemo(
    () => salaryPayments.reduce((sum, s) => sum + s.amount, 0),
    [salaryPayments],
  );

  return (
    <div className="space-y-3.5">
      {/* Clean Search + Add Row (matching Members tab) */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search staff name, role or phone"
            className="w-full min-h-[46px] rounded-xl gym-card pl-10 pr-9 text-sm text-[#F4F5F7] placeholder:text-zinc-500 focus:outline-none focus:border-[#A3E635]"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="w-7 h-7 rounded-lg text-zinc-400 hover:text-zinc-100 absolute right-2 top-1/2 -translate-y-1/2 flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={openAddTrainer}
          className="min-h-[46px] px-4 rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] active:scale-[0.98] text-[#0F1115] font-bold text-sm flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-all"
        >
          <Plus className="w-4 h-4" />
          Add
        </button>
      </div>

      {/* 4 Clean Sub-Tabs */}
      <div className="grid grid-cols-4 gap-1 bg-[#181B22] border border-[#252A35] p-1 rounded-xl">
        {STAFF_TABS.map((item) => {
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`min-h-[38px] px-1 rounded-lg text-xs font-semibold transition-colors truncate ${
                active
                  ? 'bg-[#A3E635] text-[#0F1115] font-bold'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Empty State */}
      {trainers.length === 0 ? (
        <div className="gym-card rounded-2xl p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-[#252A35] text-zinc-400 mx-auto flex items-center justify-center">
            <UserCheck className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-[#F4F5F7]">No staff added yet</p>
          <p className="text-xs text-zinc-400 max-w-xs mx-auto">
            Add staff members to save their PhonePe/GPay UPI &amp; QR code, track daily attendance with history, and pay salaries directly.
          </p>
          <button
            type="button"
            onClick={openAddTrainer}
            className="min-h-[44px] px-5 rounded-xl bg-[#A3E635] text-[#0F1115] text-sm font-bold hover:bg-[#b5ee52] transition-colors"
          >
            + Add Your First Staff
          </button>
        </div>
      ) : (
        <>
          {/* TAB 1: CLEAN AVATAR + NAME STAFF DIRECTORY */}
          {tab === 'staff' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
              {filteredTrainers.length === 0 ? (
                <div className="lg:col-span-2 gym-card rounded-2xl p-6 text-center text-sm text-zinc-400">
                  No staff match your search.
                </div>
              ) : (
                filteredTrainers.map((t) => {
                  const prof = getProfile(t);
                  const gender = resolveStaffGender(t, prof);
                  const summary = calculateTrainerPayroll(
                    t,
                    selectedMonth,
                    attendance,
                    ptAssignments,
                    salaryPayments,
                  );
                  const hasPayable = summary.netPayable > 0;

                  return (
                    <div
                      key={t.id}
                      className="gym-card rounded-2xl px-3.5 py-3 flex items-center gap-3 transition-colors hover:border-[#3A4252]"
                    >
                      <button
                        type="button"
                        onClick={() => openProfile(t)}
                        className="flex-1 min-w-0 flex items-center gap-3 text-left active:opacity-80"
                      >
                        <StaffAvatar gender={gender} size={44} />
                        <div className="min-w-0 flex-1">
                          <h3 className="text-[15px] font-bold text-[#F4F5F7] truncate">
                            {t.name}
                          </h3>
                          <p className="text-xs mt-0.5 truncate tabular-nums">
                            <span className="text-zinc-400">{t.role}</span>
                            {hasPayable && (
                              <>
                                <span className="text-zinc-600 mx-1.5">·</span>
                                <span className="font-mono font-semibold text-[#F59E0B]">
                                  Due {formatINR(summary.netPayable)}
                                </span>
                              </>
                            )}
                            {!hasPayable && summary.advancesPaid > 0 && (
                              <>
                                <span className="text-zinc-600 mx-1.5">·</span>
                                <span className="font-semibold text-[#22C55E]">Paid</span>
                              </>
                            )}
                          </p>
                        </div>
                      </button>

                      {hasPayable ? (
                        <button
                          type="button"
                          onClick={() => openPayoutDrawer(t, summary.netPayable)}
                          className="min-h-[38px] px-3 rounded-xl bg-[#A3E635]/15 hover:bg-[#A3E635]/25 border border-[#A3E635]/35 text-[#A3E635] text-xs font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors"
                        >
                          <Wallet className="w-3.5 h-3.5" />
                          Pay
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openProfile(t)}
                          aria-label={`Open ${t.name} profile`}
                          className="min-h-[38px] min-w-[34px] rounded-xl text-zinc-500 hover:text-zinc-200 flex items-center justify-center shrink-0 transition-colors"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* TAB 2: PRESENT / ATTENDANCE (LINE-BY-LINE STAFF + REDESIGNED CONTROLS + CALENDAR HISTORY) */}
          {tab === 'attendance' && (
            <div className="space-y-3">
              {/* Compact Date Row + Live Summary */}
              <div className="gym-card rounded-2xl px-4 py-3 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <CalendarDays className="w-4 h-4 text-[#A3E635] shrink-0" />
                    <span className="text-sm font-bold text-[#F4F5F7] truncate">
                      {formatWeekdayDate(selectedDate)}
                    </span>
                  </div>
                  <input
                    id="att-date"
                    type="date"
                    aria-label="Attendance date"
                    value={selectedDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedDate(val);
                      setCalendarDate(val);
                      if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
                        setSelectedMonth(val.slice(0, 7));
                      }
                    }}
                    className="bg-[#0F1115] border border-[#2A2F3A] rounded-xl px-2.5 min-h-[38px] text-xs font-mono text-[#F4F5F7] focus:outline-none focus:border-[#A3E635]"
                  />
                </div>
                <div className="flex items-center gap-3 text-[11px] font-semibold tabular-nums">
                  <span className="text-[#22C55E]">Present: {selectedDayAttendanceCounts.p}</span>
                  <span className="text-zinc-600">·</span>
                  <span className="text-[#F59E0B]">Half: {selectedDayAttendanceCounts.h}</span>
                  <span className="text-zinc-600">·</span>
                  <span className="text-[#EF4444]">Absent: {selectedDayAttendanceCounts.a}</span>
                </div>
              </div>

              {/* Clean Line-by-Line Roll Call (No nested scroll traps) */}
              <div className="gym-card rounded-2xl divide-y divide-[#252A35]">
                {filteredTrainers.length === 0 ? (
                  <p className="p-6 text-center text-sm text-zinc-400">
                    No staff match your search.
                  </p>
                ) : (
                  filteredTrainers.map((t) => {
                    const prof = getProfile(t);
                    const current = getAttForDate(t.id);
                    const beforeJoining = selectedDate < t.joiningDate;
                    const monthLogs = getTrainerMonthAttendance(t, selectedMonth);
                    const isOpen = Boolean(openAttHistoryIds[t.id]);

                    return (
                      <div key={t.id} className="px-3 py-3 space-y-2.5">
                        {/* Single Clean Line: Avatar + Name on Left, Present / Half / Absent on Right */}
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => toggleAttHistoryRow(t.id)}
                            className="flex items-center gap-2 min-w-0 flex-1 text-left"
                          >
                            <StaffAvatar gender={resolveStaffGender(t, prof)} size={34} />
                            <div className="min-w-0">
                              <p className="text-[13px] sm:text-sm font-bold text-[#F4F5F7] truncate">
                                {t.name}
                              </p>
                              <p className="text-[10.5px] text-zinc-400 flex items-center gap-0.5 tabular-nums whitespace-nowrap">
                                <span>{monthLogs.length}d calendar</span>
                                <ChevronDown
                                  className={`w-3 h-3 transition-transform ${
                                    isOpen ? 'rotate-180 text-[#A3E635]' : 'text-zinc-500'
                                  }`}
                                />
                              </p>
                            </div>
                          </button>

                          {beforeJoining ? (
                            <span className="text-[11px] text-zinc-500 shrink-0 font-medium">
                              Not joined
                            </span>
                          ) : (
                            <AttendanceSegmentedControl
                              value={current}
                              onChange={(next) => void setAttendanceStatus(t.id, selectedDate, next)}
                              staffName={t.name}
                              size="compact"
                            />
                          )}
                        </div>

                        {/* Expandable Per-Staff Calendar Attendance History Dropdown */}
                        {isOpen && (
                          <div className="rounded-xl bg-[#0F1115] border border-[#252A35] p-3">
                            <AttendanceCalendar
                              mode="single"
                              month={selectedMonth}
                              onMonthChange={setSelectedMonth}
                              selectedDate={calendarDate}
                              onSelectDate={setCalendarDate}
                              records={attendance}
                              trainers={trainers}
                              salaryPayments={salaryPayments}
                              ptAssignments={ptAssignments}
                              activeTrainer={t}
                              onSetAttendance={(tid, date, status) =>
                                void setAttendanceStatus(tid, date, status)
                              }
                            />
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Separate Global Full Present History Calendar Dropdown */}
              <div className="gym-card rounded-2xl">
                <button
                  type="button"
                  onClick={() => setGlobalAttHistoryOpen((v) => !v)}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-2 text-left rounded-2xl hover:bg-white/[0.02] transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CalendarDays className="w-4 h-4 text-[#A3E635] shrink-0" />
                    <span className="text-xs font-bold text-[#F4F5F7] uppercase tracking-wide truncate">
                      Full Present History ({formatMonthLabel(selectedMonth)})
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                      {monthAllAttendance.length} logs
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-zinc-400 transition-transform ${
                        globalAttHistoryOpen ? 'rotate-180 text-[#A3E635]' : ''
                      }`}
                    />
                  </div>
                </button>

                {globalAttHistoryOpen && (
                  <div className="px-3.5 pb-4 pt-3 border-t border-[#252A35]">
                    <AttendanceCalendar
                      mode="all"
                      month={selectedMonth}
                      onMonthChange={setSelectedMonth}
                      selectedDate={calendarDate}
                      onSelectDate={setCalendarDate}
                      records={attendance}
                      trainers={trainers}
                      salaryPayments={salaryPayments}
                      ptAssignments={ptAssignments}
                      onSetAttendance={(tid, date, status) =>
                        void setAttendanceStatus(tid, date, status)
                      }
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: PT & COMMISSIONS */}
          {tab === 'pt' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3 gym-card rounded-2xl p-3.5">
                <input
                  type="month"
                  aria-label="Commission month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="bg-[#0F1115] border border-[#2A2F3A] rounded-xl px-3 min-h-[40px] text-xs font-mono text-[#F4F5F7] focus:outline-none focus:border-[#A3E635]"
                />
                <button
                  type="button"
                  onClick={openAddPT}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0F1115] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Assign PT
                </button>
              </div>

              {monthPT.length === 0 ? (
                <div className="gym-card rounded-2xl p-6 text-center space-y-2">
                  <Dumbbell className="w-5 h-5 text-zinc-500 mx-auto" />
                  <p className="text-sm font-semibold text-[#F4F5F7]">
                    No PT clients for {formatMonthLabel(selectedMonth)}
                  </p>
                  <p className="text-xs text-zinc-400">
                    Assign a client to automatically add trainer commission to their salary.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {monthPT.map((pt) => {
                    const earned = calculatePTCommission(pt);
                    return (
                      <article
                        key={pt.id}
                        className="gym-card rounded-2xl p-4 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-[#F4F5F7] truncate">
                            {pt.clientName}
                          </h3>
                          <p className="text-xs text-zinc-400 mt-0.5 truncate">
                            {trainerNameById(pt.trainerId)} · {pt.sessionsCount} sessions
                          </p>
                          <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                            Fee {formatINR(pt.ptFee)} ·{' '}
                            {pt.commissionType === 'percent'
                              ? `${pt.commissionValue}%`
                              : `${formatINR(pt.commissionValue)}/session`}
                          </p>
                        </div>
                        <div className="text-right shrink-0 flex flex-col items-end gap-1.5">
                          <span className="font-mono text-base font-bold text-[#A3E635] tabular-nums">
                            +{formatINR(earned)}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditPT(pt)}
                              aria-label={`Edit PT for ${pt.clientName}`}
                              className="p-2 rounded-lg bg-[#252A35] text-zinc-300 hover:text-white"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void deletePTAssignment(pt.id)}
                              aria-label={`Delete PT for ${pt.clientName}`}
                              className="p-2 rounded-lg bg-[#252A35] text-[#EF4444] hover:bg-[#EF4444]/20"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: ALL-TIME SALARY PAYMENT HISTORY */}
          {tab === 'history' && (
            <section className="gym-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Receipt className="w-4 h-4 text-[#A3E635] shrink-0" />
                  <h3 className="text-sm font-bold text-[#F4F5F7] truncate">
                    All Salary Payments ({sortedAllSalaryPayments.length})
                  </h3>
                </div>
                <span className="font-mono text-sm font-bold text-[#22C55E] tabular-nums shrink-0">
                  {formatINR(allTimePaidTotal)}
                </span>
              </div>

              {sortedAllSalaryPayments.length === 0 ? (
                <p className="text-xs text-zinc-400 py-6 text-center">
                  No salary payments recorded yet. Open any staff member to pay and save history.
                </p>
              ) : (
                <div className="divide-y divide-[#252A35]">
                  {sortedAllSalaryPayments.map((s) => (
                    <div key={s.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-[#F4F5F7] truncate">
                            {s.trainerName}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-[#252A35] text-[10px] font-semibold text-zinc-300 shrink-0">
                            {s.kind}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-400 mt-0.5 tabular-nums truncate">
                          {formatShortDate(s.date)} · {s.paymentMode} · {formatMonthLabel(s.month)}
                          {s.notes ? ` · ${s.notes}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-sm font-bold text-[#22C55E] tabular-nums">
                          {formatINR(s.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => void deleteSalaryPayment(s.id)}
                          aria-label="Delete salary record"
                          className="p-2 text-zinc-500 hover:text-[#EF4444]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* FULL STAFF PROFILE PAGE (Clean full-screen profile with separate dropdown sections) */}
      <FullPageProfile
        open={Boolean(liveSelectedTrainer)}
        onClose={() => setSelectedTrainer(null)}
        title={liveSelectedTrainer?.name || 'Staff Profile'}
        subtitle={liveSelectedTrainer ? `${liveSelectedTrainer.role} · +91 ${liveSelectedTrainer.phone}` : ''}
        headerRight={
          liveSelectedTrainer && (
            <>
              <a
                href={`tel:+91${liveSelectedTrainer.phone}`}
                aria-label="Call staff"
                className="min-w-[40px] min-h-[40px] rounded-xl bg-white/6 border border-white/10 text-[#A3E635] flex items-center justify-center"
              >
                <Phone className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={() => openEditTrainer(liveSelectedTrainer)}
                aria-label="Edit staff"
                className="min-w-[40px] min-h-[40px] rounded-xl bg-white/6 border border-white/10 text-zinc-100 flex items-center justify-center"
              >
                <Pencil className="w-4 h-4" />
              </button>
            </>
          )
        }
        footer={
          liveSelectedTrainer && (() => {
            const summary = calculateTrainerPayroll(
              liveSelectedTrainer,
              selectedMonth,
              attendance,
              ptAssignments,
              salaryPayments,
            );
            const slipUrl = buildWhatsAppUrl(
              liveSelectedTrainer.phone,
              buildPaySlipWhatsAppMessage(liveSelectedTrainer, selectedMonth, summary, gymProfile),
            );
            return (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => openPayoutDrawer(liveSelectedTrainer, summary.netPayable)}
                  className="min-h-[48px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0F1115] text-sm font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Wallet className="w-4 h-4" />
                  Pay Salary
                </button>
                <a
                  href={slipUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[48px] rounded-xl bg-[#252A35] hover:bg-[#2F3543] text-[#22C55E] text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" />
                  Pay Slip
                </a>
              </div>
            );
          })()
        }
      >
        {liveSelectedTrainer && (() => {
          const prof = getProfile(liveSelectedTrainer);
          const gender = resolveStaffGender(liveSelectedTrainer, prof);
          const summary = calculateTrainerPayroll(
            liveSelectedTrainer,
            selectedMonth,
            attendance,
            ptAssignments,
            salaryPayments,
          );
          const history = getTrainerPayments(liveSelectedTrainer.id);
          const monthAtt = getTrainerMonthAttendance(liveSelectedTrainer, selectedMonth);
          const monthPTs = getTrainerMonthPT(liveSelectedTrainer.id, selectedMonth);
          const totalAllTimePaid = history.reduce((sum, s) => sum + s.amount, 0);
          const directPayUrl = buildStaffPaymentUrl(
            prof.preferredMethod,
            prof.upiId,
            liveSelectedTrainer.name,
            summary.netPayable > 0 ? summary.netPayable : 0,
            `Salary ${formatMonthLabel(selectedMonth)}`,
          );

          return (
            <div className="space-y-3.5">
              {/* Hero Summary Card */}
              <section className="gym-card rounded-2xl p-5 flex items-center gap-4">
                <StaffAvatar gender={gender} size={64} />
                <div className="min-w-0 flex-1">
                  <h2 className="text-xl font-extrabold text-[#F4F5F7] truncate">
                    {liveSelectedTrainer.name}
                  </h2>
                  <p className="text-xs text-zinc-400 mt-1 tabular-nums">
                    <span className="font-semibold text-[#A3E635]">{liveSelectedTrainer.role}</span>
                    <span className="mx-1.5 text-zinc-600">·</span>
                    <span>{prof.preferredMethod}</span>
                    <span className="mx-1.5 text-zinc-600">·</span>
                    <span className={summary.netPayable > 0 ? 'font-mono font-semibold text-[#F59E0B]' : 'font-semibold text-[#22C55E]'}>
                      {summary.netPayable > 0 ? `Due ${formatINR(summary.netPayable)}` : 'All Paid'}
                    </span>
                  </p>
                </div>
              </section>

              {/* Separate Dropdown 1: Salary Summary */}
              <DropdownSection
                title="Salary Summary"
                meta={summary.netPayable > 0 ? `Due ${formatINR(summary.netPayable)}` : 'Paid'}
                icon={Wallet}
                open={openProfileSections.salary}
                onToggle={() => toggleProfileSection('salary')}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-zinc-400">Month</span>
                  <input
                    type="month"
                    aria-label="Staff payroll month"
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                    className="bg-[#181B22] border border-[#2A2F3A] rounded-lg px-2.5 py-1 text-[11px] font-mono text-[#F4F5F7] focus:outline-none focus:border-[#A3E635]"
                  />
                </div>

                {summary.netPayable > 0 && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#F59E0B]/12 border border-[#F59E0B]/30">
                    <span className="text-xs font-semibold text-[#F59E0B]">Net Payable</span>
                    <span className="font-mono text-sm font-extrabold text-[#F59E0B] tabular-nums">
                      {formatINR(summary.netPayable)}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                  <div>
                    <p className="text-zinc-400">Base Earned</p>
                    <p className="font-mono font-bold text-[#F4F5F7] mt-0.5">
                      {formatINR(summary.baseEarned)}
                    </p>
                  </div>
                  <div className="text-center">
                    <p className="text-zinc-400">PT Comm.</p>
                    <p className="font-mono font-bold text-[#22C55E] mt-0.5">
                      +{formatINR(summary.ptCommission)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-zinc-400">Paid/Adv.</p>
                    <p className="font-mono font-bold text-[#F59E0B] mt-0.5">
                      -{formatINR(summary.advancesPaid)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#252A35] text-xs tabular-nums text-zinc-400">
                  <span>Base: {formatINR(liveSelectedTrainer.baseSalary)} / {liveSelectedTrainer.workingDaysPerMonth}d</span>
                  <span>P:{summary.presentDays} · HD:{summary.halfDays} · A:{summary.absentDays}</span>
                </div>
              </DropdownSection>

              {/* Separate Dropdown 2: Payment Method & QR Code */}
              <DropdownSection
                title="Payment Method & QR"
                meta={prof.preferredMethod}
                icon={QrCode}
                open={openProfileSections.payment}
                onToggle={() => toggleProfileSection('payment')}
              >
                <div className="flex items-start gap-3">
                  {prof.qrCodeUrl ? (
                    <div className="space-y-1.5 shrink-0">
                      <div className="w-24 h-24 rounded-xl bg-white p-1.5 border border-white/15 overflow-hidden">
                        <img
                          src={prof.qrCodeUrl}
                          alt={`${liveSelectedTrainer.name} payment QR`}
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDownloadQr(liveSelectedTrainer, prof.qrCodeUrl)}
                        className="w-full min-h-[28px] px-1.5 rounded-lg bg-[#252A35] text-[10px] font-semibold text-zinc-200 flex items-center justify-center gap-1"
                      >
                        <Download className="w-3 h-3" />
                        Save QR
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openEditTrainer(liveSelectedTrainer)}
                      className="w-20 h-20 rounded-xl bg-[#181B22] border border-dashed border-[#3A4252] text-zinc-500 hover:text-[#A3E635] flex flex-col items-center justify-center gap-1 shrink-0"
                    >
                      <QrCode className="w-5 h-5" />
                      <span className="text-[10px] font-semibold">Add QR</span>
                    </button>
                  )}

                  <div className="flex-1 min-w-0 space-y-2 text-xs">
                    {prof.upiId ? (
                      <div className="flex items-center justify-between gap-2 bg-[#181B22] rounded-lg px-2.5 py-1.5">
                        <span className="font-mono text-[11px] text-[#A3E635] truncate">
                          {prof.upiId}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopy('UPI ID', prof.upiId, 'prof-upi')}
                          className="text-zinc-400 hover:text-white shrink-0"
                        >
                          {copiedKey === 'prof-upi' ? (
                            <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    ) : (
                      <p className="text-[11px] text-[#F59E0B]">
                        Add UPI ID in Edit to enable direct {prof.preferredMethod} redirect.
                      </p>
                    )}

                    {prof.paymentPhone && (
                      <p className="text-[11px] text-zinc-400 font-mono tabular-nums">
                        Phone: +91 {prof.paymentPhone}
                      </p>
                    )}

                    {prof.bankDetails && (
                      <div className="flex items-start justify-between gap-2 bg-[#181B22] rounded-lg px-2.5 py-1.5">
                        <span className="text-[11px] text-zinc-300 break-words">
                          {prof.bankDetails}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopy('Bank details', prof.bankDetails, 'prof-bank')}
                          className="text-zinc-400 hover:text-white shrink-0"
                        >
                          {copiedKey === 'prof-bank' ? (
                            <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {directPayUrl && (
                  <button
                    type="button"
                    onClick={() => launchPaymentApp(directPayUrl, prof.preferredMethod)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#22C55E] hover:bg-[#16a34a] text-[#0F1115] text-xs font-extrabold flex items-center justify-center gap-2 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Direct Pay in {prof.preferredMethod}
                    {summary.netPayable > 0 ? ` (${formatINR(summary.netPayable)})` : ''}
                  </button>
                )}
              </DropdownSection>

              {/* Separate Dropdown 3: Calendar Attendance History */}
              <DropdownSection
                title="Attendance History"
                meta={`${monthAtt.length}d`}
                icon={CalendarDays}
                open={openProfileSections.attendance}
                onToggle={() => toggleProfileSection('attendance')}
              >
                <AttendanceCalendar
                  mode="single"
                  month={selectedMonth}
                  onMonthChange={setSelectedMonth}
                  selectedDate={profileCalendarDate}
                  onSelectDate={setProfileCalendarDate}
                  records={attendance}
                  trainers={trainers}
                  salaryPayments={salaryPayments}
                  ptAssignments={ptAssignments}
                  activeTrainer={liveSelectedTrainer}
                  onSetAttendance={(tid, date, status) =>
                    void setAttendanceStatus(tid, date, status)
                  }
                />
              </DropdownSection>

              {/* Separate Dropdown 4: Payment History (fluid scroll inside drawer, no nested trap) */}
              <DropdownSection
                title="Payment History"
                meta={history.length > 0 ? `${history.length} · ${formatINR(totalAllTimePaid)}` : '0'}
                icon={Receipt}
                open={openProfileSections.history}
                onToggle={() => toggleProfileSection('history')}
              >
                {history.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-1">No salary payments recorded yet.</p>
                ) : (
                  <div className="divide-y divide-[#252A35]">
                    {history.map((s) => (
                      <div
                        key={s.id}
                        className="py-2.5 first:pt-1 last:pb-0.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-bold text-[#22C55E] tabular-nums">
                              {formatINR(s.amount)}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-[#252A35] text-[10px] font-semibold text-zinc-300">
                              {s.kind}
                            </span>
                            <span className="text-[10px] text-zinc-400">{s.paymentMode}</span>
                          </div>
                          <p className="text-[11px] text-zinc-400 mt-0.5 truncate tabular-nums">
                            {formatShortDate(s.date)} · {formatMonthLabel(s.month)}
                            {s.notes ? ` · ${s.notes}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void deleteSalaryPayment(s.id)}
                          aria-label="Delete salary entry"
                          className="p-1.5 text-zinc-500 hover:text-[#EF4444] shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </DropdownSection>

              {/* Separate Dropdown 5: PT & Commissions */}
              {monthPTs.length > 0 && (
                <DropdownSection
                  title="PT & Commissions"
                  meta={`${monthPTs.length}`}
                  icon={Dumbbell}
                  open={openProfileSections.pt}
                  onToggle={() => toggleProfileSection('pt')}
                >
                  <div className="divide-y divide-[#252A35]">
                    {monthPTs.map((p) => (
                      <div
                        key={p.id}
                        className="py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#F4F5F7] truncate">{p.clientName}</p>
                          <p className="text-[11px] text-zinc-400">
                            {p.sessionsCount} sessions · Fee {formatINR(p.ptFee)}
                          </p>
                        </div>
                        <span className="font-mono font-bold text-[#A3E635] tabular-nums shrink-0">
                          +{formatINR(calculatePTCommission(p))}
                        </span>
                      </div>
                    ))}
                  </div>
                </DropdownSection>
              )}

              <button
                type="button"
                onClick={() => setDeleteTrainerTarget(liveSelectedTrainer)}
                className="w-full min-h-[44px] rounded-xl text-[#EF4444] hover:bg-[#EF4444]/10 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Staff Member
              </button>
            </div>
          );
        })()}
      </FullPageProfile>

      {/* Add / Edit Staff Drawer */}
      <Drawer
        open={trainerDrawerOpen}
        onClose={() => setTrainerDrawerOpen(false)}
        title={editingTrainer ? 'Edit Staff & Payment' : 'Add Staff Member'}
        subtitle="Save preferred UPI app & QR for direct payouts"
        footer={
          <div className="flex items-center gap-2.5">
            {editingTrainer && (
              <button
                type="button"
                onClick={() => setDeleteTrainerTarget(editingTrainer)}
                aria-label="Delete staff member"
                className="min-h-[46px] min-w-[46px] rounded-xl bg-[#EF4444]/15 hover:bg-[#EF4444]/25 text-[#EF4444] flex items-center justify-center shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="submit"
              form="trainer-form"
              className="flex-1 min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0F1115] font-bold text-sm"
            >
              {editingTrainer ? 'Save Changes' : 'Add Staff'}
            </button>
          </div>
        }
      >
        <form id="trainer-form" onSubmit={handleSaveTrainer} className="space-y-4">
          <div>
            <span className={labelClass}>Profile Avatar</span>
            <div className="grid grid-cols-2 gap-2">
              {(['male', 'female'] as MemberGender[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setTGender(g)}
                  className={`min-h-[50px] px-3 py-2 rounded-xl flex items-center gap-2.5 border transition-colors ${
                    tGender === g
                      ? 'bg-[#252A35] border-[#A3E635] text-[#F4F5F7]'
                      : 'bg-[#0F1115] border-[#2A2F3A] text-zinc-400'
                  }`}
                >
                  <StaffAvatar gender={g} size={32} />
                  <span className="text-xs font-bold capitalize">{g}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className={labelClass} htmlFor="trn-name">
              Full Name
            </label>
            <input
              id="trn-name"
              type="text"
              required
              value={tName}
              onChange={(e) => setTName(e.target.value)}
              placeholder="e.g., Karan Mehta"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass} htmlFor="trn-phone">
                Mobile (10 digits)
              </label>
              <input
                id="trn-phone"
                type="tel"
                inputMode="numeric"
                required
                maxLength={10}
                value={tPhone}
                onChange={(e) => setTPhone(sanitizePhone(e.target.value))}
                placeholder="9911002233"
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="trn-role">
                Role
              </label>
              <input
                id="trn-role"
                type="text"
                required
                value={tRole}
                onChange={(e) => setTRole(e.target.value)}
                placeholder="Floor Trainer"
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass} htmlFor="trn-salary">
                Monthly Salary (₹)
              </label>
              <input
                id="trn-salary"
                type="number"
                inputMode="numeric"
                min={0}
                required
                value={tSalary}
                onChange={(e) => setTSalary(e.target.value)}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="trn-days">
                Working Days / Mo
              </label>
              <input
                id="trn-days"
                type="number"
                inputMode="numeric"
                min={1}
                max={31}
                required
                value={tWorkDays}
                onChange={(e) => setTWorkDays(e.target.value)}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
          </div>

          <div>
            <label className={labelClass} htmlFor="trn-join">
              Joining Date
            </label>
            <input
              id="trn-join"
              type="date"
              required
              value={tJoinDate}
              onChange={(e) => setTJoinDate(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="pt-3 border-t border-[#252A35] space-y-3.5">
            <div className="flex items-center gap-2">
              <QrCode className="w-4 h-4 text-[#A3E635]" />
              <span className="text-xs font-bold text-[#F4F5F7] uppercase tracking-wide">
                Salary Payment Method &amp; QR
              </span>
            </div>

            <div>
              <label className={labelClass} htmlFor="trn-pay-method">
                Preferred Payment Method
              </label>
              <select
                id="trn-pay-method"
                value={tMethod}
                onChange={(e) => setTMethod(e.target.value as StaffPaymentMethod)}
                className={inputClass}
              >
                {STAFF_PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClass} htmlFor="trn-upi">
                  Staff UPI ID (for direct pay)
                </label>
                <input
                  id="trn-upi"
                  type="text"
                  value={tUpiId}
                  onChange={(e) => setTUpiId(e.target.value)}
                  placeholder="name@ybl / name@okaxis"
                  className={`${inputClass} font-mono`}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="trn-pay-phone">
                  Payment Phone (GPay/PhonePe)
                </label>
                <input
                  id="trn-pay-phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={tPayPhone}
                  onChange={(e) => setTPayPhone(sanitizePhone(e.target.value))}
                  placeholder="9911002233"
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
            </div>

            <div>
              <label className={labelClass} htmlFor="trn-bank">
                Bank Account / IFSC (optional)
              </label>
              <input
                id="trn-bank"
                type="text"
                value={tBankDetails}
                onChange={(e) => setTBankDetails(e.target.value)}
                placeholder="HDFC A/C 1234567890 · IFSC HDFC0001234"
                className={inputClass}
              />
            </div>

            <div className="flex items-start gap-3">
              <div className="w-20 h-20 rounded-xl bg-white p-1 shrink-0 border border-white/15 flex items-center justify-center overflow-hidden">
                {tQrUrl ? (
                  <img src={tQrUrl} alt="Staff QR" className="w-full h-full object-contain" />
                ) : (
                  <QrCode className="w-8 h-8 text-zinc-400" />
                )}
              </div>
              <div className="flex-1 min-w-0 space-y-2">
                <input
                  ref={qrInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleQrUpload}
                  className="hidden"
                />
                <p className="text-xs font-semibold text-zinc-200">Payment QR Code</p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => qrInputRef.current?.click()}
                    className="min-h-[36px] px-3 rounded-xl bg-[#252A35] hover:bg-[#2F3543] text-xs font-semibold text-zinc-100 flex items-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#A3E635]" />
                    {tQrUrl ? 'Change QR' : 'Upload QR'}
                  </button>
                  {tQrUrl && (
                    <button
                      type="button"
                      onClick={() => setTQrUrl('')}
                      className="min-h-[36px] px-2.5 rounded-xl text-xs font-semibold text-[#EF4444] hover:bg-[#EF4444]/10"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </form>
      </Drawer>

      {/* PT Assignment Drawer */}
      <Drawer
        open={ptDrawerOpen}
        onClose={() => setPtDrawerOpen(false)}
        title={editingPt ? 'Edit PT Assignment' : 'Assign PT Client'}
        subtitle={formatMonthLabel(selectedMonth)}
        footer={
          <button
            type="submit"
            form="pt-form"
            className="w-full min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0F1115] font-bold text-sm"
          >
            Save PT Commission
          </button>
        }
      >
        <form id="pt-form" onSubmit={handleSavePT} className="space-y-4">
          <div>
            <label className={labelClass} htmlFor="pt-trainer">
              Staff Member
            </label>
            <select
              id="pt-trainer"
              value={ptTrainerId}
              onChange={(e) => setPtTrainerId(e.target.value)}
              className={inputClass}
            >
              {trainers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.role})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="pt-client">
              Client Name
            </label>
            <input
              id="pt-client"
              type="text"
              required
              value={ptClient}
              onChange={(e) => setPtClient(e.target.value)}
              placeholder="e.g., Rohan Sharma"
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass} htmlFor="pt-fee">
                PT Fee Collected (₹)
              </label>
              <input
                id="pt-fee"
                type="number"
                inputMode="numeric"
                min={0}
                required
                value={ptFee}
                onChange={(e) => setPtFee(e.target.value)}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="pt-sessions">
                Sessions
              </label>
              <input
                id="pt-sessions"
                type="number"
                inputMode="numeric"
                min={1}
                required
                value={ptSessions}
                onChange={(e) => setPtSessions(e.target.value)}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
          </div>
          <div>
            <span className={labelClass}>Commission Type</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPtCommType('percent')}
                className={`min-h-[42px] rounded-xl text-xs font-semibold ${
                  ptCommType === 'percent'
                    ? 'bg-[#A3E635] text-[#0F1115]'
                    : 'bg-[#0F1115] border border-[#2A2F3A] text-zinc-300'
                }`}
              >
                Percentage (%)
              </button>
              <button
                type="button"
                onClick={() => setPtCommType('fixed')}
                className={`min-h-[42px] rounded-xl text-xs font-semibold ${
                  ptCommType === 'fixed'
                    ? 'bg-[#A3E635] text-[#0F1115]'
                    : 'bg-[#0F1115] border border-[#2A2F3A] text-zinc-300'
                }`}
              >
                Fixed / Session (₹)
              </button>
            </div>
          </div>
          <div>
            <label className={labelClass} htmlFor="pt-val">
              {ptCommType === 'percent' ? 'Commission Share (%)' : 'Amount per Session (₹)'}
            </label>
            <input
              id="pt-val"
              type="number"
              inputMode="decimal"
              min={0}
              required
              value={ptCommValue}
              onChange={(e) => setPtCommValue(e.target.value)}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
        </form>
      </Drawer>

      {/* PAY & REDIRECT SALARY DRAWER */}
      <Drawer
        open={Boolean(payoutTarget)}
        onClose={() => {
          setRedirectTriggered(false);
          setPayoutTarget(null);
        }}
        title="Pay Salary"
        subtitle={payoutTarget ? `${payoutTarget.name} · ${formatMonthLabel(selectedMonth)}` : ''}
        footer={
          isUpiAppMethod(payMethod) ? (
            !redirectTriggered ? (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handlePayAndRedirect}
                  className="w-full min-h-[48px] rounded-xl bg-[#22C55E] hover:bg-[#16a34a] active:scale-[0.98] text-[#0F1115] font-extrabold text-sm flex items-center justify-center gap-2 transition-all"
                >
                  <ExternalLink className="w-4 h-4" />
                  Pay {payoutNumericAmount > 0 ? formatINR(payoutNumericAmount) : ''} via {payMethod}
                </button>
                <button
                  type="submit"
                  form="salary-pay-form"
                  className="w-full py-1.5 text-[11px] font-semibold text-zinc-400 hover:text-zinc-200 transition-colors"
                >
                  Already paid externally? Record manually
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <button
                  type="submit"
                  form="salary-pay-form"
                  className="w-full min-h-[48px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0F1115] font-extrabold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <Check className="w-4 h-4" />
                  Payment Done — Save to History
                </button>
                {payoutRedirectUrl && (
                  <button
                    type="button"
                    onClick={() => launchPaymentApp(payoutRedirectUrl, payMethod)}
                    className="w-full min-h-[40px] rounded-xl bg-[#252A35] hover:bg-[#2F3543] text-[#22C55E] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Retry Open {payMethod}
                  </button>
                )}
              </div>
            )
          ) : (
            <button
              type="submit"
              form="salary-pay-form"
              className="w-full min-h-[48px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0F1115] font-bold text-sm"
            >
              Save Payment to History
            </button>
          )
        }
      >
        {payoutTarget && payoutProfile && (
          <form id="salary-pay-form" onSubmit={handleRecordSalary} className="space-y-4">
            {redirectTriggered && isUpiAppMethod(payMethod) && (
              <div className="rounded-xl bg-[#F59E0B]/12 border border-[#F59E0B]/35 px-3.5 py-3 text-xs text-[#F59E0B] font-semibold space-y-1">
                <p>Waiting for payment in {payMethod}...</p>
                <p className="text-[11px] text-zinc-300 font-normal">
                  Complete your transfer in {payMethod}, then come back and tap <strong>Payment Done — Save to History</strong>. Nothing is marked paid automatically.
                </p>
              </div>
            )}

            <div>
              <label className={labelClass} htmlFor="sal-amt">
                Amount to Pay (₹)
              </label>
              <input
                id="sal-amt"
                type="number"
                inputMode="numeric"
                min={1}
                required
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className={`${inputClass} font-mono text-base font-bold tabular-nums`}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass} htmlFor="sal-method-select">
                  Payment Method
                </label>
                <select
                  id="sal-method-select"
                  value={payMethod}
                  onChange={(e) => {
                    setPayMethod(e.target.value as StaffPaymentMethod);
                    setRedirectTriggered(false);
                  }}
                  className={inputClass}
                >
                  {STAFF_PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass} htmlFor="sal-kind-select">
                  Type
                </label>
                <select
                  id="sal-kind-select"
                  value={payKind}
                  onChange={(e) => setPayKind(e.target.value as SalaryPaymentKind)}
                  className={inputClass}
                >
                  <option value="Settlement">Settlement</option>
                  <option value="Advance">Advance</option>
                </select>
              </div>
            </div>

            {isUpiAppMethod(payMethod) && (
              <div className="rounded-2xl bg-[#0F1115] border border-[#252A35] p-3.5 space-y-3">
                <div className="flex items-start gap-3">
                  {payoutProfile.qrCodeUrl && (
                    <div className="w-16 h-16 rounded-lg bg-white p-1 shrink-0 overflow-hidden">
                      <img
                        src={payoutProfile.qrCodeUrl}
                        alt="Staff QR"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  )}
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <label htmlFor="sal-upi-input" className="block text-[11px] font-semibold text-zinc-300">
                      Staff UPI ID (redirects to {payMethod})
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        id="sal-upi-input"
                        type="text"
                        value={payUpiDraft}
                        onChange={(e) => {
                          setPayUpiDraft(e.target.value);
                          setRedirectTriggered(false);
                        }}
                        placeholder={
                          payoutPhoneSeed ? `${payoutPhoneSeed}@ybl` : 'name@ybl / name@okaxis'
                        }
                        className="flex-1 min-w-0 min-h-[40px] rounded-xl bg-[#181B22] border border-[#2A2F3A] px-3 text-xs font-mono text-[#A3E635] placeholder:text-zinc-500 focus:outline-none focus:border-[#A3E635]"
                      />
                      {payoutHasValidUpi && (
                        <button
                          type="button"
                          onClick={() => void handleCopy('UPI ID', activePayUpi, 'pay-upi')}
                          aria-label="Copy UPI ID"
                          className="min-h-[40px] min-w-[38px] rounded-xl bg-[#181B22] border border-[#2A2F3A] text-zinc-400 hover:text-white flex items-center justify-center shrink-0"
                        >
                          {copiedKey === 'pay-upi' ? (
                            <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* 1-tap UPI Handle Chips built from Staff Phone */}
                {payoutPhoneSeed.length === 10 && !payoutHasValidUpi && (
                  <div className="space-y-1">
                    <p className="text-[10px] text-zinc-400">Quick fill from phone:</p>
                    <div className="flex flex-wrap gap-1.5">
                      {['@ybl', '@ibl', '@okaxis', '@oksbi', '@paytm'].map((handle) => (
                        <button
                          key={handle}
                          type="button"
                          onClick={() => setPayUpiDraft(`${payoutPhoneSeed}${handle}`)}
                          className="px-2.5 py-1 rounded-lg bg-[#181B22] border border-[#2A2F3A] hover:border-[#A3E635] text-[10px] font-mono font-semibold text-zinc-200 transition-colors"
                        >
                          {payoutPhoneSeed.slice(-4)}{handle}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 text-[10px] text-zinc-400">
                  <span>Opens {payMethod} on mobile to pay securely.</span>
                  {payoutFallbackUpiUrl && (
                    <a
                      href={payoutFallbackUpiUrl}
                      onClick={() => setRedirectTriggered(true)}
                      className="font-semibold text-[#A3E635] hover:underline whitespace-nowrap shrink-0"
                    >
                      Any UPI app
                    </a>
                  )}
                </div>
              </div>
            )}

            {payMethod === 'Bank Transfer' && (
              <div className="rounded-2xl bg-[#0F1115] border border-[#252A35] p-3.5 text-xs space-y-1.5">
                <p className="font-bold text-zinc-200">Bank Account Details</p>
                {payoutProfile.bankDetails ? (
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-zinc-300 break-words">{payoutProfile.bankDetails}</span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy('Bank details', payoutProfile.bankDetails, 'pay-bank')
                      }
                      className="min-h-[28px] px-2.5 rounded-lg bg-[#252A35] text-zinc-100 text-[11px] font-semibold shrink-0"
                    >
                      {copiedKey === 'pay-bank' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-zinc-400">
                    No bank account saved yet. Transfer via your banking app, then record it below.
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass} htmlFor="sal-date">
                  Date
                </label>
                <input
                  id="sal-date"
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="sal-notes">
                  Note (optional)
                </label>
                <input
                  id="sal-notes"
                  type="text"
                  maxLength={SCHEMA_LIMITS.SHORT_NOTES_MAX}
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Ref #..."
                  className={inputClass}
                />
              </div>
            </div>
          </form>
        )}
      </Drawer>

      <ConfirmDeleteDrawer
        open={Boolean(deleteTrainerTarget)}
        onClose={() => setDeleteTrainerTarget(null)}
        onConfirm={async () => {
          if (!deleteTrainerTarget) return;
          const id = deleteTrainerTarget.id;
          await deleteTrainer(id);
          setDeleteTrainerTarget(null);
          setTrainerDrawerOpen(false);
          if (selectedTrainer?.id === id) setSelectedTrainer(null);
        }}
        title="Delete Staff Member?"
        targetName={deleteTrainerTarget ? `${deleteTrainerTarget.name} · ${deleteTrainerTarget.role}` : ''}
        description="This will permanently remove this staff member along with their saved payment details. This action cannot be undone."
        confirmLabel="Delete Staff"
      />
    </div>
  );
}
