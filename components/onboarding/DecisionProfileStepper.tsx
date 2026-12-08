'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Building2, CheckCircle2, Home, Landmark, LandPlot, MapPin, TrendingUp, Wallet } from 'lucide-react'
import Stepper from '@/components/ui/Stepper'
import Card from '@/components/ui/Card'
import Chip from '@/components/ui/Chip'
import Badge from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import {
  evaluateBudgetReadiness,
  getStepsForPaymentMode,
  profileToUserIntent,
  type BuyerGoal,
  type BuyerPaymentMode,
  type BuyerProfileInput,
  type BuyerPropertyType,
} from '@/lib/decision-profile'
import { formatINR } from '@/lib/finance-calculations'
import { storage, STORAGE_KEYS } from '@/lib/storage'
import { stampIntent, pushIntent } from '@/lib/cloud-sync'

const PROFILE_STORAGE_KEY = 'propcinity_decision_profile'

const BUDGET_PRESETS = [
  { label: '₹80 L', value: 8_000_000 },
  { label: '₹1.25 Cr', value: 12_500_000 },
  { label: '₹1.75 Cr', value: 17_500_000 },
  { label: '₹2.50 Cr', value: 25_000_000 },
]

const FAMILY_NEEDS = [
  'Good school nearby',
  'Low density',
  'Covered parking',
  'Metro connectivity',
  'Senior-friendly lift & ramp',
  'Park or green belt',
  'Quiet residential lane',
  'Hospital within 15 min',
  'EV charging',
  'Power backup',
]

const PUNE_HUBS = [
  'Hinjewadi Phase 1–3',
  'Baner / Balewadi',
  'Wakad',
  'Kharadi / EON IT Park',
  'Magarpatta / Hadapsar',
  'Viman Nagar / Kalyani Nagar',
  'Kothrud / Bavdhan',
  'Aundh / Shivajinagar',
  'NIBM / Undri',
]

const DEFAULT_PROFILE: BuyerProfileInput = {
  goal: 'live_in',
  property_type: 'flat',
  city: 'Pune',
  payment_mode: 'loan',
  budget_min: 0,
  budget_max: 12_500_000,
  monthly_income: 250_000,
  existing_emis: 15_000,
  down_payment: 3_000_000,
  family_needs: [],
  work_location: '',
  family_location: '',
  preferred_localities: [],
  current_step: 1,
}

function loadInitialLocalProfile(): BuyerProfileInput {
  if (typeof window === 'undefined') return DEFAULT_PROFILE
  const local = storage.get<BuyerProfileInput | null>(PROFILE_STORAGE_KEY, null)
  return local ? { ...DEFAULT_PROFILE, ...local } : DEFAULT_PROFILE
}

