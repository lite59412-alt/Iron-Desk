/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import {
  Bell,
  Cloud,
  Dumbbell,
  Home,
  Lock,
  Plus,
  UserPlus,
  Users,
  Wrench,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GymProvider, useGym } from './contexts/GymContext';
import { SubscriptionProvider, useSubscription } from './contexts/SubscriptionContext';
import { HomeView } from './components/HomeView';
import { MembersView, type MemberPrefill } from './components/MembersView';
import { LeadsView } from './components/LeadsView';
import { StaffView } from './components/StaffView';
import { ToolsView } from './components/ToolsView';
import { ReceiptDrawer } from './components/ReceiptDrawer';
import { CollectionHistoryView } from './components/CollectionHistoryView';
import { FeeReminderDrawer } from './components/FeeReminderDrawer';
import { JoiningNoticeDrawer } from './components/JoiningNoticeDrawer';
import { AuthSheet } from './components/AuthSheet';
import { NoticesDrawer } from './components/NoticesDrawer';
import { PaywallModal } from './components/PaywallModal';
import { AppUpdateModal } from './components/AppUpdateModal';
import { SuperAdminPanel } from './components/SuperAdminPanel';
import { OwnerLoginScreen } from './components/OwnerLoginScreen';
import { SellerPortalView } from './components/SellerPortalView';
import { ApkDownloadLanding } from './components/ApkDownloadLanding';
import { GymLogo, ToastStack } from './components/ui/Primitives';
import {
  BACK_PRIORITY,
  useBackButtonBridge,
  useTabHistory,
} from './lib/backButtonManager';
import { ensureScrollUnlockedIfIdle } from './lib/scrollLock';
import gymBgImg from './assets/images/gym_app_background_1797948194329.jpg';
import type { Lead, Member, MemberFilter, NavTab, Payment } from './types';

const NAV_ITEMS: { key: NavTab; label: string; icon: typeof Home }[] = [
  { key: 'home', label: 'Home', icon: Home },
  { key: 'members', label: 'Members', icon: Users },
  { key: 'leads', label: 'Leads', icon: UserPlus },
  { key: 'staff', label: 'Staff', icon: Dumbbell },
  { key: 'tools', label: 'Tools', icon: Wrench },
];

