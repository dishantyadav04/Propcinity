'use client';

import { useState, useEffect } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  Loader2, Plus, X, Check, ChevronDown, ChevronUp,
  MapPin, IndianRupee, Home, Clock, Building2, Star,
  Users, TrendingUp, Scale, House, LandPlot, AlertCircle, Trash2
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { storage, STORAGE_KEYS } from "@/lib/storage";
import { stampIntent, touchPicks, schedulePicksPush } from '@/lib/cloud-sync';
import { toIndianMobile } from '@/lib/phone';
import { cn, formatIndianPrice } from "@/lib/utils";
import { toast } from "sonner";
import type { City, Locality } from "@/types/location";
import type { UserIntent } from "@/types/user";
import { BrandMark } from "@/components/brand/BrandLogo";
import FinanceProfileForm from "@/components/finance/FinanceProfileForm";
import { useFinanceProfile } from "@/hooks/useFinanceProfile";
import { maxAffordablePrice } from "@/lib/finance-engine";
import { formatINR } from "@/lib/finance-calculations";
import { buildGeneralFinanceSnapshot } from "@/lib/finance-snapshot-schema";

const OPTIONAL_PREFS = [
  "Gated community", "Near school", "Metro connectivity",
  "IT park proximity", "Garden / park nearby", "Low floor",
  "High floor", "East facing", "Corner unit", "Pet friendly",
  "Swimming pool", "Gym", "Co-working space", "Power backup"
];

interface FormData {
  name: string; phone: string; email: string;
  city: string; subLocations: string[];
  purpose: string; propertyType: string[]; bhkType: string[];
  budgetMin: number; budgetMax: number; isOpenMax: boolean;
  timeline: string; preferences: string[];
  importanceRatings: { location: number; budget: number; bhk: number; timeline: number; propertyType: number; preferences: number; pricePerSqft: number };
}

const BHK_OPTIONS_LIST = ['1BHK', '2BHK', '3BHK', '4BHK', '4BHK+', 'Studio'];

const BUDGET_OPTIONS_LIST = [
  { label: 'Under ₹50L',      min: 0,         max: 5000000 },
  { label: '₹50L – ₹1Cr',    min: 5000000,   max: 10000000 },
  { label: '₹1Cr – ₹2Cr',    min: 10000000,  max: 20000000 },
  { label: '₹2Cr – ₹5Cr',    min: 20000000,  max: 50000000 },
  { label: '₹5Cr – ₹10Cr',   min: 50000000,  max: 100000000 },
  { label: '₹10Cr & above',   min: 100000000, max: Infinity },
];

const TIMELINE_OPTIONS_LIST = [
  { id: 'under_1_year',  label: 'Under 1 Year' },
  { id: '1_to_2_years',  label: '1 to 2 Years' },
  { id: '3_to_5_years',  label: '3 to 5 Years' },
  { id: '5_plus',        label: '5+ Years' },
];

const IMPORTANCE_CRITERIA = [
  { key: 'location' as const, label: 'Location', icon: MapPin, description: 'Preferred areas and neighborhoods' },
  { key: 'budget' as const, label: 'Budget', icon: IndianRupee, description: 'Price range flexibility' },
  { key: 'pricePerSqft' as const, label: 'Value per sqft', icon: TrendingUp, description: 'Price per square foot vs. your budget' },
  { key: 'bhk' as const, label: 'BHK / Size', icon: Home, description: 'Number of bedrooms' },
  { key: 'timeline' as const, label: 'Timeline', icon: Clock, description: 'When you need to move in' },
  { key: 'propertyType' as const, label: 'Property Type', icon: Building2, description: 'Apartment, villa, plot' },
  { key: 'preferences' as const, label: 'Amenities', icon: Star, description: 'Gym, pool, school nearby' },
];

const TOTAL_STEPS = 4;

