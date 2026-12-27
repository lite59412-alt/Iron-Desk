import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ChevronRight,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useGym } from '../contexts/GymContext';
import {
  SCHEMA_LIMITS,
  type Lead,
  type LeadGoal,
  type LeadStatus,
} from '../types';
import {
  buildWhatsAppUrl,
  formatShortDate,
  getTodayISO,
  isValidIndianPhone,
  sanitizePhone,
} from '../lib/utils';
import { ConfirmDeleteDrawer, Drawer, FullPageProfile, inputClass, labelClass } from './ui/Primitives';

const GOALS: LeadGoal[] = ['Weight Loss', 'Muscle Gain', 'General Fitness', 'PT'];
const STATUSES: LeadStatus[] = ['New', 'Follow-up', 'Converted', 'Lost'];

type LeadFilterKey = 'all' | 'today' | 'open' | 'converted' | 'lost';

interface LeadsViewProps {
  addLeadTrigger: number;
  onConsumeAddLeadTrigger: () => void;
  resetDrawersTrigger: number;
  onConvertToMember: (lead: Lead) => void;
}

function LeadAvatar({ lead, isDue }: { lead: Lead; isDue: boolean }) {
  const initial = (lead.name.trim()[0] || 'L').toUpperCase();
  const toneClass =
    lead.status === 'Converted'
      ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30'
      : lead.status === 'Lost'
        ? 'bg-zinc-800 text-zinc-400 border-zinc-700'
        : isDue
          ? 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/35'
          : 'bg-[#A3E635]/12 text-[#A3E635] border-[#A3E635]/25';

  return (
    <div
      className={`w-11 h-11 rounded-full border shrink-0 flex items-center justify-center font-extrabold text-sm select-none ${toneClass}`}
      aria-hidden="true"
    >
      {initial}
    </div>
  );
}

