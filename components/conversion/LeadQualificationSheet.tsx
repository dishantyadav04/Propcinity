'use client';

import { useState, useEffect, useMemo, useRef } from "react";
import { Drawer } from "vaul";
import { X, CalendarDays, CheckCircle2, Loader2, ArrowLeft } from "lucide-react";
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

export default function LeadQualificationSheet({ isOpen, onClose, project, unitConfig }: LeadQualificationSheetProps) {
  const { dashboard, ready: dashboardReady } = useDashboardMembership();
  const { finance, ready: financeReady } = useFinanceProfile();
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredTime, setPreferredTime] = useState('morning');
  const [step, setStep] = useState<1 | 2>(1);
  const [timeline, setTimeline] = useState<string>('exploring');
  const [budgetReady, setBudgetReady] = useState<string>('no_still_planning');
  const [financeType, setFinanceType] = useState<string>('unsure');
  const [purpose, setPurpose] = useState<string>('self_use');
  const [shareFinanceSummary, setShareFinanceSummary] = useState(false);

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

  useEffect(() => {
    if (isOpen) {
      // Reopening (possibly for another project) must never show a stale success screen.
      if (closeTimer.current) { clearTimeout(closeTimer.current); closeTimer.current = null; }
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset a stale success screen when the sheet reopens
      setIsSuccess(false);
    }
  }, [isOpen, project.id]);

  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current); }, []);

  useEffect(() => {
    if (!isOpen) setStep(1);
  }, [isOpen]);

  // Pre-fill from storage + Supabase for signed-in users
  useEffect(() => {
    if (!isOpen) return

    // 1. localStorage first (fast, works offline)
    const intent = storage.get<Record<string, any> | null>(STORAGE_KEYS.USER_INTENT, null)
    if (intent?.name)    setName(intent.name)
    if (intent?.phone)   setPhone(toIndianMobile(intent.phone))
    if (intent?.purpose) {
      const mapped = intent.purpose === 'self-use' ? 'self_use' : intent.purpose
      setPurpose(mapped)
    }
    if (intent?.timeline) setTimeline(intent.timeline)

    // 2. Supabase fallback for signed-in users (cross-device)
    import('@/lib/supabase').then(({ createClient }) => {
      const supabase = createClient()
      supabase.auth.getUser().then(({ data: { user } }) => {
        if (!user) return

        supabase.from('user_profiles')
          .select('display_name, phone')
          .eq('id', user.id)
          .single()
          .then(({ data }) => {
            if (data?.display_name) setName(prev => prev || data.display_name)
            if (data?.phone) setPhone(prev => prev || toIndianMobile(data.phone))
          })

        supabase.from('user_intents')
          .select('purpose, timeline')
          .eq('user_id', user.id)
          .maybeSingle()
          .then(({ data }) => {
            if (data?.purpose) {
              const mapped = data.purpose === 'self-use' ? 'self_use' : data.purpose
              if (!intent?.purpose) setPurpose(mapped as any)
            }
            if (data?.timeline) {
              const map: Record<string, string> = {
                under_1_year: 'within_3_months',
                '1_to_2_years': '3_6_months',
                '3_to_5_years': '6_12_months',
                '5_plus': 'exploring',
              }
              if (!intent?.timeline) setTimeline(map[data.timeline] ?? data.timeline)
            }
          })
      })
    })
  }, [isOpen])

  const TIMELINE_MAP: Record<string, string> = {
    under_1_year:  'within_3_months',
    '1_to_2_years': '3_6_months',
    '3_to_5_years': '6_12_months',
    '5_plus':       'exploring',
    // pass-through if already in leads format
    within_3_months: 'within_3_months',
    '3_6_months':    '3_6_months',
    '6_12_months':   '6_12_months',
    exploring:       'exploring',
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanPhone = toIndianMobile(phone);
    setIsLoading(true);

    const savedIds   = storage.get<string[]>(STORAGE_KEYS.SAVED_IDS, []);
    const rejectedIds = storage.get<string[]>(STORAGE_KEYS.REJECTED_IDS, []);
    // auto-matched + manually added (what the buyer actually sees on their Dashboard)
    const curatedIds  = dashboardReady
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
          name,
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
          // Buyer context
          savedProjectIds:    savedIds,
          rejectedProjectIds: rejectedIds,
          curatedProjectIds:  curatedIds,
          ...financePayload,
        }),
      });
      if (res.status === 409) {
        toast.error("You've already requested a consultation for this project.");
        setIsLoading(false);
        return;
      }
      if (!res.ok) throw new Error('Failed');
      if (shouldShareFinance) {
        trackFinanceSummaryShared({ source: 'consultation_sheet' });
      }
      setShareFinanceSummary(false);
      setIsSuccess(true);
      toast.success('Consultation requested!');
      closeTimer.current = setTimeout(() => {
        closeTimer.current = null;
        setIsSuccess(false);
        onClose();
      }, 2000);
    } catch {
      toast.error('Could not submit your consultation request. Check your connection and try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleNext = () => {
    if (!name.trim() || !phone.trim()) {
      toast.error('Please fill name and phone');
      return;
    }
    const cleanPhone = toIndianMobile(phone);
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      toast.error('Please enter a valid 10-digit Indian mobile number');
      return;
    }
    if (financePlan) {
      const suggested = suggestLeadFinanceFields(financePlan);
      if (budgetReady === 'no_still_planning') setBudgetReady(suggested.budgetReady);
      if (financeType === 'unsure') setFinanceType(suggested.financeType);
    }
    setShareFinanceSummary(false);
    setStep(2);
  };

  return (
    <Drawer.Root open={isOpen} onOpenChange={onClose} noBodyStyles preventScrollRestoration>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 bg-black/60 z-50" />
        <Drawer.Content className="fixed bottom-0 left-0 right-0 z-50 mt-24 flex flex-col rounded-t-[var(--radius-xl)] bg-[var(--surface)] border-t border-[var(--border)] max-h-[96vh] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]">
          <div className="mx-auto mt-3 h-1.5 w-12 shrink-0 rounded-full bg-[var(--border-strong)]" />
          
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h2 className="text-xl font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>Talk to Advisor</h2>
                <p className="text-sm text-[var(--text-muted)]">Get expert guidance for {project.name}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close consultation form"
                className="p-2 bg-[var(--surface-raised)] border border-[var(--border)] rounded-[var(--radius-xs)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {isSuccess ? (
              <div className="py-12 flex flex-col items-center justify-center space-y-4 text-center">
                <CheckCircle2 className="w-14 h-14 text-[var(--success)]" aria-hidden="true" />
                <div>
                  <h3 className="text-lg font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>Request Received</h3>
                  <p className="text-sm text-[var(--text-secondary)] mt-1">Our property advisor will contact you shortly.</p>
                </div>
              </div>
            ) : step === 1 ? (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="lq-name" className="block text-xs font-semibold text-[var(--text-primary)]">Full Name</label>
                  <input id="lq-name" required type="text" placeholder="Enter your full name"
                    value={name} onChange={e => setName(e.target.value)}
                    className="w-full px-3.5 py-3 bg-[var(--background)] border border-[var(--border-strong)] rounded-[var(--radius-sm)] text-sm text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/25 focus-visible:border-[var(--primary-strong)] focus:bg-[var(--surface)]" />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="lq-phone" className="block text-xs font-semibold text-[var(--text-primary)]">Phone Number</label>
                  <input id="lq-phone" required type="tel" placeholder="98765 43210"
                    value={phone} onChange={e => setPhone(sanitizePhoneInput(e.target.value))}
                    className="w-full px-3.5 py-3 bg-[var(--background)] border border-[var(--border-strong)] rounded-[var(--radius-sm)] font-mono text-sm text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/25 focus-visible:border-[var(--primary-strong)] focus:bg-[var(--surface)]" />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="lq-time" className="block text-xs font-semibold text-[var(--text-primary)]">Preferred Time</label>
                  <select id="lq-time" value={preferredTime} onChange={e => setPreferredTime(e.target.value)}
                    className="w-full px-3.5 py-3 bg-[var(--background)] border border-[var(--border-strong)] rounded-[var(--radius-sm)] text-sm text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/25 focus-visible:border-[var(--primary-strong)] focus:bg-[var(--surface)]">
                    <option value="morning">Morning (9AM - 12PM)</option>
                    <option value="afternoon">Afternoon (12PM - 4PM)</option>
                    <option value="evening">Evening (4PM - 7PM)</option>
                  </select>
                </div>
                
                <button type="button" onClick={handleNext}
                  className="w-full bg-[var(--primary-strong)] hover:bg-[#AE2E00] text-white font-semibold py-3.5 rounded-[var(--radius-sm)] mt-4 transition-colors duration-150">
                  Continue
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <button type="button" onClick={() => setStep(1)}
                  className="flex items-center gap-1 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150">
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Back
                </button>

                <div className="space-y-4">
                  <h3 className="text-sm font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>A few quick questions</h3>
                  
                  <div className="space-y-1.5">
                    <label htmlFor="lq-timeline" className="block text-xs font-semibold text-[var(--text-primary)]">When are you planning to buy?</label>
                    <select id="lq-timeline" value={timeline} onChange={e => setTimeline(e.target.value)}
                      className="w-full px-3.5 py-3 bg-[var(--background)] border border-[var(--border-strong)] rounded-[var(--radius-sm)] text-sm text-[var(--text-primary)]">
                      <option value="within_3_months">Within 3 months</option>
                      <option value="3_6_months">3-6 months</option>
                      <option value="6_12_months">6-12 months</option>
                      <option value="exploring">Just exploring</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="lq-budget" className="block text-xs font-semibold text-[var(--text-primary)]">Is your budget ready?</label>
                    <select id="lq-budget" value={budgetReady} onChange={e => setBudgetReady(e.target.value)}
                      className="w-full px-3.5 py-3 bg-[var(--background)] border border-[var(--border-strong)] rounded-[var(--radius-sm)] text-sm text-[var(--text-primary)]">
                      <option value="yes_full">Yes, fully ready</option>
                      <option value="yes_partial">Partially ready</option>
                      <option value="loan_approved">Loan approved</option>
                      <option value="no_still_planning">Still planning</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="lq-finance" className="block text-xs font-semibold text-[var(--text-primary)]">How will you finance?</label>
                    <select id="lq-finance" value={financeType} onChange={e => setFinanceType(e.target.value)}
                      className="w-full px-3.5 py-3 bg-[var(--background)] border border-[var(--border-strong)] rounded-[var(--radius-sm)] text-sm text-[var(--text-primary)]">
                      <option value="self_funded">Self-funded</option>
                      <option value="loan_approved">Loan (already approved)</option>
                      <option value="loan_not_applied">Loan (not applied yet)</option>
                      <option value="unsure">Not sure yet</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="lq-purpose" className="block text-xs font-semibold text-[var(--text-primary)]">Purpose of purchase?</label>
                    <select id="lq-purpose" value={purpose} onChange={e => setPurpose(e.target.value)}
                      className="w-full px-3.5 py-3 bg-[var(--background)] border border-[var(--border-strong)] rounded-[var(--radius-sm)] text-sm text-[var(--text-primary)]">
                      <option value="self_use">Self use</option>
                      <option value="investment">Investment</option>
                      <option value="both">Both</option>
                    </select>
                  </div>

                  {financeReady && financePlan && (
                    <label className="flex items-start gap-2.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] p-3 text-xs text-[var(--text-secondary)]">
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
                </div>
                
                <button type="submit" disabled={isLoading}
                  className="w-full flex items-center justify-center gap-2 bg-[var(--primary-strong)] hover:bg-[#AE2E00] text-white font-semibold py-3.5 rounded-[var(--radius-sm)] mt-4 disabled:opacity-70 transition-colors duration-150">
                  {isLoading ? <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <CalendarDays className="w-4 h-4" aria-hidden="true" />}
                  <span>{isLoading ? 'Submitting...' : 'Request Call Back'}</span>
                </button>
              </form>
            )}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