export function DecisionProfileStepper() {
  const [profile, setProfile] = useState<BuyerProfileInput>(loadInitialLocalProfile)
  const [stepIndex, setStepIndex] = useState<number>(() => {
    const local = loadInitialLocalProfile()
    const list = getStepsForPaymentMode(local.payment_mode ?? 'loan')
    return Math.min(Math.max(0, (local.current_step ?? 1) - 1), list.length - 1)
  })
  const [showResult, setShowResult] = useState<boolean>(() => Boolean(loadInitialLocalProfile().completed))
  const [saving, setSaving] = useState(false)

  // Resume cloud progress for signed-in buyers
  useEffect(() => {
    let active = true
    fetch('/api/buyer-profile')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json?.profile) return
        const row = json.profile as Record<string, unknown>
        const resumed: BuyerProfileInput = {
          goal: (row.goal as BuyerGoal) || 'live_in',
          property_type: (row.property_type as BuyerPropertyType) || 'flat',
          city: (row.city as string) || 'Pune',
          payment_mode: (row.payment_mode as BuyerPaymentMode) || 'loan',
          budget_min: Number(row.budget_min ?? 0),
          budget_max: Number(row.budget_max ?? 12_500_000),
          monthly_income: row.monthly_income != null ? Number(row.monthly_income) : null,
          existing_emis: Number(row.existing_emis ?? 0),
          down_payment: row.down_payment != null ? Number(row.down_payment) : null,
          family_needs: Array.isArray(row.family_needs) ? (row.family_needs as string[]) : [],
          work_location: (row.work_location as string | null) ?? '',
          family_location: (row.family_location as string | null) ?? '',
          preferred_localities: Array.isArray(row.preferred_localities)
            ? (row.preferred_localities as string[])
            : [],
          current_step: Number(row.current_step ?? 1),
          completed: Boolean(row.completed_at),
        }
        setProfile(resumed)
        storage.set(PROFILE_STORAGE_KEY, resumed)
      })
      .catch(() => {
        // Guest or offline: localStorage resume remains active
      })
    return () => {
      active = false
    }
  }, [])

  const steps = useMemo(() => getStepsForPaymentMode(profile.payment_mode), [profile.payment_mode])
  const safeIndex = Math.min(stepIndex, steps.length - 1)
  const currentStepId = steps[safeIndex] ?? 'goal'
  const readiness = useMemo(() => evaluateBudgetReadiness(profile), [profile])

  const persistProgress = async (nextProfile: BuyerProfileInput, completed = false) => {
    const payload: BuyerProfileInput = { ...nextProfile, completed }
    storage.set(PROFILE_STORAGE_KEY, payload)

    const bridgedIntent = stampIntent(profileToUserIntent(payload) as unknown as Record<string, unknown>)
    storage.set(STORAGE_KEYS.USER_INTENT, bridgedIntent)
    if (completed) {
      storage.set(STORAGE_KEYS.ONBOARDING_DONE, true)
      pushIntent(bridgedIntent).catch(() => {})
    }

    setSaving(true)
    try {
      await fetch('/api/buyer-profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
    } catch {
      // Guest or transient network failure; local progress is already saved
    } finally {
      setSaving(false)
    }
  }

  const advance = async () => {
    const nextIdx = safeIndex + 1
    if (nextIdx >= steps.length) {
      const finished = { ...profile, current_step: steps.length, completed: true }
      setProfile(finished)
      await persistProgress(finished, true)
      setShowResult(true)
      return
    }
    const updated = { ...profile, current_step: nextIdx + 1 }
    setProfile(updated)
    setStepIndex(nextIdx)
    void persistProgress(updated, false)
  }

  const goBack = () => {
    if (showResult) {
      setShowResult(false)
      return
    }
    if (safeIndex > 0) {
      const prevIdx = safeIndex - 1
      const updated = { ...profile, current_step: prevIdx + 1 }
      setProfile(updated)
      setStepIndex(prevIdx)
    }
  }

  const toggleNeed = (need: string) => {
    setProfile((prev) => {
      const exists = prev.family_needs.includes(need)
      return {
        ...prev,
        family_needs: exists
          ? prev.family_needs.filter((item) => item !== need)
          : [...prev.family_needs, need],
      }
    })
  }

  const toggleLocality = (loc: string) => {
    setProfile((prev) => {
      const exists = prev.preferred_localities.includes(loc)
      return {
        ...prev,
        preferred_localities: exists
          ? prev.preferred_localities.filter((item) => item !== loc)
          : [...prev.preferred_localities, loc].slice(0, 5),
      }
    })
  }

  // Final Budget Result Screen
  if (showResult) {
    const badgeTone =
      readiness.readiness === 'green'
        ? 'success'
        : readiness.readiness === 'amber'
          ? 'warning'
          : 'danger'

    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col bg-[var(--background)] px-4 pb-28 pt-6 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={goBack}
            className="text-sm font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Edit answers
          </button>
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Your budget readiness
          </span>
        </div>

        <Card padding="lg" className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Realistic all-in budget
            </span>
            <Badge tone={badgeTone}>{readiness.readinessLabel}</Badge>
          </div>
          <p
            className="text-4xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-5xl"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {formatINR(readiness.realisticBudget)}
          </p>
          {readiness.paymentMode === 'loan' ? (
            <p className="text-sm font-semibold text-[var(--text-secondary)]">
              Estimated EMI: {formatINR(readiness.estimatedEmi)} / month ({readiness.tenureYears} yrs at {readiness.ratePct}%) · Loan {formatINR(readiness.loanAmount)}
            </p>
          ) : (
            <p className="text-sm font-semibold text-[var(--text-secondary)]">
              Cash / self-funded purchase · Estimated all-in outlay {formatINR(readiness.outlay.totalAllIn)}
            </p>
          )}
          <div className="flex items-center gap-1.5 pt-1" aria-label="Readiness scale">
            <span className={`h-2 flex-1 rounded-full ${readiness.readiness === 'red' ? 'bg-[var(--danger)]' : 'bg-[var(--danger)]/20'}`} />
            <span className={`h-2 flex-1 rounded-full ${readiness.readiness === 'amber' ? 'bg-[var(--warning)]' : 'bg-[var(--warning)]/20'}`} />
            <span className={`h-2 flex-1 rounded-full ${readiness.readiness === 'green' ? 'bg-[var(--success)]' : 'bg-[var(--success)]/20'}`} />
          </div>
        </Card>

        <Card padding="lg" className="mt-5 space-y-3">
          <h2 className="text-base font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
            3 tips for your budget
          </h2>
          <ul className="space-y-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
            {readiness.tips.map((tip) => (
              <li key={tip} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" />
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card padding="lg" className="mt-5 space-y-3">
          <h2 className="text-base font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
            Total outlay breakdown
          </h2>
          <dl className="divide-y divide-[var(--border)] text-sm">
            <div className="flex justify-between py-2">
              <dt className="text-[var(--text-secondary)]">Base property price</dt>
              <dd className="font-bold text-[var(--text-primary)]">{formatINR(readiness.outlay.basePropertyPrice)}</dd>
            </div>
            <div className="flex justify-between py-2">
              <dt className="text-[var(--text-secondary)]">Stamp duty (7% est.)</dt>
              <dd className="font-bold text-[var(--text-primary)]">{formatINR(readiness.outlay.stampDuty)}</dd>
            </div>
            <div className="flex justify-between py-2">
              <dt className="text-[var(--text-secondary)]">Registration (capped)</dt>
              <dd className="font-bold text-[var(--text-primary)]">{formatINR(readiness.outlay.registration)}</dd>
            </div>
            <div className="flex justify-between py-2">
              <dt className="text-[var(--text-secondary)]">GST &amp; legal estimate</dt>
              <dd className="font-bold text-[var(--text-primary)]">{formatINR(readiness.outlay.gstAndLegal)}</dd>
            </div>
            <div className="flex justify-between pt-3 text-base">
              <dt className="font-bold text-[var(--text-primary)]">Total all-in estimate</dt>
              <dd className="font-extrabold text-[var(--primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                {formatINR(readiness.outlay.totalAllIn)}
              </dd>
            </div>
          </dl>
        </Card>

        <p className="mt-4 text-xs leading-relaxed text-[var(--text-muted)]">
          {readiness.disclaimer}
        </p>

        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--background)]/95 px-4 py-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] backdrop-blur-sm">
          <div className="mx-auto max-w-xl">
            <Link
              href="/shortlist"
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--primary)] px-6 text-base font-bold text-white shadow-[var(--shadow-primary)] hover:opacity-90"
            >
              <span>See my shortlist</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    )
  }

  const STEP_META: Record<string, { title: string; subtitle: string }> = {
    goal: {
      title: 'What is this property for?',
      subtitle: 'We weight locality indicators differently for living in versus long-term investment.',
    },
    property_type: {
      title: 'What kind of property are you considering?',
      subtitle: 'Verification checklists and snagging guides adapt to your property type.',
    },
    city: {
      title: 'Which city are you buying in?',
      subtitle: 'Propcinity currently provides deep locality intelligence across Pune micro-markets.',
    },
    payment_mode: {
      title: 'How do you plan to fund the purchase?',
      subtitle: 'Loan buyers get EMI stress-testing; cash buyers get escrow and independent title checks.',
    },
    budget: {
      title: 'What is your comfortable total budget?',
      subtitle: 'Include stamp duty and registration — we will check your all-in readiness next.',
    },
    income_emi: {
      title: 'Let us check your comfortable loan range',
      subtitle: 'Used only to estimate a stress-tested EMI ceiling. Never shared with third-party lenders.',
    },
    family_needs: {
      title: 'What matters most to your household?',
      subtitle: 'Pick up to 5 priorities so your shortlist explains why each project fits.',
    },
    locations: {
      title: 'Where do you commute to most?',
      subtitle: 'Add your work hub and family location so we score real daily travel trade-offs.',
    },
  }

  const meta = STEP_META[currentStepId]

  return (
    <Stepper
      currentStep={safeIndex + 1}
      totalSteps={steps.length}
      title={meta.title}
      subtitle={meta.subtitle}
      onBack={safeIndex > 0 ? goBack : undefined}
      onSkip={advance}
      footer={
        <Button
          onClick={advance}
          loading={saving}
          className="min-h-12 w-full text-base"
        >
          <span>{safeIndex === steps.length - 1 ? 'See my budget readiness' : 'Continue'}</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      }
    >
      {currentStepId === 'goal' && (
        <div className="grid grid-cols-1 gap-3">
          {[
            { id: 'live_in' as const, icon: Home, label: 'Live in', desc: 'Prioritise commute, schools, civic water, and calm livability.' },
            { id: 'invest' as const, icon: TrendingUp, label: 'Invest', desc: 'Prioritise price vs benchmark, rental demand, and infra pipeline.' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setProfile((prev) => ({ ...prev, goal: opt.id }))}
              aria-pressed={profile.goal === opt.id}
              className={`flex min-h-20 items-start gap-4 rounded-[var(--radius)] border p-5 text-left transition-colors ${
                profile.goal === opt.id
                  ? 'border-[var(--primary)] bg-[var(--primary-light)]'
                  : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]'
              }`}
            >
              <opt.icon className="mt-0.5 h-6 w-6 shrink-0 text-[var(--primary)]" aria-hidden="true" />
              <div>
                <p className="text-base font-bold text-[var(--text-primary)]">{opt.label}</p>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">{opt.desc}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      {currentStepId === 'property_type' && (
        <div className="grid grid-cols-1 gap-3">
          {[
            { id: 'flat' as const, icon: Building2, label: 'Flat / Apartment', desc: '2 BHK, 3 BHK, 4 BHK in gated residential projects.' },
            { id: 'house' as const, icon: Home, label: 'Independent House / Villa', desc: 'Row houses, twin bungalows, and standalone homes.' },
            { id: 'land' as const, icon: LandPlot, label: 'NA Plot / Land', desc: 'Sanctioned residential plots with full title verification.' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setProfile((prev) => ({ ...prev, property_type: opt.id }))}
              aria-pressed={profile.property_type === opt.id}
              className={`flex min-h-20 items-start gap-4 rounded-[var(--radius)] border p-5 text-left transition-colors ${
                profile.property_type === opt.id
                  ? 'border-[var(--primary)] bg-[var(--primary-light)]'
                  : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]'
              }`}
            >
              <opt.icon className="mt-0.5 h-6 w-6 shrink-0 text-[var(--primary)]" aria-hidden="true" />
              <div>
                <p className="text-base font-bold text-[var(--text-primary)]">{opt.label}</p>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">{opt.desc}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      {currentStepId === 'city' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3">
            {['Pune', 'PCMC'].map((city) => (
              <button
                key={city}
                type="button"
                onClick={() => setProfile((prev) => ({ ...prev, city }))}
                aria-pressed={profile.city === city}
                className={`flex min-h-16 items-center justify-between rounded-[var(--radius)] border px-5 py-4 text-left transition-colors ${
                  profile.city === city
                    ? 'border-[var(--primary)] bg-[var(--primary-light)]'
                    : 'border-[var(--border)] bg-[var(--surface)]'
                }`}
              >
                <span className="text-base font-bold text-[var(--text-primary)]">{city}, Maharashtra</span>
                <MapPin className="h-5 w-5 text-[var(--primary)]" aria-hidden="true" />
              </button>
            ))}
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Additional cities launch only once verified locality data and licensed local advocates are onboarded.
          </p>
        </div>
      )}

      {currentStepId === 'payment_mode' && (
        <div className="grid grid-cols-1 gap-3">
          {[
            { id: 'loan' as const, icon: Landmark, label: 'Home Loan', desc: 'Down payment plus housing loan. Includes EMI and FOIR readiness check.' },
            { id: 'cash' as const, icon: Wallet, label: 'Cash / Self-Funded', desc: 'Own capital or asset switch. Includes independent advocate title review.' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setProfile((prev) => ({ ...prev, payment_mode: opt.id }))}
              aria-pressed={profile.payment_mode === opt.id}
              className={`flex min-h-20 items-start gap-4 rounded-[var(--radius)] border p-5 text-left transition-colors ${
                profile.payment_mode === opt.id
                  ? 'border-[var(--primary)] bg-[var(--primary-light)]'
                  : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]'
              }`}
            >
              <opt.icon className="mt-0.5 h-6 w-6 shrink-0 text-[var(--primary)]" aria-hidden="true" />
              <div>
                <p className="text-base font-bold text-[var(--text-primary)]">{opt.label}</p>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">{opt.desc}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      {currentStepId === 'budget' && (
        <div className="space-y-6">
          <Card padding="lg" className="text-center">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Target all-in budget
            </span>
            <p
              className="mt-2 text-4xl font-extrabold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {formatINR(profile.budget_max)}
            </p>
            <input
              type="range"
              aria-label="Target all-in budget in rupees"
              min={5_000_000}
              max={50_000_000}
              step={500_000}
              value={profile.budget_max}
              onChange={(e) =>
                setProfile((prev) => ({
                  ...prev,
                  budget_min: Math.max(0, Number(e.target.value) - 3_000_000),
                  budget_max: Number(e.target.value),
                }))
              }
              className="mt-6 w-full"
            />
            <div className="mt-2 flex justify-between text-xs font-semibold text-[var(--text-muted)]">
              <span>₹50 L</span>
              <span>₹5 Cr</span>
            </div>
          </Card>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {BUDGET_PRESETS.map((preset) => (
              <Chip
                key={preset.label}
                selected={profile.budget_max === preset.value}
                onClick={() =>
                  setProfile((prev) => ({
                    ...prev,
                    budget_min: Math.max(0, preset.value - 3_000_000),
                    budget_max: preset.value,
                  }))
                }
                className="justify-center py-2.5 text-sm"
              >
                {preset.label}
              </Chip>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <Chip tone="neutral">{profile.goal === 'live_in' ? 'Live in' : 'Invest'}</Chip>
            <Chip tone="neutral">{profile.property_type}</Chip>
            <Chip tone="neutral">{profile.city}</Chip>
            <Chip tone="neutral">{profile.payment_mode === 'loan' ? 'Home Loan' : 'Cash'}</Chip>
          </div>
        </div>
      )}

      {currentStepId === 'income_emi' && (
        <div className="space-y-5">
          <Card padding="lg" className="space-y-5">
            <label className="block text-sm font-bold text-[var(--text-primary)]">
              Net monthly household income ({formatINR(profile.monthly_income ?? 0)})
              <input
                type="range"
                min={50_000}
                max={1_000_000}
                step={10_000}
                value={profile.monthly_income ?? 250_000}
                onChange={(e) => setProfile((prev) => ({ ...prev, monthly_income: Number(e.target.value) }))}
                className="mt-2 w-full"
              />
            </label>
            <label className="block text-sm font-bold text-[var(--text-primary)]">
              Existing monthly EMIs ({formatINR(profile.existing_emis)})
              <input
                type="range"
                min={0}
                max={300_000}
                step={5_000}
                value={profile.existing_emis}
                onChange={(e) => setProfile((prev) => ({ ...prev, existing_emis: Number(e.target.value) }))}
                className="mt-2 w-full"
              />
            </label>
            <label className="block text-sm font-bold text-[var(--text-primary)]">
              Liquid down payment &amp; reserve ({formatINR(profile.down_payment ?? 0)})
              <input
                type="range"
                min={500_000}
                max={20_000_000}
                step={100_000}
                value={profile.down_payment ?? 3_000_000}
                onChange={(e) => setProfile((prev) => ({ ...prev, down_payment: Number(e.target.value) }))}
                className="mt-2 w-full"
              />
            </label>
          </Card>
        </div>
      )}

      {currentStepId === 'family_needs' && (
        <div className="flex flex-wrap gap-2.5">
          {FAMILY_NEEDS.map((need) => (
            <Chip
              key={need}
              selected={profile.family_needs.includes(need)}
              onClick={() => toggleNeed(need)}
              className="px-4 py-2.5 text-sm"
            >
              {need}
            </Chip>
          ))}
        </div>
      )}

      {currentStepId === 'locations' && (
        <div className="space-y-6">
          <div className="space-y-4">
            <label className="block text-sm font-bold text-[var(--text-primary)]">
              Primary work location
              <input
                type="text"
                value={profile.work_location ?? ''}
                onChange={(e) => setProfile((prev) => ({ ...prev, work_location: e.target.value }))}
                placeholder="e.g. Hinjewadi Phase 2, EON Kharadi, Magarpatta"
                className="mt-1.5 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 text-sm text-[var(--text-primary)]"
              />
            </label>
            <label className="block text-sm font-bold text-[var(--text-primary)]">
              Family or school anchor (optional)
              <input
                type="text"
                value={profile.family_location ?? ''}
                onChange={(e) => setProfile((prev) => ({ ...prev, family_location: e.target.value }))}
                placeholder="e.g. Kothrud, Aundh, Viman Nagar"
                className="mt-1.5 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 text-sm text-[var(--text-primary)]"
              />
            </label>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Preferred Pune hubs (optional)
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {PUNE_HUBS.map((hub) => (
                <Chip
                  key={hub}
                  selected={profile.preferred_localities.includes(hub)}
                  onClick={() => toggleLocality(hub)}
                >
                  {hub}
                </Chip>
              ))}
            </div>
          </div>
        </div>
      )}
    </Stepper>
  )
}

export default DecisionProfileStepper
