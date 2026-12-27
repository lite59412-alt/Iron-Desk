import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Building2,
  ChevronDown,
  Cloud,
  Crown,
  LogOut,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import { useGym } from '../contexts/GymContext';
import { useSubscription } from '../contexts/SubscriptionContext';
import { CURRENT_APP_VERSION, formatVersionBadge } from '../lib/appVersion';
import { getPrimaryPlanPrice } from '../lib/subscriptionStore';
import { BACK_PRIORITY, useTabHistory } from '../lib/backButtonManager';
import {
  DEFAULT_GYM_LOGO_PATH,
  SCHEMA_LIMITS,
  type CustomPlan,
  type PlanTemplate,
  type TemplateCategory,
} from '../types';
import {
  buildWhatsAppUrl,
  compressLogoFile,
  compressQrCodeFile,
  formatDurationLabel,
  formatINR,
  formatShortDate,
  isValidIndianPhone,
  sanitizePhone,
} from '../lib/utils';
import { Drawer, GymLogo, inputClass, labelClass } from './ui/Primitives';

type SettingsKey = 'branding' | 'payment' | 'subscription' | 'cloud';

function SettingsDropdown({
  title,
  meta,
  icon: Icon,
  iconColor = 'text-[#A3E635]',
  open,
  onToggle,
  sectionRef,
  children,
}: {
  title: string;
  meta?: string;
  icon: typeof Building2;
  iconColor?: string;
  open: boolean;
  onToggle: () => void;
  sectionRef?: React.RefObject<HTMLElement | null>;
  children: React.ReactNode;
}) {
  return (
    <section
      ref={sectionRef}
      className="gym-card rounded-2xl scroll-mt-20"
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="w-full px-4 py-4 flex items-center justify-between gap-3 text-left rounded-2xl hover:bg-white/[0.02] transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#0F1115] border border-[#252A35] flex items-center justify-center shrink-0">
            <Icon className={`w-4 h-4 ${iconColor}`} />
          </div>
          <span className="text-sm font-bold text-[#F4F5F7] truncate">{title}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {meta && (
            <span className="text-xs text-zinc-400 truncate max-w-[130px] tabular-nums">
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
        <div className="px-4 pb-5 pt-3 border-t border-[#252A35] space-y-4">
          {children}
        </div>
      )}
    </section>
  );
}

interface ToolsViewProps {
  onOpenAuth: () => void;
  sectionTrigger?: { section: 'templates' | 'memberships' | 'settings'; focusPayment?: boolean; key: number } | null;
}

