'use client';

import { useState, useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, Target, Wallet, Trash2, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import SectionContainer from "@/components/layout/SectionContainer";
import { UserIntent } from "@/types/user";
import { toast } from "sonner";
import { storage, STORAGE_KEYS } from "@/lib/storage";
import { useGuestMode } from "@/hooks/useGuestMode";
import { useFinanceProfile } from "@/hooks/useFinanceProfile";
import { maxAffordablePrice } from "@/lib/finance-engine";
import { formatINR } from "@/lib/finance-calculations";
import { createClient } from "@/lib/supabase";
import { AUTH_SIGNUP_HREF } from "@/lib/auth-links";

export default function PreferencesPage() {
  const router = useRouter();
  const { isGuest, isChecking } = useGuestMode();
  const {
    finance,
    clear: clearFinanceProfile,
    saveToAccount,
    ready: financeReady,
  } = useFinanceProfile();

  const [intent, setIntent] = useState<UserIntent | null>(
    () => (typeof window === 'undefined' ? null : storage.get<UserIntent | null>(STORAGE_KEYS.USER_INTENT, null))
  );
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [clearFinancesOnReset, setClearFinancesOnReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    const syncIntent = () => {
      setIntent(storage.get<UserIntent | null>(STORAGE_KEYS.USER_INTENT, null));
    };
    window.addEventListener('propcinity:intent-updated', syncIntent);
    window.addEventListener('intentUpdated', syncIntent);
    return () => {
      window.removeEventListener('propcinity:intent-updated', syncIntent);
      window.removeEventListener('intentUpdated', syncIntent);
    };
  }, []);

  const hasAnyFinanceInput =
    finance.monthlyIncome > 0 ||
    (finance.coApplicantIncome ?? 0) > 0 ||
    finance.existingEmis > 0 ||
    finance.savings > 0 ||
    finance.age > 0 ||
    (finance.monthlyRent ?? 0) > 0;

  const estimatedMaxPrice = financeReady
    ? maxAffordablePrice(finance, { ratePct: finance.ratePct, tenureYears: finance.tenureYears })
    : 0;

  const handleConfirmReset = async () => {
    setResetting(true);
    try {
      storage.remove(STORAGE_KEYS.USER_INTENT);
      storage.set(STORAGE_KEYS.REJECTED_IDS, []);
      setIntent(null);
      window.dispatchEvent(new Event('propcinity:intent-updated'));
      window.dispatchEvent(new Event('intentUpdated'));

      if (!isGuest) {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          await supabase.from('user_intents').delete().eq('user_id', user.id);
        }
      }

      if (clearFinancesOnReset) {
        await clearFinanceProfile();
      }

      setShowResetConfirm(false);
      setClearFinancesOnReset(false);
      toast.success(
        clearFinancesOnReset
          ? 'Buyer brief and finance details cleared.'
          : 'Buyer brief cleared. Your finance details were kept.'
      );
    } catch {
      toast.error('Reset locally, but cloud sync failed. Please try again.');
    } finally {
      setResetting(false);
    }
  };

  const handleClearFinances = async () => {
    await clearFinanceProfile();
    toast.success('Finance details cleared.');
  };

  const displayValue = (val: unknown) => {
    if (!val) return 'Not set';
    if (typeof val === 'object' && val !== null && 'min' in val) {
      const b = val as { min: number; max: number; isOpenMax?: boolean };
      if (b.isOpenMax) return `${formatINR(b.min)} and above`;
      return `${formatINR(b.min)} - ${formatINR(b.max)}`;
    }
    if (Array.isArray(val)) return val.join(', ') || 'Not set';
    return String(val).replace(/_/g, ' ');
  };

  const prefRows = intent ? [
    { label: 'City', value: intent.city || intent.location, mono: false },
    { label: 'Preferred Areas', value: intent.subLocations, mono: false },
    { label: 'Budget Range', value: intent.budget, mono: true },
    { label: 'Bedrooms', value: intent.bhkType, mono: false },
    { label: 'Purpose', value: intent.purpose, mono: false },
    { label: 'Property Types', value: intent.propertyType, mono: false },
    { label: 'Timeline', value: intent.timeline, mono: false },
  ] : [];

  return (
    <div className="min-h-screen bg-[var(--background)] pb-16">
      <SectionContainer className="max-w-3xl py-6 space-y-8">
        {/* Back button */}
        <button
          type="button"
          onClick={() => router.back()}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back
        </button>

        <div className="space-y-1">
          <h1
            className="text-2xl font-bold text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Preferences &amp; Finances
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Your buyer brief and finance profile drive project ordering, affordability checks, compare, and loan calculators.
          </p>
        </div>

        {!isChecking && isGuest && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-xs">
            <span className="text-[var(--text-secondary)]">
              Saved locally on this device. No sign-in required to view or edit.
            </span>
            <Link
              href={AUTH_SIGNUP_HREF}
              className="font-semibold text-[var(--primary-strong)] underline underline-offset-4 hover:text-[var(--text-primary)]"
            >
              Create free account to sync
            </Link>
          </div>
        )}

        {/* Buyer brief section */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2
              className="text-lg font-bold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Buyer brief
            </h2>
            {intent && (
              <div className="flex items-center gap-3">
                <Link
                  href="/brief?step=1"
                  className="text-xs font-semibold text-[var(--primary-strong)] hover:underline"
                >
                  Edit brief
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setClearFinancesOnReset(false);
                    setShowResetConfirm(true);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--danger)] hover:underline"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset buyer brief
                </button>
              </div>
            )}
          </div>

          {intent ? (
            <div className="space-y-4">
              <dl className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] overflow-hidden divide-y divide-[var(--border)]">
                {prefRows.map((row) => (
                  <div
                    key={row.label}
                    className="px-5 py-3.5 flex items-center justify-between gap-4"
                  >
                    <dt className="text-sm text-[var(--text-secondary)] font-medium">{row.label}</dt>
                    <dd className={`text-sm font-semibold text-[var(--text-primary)] capitalize text-right ${row.mono ? 'font-mono' : ''}`}>
                      {displayValue(row.value)}
                    </dd>
                  </div>
                ))}
              </dl>

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={() => router.push('/brief?step=1')}
                  className="flex-1 min-h-11 py-3 bg-[var(--primary-strong)] text-white text-sm font-semibold rounded-[var(--radius-sm)] hover:bg-[var(--primary-hover)] transition-colors duration-150"
                >
                  Edit buyer brief
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setClearFinancesOnReset(false);
                    setShowResetConfirm(true);
                  }}
                  className="px-5 py-3 bg-[var(--surface)] border border-[var(--danger)]/35 text-[var(--danger)] text-sm font-semibold rounded-[var(--radius-sm)] hover:bg-[var(--danger-light)] transition-colors duration-150"
                >
                  Reset buyer brief
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] px-6 py-10 flex flex-col items-center justify-center text-center space-y-4">
              <Target className="h-7 w-7 text-[var(--primary-strong)]" aria-hidden="true" />
              <div className="space-y-1.5">
                <h3
                  className="text-lg font-bold text-[var(--text-primary)]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  No buyer brief yet
                </h3>
                <p className="text-sm text-[var(--text-secondary)] max-w-xs mx-auto">
                  Set your city, budget, bedrooms, and timeline to check fit across Pune projects.
                </p>
              </div>
              <button
                type="button"
                onClick={() => router.push('/brief?step=1')}
                className="min-h-11 px-6 py-2.5 bg-[var(--primary-strong)] text-white text-sm font-semibold rounded-[var(--radius-sm)] hover:bg-[var(--primary-hover)] transition-colors duration-150"
              >
                Build buyer brief
              </button>
            </div>
          )}
        </section>

        {/* My finances section */}
        <section id="finances" className="space-y-4 scroll-mt-20">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Wallet className="h-5 w-5 text-[var(--primary-strong)]" aria-hidden="true" />
              <h2
                className="text-lg font-bold text-[var(--text-primary)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                My finances
              </h2>
            </div>
            {hasAnyFinanceInput && (
              <button
                type="button"
                onClick={() => { void handleClearFinances(); }}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--danger)]/35 bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-light)] transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Clear my finance details
              </button>
            )}
          </div>

          {financeReady && estimatedMaxPrice > 0 ? (
            <div className="rounded-[var(--radius)] border border-[var(--primary-strong)]/25 bg-[var(--primary-light)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[var(--text-secondary)]">
                  Estimated affordable home price
                </p>
                <p className="mt-0.5 font-mono text-2xl font-bold text-[var(--primary-strong)]">
                  {formatINR(estimatedMaxPrice)}
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Includes estimated Maharashtra stamp duty, registration, and GST at {finance.ratePct}% for {finance.tenureYears} yrs.
                </p>
              </div>
              <Link
                href="/loans/affordability"
                className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--primary-strong)]/40 bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--primary-strong)] hover:bg-[var(--primary-strong)] hover:text-white transition-colors"
              >
                Full breakdown
              </Link>
            </div>
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">
              Not added yet. Add income, savings, and age to check affordability on every project.
            </p>
          )}

          <button
            type="button"
            onClick={() => router.push('/brief?step=2')}
            className="w-full min-h-11 py-3 bg-[var(--primary-strong)] text-white text-sm font-semibold rounded-[var(--radius-sm)] hover:bg-[var(--primary-hover)] transition-colors duration-150"
          >
            {financeReady ? 'Edit finances in buyer brief' : 'Add finances to buyer brief'}
          </button>
        </section>
      </SectionContainer>

      {/* Reset buyer brief confirmation dialog (asks whether to clear finance details too) */}
      {showResetConfirm && (
        <div role="dialog" aria-modal="true" aria-labelledby="reset-pref-title" className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close confirmation"
            onClick={() => setShowResetConfirm(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
          />
          <div className="relative z-10 w-full max-w-md rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface)] p-6 shadow-[var(--shadow-lg)] space-y-4">
            <h2 id="reset-pref-title" className="text-lg font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
              Reset your buyer brief?
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              This clears your saved city, localities, budget, and brief preferences on this device{!isGuest ? ' and across your synced account' : ''}.
            </p>
            {hasAnyFinanceInput && (
              <label className="flex items-start gap-2.5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-3 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={clearFinancesOnReset}
                  onChange={(e) => setClearFinancesOnReset(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-[var(--border-strong)] accent-[var(--danger)]"
                />
                <span className="leading-relaxed text-[var(--text-secondary)]">
                  <strong className="font-semibold text-[var(--text-primary)]">Also clear my finance details</strong>
                  {' '}(income, EMIs, savings, and age{saveToAccount ? ' — including the copy saved to your account' : ''}).
                </span>
              </label>
            )}
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="min-h-11 px-4 py-2 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={handleConfirmReset}
                className="min-h-11 px-4 py-2 rounded-[var(--radius-xs)] bg-[var(--danger)] text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                {resetting ? 'Resetting...' : 'Reset brief'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
