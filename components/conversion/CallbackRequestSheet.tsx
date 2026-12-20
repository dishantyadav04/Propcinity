'use client';

import { useState, useEffect } from "react";
import { Drawer } from "vaul";
import { X, CalendarDays, CheckCircle2, Loader2, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { storage, STORAGE_KEYS } from "@/lib/storage";
import { useFinanceProfile } from "@/hooks/useFinanceProfile";
import { buildGeneralFinanceSnapshot, suggestLeadFinanceFields } from "@/lib/finance-snapshot-schema";
import { trackFinanceSummaryShared } from "@/lib/posthog-events";
import { sanitizePhoneInput, toIndianMobile } from "@/lib/phone";

interface CallbackRequestSheetProps {
  isOpen: boolean;
  onClose: () => void;
  triggerSource?: string;
}

export default function CallbackRequestSheet({
  isOpen,
  onClose,
  triggerSource = 'ai_chat_callback',
}: CallbackRequestSheetProps) {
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

  useEffect(() => {
    if (!isOpen) setStep(1);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const intent = storage.get<Record<string, any> | null>(STORAGE_KEYS.USER_INTENT, null);
    if (intent?.name) setName(intent.name);
    if (intent?.phone) setPhone(toIndianMobile(intent.phone));
    if (intent?.purpose) {
      const mapped = intent.purpose === 'self-use' ? 'self_use' : intent.purpose;
      setPurpose(mapped);
    }
    if (intent?.timeline) setTimeline(intent.timeline);

    import('@/lib/supabase').then(({ createClient }) => {
      const supabase = createClient();
      supabase.auth.getUser().then(({ data: { user } }) => {
        if (!user) return;

        supabase.from('user_profiles')
          .select('display_name, phone')
          .eq('id', user.id)
          .single()
          .then(({ data }) => {
            if (data?.display_name) setName(prev => prev || data.display_name);
            if (data?.phone) setPhone(prev => prev || toIndianMobile(data.phone));
          });

        supabase.from('user_intents')
          .select('purpose, timeline')
          .eq('user_id', user.id)
          .maybeSingle()
          .then(({ data }) => {
            if (data?.purpose) {
              const mapped = data.purpose === 'self-use' ? 'self_use' : data.purpose;
              setPurpose(prev => prev || (mapped as any));
            }
            if (data?.timeline) {
              const map: Record<string, string> = {
                under_1_year: 'within_3_months',
                '1_to_2_years': '3_6_months',
                '3_to_5_years': '6_12_months',
                '5_plus': 'exploring',
              };
              setTimeline(prev => prev || (map[data.timeline] ?? data.timeline));
            }
          });
      });
    });
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanPhone = toIndianMobile(phone);
    setIsLoading(true);

    try {
      const shouldShareFinance = Boolean(shareFinanceSummary && financeReady);
      const financePayload = shouldShareFinance
        ? {
            financeConsent: true as const,
            financeSnapshot: buildGeneralFinanceSnapshot(finance),
          }
        : {};

      const res = await fetch('/api/leads/callback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          phone: cleanPhone,
          preferredTime,
          timeline,
          budgetReady,
          financeType,
          purpose,
          triggerSource,
          ...financePayload,
        }),
      });

      if (res.status === 409) {
        toast.error("You've already requested a callback. Our team will contact you soon.");
        setIsLoading(false);
        return;
      }
      if (!res.ok) throw new Error('Failed');
      if (shouldShareFinance) {
        trackFinanceSummaryShared({ source: triggerSource });
      }
      setShareFinanceSummary(false);
      setIsSuccess(true);
      toast.success('Callback requested!');
      setTimeout(() => { setIsSuccess(false); onClose(); }, 2000);
    } catch {
      toast.error('Could not submit your callback request. Check your connection and try again.');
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
    if (financeReady) {
      const snap = buildGeneralFinanceSnapshot(finance);
      const suggested = suggestLeadFinanceFields({
        verdict: snap.verdict,
        eligibleLoan: snap.eligibleLoan,
        surplus: snap.verdict === 'short' ? -1 : 0,
      });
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
                <h2 className="text-xl font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>Talk to a Pune Expert</h2>
                <p className="text-sm text-[var(--text-muted)]">Get personalized property guidance from our advisors</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close callback form"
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
                  <label htmlFor="cb-name" className="block text-xs font-semibold text-[var(--text-primary)]">Full Name</label>
                  <input id="cb-name" required type="text" placeholder="Enter your full name"
                    value={name} onChange={e => setName(e.target.value)}
                    className="w-full px-3.5 py-3 bg-[var(--background)] border border-[var(--border-strong)] rounded-[var(--radius-sm)] text-sm text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/25 focus-visible:border-[var(--primary-strong)] focus:bg-[var(--surface)]" />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="cb-phone" className="block text-xs font-semibold text-[var(--text-primary)]">Phone Number</label>
                  <input id="cb-phone" required type="tel" placeholder="98765 43210"
                    value={phone} onChange={e => setPhone(sanitizePhoneInput(e.target.value))}
                    className="w-full px-3.5 py-3 bg-[var(--background)] border border-[var(--border-strong)] rounded-[var(--radius-sm)] font-mono text-sm text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/25 focus-visible:border-[var(--primary-strong)] focus:bg-[var(--surface)]" />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="cb-time" className="block text-xs font-semibold text-[var(--text-primary)]">Preferred Time</label>
                  <select id="cb-time" value={preferredTime} onChange={e => setPreferredTime(e.target.value)}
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
                    <label htmlFor="cb-timeline" className="block text-xs font-semibold text-[var(--text-primary)]">When are you planning to buy?</label>
                    <select id="cb-timeline" value={timeline} onChange={e => setTimeline(e.target.value)}
                      className="w-full px-3.5 py-3 bg-[var(--background)] border border-[var(--border-strong)] rounded-[var(--radius-sm)] text-sm text-[var(--text-primary)]">
                      <option value="within_3_months">Within 3 months</option>
                      <option value="3_6_months">3-6 months</option>
                      <option value="6_12_months">6-12 months</option>
                      <option value="exploring">Just exploring</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="cb-budget" className="block text-xs font-semibold text-[var(--text-primary)]">Is your budget ready?</label>
                    <select id="cb-budget" value={budgetReady} onChange={e => setBudgetReady(e.target.value)}
                      className="w-full px-3.5 py-3 bg-[var(--background)] border border-[var(--border-strong)] rounded-[var(--radius-sm)] text-sm text-[var(--text-primary)]">
                      <option value="yes_full">Yes, fully ready</option>
                      <option value="yes_partial">Partially ready</option>
                      <option value="loan_approved">Loan approved</option>
                      <option value="no_still_planning">Still planning</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="cb-finance" className="block text-xs font-semibold text-[var(--text-primary)]">How will you finance?</label>
                    <select id="cb-finance" value={financeType} onChange={e => setFinanceType(e.target.value)}
                      className="w-full px-3.5 py-3 bg-[var(--background)] border border-[var(--border-strong)] rounded-[var(--radius-sm)] text-sm text-[var(--text-primary)]">
                      <option value="self_funded">Self-funded</option>
                      <option value="loan_approved">Loan (already approved)</option>
                      <option value="loan_not_applied">Loan (not applied yet)</option>
                      <option value="unsure">Not sure yet</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="cb-purpose" className="block text-xs font-semibold text-[var(--text-primary)]">Purpose of purchase?</label>
                    <select id="cb-purpose" value={purpose} onChange={e => setPurpose(e.target.value)}
                      className="w-full px-3.5 py-3 bg-[var(--background)] border border-[var(--border-strong)] rounded-[var(--radius-sm)] text-sm text-[var(--text-primary)]">
                      <option value="self_use">Self use</option>
                      <option value="investment">Investment</option>
                      <option value="both">Both</option>
                    </select>
                  </div>

                  {financeReady && (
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