function GymAppShell() {
  const {
    gymProfile,
    toasts,
    dismissToast,
    user,
    authReady,
    storageMode,
    loadingData,
    needsEmailVerification,
    markLeadStatus,
    showToast,
  } = useGym();
  const {
    isOwnerAuthenticated,
    subscriptionHealth,
    readOnlyMode,
    unreadNoticesCount,
    openNoticesDrawer,
    openPaywallPreview,
    adminViewOpen,
    isAdminAuthenticated,
    activeSeller,
    sellerLoginOpen,
    sellerViewOpen,
    referralLandingOpen,
    capturedReferralCode,
    appConfig,
    latestAppVersion,
    isForceUpdateRequired,
    updateModalOpen,
    dismissUpdateModal,
  } = useSubscription();

  const isOnMainTabs =
    authReady &&
    isOwnerAuthenticated &&
    !subscriptionHealth.isExpired &&
    !adminViewOpen &&
    !sellerViewOpen &&
    !sellerLoginOpen &&
    !(referralLandingOpen && capturedReferralCode);

  useBackButtonBridge(() => {
    showToast('Press back again to exit', 'info');
  });

  const { tab: activeTab, setTab: setActiveTab } = useTabHistory<NavTab>('home', {
    active: isOnMainTabs,
    priority: BACK_PRIORITY.APP_TAB,
    rootTab: 'home',
  });

  useEffect(() => {
    ensureScrollUnlockedIfIdle();
  }, [activeTab, adminViewOpen, sellerViewOpen, isOwnerAuthenticated]);
  const [membersFilter, setMembersFilter] = useState<MemberFilter>('all');
  const [addMemberTrigger, setAddMemberTrigger] = useState(0);
  const [addLeadTrigger, setAddLeadTrigger] = useState(0);
  const [resetDrawersTrigger, setResetDrawersTrigger] = useState(0);
  const [memberPrefill, setMemberPrefill] = useState<MemberPrefill | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<Payment | null>(null);
  const [reminderMember, setReminderMember] = useState<Member | null>(null);
  const [joiningNotice, setJoiningNotice] = useState<{
    member: Member;
    payment?: Payment | null;
    isNewJoin: boolean;
  } | null>(null);
  const [toolsSectionTrigger, setToolsSectionTrigger] = useState<{
    section: 'templates' | 'memberships' | 'settings';
    focusPayment?: boolean;
    key: number;
  } | null>(null);
  const [authSheetOpen, setAuthSheetOpen] = useState(false);
  const [collectionHistoryOpen, setCollectionHistoryOpen] = useState(false);

  const resetOverlayStates = () => {
    setAddMemberTrigger(0);
    setAddLeadTrigger(0);
    setMemberPrefill(null);
    setActiveReceipt(null);
    setReminderMember(null);
    setJoiningNotice(null);
    setAuthSheetOpen(false);
    setCollectionHistoryOpen(false);
    setResetDrawersTrigger((n) => n + 1);
  };

  const handleTabChange = (tab: NavTab) => {
    if (tab === 'members') {
      setMembersFilter('all');
    }
    resetOverlayStates();
    setActiveTab(tab);
  };

  const handleOpenPaymentSettings = () => {
    resetOverlayStates();
    setToolsSectionTrigger({ section: 'settings', focusPayment: true, key: Date.now() });
    setActiveTab('tools');
  };

  const handleOpenAddMember = () => {
    setActiveReceipt(null);
    setReminderMember(null);
    setJoiningNotice(null);
    setAuthSheetOpen(false);
    setCollectionHistoryOpen(false);
    setMemberPrefill(null);
    setAddLeadTrigger(0);
    setAddMemberTrigger((n) => n + 1);
    setActiveTab('members');
  };

  const handleOpenAddLead = () => {
    setActiveReceipt(null);
    setReminderMember(null);
    setJoiningNotice(null);
    setAuthSheetOpen(false);
    setCollectionHistoryOpen(false);
    setMemberPrefill(null);
    setAddMemberTrigger(0);
    setAddLeadTrigger((n) => n + 1);
    setActiveTab('leads');
  };

  const handleOpenMembersFilter = (filter: MemberFilter) => {
    setMembersFilter(filter);
    resetOverlayStates();
    setActiveTab('members');
  };

  const handleConvertLead = (lead: Lead) => {
    setActiveReceipt(null);
    setReminderMember(null);
    setJoiningNotice(null);
    setAuthSheetOpen(false);
    setCollectionHistoryOpen(false);
    setAddMemberTrigger(0);
    setAddLeadTrigger(0);
    setMemberPrefill({
      name: lead.name,
      phone: lead.phone,
      notes: lead.notes ? `Goal: ${lead.goal} — ${lead.notes}` : `Goal: ${lead.goal}`,
      fromLeadId: lead.id,
    });
    setActiveTab('members');
  };

  const handleLeadConverted = async (leadId: string) => {
    const stub = { id: leadId } as Lead;
    await markLeadStatus(stub, 'Converted');
    showToast('Lead converted to member.');
  };

  const pageTitle: Record<NavTab, string> = {
    home: 'Dashboard',
    members: 'Members & Fees',
    leads: 'Leads & Follow-ups',
    staff: 'Staff & PT',
    tools: 'Tools & Branding',
  };

  const appUpdateElement = (
    <AppUpdateModal
      open={updateModalOpen}
      latestVersion={latestAppVersion}
      updateMessage={appConfig.updateMessage}
      releaseNotes={appConfig.updateReleaseNotes}
      downloadUrl={appConfig.apkDownloadUrl}
      isForceUpdate={isForceUpdateRequired}
      onLater={dismissUpdateModal}
    />
  );

  // 1) Always prioritize active ?ref=SELLER_ID APK Download Landing Page
  if (referralLandingOpen && capturedReferralCode) {
    return (
      <>
        <ApkDownloadLanding />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // 2) Brief dark splash screen while Firebase Auth checks existing session (no dashboard flash)
  if (!authReady) {
    return (
      <div className="relative min-h-dvh bg-[#0B0D11] text-[#F4F5F7] flex flex-col items-center justify-center overflow-hidden">
        <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
          <img
            src={gymBgImg}
            alt=""
            className="absolute inset-0 w-full h-full object-cover object-center opacity-[0.16]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0B0D11]/85 via-[#0B0D11]/80 to-[#0B0D11]" />
        </div>
        <div className="relative z-10 flex flex-col items-center gap-4">
          <div className="relative flex items-center justify-center">
            <div className="w-20 h-20 rounded-full border-2 border-white/10 border-t-[#A3E635] animate-spin absolute" />
            <GymLogo src={gymProfile.logoUrl} alt="IronDesk" size={60} />
          </div>
          <p className="text-base font-extrabold tracking-tight text-[#F4F5F7]">
            {gymProfile.gymName || 'IronDesk'}
          </p>
        </div>
      </div>
    );
  }

  // 3) Seller Partner Portal (isolated session or login view)
  if ((sellerViewOpen && activeSeller) || sellerLoginOpen) {
    return (
      <>
        <SellerPortalView />
        {appUpdateElement}
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // 4) Super Admin Control Panel strictly locked to verified lite59412@gmail.com
  if (adminViewOpen && isAdminAuthenticated) {
    return (
      <>
        <SuperAdminPanel />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // 5) Not logged in -> Mandatory Login Page
  if (!isOwnerAuthenticated) {
    return (
      <>
        <OwnerLoginScreen />
        {appUpdateElement}
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // 6) STRICT HARD LOCK: Trial/Subscription expired -> block entire app & force Paywall screen
  if (subscriptionHealth.isExpired && !isAdminAuthenticated) {
    return (
      <div className="relative min-h-dvh bg-[#0B0D11] text-[#F4F5F7] overflow-x-clip">
        <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden" aria-hidden="true">
          <img
            src={gymBgImg}
            alt=""
            className="absolute inset-0 w-full h-full object-cover object-center opacity-[0.18]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0B0D11]/85 via-[#0B0D11]/80 to-[#0B0D11]" />
        </div>
        <div className="relative z-10">
          <PaywallModal />
        </div>
        {appUpdateElement}
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  return (
    <div className="relative min-h-dvh bg-[#0B0D11] text-[#F4F5F7] flex overflow-x-clip">
      {/* Crisp moody dark gym interior background (Vite-bundled, GPU-friendly) */}
      <div className="fixed inset-0 z-0 pointer-events-none no-print overflow-hidden" aria-hidden="true">
        <img
          src={gymBgImg}
          alt=""
          className="absolute inset-0 w-full h-full object-cover object-center opacity-[0.27]"
        />
        <div className="absolute inset-0 bg-gym-grid opacity-45" />
        <div className="absolute inset-0 bg-gym-ambient opacity-80" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0B0D11]/68 via-[#0B0D11]/52 to-[#0B0D11]/88" />
      </div>

      {/* Desktop Sidebar Navigation (hidden on mobile) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 lg:left-0 bg-[#101319]/96 border-r border-white/8 z-30 no-print">
        <div className="px-5 py-5 flex items-center gap-3 border-b border-white/8">
          <GymLogo src={gymProfile.logoUrl} alt={gymProfile.gymName} size={38} />
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-[#F4F5F7] truncate">
              {gymProfile.gymName || 'IronDesk'}
            </p>
            <p className="text-[11px] text-zinc-400 truncate">
              {storageMode === 'cloud' && user ? 'Cloud synced' : 'Local preview'}
            </p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleTabChange(key)}
                className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-semibold transition-all duration-150 active:scale-[0.98] ${
                  active
                    ? 'bg-[#A3E635] text-[#0B0D11] shadow-md shadow-[#A3E635]/20'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/6'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/8 space-y-2">
          <button
            type="button"
            onClick={handleOpenAddMember}
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] active:scale-[0.98] text-[#0B0D11] text-sm font-bold flex items-center justify-center gap-2 transition-all duration-150"
          >
            <Plus className="w-4 h-4" />
            Add Member
          </button>
          <button
            type="button"
            onClick={() => setAuthSheetOpen(true)}
            className="w-full min-h-[40px] px-3 rounded-xl bg-white/6 hover:bg-white/10 text-xs font-semibold text-zinc-300 flex items-center justify-center gap-2 transition-colors"
          >
            <Cloud className={`w-3.5 h-3.5 ${storageMode === 'cloud' ? 'text-[#22C55E]' : 'text-zinc-400'}`} />
            {user ? 'Account' : 'Cloud Sync'}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="relative z-10 flex-1 lg:pl-60 flex flex-col min-w-0">
        {/* Compact Sticky Header (Mobile 56px) */}
        <header className="sticky top-0 z-30 h-14 px-4 lg:px-8 bg-[#0B0D11]/94 border-b border-white/8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="lg:hidden">
              <GymLogo src={gymProfile.logoUrl} alt={gymProfile.gymName} size={32} />
            </div>
            <h1 className="text-base lg:text-lg font-extrabold tracking-tight text-[#F4F5F7] truncate">
              <span className="lg:hidden">{gymProfile.gymName || 'IronDesk'}</span>
              <span className="hidden lg:inline">{pageTitle[activeTab]}</span>
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openNoticesDrawer}
              aria-label={`Open notices (${unreadNoticesCount} unread)`}
              className="relative min-h-[40px] min-w-[40px] rounded-xl bg-white/6 border border-white/10 hover:border-[#A3E635]/40 text-zinc-200 flex items-center justify-center transition-colors active:scale-[0.97]"
            >
              <Bell className="w-4 h-4" />
              {unreadNoticesCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums">
                  {unreadNoticesCount > 9 ? '9+' : unreadNoticesCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setAuthSheetOpen(true)}
              aria-label={user ? 'Cloud account settings' : 'Sign in for cloud sync'}
              className="min-h-[40px] px-3 rounded-xl bg-white/6 border border-white/10 hover:border-[#A3E635]/40 text-xs font-semibold text-zinc-200 flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors active:scale-[0.97]"
            >
              <Cloud
                className={`w-4 h-4 ${
                  storageMode === 'cloud' && user ? 'text-[#22C55E]' : 'text-zinc-400'
                }`}
              />
              <span>{storageMode === 'cloud' && user ? 'Synced' : 'Sync'}</span>
            </button>
          </div>
        </header>

        {/* Verification reminder only when email/password user is unverified */}
        {needsEmailVerification && (
          <div className="mx-4 lg:mx-8 mt-3 px-4 py-2.5 rounded-xl bg-[#F59E0B]/12 border border-[#F59E0B]/30 text-xs text-[#F59E0B] font-medium no-print">
            Cloud sync is active. Please verify your email link to keep your account secure.
          </div>
        )}

        {/* Global Read-Only Mode strip (fallback) */}
        {subscriptionHealth.isExpired && readOnlyMode && (
          <div className="mx-4 lg:mx-8 mt-3 px-4 py-2.5 rounded-xl bg-[#EF4444]/12 border border-[#EF4444]/35 flex items-center justify-between gap-3 no-print">
            <div className="flex items-center gap-2 min-w-0 text-xs text-[#F4F5F7] font-semibold">
              <Lock className="w-3.5 h-3.5 text-[#EF4444] shrink-0" />
              <span className="truncate">Read-Only Mode · Subscription Expired</span>
            </div>
            <button
              type="button"
              onClick={openPaywallPreview}
              className="min-h-[30px] px-3 rounded-lg bg-[#EF4444] hover:bg-[#dc2626] text-white text-xs font-bold shrink-0 whitespace-nowrap"
            >
              Renew
            </button>
          </div>
        )}

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 lg:px-8 pt-4 pb-24 lg:pb-10">
          {loadingData ? (
            <div className="space-y-4">
              <div className="gym-card rounded-2xl p-6 flex flex-col items-center justify-center gap-3 text-center">
                <div className="w-9 h-9 rounded-full border-2 border-white/10 border-t-[#A3E635] animate-spin" />
                <div>
                  <p className="text-sm font-bold text-[#F4F5F7]">Syncing your gym data...</p>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Restoring members, payments, plans, and settings from the cloud
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 animate-pulse">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-24 rounded-2xl bg-[#181B22]/70 border border-white/8" />
                ))}
              </div>
            </div>
          ) : (
            <div key={activeTab} className="animate-view-enter">
              {activeTab === 'home' && (
                <HomeView
                  onNavigate={handleTabChange}
                  onOpenAddMember={handleOpenAddMember}
                  onOpenAddLead={handleOpenAddLead}
                  onOpenMembersFilter={handleOpenMembersFilter}
                  onOpenCollectionHistory={() => setCollectionHistoryOpen(true)}
                  onOpenFeeReminder={setReminderMember}
                  onOpenPaymentSettings={handleOpenPaymentSettings}
                />
              )}
              {activeTab === 'members' && (
                <MembersView
                  initialFilter={membersFilter}
                  addMemberTrigger={addMemberTrigger}
                  onConsumeAddMemberTrigger={() => setAddMemberTrigger(0)}
                  resetDrawersTrigger={resetDrawersTrigger}
                  prefill={memberPrefill}
                  onClearPrefill={() => setMemberPrefill(null)}
                  onLeadConverted={handleLeadConverted}
                  onOpenReceipt={setActiveReceipt}
                  onOpenFeeReminder={setReminderMember}
                  onOpenJoiningNotice={(member, payment = null, isNewJoin = false) =>
                    setJoiningNotice({ member, payment, isNewJoin })
                  }
                />
              )}
              {activeTab === 'leads' && (
                <LeadsView
                  addLeadTrigger={addLeadTrigger}
                  onConsumeAddLeadTrigger={() => setAddLeadTrigger(0)}
                  resetDrawersTrigger={resetDrawersTrigger}
                  onConvertToMember={handleConvertLead}
                />
                  )}
              {activeTab === 'staff' && <StaffView />}
              {activeTab === 'tools' && (
                <ToolsView
                  onOpenAuth={() => setAuthSheetOpen(true)}
                  sectionTrigger={toolsSectionTrigger}
                />
              )}
            </div>
          )}
        </main>
      </div>

      {/* Fixed Bottom Navigation Bar (5 clean tabs, mobile only) */}
      <nav
        aria-label="Bottom navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#101319]/96 border-t border-white/8 pb-safe no-print"
      >
        <div className="grid grid-cols-5 items-center h-15">
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleTabChange(key)}
                className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
                  active ? 'text-[#A3E635]' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'text-[#A3E635]' : 'text-zinc-400'}`} />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Global Drawers & Modals */}
      <ReceiptDrawer payment={activeReceipt} onClose={() => setActiveReceipt(null)} />
      <CollectionHistoryView
        open={collectionHistoryOpen}
        onClose={() => setCollectionHistoryOpen(false)}
        onOpenReceipt={setActiveReceipt}
      />
      <FeeReminderDrawer member={reminderMember} onClose={() => setReminderMember(null)} />
      <JoiningNoticeDrawer
        state={joiningNotice}
        onClose={() => setJoiningNotice(null)}
        onOpenReceipt={setActiveReceipt}
      />
      <AuthSheet open={authSheetOpen} onClose={() => setAuthSheetOpen(false)} />
      <NoticesDrawer />
      <PaywallModal />
      {appUpdateElement}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GymProvider>
        <SubscriptionProvider>
          <GymAppShell />
        </SubscriptionProvider>
      </GymProvider>
    </ErrorBoundary>
  );
}