export function ToolsView({ onOpenAuth, sectionTrigger }: ToolsViewProps) {
  const {
    templates,
    membershipPlans,
    members,
    gymProfile,
    user,
    storageMode,
    updateGymProfile,
    saveTemplate,
    deleteTemplate,
    saveMembershipPlan,
    deleteMembershipPlan,
    signOut,
    showToast,
  } = useGym();
  const {
    appConfig,
    currentGym,
    ownerEmail,
    subscriptionHealth,
    unreadNoticesCount,
    isFirebaseAdminEmail,
    openNoticesDrawer,
    openPaywallPreview,
    openAdminPanel,
    logoutOwner,
    latestAppVersion,
    isUpdateAvailable,
    checkingForUpdates,
    checkForUpdates,
  } = useSubscription();

  const { tab: section, setTab: setSection } = useTabHistory<
    'templates' | 'memberships' | 'settings'
  >('templates', {
    active: true,
    priority: BACK_PRIORITY.PANEL_SUBTAB,
    rootTab: 'templates',
  });
  const [planFilter, setPlanFilter] = useState<'All' | TemplateCategory>('All');
  const [openTplIds, setOpenTplIds] = useState<Record<string, boolean>>({});
  const [openPlanIds, setOpenPlanIds] = useState<Record<string, boolean>>({});
  const [openSettings, setOpenSettings] = useState<Record<SettingsKey, boolean>>({
    branding: false,
    payment: false,
    subscription: false,
    cloud: false,
  });

  const toggleTplRow = (id: string) =>
    setOpenTplIds((prev) => ({ ...prev, [id]: !prev[id] }));

  const togglePlanRow = (id: string) =>
    setOpenPlanIds((prev) => ({ ...prev, [id]: !prev[id] }));

  const toggleSetting = (key: SettingsKey) =>
    setOpenSettings((prev) => ({ ...prev, [key]: !prev[key] }));

  // Manage Custom Membership Plans drawer
  const [mpDrawerOpen, setMpDrawerOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<CustomPlan | null>(null);
  const [mpName, setMpName] = useState('');
  const [mpDurationUnit, setMpDurationUnit] = useState<'days' | 'months'>('days');
  const [mpDurationValue, setMpDurationValue] = useState('30');
  const [mpPrice, setMpPrice] = useState('1800');
  const [mpTag, setMpTag] = useState('');
  const [mpDesc, setMpDesc] = useState('');
  const [savingMp, setSavingMp] = useState(false);

  // Send plan drawer
  const [sendTarget, setSendTarget] = useState<PlanTemplate | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [manualPhone, setManualPhone] = useState('');

  // Edit / Create template drawer
  const [tplDrawerOpen, setTplDrawerOpen] = useState(false);
  const [editingTpl, setEditingTpl] = useState<PlanTemplate | null>(null);
  const [tplTitle, setTplTitle] = useState('');
  const [tplCategory, setTplCategory] = useState<TemplateCategory>('Workout');
  const [tplGoal, setTplGoal] = useState('General Fitness');
  const [tplContent, setTplContent] = useState('');

  // Gym branding & payment details form
  const [gymName, setGymName] = useState(gymProfile.gymName);
  const [tagline, setTagline] = useState(gymProfile.tagline);
  const [address, setAddress] = useState(gymProfile.address);
  const [ownerPhone, setOwnerPhone] = useState(gymProfile.ownerPhone);
  const [upiId, setUpiId] = useState(gymProfile.upiId);
  const [paymentPhone, setPaymentPhone] = useState(gymProfile.paymentPhone || '');
  const [qrCodeUrl, setQrCodeUrl] = useState(gymProfile.qrCodeUrl || '');
  const [logoUrl, setLogoUrl] = useState(gymProfile.logoUrl);
  const [savingBrand, setSavingBrand] = useState(false);
  const [savingPayment, setSavingPayment] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const qrInputRef = useRef<HTMLInputElement | null>(null);
  const paymentCardRef = useRef<HTMLElement | null>(null);

  const syncSettingsFields = () => {
    setGymName(gymProfile.gymName);
    setTagline(gymProfile.tagline);
    setAddress(gymProfile.address);
    setOwnerPhone(gymProfile.ownerPhone);
    setUpiId(gymProfile.upiId);
    setPaymentPhone(gymProfile.paymentPhone || '');
    setQrCodeUrl(gymProfile.qrCodeUrl || '');
    setLogoUrl(gymProfile.logoUrl);
  };

  useEffect(() => {
    if (!sectionTrigger) return;
    if (sectionTrigger.section === 'settings') {
      syncSettingsFields();
    }
    setSection(sectionTrigger.section);
    if (sectionTrigger.section === 'settings' && sectionTrigger.focusPayment) {
      setOpenSettings((prev) => ({ ...prev, payment: true }));
      window.setTimeout(() => {
        paymentCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionTrigger?.key]);

  const visibleTemplates = templates.filter((t) =>
    planFilter === 'All' ? true : t.category === planFilter,
  );

  const openEditTemplate = (t: PlanTemplate) => {
    setEditingTpl(t);
    setTplTitle(t.title);
    setTplCategory(t.category);
    setTplGoal(t.goal);
    setTplContent(t.content);
    setTplDrawerOpen(true);
  };

  const openNewTemplate = () => {
    setEditingTpl(null);
    setTplTitle('');
    setTplCategory('Workout');
    setTplGoal('General Fitness');
    setTplContent('');
    setTplDrawerOpen(true);
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplTitle.trim() || !tplContent.trim()) {
      showToast('Enter both title and plan content.', 'warning');
      return;
    }
    try {
      await saveTemplate(
        {
          title: tplTitle.trim().slice(0, SCHEMA_LIMITS.TEMPLATE_TITLE_MAX),
          category: tplCategory,
          goal: tplGoal.trim().slice(0, SCHEMA_LIMITS.TEMPLATE_GOAL_MAX) || 'General Fitness',
          content: tplContent.trim().slice(0, SCHEMA_LIMITS.TEMPLATE_CONTENT_MAX),
          isCustom: true,
        },
        editingTpl?.id,
      );
      setTplDrawerOpen(false);
    } catch {
      // Exact Firestore error is already shown visibly by GymContext toast; keep drawer open
    }
  };

  const openNewMembershipPlan = () => {
    setEditingPlan(null);
    setMpName('');
    setMpDurationUnit('days');
    setMpDurationValue('30');
    setMpPrice('1500');
    setMpTag('');
    setMpDesc('');
    setMpDrawerOpen(true);
  };

  const openEditMembershipPlan = (plan: CustomPlan) => {
    setEditingPlan(plan);
    setMpName(plan.name);
    if (plan.durationDays >= 30 && plan.durationDays % 30 === 0) {
      setMpDurationUnit('months');
      setMpDurationValue(String(plan.durationDays / 30));
    } else {
      setMpDurationUnit('days');
      setMpDurationValue(String(plan.durationDays));
    }
    setMpPrice(String(plan.price));
    setMpTag(plan.tag);
    setMpDesc(plan.description);
    setMpDrawerOpen(true);
  };

  const computedDurationDays = (() => {
    const raw = Math.max(0, Number(mpDurationValue) || 0);
    const days = mpDurationUnit === 'months' ? Math.round(raw * 30) : Math.round(raw);
    return Math.min(1825, days);
  })();

  const handleSaveMembershipPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = mpName.trim().slice(0, SCHEMA_LIMITS.PLAN_NAME_MAX);
    if (!cleanName) {
      showToast('Enter a plan name.', 'warning');
      return;
    }
    if (computedDurationDays < 1) {
      showToast('Duration must be at least 1 day.', 'warning');
      return;
    }
    const priceNum = Math.round(Number(mpPrice));
    if (!Number.isFinite(priceNum) || priceNum < 0 || priceNum > 1000000) {
      showToast('Enter a valid price between ₹0 and ₹10,00,000.', 'warning');
      return;
    }

    setSavingMp(true);
    try {
      await saveMembershipPlan(
        {
          name: cleanName,
          durationDays: computedDurationDays,
          price: priceNum,
          tag: mpTag.trim().slice(0, SCHEMA_LIMITS.PLAN_TAG_MAX),
          description: mpDesc.trim().slice(0, SCHEMA_LIMITS.PLAN_DESC_MAX),
        },
        editingPlan?.id,
      );
      setMpDrawerOpen(false);
    } catch {
      // Exact Firestore error is already shown visibly by GymContext toast; keep drawer open
    } finally {
      setSavingMp(false);
    }
  };

  const countMembersOnPlan = (planName: string) =>
    members.filter((m) => m.plan.trim().toLowerCase() === planName.trim().toLowerCase()).length;

  const activePhoneForSend = (() => {
    if (selectedMemberId) {
      const m = members.find((x) => x.id === selectedMemberId);
      if (m) return m.phone;
    }
    return sanitizePhone(manualPhone);
  })();

  const activeRecipientName = (() => {
    if (selectedMemberId) {
      const m = members.find((x) => x.id === selectedMemberId);
      if (m) return m.name;
    }
    return 'Member';
  })();

  const planWhatsAppMessage = (tpl: PlanTemplate) =>
    `Hi ${activeRecipientName}, here is your *${tpl.title}* (${tpl.category}) plan from *${gymProfile.gymName || 'My Fitness Club'}*:\n\n${tpl.content}\n\nStay consistent & Stay Fit!`;

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressLogoFile(file);
      if (compressed.length > SCHEMA_LIMITS.LOGO_URL_MAX) {
        showToast('Logo image is too large. Try a simpler image.', 'warning');
        return;
      }
      setLogoUrl(compressed);
      showToast('Logo loaded. Tap Save Branding to apply.');
    } catch {
      showToast('Could not process that image file.', 'error');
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
      setQrCodeUrl(compressed);
      showToast('QR code loaded. Tap Save Payment Details to apply.');
    } catch {
      showToast('Could not process that QR image file.', 'error');
    }
  };

  const handleSavePaymentDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPayPhone = sanitizePhone(paymentPhone);
    if (cleanPayPhone && !isValidIndianPhone(cleanPayPhone)) {
      showToast('Enter a valid 10-digit Payment Phone Number or leave empty.', 'warning');
      return;
    }
    if (qrCodeUrl.length > SCHEMA_LIMITS.QR_CODE_URL_MAX) {
      showToast('QR image is too large. Try uploading a clearer image.', 'warning');
      return;
    }
    setSavingPayment(true);
    try {
      await updateGymProfile({
        upiId: upiId.trim().slice(0, SCHEMA_LIMITS.UPI_ID_MAX),
        paymentPhone: cleanPayPhone,
        qrCodeUrl: qrCodeUrl.trim(),
      });
    } finally {
      setSavingPayment(false);
    }
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gymName.trim()) {
      showToast('Gym Name cannot be empty.', 'warning');
      return;
    }
    setSavingBrand(true);
    try {
      await updateGymProfile({
        gymName: gymName.trim().slice(0, SCHEMA_LIMITS.GYM_NAME_MAX),
        tagline: tagline.trim().slice(0, SCHEMA_LIMITS.TAGLINE_MAX),
        address: address.trim().slice(0, SCHEMA_LIMITS.ADDRESS_MAX),
        ownerPhone: sanitizePhone(ownerPhone),
        upiId: upiId.trim().slice(0, SCHEMA_LIMITS.UPI_ID_MAX),
        paymentPhone: sanitizePhone(paymentPhone),
        qrCodeUrl: qrCodeUrl.trim(),
        logoUrl: logoUrl.trim().slice(0, SCHEMA_LIMITS.LOGO_URL_MAX),
      });
    } finally {
      setSavingBrand(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Main Section Toggle */}
      <div className="grid grid-cols-3 gap-1 gym-card p-1 rounded-xl">
        <button
          type="button"
          onClick={() => setSection('templates')}
          className={`min-h-[42px] px-2 rounded-lg text-[11px] sm:text-xs font-bold whitespace-nowrap transition-colors ${
            section === 'templates'
              ? 'bg-[#A3E635] text-[#0F1115]'
              : 'text-zinc-400 hover:text-zinc-100'
          }`}
        >
          Workouts & Diet
        </button>
        <button
          type="button"
          onClick={() => setSection('memberships')}
          className={`min-h-[42px] px-2 rounded-lg text-[11px] sm:text-xs font-bold whitespace-nowrap transition-colors ${
            section === 'memberships'
              ? 'bg-[#A3E635] text-[#0F1115]'
              : 'text-zinc-400 hover:text-zinc-100'
          }`}
        >
          Manage Plans
        </button>
        <button
          type="button"
          onClick={() => {
            syncSettingsFields();
            setSection('settings');
          }}
          className={`min-h-[42px] px-2 rounded-lg text-[11px] sm:text-xs font-bold whitespace-nowrap transition-colors ${
            section === 'settings'
              ? 'bg-[#A3E635] text-[#0F1115]'
              : 'text-zinc-400 hover:text-zinc-100'
          }`}
        >
          Settings
        </button>
      </div>

      {/* SECTION 1: AAJ KYA KARU? TEMPLATES */}
      {section === 'templates' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#F4F5F7]">Aaj Kya Karu?</h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Ready-made plans you can edit and share in 1 tap
              </p>
            </div>
            <button
              type="button"
              onClick={openNewTemplate}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0F1115] text-xs font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              New Plan
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {(['All', 'Workout', 'Diet'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setPlanFilter(cat)}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold transition-colors ${
                  planFilter === cat
                    ? 'bg-[#252A35] text-[#A3E635] border border-[#A3E635]/40'
                    : 'bg-[#181B22] text-zinc-400 border border-[#252A35]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="space-y-2.5">
            {visibleTemplates.map((tpl) => {
              const isOpen = Boolean(openTplIds[tpl.id]);
              return (
                <article key={tpl.id} className="gym-card rounded-2xl">
                  <button
                    type="button"
                    onClick={() => toggleTplRow(tpl.id)}
                    aria-expanded={isOpen}
                    className="w-full px-4 py-4 flex items-center justify-between gap-3 text-left rounded-2xl hover:bg-white/[0.02] transition-colors"
                  >
                    <h3 className="text-sm sm:text-[15px] font-bold text-[#F4F5F7] truncate">
                      {tpl.title}
                    </h3>
                    <ChevronDown
                      className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform duration-150 ${
                        isOpen ? 'rotate-180 text-[#A3E635]' : ''
                      }`}
                    />
                  </button>

                  {isOpen && (
                    <div className="px-4 pb-4 pt-3 border-t border-[#252A35] space-y-3">
                      <p className="text-xs text-zinc-400">
                        <span
                          className={
                            tpl.category === 'Workout'
                              ? 'text-[#A3E635] font-semibold'
                              : 'text-[#22C55E] font-semibold'
                          }
                        >
                          {tpl.category}
                        </span>
                        <span className="mx-1.5 text-zinc-600">·</span>
                        <span>{tpl.goal}</span>
                      </p>

                      <p className="text-xs text-zinc-200 whitespace-pre-line leading-relaxed bg-[#0F1115] border border-[#252A35] rounded-xl p-3.5">
                        {tpl.content}
                      </p>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setSendTarget(tpl);
                            setSelectedMemberId(members[0]?.id || '');
                            setManualPhone('');
                          }}
                          className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0F1115] text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
                        >
                          <MessageCircle className="w-4 h-4" />
                          Preview &amp; Send
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditTemplate(tpl)}
                          aria-label={`Edit ${tpl.title}`}
                          className="min-h-[42px] min-w-[42px] rounded-xl bg-[#252A35] hover:bg-[#2F3543] text-zinc-200 flex items-center justify-center"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteTemplate(tpl.id)}
                          aria-label={`Delete ${tpl.title}`}
                          className="min-h-[42px] min-w-[42px] rounded-xl bg-[#EF4444]/12 hover:bg-[#EF4444]/20 text-[#EF4444] flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 2: MANAGE CUSTOM MEMBERSHIP PLANS */}
      {section === 'memberships' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#F4F5F7]">Membership Plans</h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Tap a plan to view details or edit
              </p>
            </div>
            <button
              type="button"
              onClick={openNewMembershipPlan}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0F1115] text-xs font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              New Plan
            </button>
          </div>

          {membershipPlans.length === 0 ? (
            <div className="gym-card rounded-2xl p-8 text-center space-y-3">
              <div className="w-11 h-11 rounded-xl bg-[#252A35] text-zinc-400 mx-auto flex items-center justify-center">
                <Tag className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-[#F4F5F7]">No membership plans yet</p>
              <p className="text-xs text-zinc-400 max-w-xs mx-auto">
                Create custom plans like Monthly Strength, Quarterly Cardio, or Yearly VIP to speed up member onboarding.
              </p>
              <button
                type="button"
                onClick={openNewMembershipPlan}
                className="min-h-[44px] px-5 rounded-xl bg-[#A3E635] text-[#0F1115] text-sm font-bold hover:bg-[#b5ee52] transition-colors"
              >
                + Create First Plan
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {membershipPlans.map((plan) => {
                const count = countMembersOnPlan(plan.name);
                const isOpen = Boolean(openPlanIds[plan.id]);
                return (
                  <article key={plan.id} className="gym-card rounded-2xl">
                    <button
                      type="button"
                      onClick={() => togglePlanRow(plan.id)}
                      aria-expanded={isOpen}
                      className="w-full px-4 py-4 flex items-center justify-between gap-3 text-left rounded-2xl hover:bg-white/[0.02] transition-colors"
                    >
                      <h3 className="text-sm sm:text-[15px] font-bold text-[#F4F5F7] truncate">
                        {plan.name}
                      </h3>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="font-mono text-sm font-bold text-[#A3E635] tabular-nums">
                          {formatINR(plan.price)}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-zinc-400 transition-transform duration-150 ${
                            isOpen ? 'rotate-180 text-[#A3E635]' : ''
                          }`}
                        />
                      </div>
                    </button>

                    {isOpen && (
                      <div className="px-4 pb-4 pt-3 border-t border-[#252A35] space-y-3">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400 tabular-nums">
                          <span className="text-zinc-200 font-semibold">
                            {formatDurationLabel(plan.durationDays)}
                          </span>
                          <span className="text-zinc-600">·</span>
                          <span>
                            {count} {count === 1 ? 'member' : 'members'}
                          </span>
                          {plan.tag && (
                            <>
                              <span className="text-zinc-600">·</span>
                              <span className="text-[#A3E635] font-semibold">{plan.tag}</span>
                            </>
                          )}
                        </div>

                        {plan.description && (
                          <p className="text-xs text-zinc-300 leading-relaxed bg-[#0F1115] border border-[#252A35] rounded-xl p-3">
                            {plan.description}
                          </p>
                        )}

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => openEditMembershipPlan(plan)}
                            className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#252A35] hover:bg-[#2F3543] text-zinc-100 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit Plan
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteMembershipPlan(plan.id)}
                            aria-label={`Delete ${plan.name}`}
                            className="min-h-[40px] min-w-[40px] rounded-xl bg-[#EF4444]/12 hover:bg-[#EF4444]/20 text-[#EF4444] flex items-center justify-center transition-colors shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION 3: CLEAN DROPDOWN SETTINGS */}
      {section === 'settings' && (
        <div className="space-y-2.5 max-w-2xl">
          {/* 1. Gym Branding Dropdown */}
          <SettingsDropdown
            title="Gym Branding"
            meta={gymProfile.gymName || 'IronDesk'}
            icon={Building2}
            open={openSettings.branding}
            onToggle={() => toggleSetting('branding')}
          >
            <form onSubmit={handleSaveBranding} className="space-y-4">
              <p className="text-xs text-zinc-400">
                Shown on your header, digital receipts, and WhatsApp reminders.
              </p>

              <div className="flex items-center gap-3.5">
                <GymLogo src={logoUrl} alt={gymName} size={56} />
                <div className="space-y-1.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[38px] px-3 rounded-xl bg-[#252A35] hover:bg-[#2F3543] text-xs font-semibold text-zinc-100 flex items-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Upload Logo
                    </button>
                    <button
                      type="button"
                      onClick={() => setLogoUrl(DEFAULT_GYM_LOGO_PATH)}
                      className="min-h-[38px] px-3 rounded-xl text-xs font-semibold text-zinc-400 hover:text-zinc-100"
                    >
                      Reset
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className={labelClass} htmlFor="brand-name">
                  Gym Name
                </label>
                <input
                  id="brand-name"
                  type="text"
                  required
                  maxLength={SCHEMA_LIMITS.GYM_NAME_MAX}
                  value={gymName}
                  onChange={(e) => setGymName(e.target.value)}
                  placeholder="e.g., Iron Pulse Fitness"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="brand-tagline">
                  Tagline
                </label>
                <input
                  id="brand-tagline"
                  type="text"
                  maxLength={SCHEMA_LIMITS.TAGLINE_MAX}
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="Strength · Conditioning · Results"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="brand-address">
                  Gym Address
                </label>
                <textarea
                  id="brand-address"
                  rows={2}
                  maxLength={SCHEMA_LIMITS.ADDRESS_MAX}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Shop 4, Main Market, Sector 18..."
                  className={`${inputClass} py-2.5 resize-none`}
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="brand-phone">
                  Owner Contact (10 digits)
                </label>
                <input
                  id="brand-phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={ownerPhone}
                  onChange={(e) => setOwnerPhone(sanitizePhone(e.target.value))}
                  placeholder="9876543210"
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>

              <button
                type="submit"
                disabled={savingBrand}
                className="w-full min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] disabled:opacity-60 text-[#0F1115] font-bold text-sm transition-colors"
              >
                {savingBrand ? 'Saving...' : 'Save Branding'}
              </button>
            </form>
          </SettingsDropdown>

          {/* 2. Payment Details & QR Code Dropdown */}
          <SettingsDropdown
            sectionRef={paymentCardRef}
            title="Payment Details & QR Code"
            meta={gymProfile.upiId ? gymProfile.upiId : 'Not set'}
            icon={QrCode}
            open={openSettings.payment}
            onToggle={() => toggleSetting('payment')}
          >
            <p className="text-xs text-zinc-400">
              Auto-included in WhatsApp fee reminders and joining notices.
            </p>
            <form onSubmit={handleSavePaymentDetails} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelClass} htmlFor="pay-upi">
                    UPI ID
                  </label>
                  <input
                    id="pay-upi"
                    type="text"
                    maxLength={SCHEMA_LIMITS.UPI_ID_MAX}
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="gym@upi"
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="pay-phone">
                    Payment Phone (GPay/PhonePe)
                  </label>
                  <input
                    id="pay-phone"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={paymentPhone}
                    onChange={(e) => setPaymentPhone(sanitizePhone(e.target.value))}
                    placeholder="9876543210"
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="w-24 h-24 rounded-xl bg-white p-1.5 shrink-0 border border-white/15 flex items-center justify-center overflow-hidden">
                  {qrCodeUrl ? (
                    <img
                      src={qrCodeUrl}
                      alt="Payment QR Code"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <QrCode className="w-9 h-9 text-zinc-400" />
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
                  <p className="text-xs font-semibold text-zinc-200">Payment QR Code Image</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => qrInputRef.current?.click()}
                      className="min-h-[38px] px-3 rounded-xl bg-[#252A35] hover:bg-[#2F3543] text-xs font-semibold text-zinc-100 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5 text-[#A3E635]" />
                      {qrCodeUrl ? 'Change QR' : 'Upload QR'}
                    </button>
                    {qrCodeUrl && (
                      <button
                        type="button"
                        onClick={() => setQrCodeUrl('')}
                        className="min-h-[38px] px-3 rounded-xl text-xs font-semibold text-[#EF4444] hover:bg-[#EF4444]/10"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className={labelClass} htmlFor="pay-qr-url">
                  Or Paste QR Image URL (optional)
                </label>
                <input
                  id="pay-qr-url"
                  type="text"
                  value={qrCodeUrl.startsWith('data:') ? '' : qrCodeUrl}
                  onChange={(e) => setQrCodeUrl(e.target.value)}
                  placeholder="https://... or upload from gallery above"
                  className={inputClass}
                />
              </div>

              <button
                type="submit"
                disabled={savingPayment}
                className="w-full min-h-[44px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] disabled:opacity-60 text-[#0F1115] font-bold text-sm transition-colors"
              >
                {savingPayment ? 'Saving...' : 'Save Payment Details'}
              </button>
            </form>
          </SettingsDropdown>

          {/* 3. App Subscription Dropdown */}
          <SettingsDropdown
            title="App Subscription"
            meta={subscriptionHealth.status === 'active' ? 'Active' : subscriptionHealth.status === 'trial' ? 'Trial' : 'Expired'}
            icon={Crown}
            iconColor={
              subscriptionHealth.status === 'expired'
                ? 'text-[#EF4444]'
                : subscriptionHealth.status === 'trial'
                  ? 'text-[#F59E0B]'
                  : 'text-[#22C55E]'
            }
            open={openSettings.subscription}
            onToggle={() => toggleSetting('subscription')}
          >
            <div className="space-y-1">
              <p className="text-xs text-zinc-400 tabular-nums">
                {subscriptionHealth.label} · Exp {formatShortDate(currentGym.expiryDate)}
              </p>
              <p className="text-[11px] text-zinc-400 truncate">
                Locked to:{' '}
                <span className="font-mono text-[#A3E635]">
                  {currentGym.boundEmail || ownerEmail || 'Local'}
                </span>
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={openPaywallPreview}
                className="min-h-[42px] px-3 rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Crown className="w-3.5 h-3.5" />
                {subscriptionHealth.status === 'active'
                  ? 'View Plan'
                  : getPrimaryPlanPrice(appConfig) > 0
                    ? `Upgrade (${formatINR(getPrimaryPlanPrice(appConfig))}+)`
                    : 'Upgrade Plan'}
              </button>
              <button
                type="button"
                onClick={openNoticesDrawer}
                className="min-h-[42px] px-3 rounded-xl bg-[#252A35] hover:bg-[#2F3543] text-[#F4F5F7] text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Bell className="w-3.5 h-3.5 text-[#A3E635]" />
                Notices {unreadNoticesCount > 0 ? `(${unreadNoticesCount})` : ''}
              </button>
            </div>
          </SettingsDropdown>

          {/* 4. Cloud Sync & Account Dropdown */}
          <SettingsDropdown
            title="Cloud Sync & Account"
            meta={storageMode === 'cloud' && user ? 'Synced' : 'Local'}
            icon={Cloud}
            iconColor={storageMode === 'cloud' && user ? 'text-[#22C55E]' : 'text-zinc-400'}
            open={openSettings.cloud}
            onToggle={() => toggleSetting('cloud')}
          >
            <p className="text-xs text-zinc-400">
              {storageMode === 'cloud' && user
                ? `Cloud synced with ${user.email || 'Google account'}`
                : ownerEmail
                  ? `Signed in locally as ${ownerEmail}`
                  : 'Currently saving on this device only (offline mode).'}
            </p>
            <div className="space-y-2">
              {!user && (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="w-full min-h-[44px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0F1115] text-sm font-bold flex items-center justify-center gap-2"
                >
                  <Cloud className="w-4 h-4" />
                  Connect Google Cloud Sync
                </button>
              )}
              <button
                type="button"
                onClick={() => void logoutOwner()}
                className="w-full min-h-[44px] rounded-xl bg-[#252A35] hover:bg-[#2F3543] text-zinc-100 text-sm font-semibold flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                Switch Gmail / Sign Out
              </button>
            </div>
          </SettingsDropdown>

          {/* Check for Updates Row */}
          <button
            type="button"
            disabled={checkingForUpdates}
            onClick={() => void checkForUpdates(true)}
            className="w-full min-h-[50px] px-4 rounded-2xl gym-card hover:border-[#A3E635]/35 text-xs font-semibold flex items-center justify-between gap-3 transition-colors disabled:opacity-60"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#0F1115] border border-[#252A35] flex items-center justify-center shrink-0">
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    isUpdateAvailable ? 'text-[#A3E635]' : 'text-zinc-300'
                  } ${checkingForUpdates ? 'animate-spin' : ''}`}
                />
              </div>
              <span className="text-sm font-bold text-[#F4F5F7] truncate">
                Check for Updates
              </span>
            </span>
            <span
              className={`text-[11px] font-mono font-bold tabular-nums shrink-0 ${
                isUpdateAvailable ? 'text-[#A3E635]' : 'text-zinc-400'
              }`}
            >
              {checkingForUpdates
                ? 'Checking...'
                : isUpdateAvailable
                  ? `${formatVersionBadge(latestAppVersion)} ready`
                  : formatVersionBadge(CURRENT_APP_VERSION)}
            </span>
          </button>

          {/* Super Admin Panel Switch — rendered ONLY for authorized Super Admin email */}
          {isFirebaseAdminEmail && (
            <button
              type="button"
              onClick={openAdminPanel}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-[#11141B]/90 border border-[#A3E635]/30 hover:border-[#A3E635]/60 text-[#A3E635] text-xs font-semibold flex items-center justify-between transition-colors"
            >
              <span className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4" />
                Super Admin Panel
              </span>
              <span className="text-[10px] font-mono opacity-80">Verified</span>
            </button>
          )}

          {/* Direct Logout Button in Settings */}
          <button
            type="button"
            onClick={() => void logoutOwner()}
            className="w-full min-h-[48px] px-4 rounded-2xl bg-[#EF4444]/12 hover:bg-[#EF4444]/20 border border-[#EF4444]/30 text-[#EF4444] text-sm font-bold flex items-center justify-center gap-2 transition-colors active:scale-[0.99]"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      )}

      {/* Preview & Send Plan Drawer */}
      <Drawer
        open={Boolean(sendTarget)}
        onClose={() => setSendTarget(null)}
        title={sendTarget?.title || 'Send Plan'}
        subtitle={sendTarget ? `${sendTarget.category} · ${sendTarget.goal}` : ''}
        footer={
          sendTarget && (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[46px] rounded-xl bg-[#252A35] hover:bg-[#2F3543] text-[#F4F5F7] text-sm font-semibold flex items-center justify-center gap-2"
              >
                <Printer className="w-4 h-4" />
                Save PDF
              </button>
              {isValidIndianPhone(activePhoneForSend) ? (
                <a
                  href={buildWhatsAppUrl(activePhoneForSend, planWhatsAppMessage(sendTarget))}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0F1115] text-sm font-bold flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4" />
                  Send WhatsApp
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => showToast('Pick a member or enter a 10-digit phone number.', 'warning')}
                  className="min-h-[46px] rounded-xl bg-[#A3E635]/60 text-[#0F1115] text-sm font-bold flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4" />
                  Send WhatsApp
                </button>
              )}
            </div>
          )
        }
      >
        {sendTarget && (
          <div className="space-y-4">
            {members.length > 0 && (
              <div>
                <label className={labelClass} htmlFor="send-member">
                  Choose Member
                </label>
                <select
                  id="send-member"
                  value={selectedMemberId}
                  onChange={(e) => {
                    setSelectedMemberId(e.target.value);
                    if (e.target.value) setManualPhone('');
                  }}
                  className={inputClass}
                >
                  <option value="">-- Enter phone manually --</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} (+91 {m.phone})
                    </option>
                  ))}
                </select>
              </div>
            )}
            {!selectedMemberId && (
              <div>
                <label className={labelClass} htmlFor="send-phone">
                  Recipient WhatsApp Number (10 digits)
                </label>
                <input
                  id="send-phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={manualPhone}
                  onChange={(e) => setManualPhone(sanitizePhone(e.target.value))}
                  placeholder="9876543210"
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
            )}
            <div className="print-area bg-[#0F1115] border border-[#252A35] rounded-2xl p-4 space-y-2.5">
              <div className="border-b border-[#252A35] pb-2.5">
                <p className="text-xs font-semibold text-[#A3E635]">{gymProfile.gymName}</p>
                <h3 className="text-base font-bold text-[#F4F5F7] mt-0.5">{sendTarget.title}</h3>
              </div>
              <pre className="text-xs text-zinc-200 whitespace-pre-wrap font-sans leading-relaxed">
                {sendTarget.content}
              </pre>
            </div>
          </div>
        )}
      </Drawer>

      {/* Edit / New Template Drawer */}
      <Drawer
        open={tplDrawerOpen}
        onClose={() => setTplDrawerOpen(false)}
        title={editingTpl ? 'Edit Plan Template' : 'New Plan Template'}
        footer={
          <div className="flex items-center gap-2.5">
            {editingTpl && (
              <button
                type="button"
                onClick={async () => {
                  await deleteTemplate(editingTpl.id);
                  setTplDrawerOpen(false);
                }}
                aria-label="Delete template"
                className="min-h-[46px] min-w-[46px] rounded-xl bg-[#EF4444]/15 hover:bg-[#EF4444]/25 text-[#EF4444] flex items-center justify-center shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="submit"
              form="tpl-form"
              className="flex-1 min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0F1115] font-bold text-sm"
            >
              Save Template
            </button>
          </div>
        }
      >
        <form id="tpl-form" onSubmit={handleSaveTemplate} className="space-y-4">
          <div>
            <label className={labelClass} htmlFor="tpl-title">
              Plan Title
            </label>
            <input
              id="tpl-title"
              type="text"
              required
              maxLength={SCHEMA_LIMITS.TEMPLATE_TITLE_MAX}
              value={tplTitle}
              onChange={(e) => setTplTitle(e.target.value)}
              placeholder="e.g., 5-Day Hypertrophy Split"
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className={labelClass}>Category</span>
              <div className="grid grid-cols-2 gap-1.5">
                {(['Workout', 'Diet'] as TemplateCategory[]).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setTplCategory(cat)}
                    className={`min-h-[42px] rounded-xl text-xs font-semibold ${
                      tplCategory === cat
                        ? 'bg-[#A3E635] text-[#0F1115]'
                        : 'bg-[#0F1115] border border-[#2A2F3A] text-zinc-300'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className={labelClass} htmlFor="tpl-goal">
                Goal
              </label>
              <input
                id="tpl-goal"
                type="text"
                required
                maxLength={SCHEMA_LIMITS.TEMPLATE_GOAL_MAX}
                value={tplGoal}
                onChange={(e) => setTplGoal(e.target.value)}
                placeholder="Fat Loss / Gain"
                className={inputClass}
              />
            </div>
          </div>
          <div>
            <label className={labelClass} htmlFor="tpl-content">
              Plan Content
            </label>
            <textarea
              id="tpl-content"
              rows={10}
              required
              maxLength={SCHEMA_LIMITS.TEMPLATE_CONTENT_MAX}
              value={tplContent}
              onChange={(e) => setTplContent(e.target.value)}
              placeholder="Write exercises, sets, reps, or meal timings..."
              className={`${inputClass} py-3 resize-y leading-relaxed`}
            />
          </div>
        </form>
      </Drawer>

      {/* Add / Edit Custom Membership Plan Drawer */}
      <Drawer
        open={mpDrawerOpen}
        onClose={() => setMpDrawerOpen(false)}
        title={editingPlan ? 'Edit Membership Plan' : 'New Membership Plan'}
        subtitle="Custom plans appear in Add Member, Edit Member, and Convert Lead"
        footer={
          <div className="flex items-center gap-2.5">
            {editingPlan && (
              <button
                type="button"
                onClick={async () => {
                  await deleteMembershipPlan(editingPlan.id);
                  setMpDrawerOpen(false);
                }}
                aria-label="Delete membership plan"
                className="min-h-[46px] min-w-[46px] rounded-xl bg-[#EF4444]/15 hover:bg-[#EF4444]/25 text-[#EF4444] flex items-center justify-center shrink-0 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="submit"
              form="mp-form"
              disabled={savingMp}
              className="flex-1 min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] disabled:opacity-60 text-[#0F1115] font-bold text-sm transition-colors"
            >
              {savingMp ? 'Saving...' : editingPlan ? 'Save Plan Changes' : 'Create Plan'}
            </button>
          </div>
        }
      >
        <form id="mp-form" onSubmit={handleSaveMembershipPlan} className="space-y-4">
          <div>
            <label className={labelClass} htmlFor="mp-name">
              Plan Name
            </label>
            <input
              id="mp-name"
              type="text"
              required
              maxLength={SCHEMA_LIMITS.PLAN_NAME_MAX}
              value={mpName}
              onChange={(e) => setMpName(e.target.value)}
              placeholder="e.g., Monthly Strength, Quarterly Cardio + Gym"
              className={inputClass}
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-400">Duration</span>
              <div className="flex items-center gap-1 bg-[#0F1115] border border-[#252A35] rounded-lg p-0.5">
                {(['days', 'months'] as const).map((unit) => (
                  <button
                    key={unit}
                    type="button"
                    onClick={() => {
                      if (unit === mpDurationUnit) return;
                      const current = Number(mpDurationValue) || 1;
                      if (unit === 'months') {
                        setMpDurationValue(String(Math.max(1, Math.round(current / 30))));
                      } else {
                        setMpDurationValue(String(Math.max(1, Math.round(current * 30))));
                      }
                      setMpDurationUnit(unit);
                    }}
                    className={`min-h-[30px] px-2.5 rounded-md text-[11px] font-bold capitalize transition-colors ${
                      mpDurationUnit === unit
                        ? 'bg-[#A3E635] text-[#0F1115]'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {unit}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {[
                { label: '30d', days: 30 },
                { label: '90d', days: 90 },
                { label: '180d', days: 180 },
                { label: '365d', days: 365 },
              ].map((preset) => {
                const isSelected = computedDurationDays === preset.days;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setMpDurationUnit('days');
                      setMpDurationValue(String(preset.days));
                    }}
                    className={`min-h-[38px] rounded-xl text-xs font-mono font-semibold tabular-nums transition-colors ${
                      isSelected
                        ? 'bg-[#252A35] text-[#A3E635] border border-[#A3E635]/50'
                        : 'bg-[#0F1115] border border-[#2A2F3A] text-zinc-300'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <input
              id="mp-duration"
              type="number"
              inputMode="numeric"
              min={1}
              max={mpDurationUnit === 'months' ? 60 : 1825}
              required
              value={mpDurationValue}
              onChange={(e) => setMpDurationValue(e.target.value)}
              placeholder={mpDurationUnit === 'months' ? 'e.g., 3' : 'e.g., 90'}
              className={`${inputClass} font-mono tabular-nums`}
            />
            <p className="text-[11px] text-zinc-400 tabular-nums">
              Saves as <span className="text-zinc-200 font-semibold">{computedDurationDays} days</span>{' '}
              for expiry calculation
            </p>
          </div>

          <div>
            <label className={labelClass} htmlFor="mp-price">
              Price (₹)
            </label>
            <input
              id="mp-price"
              type="number"
              inputMode="numeric"
              min={0}
              max={1000000}
              required
              value={mpPrice}
              onChange={(e) => setMpPrice(e.target.value)}
              placeholder="e.g., 1800"
              className={`${inputClass} font-mono text-base font-bold tabular-nums`}
            />
          </div>

          <div>
            <label className={labelClass} htmlFor="mp-tag">
              Highlight Tag (optional)
            </label>
            <input
              id="mp-tag"
              type="text"
              maxLength={SCHEMA_LIMITS.PLAN_TAG_MAX}
              value={mpTag}
              onChange={(e) => setMpTag(e.target.value)}
              placeholder="e.g., Most Popular, Includes Cardio"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass} htmlFor="mp-desc">
              Short Description (optional)
            </label>
            <textarea
              id="mp-desc"
              rows={2}
              maxLength={SCHEMA_LIMITS.PLAN_DESC_MAX}
              value={mpDesc}
              onChange={(e) => setMpDesc(e.target.value)}
              placeholder="e.g., Full gym + cardio access, free diet chart"
              className={`${inputClass} py-2.5 resize-none`}
            />
          </div>
        </form>
      </Drawer>
    </div>
  );
}
