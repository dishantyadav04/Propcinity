'use client';

import { useState, useEffect, useMemo, useRef } from "react";
import { Drawer } from "vaul";
import { X, CalendarDays, CheckCircle2, Loader2, ChevronDown, ChevronUp, AlertCircle } from "lucide-react";
import { Project, UnitConfig } from "@/types/project";
import { toast } from "sonner";
import { storage, STORAGE_KEYS } from "@/lib/storage";
import { useDashboardMembership } from "@/hooks/useDashboardMembership";
import { useFinanceProfile } from "@/hooks/useFinanceProfile";
import { planFunding } from "@/lib/finance-engine";
import { buildFinanceSnapshot } from "@/lib/finance-snapshot";
import { suggestLeadFinanceFields } from "@/lib/finance-snapshot-schema";
import { lowestPricedUnit } from "@/lib/compare-finance";
import { trackFinanceSummaryShared } from "@/lib/posthog-events";
import { sanitizePhoneInput, toIndianMobile } from "@/lib/phone";

interface LeadQualificationSheetProps {
  isOpen: boolean;
  onClose: () => void;
  project: Project;
  unitConfig?: UnitConfig;
}

const CALL_SLOTS = [
  { id: 'morning', label: 'Morning 9–12' },
  { id: 'afternoon', label: 'Afternoon 12–4' },
  { id: 'evening', label: 'Evening 4–7' },
] as const;

const TIMELINE_LABELS: Record<string, string> = {
  within_3_months: 'Within 3 months',
  '3_6_months': '3–6 months',
  '6_12_months': '6–12 months',
  exploring: 'Just exploring',
};

const PURPOSE_LABELS: Record<string, string> = {
  self_use: 'Family home',
  investment: 'Investment',
  both: 'Balanced',
};

const TIMELINE_MAP: Record<string, string> = {
  under_1_year: 'within_3_months',
  '1_to_2_years': '3_6_months',
  '3_to_5_years': '6_12_months',
  '5_plus': 'exploring',
  within_3_months: 'within_3_months',
  '3_6_months': '3_6_months',
  '6_12_months': '6_12_months',
  exploring: 'exploring',
};