export function LeadsView({
  addLeadTrigger,
  onConsumeAddLeadTrigger,
  resetDrawersTrigger,
  onConvertToMember,
}: LeadsViewProps) {
  const { leads, gymProfile, saveLead, markLeadStatus, deleteLead, showToast } = useGym();
  const today = getTodayISO();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<LeadFilterKey>('all');
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [deleteLeadTarget, setDeleteLeadTarget] = useState<Lead | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [goal, setGoal] = useState<LeadGoal>('Weight Loss');
  const [status, setStatus] = useState<LeadStatus>('New');
  const [nextFollowUpDate, setNextFollowUpDate] = useState(today);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const lastResetRef = useRef(resetDrawersTrigger);

  useEffect(() => {
    if (resetDrawersTrigger !== lastResetRef.current) {
      lastResetRef.current = resetDrawersTrigger;
      setDrawerOpen(false);
      setEditingLead(null);
      setSelectedLead(null);
      setDeleteLeadTarget(null);
    }
  }, [resetDrawersTrigger]);

  useEffect(() => {
    if (addLeadTrigger > 0) {
      openAddDrawer();
      onConsumeAddLeadTrigger();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addLeadTrigger]);

  const openAddDrawer = () => {
    setEditingLead(null);
    setName('');
    setPhone('');
    setGoal('Weight Loss');
    setStatus('New');
    setNextFollowUpDate(today);
    setNotes('');
    setDrawerOpen(true);
  };

  const openEditDrawer = (l: Lead) => {
    setEditingLead(l);
    setName(l.name);
    setPhone(l.phone);
    setGoal(l.goal);
    setStatus(l.status);
    setNextFollowUpDate(l.nextFollowUpDate);
    setNotes(l.notes);
    setDrawerOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = sanitizePhone(phone);
    if (!name.trim()) {
      showToast('Enter lead name.', 'warning');
      return;
    }
    if (!isValidIndianPhone(cleanPhone)) {
      showToast('Enter a valid 10-digit Indian phone number.', 'warning');
      return;
    }
    setSaving(true);
    try {
      await saveLead(
        {
          name: name.trim().slice(0, SCHEMA_LIMITS.NAME_MAX),
          phone: cleanPhone,
          goal,
          status,
          nextFollowUpDate,
          notes: notes.trim().slice(0, SCHEMA_LIMITS.NOTES_MAX),
        },
        editingLead?.id,
      );
      setDrawerOpen(false);
    } catch {
      // Exact Firestore error is already shown visibly by GymContext toast; keep drawer open
    } finally {
      setSaving(false);
    }
  };

  const isLeadDue = (l: Lead) =>
    l.status !== 'Converted' && l.status !== 'Lost' && l.nextFollowUpDate <= today;

  const counts = useMemo(() => {
    let dueToday = 0;
    let open = 0;
    let converted = 0;
    let lost = 0;
    for (const l of leads) {
      if (l.status === 'Converted') converted += 1;
      else if (l.status === 'Lost') lost += 1;
      else {
        open += 1;
        if (l.nextFollowUpDate <= today) dueToday += 1;
      }
    }
    return { all: leads.length, today: dueToday, open, converted, lost };
  }, [leads, today]);

  const visibleLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads
      .filter((l) => {
        if (q) {
          const match =
            l.name.toLowerCase().includes(q) ||
            l.phone.includes(q) ||
            l.goal.toLowerCase().includes(q);
          if (!match) return false;
        }
        if (filter === 'today') return isLeadDue(l);
        if (filter === 'open') return l.status === 'New' || l.status === 'Follow-up';
        if (filter === 'converted') return l.status === 'Converted';
        if (filter === 'lost') return l.status === 'Lost';
        return true;
      })
      .sort((a, b) => {
        // Surface due-today open leads first, then by next follow-up date
        const aDue = isLeadDue(a) ? 0 : a.status === 'Converted' ? 2 : a.status === 'Lost' ? 3 : 1;
        const bDue = isLeadDue(b) ? 0 : b.status === 'Converted' ? 2 : b.status === 'Lost' ? 3 : 1;
        if (aDue !== bDue) return aDue - bDue;
        return a.nextFollowUpDate.localeCompare(b.nextFollowUpDate);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, leads, search, today]);

  const liveSelectedLead = selectedLead
    ? leads.find((l) => l.id === selectedLead.id) || null
    : null;

  const offerMessage = (lead: Lead) =>
    `Hi ${lead.name}, thanks for visiting ${gymProfile.gymName || 'our gym'}! We have a great plan for your ${lead.goal} goal. Book your free trial session today!${gymProfile.ownerPhone ? `\nCall: +91 ${gymProfile.ownerPhone}` : ''}`;

  const filterTabs: { key: LeadFilterKey; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: counts.all },
    { key: 'today', label: 'Due Today', count: counts.today },
    { key: 'open', label: 'Open', count: counts.open },
    { key: 'converted', label: 'Converted', count: counts.converted },
    { key: 'lost', label: 'Lost', count: counts.lost },
  ];

  return (
    <div className="space-y-3.5">
      {/* Clean Search + Add Row (matching Members & Staff tabs) */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search lead name, phone or goal"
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
          onClick={openAddDrawer}
          className="min-h-[46px] px-4 rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] active:scale-[0.98] text-[#0F1115] font-bold text-sm flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-all"
        >
          <Plus className="w-4 h-4" />
          Add
        </button>
      </div>

      {/* Single Clean Filter Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {filterTabs.map((t) => {
          const active = filter === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setFilter(t.key)}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors ${
                active
                  ? 'bg-[#A3E635] text-[#0F1115] font-bold'
                  : 'bg-[#181B22]/90 text-zinc-300 border border-[#252A35] hover:border-[#3A4252]'
              }`}
            >
              <span>{t.label}</span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  active ? 'text-[#0F1115]/75' : t.key === 'today' && t.count > 0 ? 'text-[#F59E0B]' : 'text-zinc-500'
                }`}
              >
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Clean Single-Row Lead Directory */}
      {visibleLeads.length === 0 ? (
        <div className="gym-card rounded-2xl p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-[#252A35] text-zinc-400 mx-auto flex items-center justify-center">
            <UserPlus className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-[#F4F5F7]">
            {leads.length === 0 ? 'No inquiries logged yet' : 'No leads in this view'}
          </p>
          <p className="text-xs text-zinc-400 max-w-xs mx-auto">
            Add walk-in visitors and phone inquiries to call, WhatsApp, and convert them in one tap.
          </p>
          {leads.length === 0 && (
            <button
              type="button"
              onClick={openAddDrawer}
              className="min-h-[44px] px-5 rounded-xl bg-[#A3E635] text-[#0F1115] text-sm font-bold hover:bg-[#b5ee52] transition-colors"
            >
              + Add Your First Lead
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          {visibleLeads.map((lead) => {
            const due = isLeadDue(lead);
            const canConvert = lead.status !== 'Converted';
            return (
              <div
                key={lead.id}
                className={`gym-card rounded-2xl px-3.5 py-3 flex items-center gap-2.5 transition-colors hover:border-[#3A4252] ${
                  due ? '!border-[#F59E0B]/40' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedLead(lead)}
                  className="flex-1 min-w-0 flex items-center gap-3 text-left active:opacity-80"
                >
                  <LeadAvatar lead={lead} isDue={due} />
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[15px] font-bold text-[#F4F5F7] truncate">
                      {lead.name}
                    </h3>
                    <p className="text-xs mt-0.5 truncate tabular-nums">
                      <span className="text-zinc-400">{lead.goal}</span>
                      <span className="text-zinc-600 mx-1.5">·</span>
                      {lead.status === 'Converted' ? (
                        <span className="font-semibold text-[#22C55E]">Converted</span>
                      ) : lead.status === 'Lost' ? (
                        <span className="text-zinc-500">Lost</span>
                      ) : due ? (
                        <span className="font-semibold text-[#F59E0B]">
                          Due {formatShortDate(lead.nextFollowUpDate)}
                        </span>
                      ) : (
                        <span className="text-zinc-400">
                          {formatShortDate(lead.nextFollowUpDate)}
                        </span>
                      )}
                    </p>
                  </div>
                </button>

                {/* Crisp 1-tap quick actions */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <a
                    href={`tel:+91${lead.phone}`}
                    aria-label={`Call ${lead.name}`}
                    className="w-10 h-10 rounded-xl bg-[#252A35] hover:bg-[#2F3543] text-zinc-200 flex items-center justify-center transition-colors"
                  >
                    <Phone className="w-4 h-4" />
                  </a>
                  <a
                    href={buildWhatsAppUrl(lead.phone, offerMessage(lead))}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`WhatsApp ${lead.name}`}
                    className="w-10 h-10 rounded-xl bg-[#22C55E]/15 hover:bg-[#22C55E]/25 text-[#22C55E] flex items-center justify-center transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                  </a>
                  {canConvert ? (
                    <button
                      type="button"
                      onClick={() => onConvertToMember(lead)}
                      aria-label={`Convert ${lead.name} to member`}
                      className="min-h-[40px] px-2.5 rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0F1115] text-xs font-bold flex items-center gap-0.5 whitespace-nowrap transition-colors"
                    >
                      Join
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSelectedLead(lead)}
                      aria-label={`Open ${lead.name} details`}
                      className="w-8 h-10 rounded-xl text-zinc-500 hover:text-zinc-200 flex items-center justify-center"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* FULL LEAD PROFILE PAGE (Tap any lead row) */}
      <FullPageProfile
        open={Boolean(liveSelectedLead)}
        onClose={() => setSelectedLead(null)}
        title={liveSelectedLead?.name || 'Lead Profile'}
        subtitle={liveSelectedLead ? `+91 ${liveSelectedLead.phone}` : ''}
        headerRight={
          liveSelectedLead && (
            <>
              <a
                href={`tel:+91${liveSelectedLead.phone}`}
                aria-label="Call lead"
                className="min-w-[40px] min-h-[40px] rounded-xl bg-white/6 border border-white/10 text-[#A3E635] flex items-center justify-center"
              >
                <Phone className="w-4 h-4" />
              </a>
              {liveSelectedLead.status !== 'Converted' && (
                <button
                  type="button"
                  onClick={() => openEditDrawer(liveSelectedLead)}
                  aria-label="Edit lead"
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-white/6 border border-white/10 text-zinc-100 flex items-center justify-center"
                >
                  <Pencil className="w-4 h-4" />
                </button>
              )}
            </>
          )
        }
        footer={
          liveSelectedLead && (
            <div className="space-y-2">
              {liveSelectedLead.status !== 'Converted' && (
                <button
                  type="button"
                  onClick={() => {
                    const target = liveSelectedLead;
                    setSelectedLead(null);
                    onConvertToMember(target);
                  }}
                  className="w-full min-h-[48px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0F1115] font-bold text-sm flex items-center justify-center gap-1.5 transition-colors"
                >
                  Convert to Member
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              )}
              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={`tel:+91${liveSelectedLead.phone}`}
                  className="min-h-[44px] rounded-xl bg-[#252A35] hover:bg-[#2F3543] text-zinc-100 text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Phone className="w-3.5 h-3.5" />
                  Call Lead
                </a>
                <a
                  href={buildWhatsAppUrl(liveSelectedLead.phone, offerMessage(liveSelectedLead))}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] rounded-xl bg-[#22C55E]/15 hover:bg-[#22C55E]/25 text-[#22C55E] text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="w-4 h-4" />
                  WhatsApp Offer
                </a>
              </div>
            </div>
          )
        }
      >
        {liveSelectedLead && (() => {
          const due = isLeadDue(liveSelectedLead);
          return (
            <div className="space-y-4">
              {/* Hero Card */}
              <section className="gym-card rounded-2xl p-5 flex items-center gap-4">
                <LeadAvatar lead={liveSelectedLead} isDue={due} />
                <div className="min-w-0 flex-1">
                  <h2 className="text-xl font-extrabold text-[#F4F5F7] truncate">
                    {liveSelectedLead.name}
                  </h2>
                  <p className="text-xs text-zinc-400 mt-1 tabular-nums">
                    <span className="font-semibold text-zinc-200">{liveSelectedLead.goal}</span>
                    <span className="mx-1.5 text-zinc-600">·</span>
                    <span
                      className={`font-bold ${
                        liveSelectedLead.status === 'Converted'
                          ? 'text-[#22C55E]'
                          : liveSelectedLead.status === 'Lost'
                            ? 'text-zinc-500'
                            : due
                              ? 'text-[#F59E0B]'
                              : 'text-[#A3E635]'
                      }`}
                    >
                      {liveSelectedLead.status === 'Converted'
                        ? 'Converted'
                        : liveSelectedLead.status === 'Lost'
                          ? 'Lost'
                          : due
                            ? `Due ${formatShortDate(liveSelectedLead.nextFollowUpDate)}`
                            : `Follow-up ${formatShortDate(liveSelectedLead.nextFollowUpDate)}`}
                    </span>
                  </p>
                </div>
              </section>

              {/* Quick 1-Tap Status Switch */}
              {liveSelectedLead.status !== 'Converted' ? (
                <section className="gym-card rounded-2xl p-4 space-y-2.5">
                  <p className="text-xs font-bold text-zinc-300">Update Status</p>
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#0F1115] border border-[#252A35]">
                    {(['New', 'Follow-up', 'Lost'] as LeadStatus[]).map((st) => {
                      const active = liveSelectedLead.status === st;
                      const activeStyle =
                        st === 'Lost'
                          ? 'bg-[#EF4444] text-white'
                          : st === 'Follow-up'
                            ? 'bg-[#F59E0B] text-[#0B0D11]'
                            : 'bg-[#22C55E] text-[#0B0D11]';
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => void markLeadStatus(liveSelectedLead, st)}
                          className={`min-h-[42px] rounded-lg text-xs font-bold transition-colors ${
                            active ? activeStyle : 'text-zinc-400 hover:text-zinc-100'
                          }`}
                        >
                          {st}
                        </button>
                      );
                    })}
                  </div>
                </section>
              ) : (
                <div className="rounded-2xl bg-[#22C55E]/12 border border-[#22C55E]/30 px-4 py-3 text-xs font-semibold text-[#22C55E]">
                  This lead has already been converted to a member.
                </div>
              )}

              {/* Lead Details & Notes */}
              <section className="gym-card rounded-2xl p-4 space-y-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-zinc-400">Mobile</span>
                  <span className="font-mono font-semibold text-[#F4F5F7] tabular-nums">
                    +91 {liveSelectedLead.phone}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#252A35]">
                  <span className="text-xs text-zinc-400">Fitness Goal</span>
                  <span className="font-semibold text-[#F4F5F7]">{liveSelectedLead.goal}</span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#252A35]">
                  <span className="text-xs text-zinc-400">Next Follow-up</span>
                  <span
                    className={`font-semibold tabular-nums ${
                      due ? 'text-[#F59E0B]' : 'text-[#F4F5F7]'
                    }`}
                  >
                    {formatShortDate(liveSelectedLead.nextFollowUpDate)}
                    {due ? ' (Due)' : ''}
                  </span>
                </div>
                {liveSelectedLead.notes && (
                  <div className="pt-2.5 border-t border-[#252A35] space-y-1">
                    <span className="text-xs text-zinc-400 block">Notes</span>
                    <p className="text-xs text-zinc-200 leading-relaxed">{liveSelectedLead.notes}</p>
                  </div>
                )}
              </section>

              <button
                type="button"
                onClick={() => setDeleteLeadTarget(liveSelectedLead)}
                className="w-full min-h-[44px] rounded-xl text-[#EF4444] hover:bg-[#EF4444]/10 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Lead
              </button>
            </div>
          );
        })()}
      </FullPageProfile>

      {/* Add / Edit Lead Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editingLead ? 'Edit Inquiry' : 'New Walk-in Inquiry'}
        subtitle="Set a follow-up date so it appears on your dashboard"
        footer={
          <div className="flex items-center gap-2.5">
            {editingLead && (
              <button
                type="button"
                onClick={() => setDeleteLeadTarget(editingLead)}
                aria-label="Delete lead"
                className="min-h-[46px] min-w-[46px] rounded-xl bg-[#EF4444]/15 hover:bg-[#EF4444]/25 text-[#EF4444] flex items-center justify-center shrink-0 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="submit"
              form="lead-form"
              disabled={saving}
              className="flex-1 min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] disabled:opacity-60 text-[#0F1115] font-bold text-sm transition-colors"
            >
              {saving ? 'Saving...' : editingLead ? 'Save Inquiry' : 'Add Inquiry'}
            </button>
          </div>
        }
      >
        <form id="lead-form" onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className={labelClass} htmlFor="lead-name">
              Visitor Name
            </label>
            <input
              id="lead-name"
              type="text"
              required
              maxLength={SCHEMA_LIMITS.NAME_MAX}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Suresh Yadav"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="lead-phone">
              Phone Number (10 digits)
            </label>
            <input
              id="lead-phone"
              type="tel"
              inputMode="numeric"
              required
              maxLength={10}
              value={phone}
              onChange={(e) => setPhone(sanitizePhone(e.target.value))}
              placeholder="9876543210"
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
          <div>
            <span className={labelClass}>Fitness Goal</span>
            <div className="grid grid-cols-2 gap-2">
              {GOALS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGoal(g)}
                  className={`min-h-[42px] rounded-xl text-xs font-semibold transition-colors ${
                    goal === g
                      ? 'bg-[#A3E635] text-[#0F1115]'
                      : 'bg-[#0F1115] border border-[#2A2F3A] text-zinc-300'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className={labelClass}>Status</span>
            <div className="grid grid-cols-3 gap-2">
              {STATUSES.filter((s) => s !== 'Converted').map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatus(s)}
                  className={`min-h-[42px] rounded-xl text-xs font-semibold transition-colors ${
                    status === s
                      ? 'bg-[#22C55E] text-[#0F1115]'
                      : 'bg-[#0F1115] border border-[#2A2F3A] text-zinc-300'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className={labelClass} htmlFor="lead-date">
              Next Follow-up Date
            </label>
            <input
              id="lead-date"
              type="date"
              required
              value={nextFollowUpDate}
              onChange={(e) => setNextFollowUpDate(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="lead-notes">
              Quick Notes
            </label>
            <textarea
              id="lead-notes"
              rows={2}
              maxLength={SCHEMA_LIMITS.NOTES_MAX}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Preferred timing, budget, trial feedback..."
              className={`${inputClass} py-2.5 resize-none`}
            />
          </div>
        </form>
      </Drawer>

      <ConfirmDeleteDrawer
        open={Boolean(deleteLeadTarget)}
        onClose={() => setDeleteLeadTarget(null)}
        onConfirm={async () => {
          if (!deleteLeadTarget) return;
          const id = deleteLeadTarget.id;
          await deleteLead(id);
          setDeleteLeadTarget(null);
          setDrawerOpen(false);
          if (selectedLead?.id === id) setSelectedLead(null);
        }}
        title="Delete Lead?"
        targetName={deleteLeadTarget ? `${deleteLeadTarget.name} · ${deleteLeadTarget.goal}` : ''}
        description="This will permanently delete this lead inquiry and its notes. This action cannot be undone."
        confirmLabel="Delete Lead"
      />
    </div>
  );
}