export default function UserIntentForm() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const {
    finance,
    update: updateFinance,
    clear: clearFinanceProfile,
    saveToAccount,
    setSaveToAccount,
    ready: financeReady,
  } = useFinanceProfile();
  const [step, setStep] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [subInput, setSubInput] = useState('');
  const [showMoreSubLocs, setShowMoreSubLocs] = useState(false);
  const [showWeights, setShowWeights] = useState(false);
  const [consentGiven, setConsentGiven] = useState(false);
  const [shareFinanceSnapshot, setShareFinanceSnapshot] = useState(false);

  const estimatedMaxPrice = financeReady
    ? maxAffordablePrice(finance, { ratePct: finance.ratePct, tenureYears: finance.tenureYears })
    : 0;

  const hasAnyFinanceInput =
    finance.monthlyIncome > 0 ||
    (finance.coApplicantIncome ?? 0) > 0 ||
    finance.existingEmis > 0 ||
    finance.savings > 0 ||
    finance.age > 0 ||
    (finance.monthlyRent ?? 0) > 0;

  const [form, setForm] = useState<FormData>({
    name: '', phone: '', email: '',
    city: '', subLocations: [],
    purpose: '', propertyType: ['apartment'], bhkType: [],
    budgetMin: 0, budgetMax: 0, isOpenMax: false,
    timeline: '', preferences: [],
    importanceRatings: { location: 3, budget: 3, bhk: 3, timeline: 3, propertyType: 3, preferences: 3, pricePerSqft: 3 }
  });

  const [cities, setCities] = useState<City[]>([]);
  const [citiesLoading, setCitiesLoading] = useState(true);
  const [citiesError, setCitiesError] = useState(false);
  const [selectedCityId, setSelectedCityId] = useState<string>('');
  const [localities, setLocalities] = useState<Locality[]>([]);
  const [localitiesLoading, setLocalitiesLoading] = useState(false);

  // Hydrate step param & any existing local brief on mount so editing preserves answers.
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active || typeof window === 'undefined') return;
      const params = new URLSearchParams(window.location.search);
      const startStep = params.get('step');
      if (startStep) {
        const n = parseInt(startStep, 10);
        if (!Number.isNaN(n) && n >= 1 && n <= TOTAL_STEPS) {
          setStep(n);
        }
      }
      const existing = storage.get<UserIntent | null>(STORAGE_KEYS.USER_INTENT, null);
      if (existing) {
        setForm(prev => ({
          ...prev,
          name: existing.name || prev.name,
          phone: existing.phone || prev.phone,
          email: existing.email || prev.email,
          city: existing.city || prev.city,
          subLocations: existing.subLocations || prev.subLocations,
          purpose: existing.purpose || prev.purpose,
          propertyType: existing.propertyType?.length ? existing.propertyType : prev.propertyType,
          bhkType: existing.bhkType || prev.bhkType,
          budgetMin: existing.budget?.min ?? prev.budgetMin,
          budgetMax: existing.budget?.max ?? prev.budgetMax,
          isOpenMax: Boolean(existing.budget?.isOpenMax),
          timeline: existing.timeline || prev.timeline,
          preferences: existing.preferences || prev.preferences,
          importanceRatings: existing.importanceRatings
            ? { ...prev.importanceRatings, ...existing.importanceRatings }
            : prev.importanceRatings,
        }));
      }
    });
    return () => { active = false; };
  }, []);

  // Check if the buyer is signed in (determines whether to sync to Supabase & request lead consent)
  useEffect(() => {
    let alive = true;
    import('@/lib/supabase')
      .then(({ createClient }) => createClient().auth.getUser())
      .then(({ data }) => {
        if (alive && data?.user) setIsSignedIn(true);
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);

  const fetchCitiesList = async () => {
    const res = await fetch('/api/locations/cities');
    if (!res.ok) throw new Error('bad status');
    const data = await res.json();
    const fetchedCities: City[] = data.cities || [];
    setCities(fetchedCities);
    const saved = storage.get<UserIntent | null>(STORAGE_KEYS.USER_INTENT, null);
    if (saved?.city) {
      const match = fetchedCities.find(c => c.name.toLowerCase() === saved.city.toLowerCase());
      if (match) setSelectedCityId(match.id);
    }
  };

  const retryLoadCities = async () => {
    setCitiesLoading(true);
    setCitiesError(false);
    try {
      await fetchCitiesList();
    } catch (err) {
      console.error('[brief] failed to load cities:', err);
      setCitiesError(true);
    } finally {
      setCitiesLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await fetchCitiesList();
      } catch (err) {
        console.error('[brief] failed to load cities:', err);
        if (!cancelled) setCitiesError(true);
      } finally {
        if (!cancelled) setCitiesLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!selectedCityId) return;
    let cancelled = false;
    (async () => {
      try {
        setLocalitiesLoading(true);
        const res = await fetch(`/api/locations/localities?city_id=${selectedCityId}`);
        const data = await res.json();
        if (!cancelled) setLocalities(data.localities || []);
      } catch (err) {
        console.error('[brief] failed to load localities:', err);
        if (!cancelled) setLocalities([]);
      } finally {
        if (!cancelled) setLocalitiesLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [selectedCityId]);

  const set = <K extends keyof FormData>(key: K, value: FormData[K]) =>
    setForm(prev => ({ ...prev, [key]: value }));

  const toggleArr = (key: 'subLocations' | 'propertyType' | 'bhkType' | 'preferences', val: string) => {
    const cur: string[] = form[key];
    set(key, cur.includes(val) ? cur.filter(v => v !== val) : [...cur, val]);
  };

  const budgetInvalid = !form.isOpenMax && form.budgetMin > 0 && form.budgetMax > 0 && form.budgetMin > form.budgetMax;

  const canNext = () => {
    if (step === 1) return form.city.length > 0 && !!form.purpose;
    if (step === 2) return true; // Optional finance step — always skippable
    if (step === 3) return form.propertyType.length > 0 && form.bhkType.length > 0 && !budgetInvalid;
    if (step === 4) return !!form.timeline && (!isSignedIn || consentGiven);
    return true;
  };

  const next = () => setStep(s => Math.min(s + 1, TOTAL_STEPS));
  const prev = () => setStep(s => Math.max(s - 1, 1));

  const handleFinish = async () => {
    if (budgetInvalid) {
      toast.error('Minimum budget cannot be greater than maximum budget.');
      return;
    }
    setIsLoading(true);

    let name = form.name;
    let phone = form.phone;
    let email = form.email;

    try {
      const supabase = (await import('@/lib/supabase')).createClient();
      const { data } = await supabase.auth.getUser();
      const user = data.user;
      if (user) {
        const meta = user.user_metadata as Record<string, string | undefined> | undefined;
        name = meta?.full_name ?? name;
        const { data: profileData } = await supabase
          .from('user_profiles')
          .select('phone')
          .eq('id', user.id)
          .maybeSingle();
        phone = meta?.phone ?? profileData?.phone ?? phone;
        email = user.email ?? email;
      }

      const intent = stampIntent({
        name, phone, email,
        city: form.city, subLocations: form.subLocations,
        location: form.city.toLowerCase(),
        workLocation: '',
        purpose: form.purpose as UserIntent['purpose'],
        propertyType: form.propertyType,
        bhkType: form.bhkType,
        budget: { min: form.budgetMin, max: form.budgetMax, isOpenMax: form.isOpenMax },
        timeline: form.timeline,
        preferences: form.preferences,
        importanceRatings: form.importanceRatings,
        rejectedProjects: [], savedProjects: []
      });

      storage.set(STORAGE_KEYS.USER_INTENT, intent);
      storage.set(STORAGE_KEYS.REJECTED_IDS, []);
      touchPicks();
      window.dispatchEvent(new Event('propcinity:intent-updated'));

      if (user) {
        schedulePicksPush();
        const { error: profileError } = await supabase.from('user_profiles').upsert({
          id: user.id,
          display_name: name,
          phone,
          email,
          city: form.city,
          onboarding_complete: true,
          last_active: new Date().toISOString(),
        }, { onConflict: 'id' });
        if (profileError) throw profileError;

        storage.set(STORAGE_KEYS.ONBOARDING_DONE, true);

        const intentPayload = {
          user_id: user.id,
          city: form.city,
          bhk_types: form.bhkType,
          purpose: form.purpose,
          timeline: form.timeline,
          budget_min: form.budgetMin,
          budget_max: form.isOpenMax ? null : form.budgetMax,
          intent_data: intent,
          raw_answers: {
            city: form.city,
            subLocations: form.subLocations,
            purpose: form.purpose,
            propertyType: form.propertyType,
            bhkType: form.bhkType,
            budgetMin: form.budgetMin,
            budgetMax: form.budgetMax,
            isOpenMax: form.isOpenMax,
            timeline: form.timeline,
            preferences: form.preferences,
          },
          updated_at: intent.updatedAt,
        };

        const { error: intentError } = await supabase
          .from('user_intents')
          .upsert(intentPayload, { onConflict: 'user_id' });

        if (intentError && intentError.code === '42P10') {
          const { data: existing } = await supabase
            .from('user_intents')
            .select('id')
            .eq('user_id', user.id)
            .maybeSingle();
          if (existing) {
            await supabase.from('user_intents').update(intentPayload).eq('user_id', user.id);
          } else {
            await supabase.from('user_intents').insert(intentPayload);
          }
        }

        // Fire-and-forget cold lead only for signed-in users who gave explicit consent
        const cleanPhone = toIndianMobile(phone);
        if (consentGiven && cleanPhone) {
          const financeSnapshot =
            shareFinanceSnapshot && financeReady ? buildGeneralFinanceSnapshot(finance) : undefined;
          fetch('/api/leads/cold', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name,
              phone: cleanPhone,
              email,
              timeline: form.timeline,
              purpose: form.purpose,
              city: form.city,
              budgetMin: form.budgetMin || 0,
              budgetMax: form.isOpenMax ? undefined : (form.budgetMax || 0),
              isOpenBudget: form.isOpenMax,
              bhkTypes: form.bhkType,
              subLocations: form.subLocations,
              propertyType: form.propertyType,
              preferences: form.preferences,
              ...(financeSnapshot
                ? { financeSnapshot, financeConsent: true }
                : {}),
            }),
          }).catch(() => undefined);
        }

        toast.success('Buyer brief saved — your recommendations are ready');
        router.push('/shortlist');
        return;
      }

      // Guest flow: saved locally with zero forced sign-up, straight to Explore
      toast.success('Buyer brief saved locally — projects ordered for your brief');
      router.push('/explore');
    } catch (err) {
      console.warn('[brief] Save failed:', err);
      toast.error('Could not save your preferences. Please try again.');
      setIsLoading(false);
    }
  };

  const formatBudget = (val: number) => formatIndianPrice(val, 1);

  return (
    <div className="min-h-screen flex flex-col">
      <h1 className="sr-only">Build your buyer brief</h1>

      {/* Sticky compact progress bar */}
      <div className="sticky top-0 z-10 bg-[var(--surface)] border-b border-[var(--border)] px-4 sm:px-6 py-3">
        <div className="max-w-xl mx-auto space-y-2">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Link href="/" aria-label="Back to Propcinity home" className="inline-flex items-center">
                <BrandMark className="h-3.5 shrink-0" priority />
              </Link>
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                Step <span className="font-mono text-[var(--text-primary)]">{step}</span> of{' '}
                <span className="font-mono text-[var(--text-primary)]">{TOTAL_STEPS}</span>
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs font-semibold text-[var(--primary-strong)]">
                {Math.round((step / TOTAL_STEPS) * 100)}%
              </span>
              <Link
                href="/explore"
                className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline underline-offset-4"
              >
                Skip to Explore
              </Link>
            </div>
          </div>
          <div className="h-1 bg-[var(--surface-raised)] overflow-hidden rounded-[2px]">
            <div
              style={{ transform: `scaleX(${step / TOTAL_STEPS})` }}
              className="h-full w-full origin-left bg-[var(--primary)] transition-transform duration-200 ease-out"
            />
          </div>
        </div>
      </div>

      {/* Main framed editorial card */}
      <div className="flex-1 max-w-xl mx-auto w-full px-4 sm:px-6 py-6 sm:py-10">
        <div className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] shadow-[var(--shadow-sm)] p-5 sm:p-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={reduceMotion ? false : { opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, x: -12 }}
              transition={{ duration: reduceMotion ? 0 : 0.16 }}
              className="space-y-6"
            >
              {/* STEP 1: Location & Goal */}
              {step === 1 && (
                <div className="space-y-6">
                  <div className="space-y-1.5">
                    <h2 className="text-2xl font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                      Where and why are you buying?
                    </h2>
                    <p className="text-sm text-[var(--text-secondary)]">
                      We rank projects in your city around your preferred areas and goal.
                    </p>
                  </div>

                  {/* City selector */}
                  <div className="space-y-2.5">
                    <p id="city-label" className="text-xs font-semibold text-[var(--text-secondary)]">City *</p>
                    <div role="group" aria-labelledby="city-label" className="flex gap-2 flex-wrap">
                      {citiesLoading ? (
                        <span className="text-sm text-[var(--text-muted)]">Loading cities...</span>
                      ) : citiesError ? (
                        <div className="flex items-center gap-3 text-xs text-[var(--danger)]">
                          <span>Could not load cities.</span>
                          <button type="button" onClick={retryLoadCities} className="font-semibold underline">Retry</button>
                        </div>
                      ) : (
                        cities.map(c => (
                          <button
                            key={c.id}
                            type="button"
                            aria-pressed={form.city === c.name}
                            onClick={() => {
                              setSelectedCityId(c.id);
                              set('city', c.name);
                              set('subLocations', []);
                              setShowMoreSubLocs(false);
                            }}
                            className={cn(
                              "min-h-11 px-4 py-2 rounded-[var(--radius-xs)] text-sm font-semibold border transition-colors duration-150",
                              form.city === c.name
                                ? "bg-[var(--primary-strong)] text-white border-[var(--primary-strong)]"
                                : "bg-[var(--background)] border-[var(--border-strong)] text-[var(--text-primary)] hover:border-[var(--primary-strong)]"
                            )}
                          >
                            {c.name}
                          </button>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Preferred localities */}
                  {form.city && (
                    <div className="space-y-3 pt-4 border-t border-[var(--border)]">
                      <p className="text-xs font-semibold text-[var(--text-secondary)]">
                        Preferred areas in {form.city}{' '}
                        <span className="font-normal text-[var(--text-muted)]">(optional)</span>
                      </p>

                      {form.subLocations.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {form.subLocations.map(loc => (
                            <span
                              key={loc}
                              className="inline-flex min-h-9 items-center gap-1.5 pl-3 pr-1 bg-[var(--primary-light)] border border-[var(--primary)]/25 text-[var(--primary-strong)] rounded-[var(--radius-xs)] text-xs font-semibold"
                            >
                              {loc}
                              <button
                                type="button"
                                onClick={() => set('subLocations', form.subLocations.filter(l => l !== loc))}
                                aria-label={`Remove ${loc}`}
                                className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-xs)] hover:bg-[var(--primary)]/15 transition-colors"
                              >
                                <X className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2">
                        {localitiesLoading ? (
                          <span className="text-xs text-[var(--text-muted)]">Loading areas...</span>
                        ) : (
                          <>
                            {localities
                              .map(l => l.name)
                              .filter(l => !form.subLocations.includes(l))
                              .slice(0, showMoreSubLocs ? undefined : 8)
                              .map(loc => (
                                <button
                                  key={loc}
                                  type="button"
                                  onClick={() => set('subLocations', [...form.subLocations, loc])}
                                  className="min-h-10 px-3 py-1.5 border border-[var(--border-strong)] rounded-[var(--radius-xs)] text-xs font-medium text-[var(--text-secondary)] bg-[var(--background)] hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)] transition-colors"
                                >
                                  + {loc}
                                </button>
                              ))}
                            {localities.map(l => l.name).filter(l => !form.subLocations.includes(l)).length > 8 && (
                              <button
                                type="button"
                                onClick={() => setShowMoreSubLocs(!showMoreSubLocs)}
                                className="min-h-10 px-3 py-1.5 border border-dashed border-[var(--primary-strong)]/50 text-[var(--primary-strong)] text-xs font-semibold rounded-[var(--radius-xs)]"
                              >
                                {showMoreSubLocs
                                  ? 'Show less'
                                  : `+${localities.map(l => l.name).filter(l => !form.subLocations.includes(l)).length - 8} more`}
                              </button>
                            )}
                          </>
                        )}
                      </div>

                      <div className="flex gap-2">
                        <input
                          id="locality-input"
                          value={subInput}
                          onChange={e => setSubInput(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter' && subInput.trim()) {
                              e.preventDefault();
                              set('subLocations', [...form.subLocations, subInput.trim()]);
                              setSubInput('');
                            }
                          }}
                          placeholder="Add another locality..."
                          aria-label="Add a locality"
                          className="min-h-11 flex-1 px-3.5 py-2 bg-[var(--background)]/70 border border-[var(--border-strong)] rounded-[var(--radius-sm)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:bg-[var(--surface)] focus:border-[var(--primary-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/20"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (subInput.trim()) {
                              set('subLocations', [...form.subLocations, subInput.trim()]);
                              setSubInput('');
                            }
                          }}
                          aria-label="Add locality"
                          className="flex min-h-11 min-w-11 items-center justify-center bg-[var(--surface-dark)] text-[var(--text-inverse)] rounded-[var(--radius-sm)] hover:bg-[var(--primary-strong)] transition-colors"
                        >
                          <Plus className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Purpose (consistent manual Continue — no unexpected auto-advance) */}
                  <div className="space-y-2.5 pt-4 border-t border-[var(--border)]">
                    <p id="goal-label" className="text-xs font-semibold text-[var(--text-secondary)]">Primary goal *</p>
                    <div role="group" aria-labelledby="goal-label" className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {[
                        { id: 'self-use', label: 'Family home', sub: 'Amenities & commute', icon: Users },
                        { id: 'investment', label: 'Investment', sub: 'Yield & appreciation', icon: TrendingUp },
                        { id: 'both', label: 'Both', sub: 'Balanced fit', icon: Scale }
                      ].map(opt => {
                        const OptionIcon = opt.icon;
                        const selected = form.purpose === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => set('purpose', opt.id)}
                            className={cn(
                              "flex flex-col gap-1.5 p-3.5 rounded-[var(--radius-sm)] border text-left transition-colors duration-150",
                              selected
                                ? "bg-[var(--primary-light)] border-[var(--primary-strong)]"
                                : "bg-[var(--background)]/60 border-[var(--border-strong)] hover:border-[var(--primary-strong)]"
                            )}
                          >
                            <OptionIcon className="h-4 w-4 text-[var(--primary-strong)]" aria-hidden="true" />
                            <p className="font-semibold text-sm text-[var(--text-primary)]">{opt.label}</p>
                            <p className="text-xs text-[var(--text-muted)]">{opt.sub}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 2: Optional Finances */}
              {step === 2 && (
                <div className="space-y-6">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-2xl font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                        Your finances
                      </h2>
                      <div className="flex items-center gap-2">
                        {hasAnyFinanceInput && (
                          <button
                            type="button"
                            onClick={() => {
                              void clearFinanceProfile().then(() => toast.success('Finance details cleared.'));
                            }}
                            className="inline-flex min-h-8 items-center gap-1 rounded-[var(--radius-xs)] px-2 py-0.5 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-light)] transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Clear
                          </button>
                        )}
                        <span className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)] px-2 py-0.5 text-xs font-semibold text-[var(--text-secondary)]">
                          Optional
                        </span>
                      </div>
                    </div>
                    <p className="text-sm text-[var(--text-secondary)]">
                      Enter once to estimate what you can afford, check upfront cash on every project, and prefill loan calculators. Changes save automatically — skip now and return to this step anytime from your buyer brief.
                    </p>
                  </div>

                  <FinanceProfileForm
                    finance={finance}
                    onChange={updateFinance}
                    showRent={true}
                    showAccountSync={isSignedIn}
                    saveToAccount={saveToAccount}
                    onSaveToAccountChange={setSaveToAccount}
                  />

                  {financeReady && estimatedMaxPrice > 0 && (
                    <div className="rounded-[var(--radius-sm)] border border-[var(--primary-strong)]/25 bg-[var(--primary-light)] p-3.5 text-xs">
                      <p className="font-semibold text-[var(--text-secondary)]">Estimated affordable home price</p>
                      <p className="mt-0.5 font-mono text-lg font-bold text-[var(--primary-strong)]">
                        {formatINR(estimatedMaxPrice)}
                      </p>
                      <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                        Includes estimated Maharashtra stamp duty, registration, and GST. You can apply this directly on the next step.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* STEP 3: Home Type, BHK & Budget */}
              {step === 3 && (
                <div className="space-y-6">
                  <div className="space-y-1.5">
                    <h2 className="text-2xl font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                      What home and budget fit you?
                    </h2>
                    <p className="text-sm text-[var(--text-secondary)]">
                      We never hide projects slightly outside your budget — we rank closer fits higher.
                    </p>
                  </div>

                  {/* Property Type */}
                  <div className="space-y-2.5">
                    <p id="ptype-label" className="text-xs font-semibold text-[var(--text-secondary)]">Property type *</p>
                    <div role="group" aria-labelledby="ptype-label" className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {[
                        { id: 'apartment', label: 'Apartment', icon: Building2 },
                        { id: 'villa', label: 'Villa', icon: House },
                        { id: 'plot', label: 'Plot', icon: LandPlot },
                        { id: 'penthouse', label: 'Penthouse', icon: Building2 }
                      ].map(opt => {
                        const OptionIcon = opt.icon;
                        const selected = form.propertyType.includes(opt.id);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => toggleArr('propertyType', opt.id)}
                            className={cn(
                              "min-h-11 flex items-center justify-center gap-2 rounded-[var(--radius-sm)] border px-3 py-2 text-xs font-semibold transition-colors",
                              selected
                                ? "border-[var(--primary-strong)] bg-[var(--primary-light)] text-[var(--primary-strong)]"
                                : "border-[var(--border-strong)] bg-[var(--background)]/60 text-[var(--text-primary)] hover:border-[var(--primary-strong)]"
                            )}
                          >
                            <OptionIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* BHK or Plot size */}
                  <div className="space-y-2.5 pt-4 border-t border-[var(--border)]">
                    <p id="bhk-label" className="text-xs font-semibold text-[var(--text-secondary)]">
                      {form.propertyType.length === 1 && form.propertyType[0] === 'plot' ? 'Plot size *' : 'Bedrooms (select all) *'}
                    </p>
                    {form.propertyType.some(t => ['apartment', 'villa', 'penthouse'].includes(t)) && (
                      <div role="group" aria-labelledby="bhk-label" className="grid grid-cols-3 gap-2">
                        {BHK_OPTIONS_LIST.map(bhk => (
                          <button
                            key={bhk}
                            type="button"
                            aria-pressed={form.bhkType.includes(bhk)}
                            onClick={() => toggleArr('bhkType', bhk)}
                            className={cn(
                              "min-h-11 rounded-[var(--radius-sm)] border font-semibold text-sm transition-colors",
                              form.bhkType.includes(bhk)
                                ? "bg-[var(--primary-strong)] text-white border-[var(--primary-strong)]"
                                : "bg-[var(--background)]/60 border-[var(--border-strong)] text-[var(--text-primary)] hover:border-[var(--primary-strong)]"
                            )}
                          >
                            {bhk}
                          </button>
                        ))}
                      </div>
                    )}
                    {form.propertyType.includes('plot') && (
                      <div role="group" aria-label="Plot sizes" className="grid grid-cols-2 gap-2 mt-2">
                        {['Under 1000 sqft', '1000 - 2000 sqft', '2000 - 4000 sqft', '4000+ sqft'].map(size => (
                          <button
                            key={size}
                            type="button"
                            aria-pressed={form.bhkType.includes(size)}
                            onClick={() => toggleArr('bhkType', size)}
                            className={cn(
                              "min-h-11 px-3 rounded-[var(--radius-sm)] border font-mono text-xs font-semibold transition-colors",
                              form.bhkType.includes(size)
                                ? "bg-[var(--primary-strong)] text-white border-[var(--primary-strong)]"
                                : "bg-[var(--background)]/60 border-[var(--border-strong)] text-[var(--text-primary)] hover:border-[var(--primary-strong)]"
                            )}
                          >
                            {size}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Budget */}
                  <div className="space-y-3 pt-4 border-t border-[var(--border)]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[var(--text-secondary)]">Total property budget</p>
                      {financeReady && estimatedMaxPrice > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const roundedMax = Math.max(100000, Math.round(estimatedMaxPrice / 100000) * 100000);
                            const roundedMin = Math.max(0, Math.floor((roundedMax * 0.7) / 500000) * 500000);
                            set('budgetMin', roundedMin);
                            set('budgetMax', roundedMax);
                            set('isOpenMax', false);
                            toast.success(`Budget set from your finance estimate (up to ${formatINR(roundedMax)})`);
                          }}
                          className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--primary-strong)]/40 bg-[var(--primary-light)] px-3 py-1.5 text-xs font-semibold text-[var(--primary-strong)] transition-colors hover:bg-[var(--primary-strong)] hover:text-white"
                        >
                          Use my estimate ({formatINR(estimatedMaxPrice)})
                        </button>
                      )}
                    </div>
                    <div role="group" aria-label="Budget ranges" className="grid grid-cols-2 gap-2">
                      {BUDGET_OPTIONS_LIST.map(option => {
                        const isActive = form.budgetMin === option.min && form.budgetMax === option.max;
                        return (
                          <button
                            key={option.label}
                            type="button"
                            aria-pressed={isActive}
                            onClick={() => {
                              set('budgetMin', option.min);
                              set('budgetMax', option.max);
                              set('isOpenMax', option.max === Infinity);
                            }}
                            className={cn(
                              "min-h-11 px-3 rounded-[var(--radius-sm)] border font-mono text-xs font-semibold text-left transition-colors",
                              isActive
                                ? "bg-[var(--primary-strong)] text-white border-[var(--primary-strong)]"
                                : "bg-[var(--background)]/60 border-[var(--border-strong)] text-[var(--text-primary)] hover:border-[var(--primary-strong)]"
                            )}
                          >
                            {option.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-2">
                      <div className="space-y-1">
                        <label htmlFor="budget-min" className="block text-xs font-semibold text-[var(--text-secondary)]">Min (₹ Lakhs)</label>
                        <input
                          id="budget-min"
                          type="number"
                          inputMode="numeric"
                          aria-invalid={budgetInvalid || undefined}
                          value={form.budgetMin === 0 ? '' : Math.round(form.budgetMin / 100000)}
                          onChange={e => {
                            const lakhs = Number(e.target.value);
                            if (!Number.isNaN(lakhs)) set('budgetMin', Math.max(0, lakhs) * 100000);
                          }}
                          placeholder="e.g. 80"
                          className="min-h-11 w-full px-3.5 py-2 bg-[var(--background)]/70 border border-[var(--border-strong)] rounded-[var(--radius-sm)] font-mono text-sm text-[var(--text-primary)] focus:bg-[var(--surface)] focus:border-[var(--primary-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/20"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="budget-max" className="block text-xs font-semibold text-[var(--text-secondary)]">Max (₹ Lakhs)</label>
                        <input
                          id="budget-max"
                          type="number"
                          inputMode="numeric"
                          aria-invalid={budgetInvalid || undefined}
                          disabled={form.isOpenMax}
                          value={form.isOpenMax ? '' : form.budgetMax === 0 ? '' : Math.round(form.budgetMax / 100000)}
                          onChange={e => {
                            const lakhs = Number(e.target.value);
                            if (!Number.isNaN(lakhs)) {
                              set('budgetMax', Math.max(0, lakhs) * 100000);
                              set('isOpenMax', false);
                            }
                          }}
                          placeholder={form.isOpenMax ? 'No limit' : 'e.g. 160'}
                          className="min-h-11 w-full px-3.5 py-2 bg-[var(--background)]/70 border border-[var(--border-strong)] rounded-[var(--radius-sm)] font-mono text-sm text-[var(--text-primary)] focus:bg-[var(--surface)] focus:border-[var(--primary-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/20 disabled:opacity-50"
                        />
                      </div>
                    </div>

                    {budgetInvalid && (
                      <p role="alert" className="flex items-center gap-1.5 text-xs font-semibold text-[var(--danger)]">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        Minimum budget ({formatBudget(form.budgetMin)}) cannot exceed maximum ({formatBudget(form.budgetMax)}).
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* STEP 4: Timeline, Optional Must-Haves & Collapsible Weights */}
              {step === 4 && (
                <div className="space-y-6">
                  <div className="space-y-1.5">
                    <h2 className="text-2xl font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                      When do you plan to move?
                    </h2>
                    <p className="text-sm text-[var(--text-secondary)]">
                      Helps ready and near-ready projects rank above distant launches.
                    </p>
                  </div>

                  <div role="group" aria-label="Purchase timeline" className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {TIMELINE_OPTIONS_LIST.map(opt => {
                      const selected = form.timeline === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => set('timeline', opt.id)}
                          className={cn(
                            "min-h-12 flex items-center justify-between gap-3 px-4 py-3 rounded-[var(--radius-sm)] border text-left transition-colors",
                            selected
                              ? "bg-[var(--primary-light)] border-[var(--primary-strong)]"
                              : "bg-[var(--background)]/60 border-[var(--border-strong)] hover:border-[var(--primary-strong)]"
                          )}
                        >
                          <span className="font-semibold text-sm text-[var(--text-primary)]">{opt.label}</span>
                          {selected && (
                            <span className="flex h-5 w-5 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--primary-strong)] text-white shrink-0">
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Optional preferences */}
                  <div className="space-y-2.5 pt-4 border-t border-[var(--border)]">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-semibold text-[var(--text-secondary)]">Nice-to-haves</p>
                      <span className="text-xs bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-secondary)] px-2 py-0.5 rounded-[var(--radius-xs)]">Optional</span>
                    </div>
                    <div role="group" aria-label="Optional preferences" className="flex flex-wrap gap-2">
                      {OPTIONAL_PREFS.map(pref => (
                        <button
                          key={pref}
                          type="button"
                          aria-pressed={form.preferences.includes(pref)}
                          onClick={() => toggleArr('preferences', pref)}
                          className={cn(
                            "min-h-9 px-3 py-1.5 rounded-[var(--radius-xs)] text-xs font-semibold border transition-colors",
                            form.preferences.includes(pref)
                              ? "bg-[var(--primary-strong)] text-white border-[var(--primary-strong)]"
                              : "bg-[var(--background)] border-[var(--border-strong)] text-[var(--text-secondary)] hover:border-[var(--primary-strong)] hover:text-[var(--text-primary)]"
                          )}
                        >
                          {pref}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Optional collapsible priority customization */}
                  <div className="pt-4 border-t border-[var(--border)]">
                    <button
                      type="button"
                      aria-expanded={showWeights}
                      onClick={() => setShowWeights(v => !v)}
                      className="flex min-h-11 w-full items-center justify-between rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                    >
                      <span>Adjust recommendation priorities (optional — all default to balanced)</span>
                      {showWeights ? <ChevronUp className="h-4 w-4" aria-hidden="true" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />}
                    </button>

                    {showWeights && (
                      <div className="mt-3 divide-y divide-[var(--border)] border border-[var(--border-strong)] rounded-[var(--radius-sm)] bg-[var(--background)]/40">
                        {IMPORTANCE_CRITERIA.map(({ key, label, icon: Icon, description }) => (
                          <div key={key} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="flex items-start gap-2 min-w-0">
                              <Icon className="w-4 h-4 text-[var(--text-secondary)] shrink-0 mt-0.5" aria-hidden="true" />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[var(--text-primary)]">{label}</p>
                                <p className="text-[11px] text-[var(--text-muted)]">{description}</p>
                              </div>
                            </div>
                            <div role="group" aria-label={`${label} importance`} className="flex items-center gap-1 shrink-0">
                              {[1, 2, 3, 4, 5].map(val => (
                                <button
                                  key={val}
                                  type="button"
                                  aria-pressed={form.importanceRatings[key] === val}
                                  aria-label={`${label}: ${val} out of 5`}
                                  onClick={() => setForm(prev => ({
                                    ...prev,
                                    importanceRatings: { ...prev.importanceRatings, [key]: val }
                                  }))}
                                  className={cn(
                                    "w-9 h-9 rounded-[var(--radius-xs)] font-mono text-xs font-semibold border transition-colors",
                                    form.importanceRatings[key] >= val
                                      ? "bg-[var(--primary-strong)] text-white border-[var(--primary-strong)]"
                                      : "bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-strong)] hover:border-[var(--primary-strong)]"
                                  )}
                                >
                                  {val}
                                </button>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Consent checkbox preserved verbatim for signed-in users saving to profile/lead */}
                  {isSignedIn && (
                    <div className="space-y-3 pt-4 border-t border-[var(--border)]">
                      <label className="flex items-start gap-3 cursor-pointer group">
                        <input
                          type="checkbox"
                          checked={consentGiven}
                          onChange={e => setConsentGiven(e.target.checked)}
                          className="mt-0.5 h-5 w-5 shrink-0 rounded border-[var(--border-strong)] accent-[var(--primary-strong)]"
                        />
                        <span className="text-xs text-[var(--text-secondary)] leading-relaxed">
                          I agree to Propcinity&apos;s{' '}
                          <a href="/terms-and-conditions" target="_blank" rel="noopener noreferrer" className="text-[var(--primary-strong)] font-semibold underline underline-offset-2">
                            Terms &amp; Conditions
                          </a>{' '}
                          and{' '}
                          <a href="/privacy-policy" target="_blank" rel="noopener noreferrer" className="text-[var(--primary-strong)] font-semibold underline underline-offset-2">
                            Privacy Policy
                          </a>
                          . I consent to Propcinity contacting me about my enquiry, and to sharing my name, phone and email
                          with the builder of a project only after I explicitly enquire about it. I understand I can withdraw
                          this consent at any time from my profile or by contacting Propcinity.
                        </span>
                      </label>

                      {financeReady && (
                        <label className="flex items-start gap-3 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-3 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={shareFinanceSnapshot}
                            onChange={e => setShareFinanceSnapshot(e.target.checked)}
                            className="mt-0.5 h-4 w-4 shrink-0 rounded border-[var(--border-strong)] accent-[var(--primary-strong)]"
                          />
                          <span className="text-xs text-[var(--text-secondary)] leading-relaxed">
                            <strong className="font-semibold text-[var(--text-primary)]">Optional:</strong> Share a coarse finance summary (affordability band, down-payment readiness, and credit band) with my Propcinity advisor. Your exact income, savings, and EMIs are never shared.
                          </span>
                        </label>
                      )}
                    </div>
                  )}

                  {!isSignedIn && (
                    <p className="text-xs text-[var(--text-muted)] rounded-[var(--radius-xs)] bg-[var(--surface-raised)] p-3">
                      Saved locally on this device to rank projects immediately. No sign-up required — create a free account later if you want to sync across devices.
                    </p>
                  )}
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          {/* Navigation buttons */}
          <div className="mt-8 pt-5 border-t border-[var(--border)] flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            {step > 1 ? (
              <button
                type="button"
                onClick={prev}
                className="min-h-11 px-5 py-2.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--text-primary)] transition-colors"
              >
                Back
              </button>
            ) : (
              <span className="hidden sm:inline" />
            )}

            {step === TOTAL_STEPS ? (
              <button
                type="button"
                onClick={handleFinish}
                disabled={!canNext() || isLoading}
                className="min-h-12 flex-1 sm:flex-initial sm:min-w-[220px] flex items-center justify-center gap-2 px-6 py-3 bg-[var(--primary-strong)] text-white font-semibold rounded-[var(--radius-sm)] text-sm hover:bg-[var(--primary-hover)] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                {isLoading ? 'Ordering recommendations...' : 'View recommended projects'}
              </button>
            ) : (
              <div className="flex flex-1 sm:flex-initial items-center gap-2.5">
                {step === 2 && (
                  <button
                    type="button"
                    onClick={next}
                    className="min-h-12 flex-1 sm:flex-initial px-4 py-3 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--text-primary)] transition-colors"
                  >
                    Skip for now
                  </button>
                )}
                <button
                  type="button"
                  onClick={next}
                  disabled={!canNext()}
                  className="min-h-12 flex-1 sm:flex-initial sm:min-w-[180px] flex items-center justify-center px-6 py-3 bg-[var(--primary-strong)] text-white font-semibold rounded-[var(--radius-sm)] text-sm hover:bg-[var(--primary-hover)] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Continue
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
