'use client';

import { useState, useEffect } from "react";
import { ArrowLeft, Target, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import SectionContainer from "@/components/layout/SectionContainer";
import { UserIntent } from "@/types/user";
import { toast } from "sonner";

import { storage, STORAGE_KEYS } from "@/lib/storage";
import { useGuestMode } from "@/hooks/useGuestMode";

export default function PreferencesPage() {
  const router = useRouter();
  const { isGuest, isChecking } = useGuestMode();
  const [intent, setIntent] = useState<UserIntent | null>(null);

  useEffect(() => {
    if (isChecking) return;
    if (isGuest) router.replace('/auth/signin?next=/profile/preferences');
  }, [isGuest, isChecking, router]);

  useEffect(() => {
    const saved = storage.get<UserIntent | null>(STORAGE_KEYS.USER_INTENT, null);
    if (saved) setIntent(saved);
  }, []);

  if (isGuest) {
    return (
      <div className="min-h-screen bg-[var(--background)] flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-[var(--text-muted)]" aria-hidden="true" />
      </div>
    );
  }

  const handleReset = () => {
    if (typeof window !== 'undefined' && !window.confirm('Reset your saved buyer brief? You can recreate it anytime in 60 seconds.')) {
      return;
    }
    storage.remove(STORAGE_KEYS.USER_INTENT);
    setIntent(null);
    window.dispatchEvent(new Event('propcinity:intent-updated'));
    toast.success('Preferences cleared. You can set a fresh brief anytime.');
  };

  const displayValue = (val: any) => {
    if (!val) return 'Not set';
    if (typeof val === 'object' && 'min' in val) {
      return `₹${(val.min / 100000).toFixed(0)}L – ₹${(val.max / 100000).toFixed(0)}L`;
    }
    if (Array.isArray(val)) return val.join(', ') || 'Not set';
    return String(val).replace(/_/g, ' ');
  };

  const prefRows = intent ? [
    { label: 'Location', value: intent.location, mono: false },
    { label: 'Work Location', value: intent.workLocation, mono: false },
    { label: 'Budget Range', value: intent.budget, mono: true },
    { label: 'Purpose', value: intent.purpose, mono: false },
    { label: 'Property Types', value: intent.propertyType, mono: false },
    { label: 'Timeline', value: intent.timeline, mono: false },
  ] : [];

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <SectionContainer className="max-w-3xl py-6 space-y-6">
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
            Preferences
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Criteria used to check fit and order recommendations across projects.
          </p>
        </div>

        {intent ? (
          <div className="space-y-4">
            <dl className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] overflow-hidden divide-y divide-[var(--border)]">
              {prefRows.map((row) => (
                <div
                  key={row.label}
                  className="px-5 py-4 flex items-center justify-between gap-4"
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
                onClick={handleReset}
                className="px-5 py-3 bg-[var(--surface)] border border-[var(--danger)]/35 text-[var(--danger)] text-sm font-semibold rounded-[var(--radius-sm)] hover:bg-[var(--danger-light)] transition-colors duration-150"
              >
                Reset
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] px-6 py-14 flex flex-col items-center justify-center text-center space-y-4">
            <Target className="h-7 w-7 text-[var(--primary-strong)]" aria-hidden="true" />
            <div className="space-y-1.5">
              <h2
                className="text-xl font-bold text-[var(--text-primary)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                No preferences yet
              </h2>
              <p className="text-sm text-[var(--text-secondary)] max-w-xs mx-auto">
                Take the 60-second quiz to get personalised recommendations.
              </p>
            </div>
            <button
              type="button"
              onClick={() => router.push('/onboarding')}
              className="px-6 py-3 bg-[var(--primary-strong)] text-white text-sm font-semibold rounded-[var(--radius-sm)] hover:bg-[#AD2E00] transition-colors duration-150"
            >
              Take the Quiz
            </button>
          </div>
        )}
      </SectionContainer>
    </div>
  );
}