export default function LeadQualificationSheet({ isOpen, onClose, project, unitConfig }: LeadQualificationSheetProps) {
  const { dashboard, ready: dashboardReady } = useDashboardMembership();
  const { finance, ready: financeReady } = useFinanceProfile();
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredTime, setPreferredTime] = useState('morning');
  const [timeline, setTimeline] = useState<string>('exploring');
  const [budgetReady, setBudgetReady] = useState<string>('no_still_planning');
  const [financeType, setFinanceType] = useState<string>('unsure');
  const [purpose, setPurpose] = useState<string>('self_use');
  const [shareFinanceSummary, setShareFinanceSummary] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; phone?: string; form?: string }>({});

  const targetUnit = unitConfig ?? lowestPricedUnit(project) ?? undefined;
  const financePlan = useMemo(
    () =>
      financeReady && targetUnit
        ? planFunding(project, targetUnit, finance, {
            ratePct: finance.ratePct,
            tenureYears: finance.tenureYears,
          })
        : null,
    [financeReady, targetUnit, project, finance],
  );

  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const openKey = `${isOpen}:${project.id}`;
  const [prevOpenKey, setPrevOpenKey] = useState(openKey);
  if (openKey !== prevOpenKey) {
    setPrevOpenKey(openKey);
    if (isOpen) {
      setIsSuccess(false);
      setFieldErrors({});
      setShowDetails(false);
      setShareFinanceSummary(false);
    }
  }

  useEffect(() => {
    if (isOpen && closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }, [isOpen, project.id]);

  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current); }, []);

  // Pre-fill from local brief + finance plan + Supabase profile
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const prefill = async () => {
      await Promise.resolve();
      if (cancelled) return;

      const intent = storage.get<Record<string, unknown> | null>(STORAGE_KEYS.USER_INTENT, null);
      if (typeof intent?.name === 'string' && intent.name) setName(intent.name);
      if (typeof intent?.phone === 'string' && intent.phone) setPhone(toIndianMobile(intent.phone));
      if (typeof intent?.purpose === 'string' && intent.purpose) {
        setPurpose(intent.purpose === 'self-use' ? 'self_use' : intent.purpose);
      }
      if (typeof intent?.timeline === 'string' && intent.timeline) {
        setTimeline(TIMELINE_MAP[intent.timeline] ?? 'exploring');
      }

      if (financePlan) {
        const suggested = suggestLeadFinanceFields(financePlan);
        setBudgetReady(prev => (prev === 'no_still_planning' ? suggested.budgetReady : prev));
        setFinanceType(prev => (prev === 'unsure' ? suggested.financeType : prev));
      }

      const { createClient } = await import('@/lib/supabase');
      if (cancelled) return;
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (cancelled || !user) return;
      const [{ data: profileData }, { data: intentData }] = await Promise.all([
        supabase.from('user_profiles')
          .select('display_name, phone')
          .eq('id', user.id)
          .maybeSingle(),
        supabase.from('user_intents')
          .select('purpose, timeline')
          .eq('user_id', user.id)
          .maybeSingle(),
      ]);
      if (cancelled) return;
      if (profileData?.display_name) setName(prev => prev || profileData.display_name);
      if (profileData?.phone) setPhone(prev => prev || toIndianMobile(profileData.phone));
      if (intentData?.purpose && !intent?.purpose) {
        setPurpose(intentData.purpose === 'self-use' ? 'self_use' : intentData.purpose);
      }
      if (intentData?.timeline && !intent?.timeline) {
        setTimeline(TIMELINE_MAP[intentData.timeline] ?? 'exploring');
      }
    };

    void prefill();
    return () => {
      cancelled = true;
    };
  }, [isOpen, financePlan]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const errs: { name?: string; phone?: string } = {};
    if (!name.trim() || name.trim().length < 2) {
      errs.name = 'Enter your full name (at least 2 characters).';
    }
    const cleanPhone = toIndianMobile(phone);
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      errs.phone = 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.';
    }
    if (errs.name || errs.phone) {
      setFieldErrors(errs);
      return;
    }

    setFieldErrors({});
    setIsLoading(true);

    const savedIds = storage.get<string[]>(STORAGE_KEYS.SAVED_IDS, []);
    const rejectedIds = storage.get<string[]>(STORAGE_KEYS.REJECTED_IDS, []);
    const curatedIds = dashboardReady
      ? dashboard.allIds
      : storage.get<string[]>(STORAGE_KEYS.CURATED_IDS, []);

    try {
      const shouldShareFinance = Boolean(shareFinanceSummary && financeReady && financePlan);
      const financePayload = shouldShareFinance && financePlan
        ? {
            financeConsent: true as const,
            financeSnapshot: buildFinanceSnapshot(financePlan, finance),
          }
        : {};

      const res = await fetch('/api/leads/qualify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          phone: cleanPhone,
          preferredTime,
          projectId: project.id,
          unitConfigId: unitConfig?.id,
          timeline: TIMELINE_MAP[timeline] ?? 'exploring',
          budgetReady,
          financeType,
          decisionMaker: 'myself',
          purpose,
          triggerSource: 'consultation_sheet',
          savedProjectIds: savedIds,
          rejectedProjectIds: rejectedIds,
          curatedProjectIds: curatedIds,
          ...financePayload,
        }),
      });
      if (res.status === 409) {
        setFieldErrors({ form: "You've already requested a consultation for this project. Our advisor will reach out soon." });
        setIsLoading(false);
        return;
      }
      if (!res.ok) throw new Error('Failed');
      if (shouldShareFinance) {
        trackFinanceSummaryShared({ source: 'consultation_sheet' });
      }
      setShareFinanceSummary(false);
      setIsSuccess(true);
      toast.success('Advisor callback scheduled');
    } catch {
      setFieldErrors({ form: 'Could not submit your request. Check your connection and try again.' });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Drawer.Root open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }} noBodyStyles preventScrollRestoration>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 bg-black/60 z-[60]" />
        <Drawer.Content
          className="fixed bottom-0 left-0 right-0 z-[60] mt-24 flex flex-col rounded-t-[var(--radius-xl)] bg-[var(--surface)] border-t border-[var(--border-strong)] max-h-[92dvh] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)] md:bottom-auto md:left-1/2 md:right-auto md:top-1/2 md:mt-0 md:w-full md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[var(--radius-lg)] md:border md:shadow-[var(--shadow-lg)]"
        >
          <div className="mx-auto mt-3 h-1.5 w-12 shrink-0 rounded-full bg-[var(--border-strong)] md:hidden" />

          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <Drawer.Title className="text-xl font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                  Talk to a Property Advisor
                </Drawer.Title>
                <Drawer.Description className="text-xs sm:text-sm text-[var(--text-muted)]">
                  For {project.name} · Zero buyer brokerage
                </Drawer.Description>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close consultation form"
                className="flex h-10 w-10 shrink-0 items-center justify-center bg-[var(--surface-raised)] border border-[var(--border)] rounded-[var(--radius-xs)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {isSuccess ? (
              <div className="py-8 flex flex-col items-center justify-center space-y-4 text-center">
                <CheckCircle2 className="w-12 h-12 text-[var(--success)]" aria-hidden="true" />
                <div className="space-y-1">
                  <h3 className="text-lg font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                    Advisor call requested
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)] max-w-sm">
                    Your dedicated advisor will call during your chosen slot regarding {project.name}. Your number is never shared with third-party brokers.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-11 px-6 py-2.5 rounded-[var(--radius-sm)] bg-[var(--primary-strong)] text-white text-sm font-semibold hover:bg-[var(--primary-hover)] transition-colors"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                {fieldErrors.form && (
                  <div role="alert" className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--danger)]/30 bg-[var(--danger-light)] px-3.5 py-2.5 text-xs font-medium text-[var(--danger)]">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{fieldErrors.form}</span>
                  </div>
                )}

                {/* Prefilled brief context pill with expandable qualification fields */}
                <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] px-3.5 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs text-[var(--text-secondary)] min-w-0">
                      <span className="text-[var(--text-muted)]">Brief context: </span>
                      <span className="font-semibold text-[var(--text-primary)]">
                        {PURPOSE_LABELS[purpose] ?? 'Family home'} · {TIMELINE_LABELS[timeline] ?? 'Exploring'}
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-expanded={showDetails}
                      onClick={() => setShowDetails(v => !v)}
                      className="inline-flex min-h-8 shrink-0 items-center gap-1 text-xs font-semibold text-[var(--primary-strong)] hover:underline"
                    >
                      <span>{showDetails ? 'Hide details' : 'Change details'}</span>
                      {showDetails ? <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />}
                    </button>
                  </div>

                  {showDetails && (
                    <div className="mt-3 pt-3 border-t border-[var(--border)] grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label htmlFor="lq-timeline" className="block text-xs font-semibold text-[var(--text-secondary)]">Buying timeline</label>
                        <select id="lq-timeline" value={timeline} onChange={e => setTimeline(e.target.value)}
                          className="min-h-10 w-full px-3 py-2 bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius-xs)] text-xs text-[var(--text-primary)]">
                          <option value="within_3_months">Within 3 months</option>
                          <option value="3_6_months">3–6 months</option>
                          <option value="6_12_months">6–12 months</option>
                          <option value="exploring">Just exploring</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="lq-purpose" className="block text-xs font-semibold text-[var(--text-secondary)]">Purpose</label>
                        <select id="lq-purpose" value={purpose} onChange={e => setPurpose(e.target.value)}
                          className="min-h-10 w-full px-3 py-2 bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius-xs)] text-xs text-[var(--text-primary)]">
                          <option value="self_use">Self use</option>
                          <option value="investment">Investment</option>
                          <option value="both">Both</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="lq-budget" className="block text-xs font-semibold text-[var(--text-secondary)]">Budget readiness</label>
                        <select id="lq-budget" value={budgetReady} onChange={e => setBudgetReady(e.target.value)}
                          className="min-h-10 w-full px-3 py-2 bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius-xs)] text-xs text-[var(--text-primary)]">
                          <option value="yes_full">Fully ready</option>
                          <option value="yes_partial">Partially ready</option>
                          <option value="loan_approved">Loan approved</option>
                          <option value="no_still_planning">Still planning</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="lq-finance" className="block text-xs font-semibold text-[var(--text-secondary)]">Financing</label>
                        <select id="lq-finance" value={financeType} onChange={e => setFinanceType(e.target.value)}
                          className="min-h-10 w-full px-3 py-2 bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius-xs)] text-xs text-[var(--text-primary)]">
                          <option value="self_funded">Self-funded</option>
                          <option value="loan_approved">Loan (approved)</option>
                          <option value="loan_not_applied">Loan (not applied yet)</option>
                          <option value="unsure">Not sure yet</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>

                {/* Core 1-step fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1">
                    <label htmlFor="lq-name" className="block text-xs font-semibold text-[var(--text-primary)]">Full Name *</label>
                    <input
                      id="lq-name"
                      type="text"
                      autoComplete="name"
                      placeholder="Your full name"
                      value={name}
                      onChange={e => { setName(e.target.value); setFieldErrors(p => ({ ...p, name: undefined })); }}
                      aria-invalid={Boolean(fieldErrors.name)}
                      aria-describedby={fieldErrors.name ? 'lq-name-err' : undefined}
                      className={`min-h-11 w-full px-3.5 py-2.5 bg-[var(--background)] border rounded-[var(--radius-sm)] text-sm text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/25 focus:bg-[var(--surface)] ${
                        fieldErrors.name ? 'border-[var(--danger)]' : 'border-[var(--border-strong)] focus-visible:border-[var(--primary-strong)]'
                      }`}
                    />
                    {fieldErrors.name && (
                      <p id="lq-name-err" role="alert" className="text-xs font-medium text-[var(--danger)]">{fieldErrors.name}</p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="lq-phone" className="block text-xs font-semibold text-[var(--text-primary)]">Mobile Number (+91) *</label>
                    <input
                      id="lq-phone"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      placeholder="9876543210"
                      value={phone}
                      onChange={e => { setPhone(sanitizePhoneInput(e.target.value)); setFieldErrors(p => ({ ...p, phone: undefined })); }}
                      aria-invalid={Boolean(fieldErrors.phone)}
                      aria-describedby={fieldErrors.phone ? 'lq-phone-err' : undefined}
                      className={`min-h-11 w-full px-3.5 py-2.5 bg-[var(--background)] border rounded-[var(--radius-sm)] font-mono text-sm text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/25 focus:bg-[var(--surface)] ${
                        fieldErrors.phone ? 'border-[var(--danger)]' : 'border-[var(--border-strong)] focus-visible:border-[var(--primary-strong)]'
                      }`}
                    />
                    {fieldErrors.phone && (
                      <p id="lq-phone-err" role="alert" className="text-xs font-medium text-[var(--danger)]">{fieldErrors.phone}</p>
                    )}
                  </div>
                </div>

                {/* 3 Tap Pills for Preferred Call Slot */}
                <div className="space-y-1.5">
                  <span id="lq-slot-label" className="block text-xs font-semibold text-[var(--text-primary)]">Preferred call slot</span>
                  <div role="group" aria-labelledby="lq-slot-label" className="grid grid-cols-3 gap-2">
                    {CALL_SLOTS.map(slot => {
                      const active = preferredTime === slot.id;
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setPreferredTime(slot.id)}
                          className={`min-h-11 rounded-[var(--radius-xs)] border px-2 py-2 text-xs font-semibold transition-colors ${
                            active
                              ? 'border-[var(--primary-strong)] bg-[var(--primary-light)] text-[var(--primary-strong)]'
                              : 'border-[var(--border-strong)] bg-[var(--background)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {slot.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Unchecked-by-default explicit opt-in consent for finance summary */}
                {financeReady && financePlan && (
                  <label className="flex items-start gap-2.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] p-3 text-xs text-[var(--text-secondary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={shareFinanceSummary}
                      onChange={(e) => setShareFinanceSummary(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-[var(--border-strong)] accent-[var(--primary-strong)]"
                    />
                    <span>
                      Share a summary of my finance plan (estimated loan, affordability band and credit band, not my exact income) with the Propcinity team so they can advise me better.
                    </span>
                  </label>
                )}

                <p className="text-[11px] text-[var(--text-muted)]">
                  Builders only receive your contact details after you explicitly ask us to enquire on a specific project.
                </p>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="min-h-12 w-full flex items-center justify-center gap-2 bg-[var(--primary-strong)] hover:bg-[var(--primary-hover)] text-white font-semibold py-3 rounded-[var(--radius-sm)] disabled:opacity-60 transition-colors duration-150"
                >
                  {isLoading ? <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <CalendarDays className="w-4 h-4" aria-hidden="true" />}
                  <span>{isLoading ? 'Requesting call...' : 'Request Advisor Call'}</span>
                </button>
              </form>
            )}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
