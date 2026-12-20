'use client';

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Loader2, Plus, X, Check,
  ChevronRight, MapPin, IndianRupee, Home, Clock, Building2, Star,
  Users, TrendingUp, Scale, House, LandPlot
} from "lucide-react";
import { useRouter } from "next/navigation";
import { storage, STORAGE_KEYS } from "@/lib/storage";
import { stampIntent, touchPicks, schedulePicksPush } from '@/lib/cloud-sync';
import { toIndianMobile } from '@/lib/phone';
import { cn, formatIndianPrice } from "@/lib/utils";
import { toast } from "sonner";
import type { City, Locality } from "@/types/location";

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

const BHK_OPTIONS_LIST = ['1BHK', '2BHK', '3BHK', '4BHK', '4BHK+', 'Studio']

const BUDGET_OPTIONS_LIST = [
  { label: 'Under ₹50L',      min: 0,         max: 5000000 },
  { label: '₹50L – ₹1Cr',    min: 5000000,   max: 10000000 },
  { label: '₹1Cr – ₹2Cr',    min: 10000000,  max: 20000000 },
  { label: '₹2Cr – ₹5Cr',    min: 20000000,  max: 50000000 },
  { label: '₹5Cr – ₹10Cr',   min: 50000000,  max: 100000000 },
  { label: '₹10Cr & above',   min: 100000000, max: Infinity },
]

const TIMELINE_OPTIONS_LIST = [
  { id: 'under_1_year',  label: 'Under 1 Year' },
  { id: '1_to_2_years',  label: '1 to 2 Years' },
  { id: '3_to_5_years',  label: '3 to 5 Years' },
  { id: '5_plus',        label: '5+ Years' },
]

const IMPORTANCE_CRITERIA = [
  { key: 'location' as const, label: 'Location', icon: MapPin, description: 'Preferred areas and neighborhoods' },
  { key: 'budget' as const, label: 'Budget', icon: IndianRupee, description: 'Price range flexibility' },
  { key: 'pricePerSqft' as const, label: 'Value per sqft', icon: TrendingUp, description: 'Price per square foot vs. your budget' },
  { key: 'bhk' as const, label: 'BHK / Size', icon: Home, description: 'Number of bedrooms' },
  { key: 'timeline' as const, label: 'Timeline', icon: Clock, description: 'When you need to move in' },
  { key: 'propertyType' as const, label: 'Property Type', icon: Building2, description: 'Apartment, villa, plot' },
  { key: 'preferences' as const, label: 'Amenities', icon: Star, description: 'Gym, pool, school nearby' },
]

const TOTAL_STEPS = 8;

function PropcinityMark({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect x="2.5" y="2.5" width="19" height="19" rx="3" stroke="currentColor" strokeWidth="2" />
      <path
        d="M8.5 17V7H13.5C15.4 7 16.75 8.15 16.75 9.95C16.75 11.75 15.4 12.9 13.5 12.9H8.5"
        stroke="var(--primary)"
        strokeWidth="2.2"
        strokeLinecap="square"
      />
      <rect x="14.5" y="14.5" width="3" height="3" fill="var(--primary)" />
    </svg>
  );
}

export default function UserIntentForm() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [subInput, setSubInput] = useState('');
  const [showMoreSubLocs, setShowMoreSubLocs] = useState(false);
  const [consentGiven, setConsentGiven] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const startStep = params.get('step');
      if (startStep) {
        const n = parseInt(startStep);
        if (!isNaN(n) && n >= 1 && n <= TOTAL_STEPS) {
          setStep(n);
        }
      }
    }
  }, []);

  const [form, setForm] = useState<FormData>({
    name: '', phone: '', email: '',
    city: '', subLocations: [],
    purpose: '', propertyType: [], bhkType: [],
    budgetMin: 0, budgetMax: 0, isOpenMax: false,
    timeline: '', preferences: [],
    importanceRatings: { location: 3, budget: 3, bhk: 3, timeline: 3, propertyType: 3, preferences: 3, pricePerSqft: 3 }
  });

  const [cities, setCities] = useState<City[]>([]);
  const [citiesLoading, setCitiesLoading] = useState(true);
  const [selectedCityId, setSelectedCityId] = useState<string>('');
  const [localities, setLocalities] = useState<Locality[]>([]);
  const [localitiesLoading, setLocalitiesLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const res = await fetch('/api/locations/cities');
        const data = await res.json();
        if (cancelled) return;

        const fetchedCities: City[] = data.cities || [];
        setCities(fetchedCities);
        // No silent default: the buyer must pick a city, so step 1 cannot be
        // "completed" by an accidental default they never saw.
      } catch (err) {
        console.error('[onboarding] failed to load cities:', err);
      } finally {
        if (!cancelled) setCitiesLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedCityId) {
      setLocalities([]);
      return;
    }

    let cancelled = false;
    setLocalitiesLoading(true);

    (async () => {
      try {
        const res = await fetch(`/api/locations/localities?city_id=${selectedCityId}`);
        const data = await res.json();
        if (!cancelled) setLocalities(data.localities || []);
      } catch (err) {
        console.error('[onboarding] failed to load localities:', err);
        if (!cancelled) setLocalities([]);
      } finally {
        if (!cancelled) setLocalitiesLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selectedCityId]);

  const set = (key: keyof FormData, value: any) =>
    setForm(prev => ({ ...prev, [key]: value }));

  const toggleArr = (key: 'subLocations' | 'propertyType' | 'bhkType' | 'preferences', val: string) => {
    const cur: string[] = form[key] as string[];
    set(key, cur.includes(val) ? cur.filter(v => v !== val) : [...cur, val]);
  };

  const next = () => setStep(s => Math.min(s + 1, TOTAL_STEPS));
  const prev = () => setStep(s => Math.max(s - 1, 1));

  const canNext = () => {
    if (step === 1) return form.city.length > 0;
    if (step === 2) return !!form.purpose;
    if (step === 3) return form.propertyType.length > 0;
    if (step === 4) return form.bhkType.length > 0;
    if (step === 5) return true;
    if (step === 6) return !!form.timeline;
    if (step === 7) return consentGiven;
    if (step === 8) return true; // importance ratings have defaults
    return true;
  };

  const handleFinish = async () => {
    setIsLoading(true);

    const supabase = (await import('@/lib/supabase')).createClient()
    const { data: { user } } = await supabase.auth.getUser()
    const name = user?.user_metadata?.full_name ?? ''
    const { data: profileData } = await supabase
      .from('user_profiles')
      .select('phone')
      .eq('id', user?.id)
      .single()
    const phone = user?.user_metadata?.phone ?? profileData?.phone ?? ''
    const email = user?.email ?? ''

    const intent = stampIntent({
      name, phone, email,
      city: form.city, subLocations: form.subLocations,
      location: form.city.toLowerCase(),
      workLocation: '',
      purpose: form.purpose as any,
      propertyType: form.propertyType,
      bhkType: form.bhkType,
      budget: { min: form.budgetMin, max: form.budgetMax, isOpenMax: form.isOpenMax },
      timeline: form.timeline,
      preferences: form.preferences,
      importanceRatings: form.importanceRatings,
      rejectedProjects: [], savedProjects: []
    });
    storage.set(STORAGE_KEYS.USER_INTENT, intent);
    // New preferences → matches change. Forget old "removed" matches so a 95% match can't stay hidden.
    storage.set(STORAGE_KEYS.REJECTED_IDS, []);
    touchPicks();
    schedulePicksPush();

    let saved = false;

    try {
      if (user) {
        // 1. Update user_profiles with onboarding state
        const { error: profileError } = await supabase.from('user_profiles').upsert({
          id: user.id,
          display_name: name,
          phone: phone,
          email: email,
          city: form.city,
          onboarding_complete: true,
          last_active: new Date().toISOString(),
        }, { onConflict: 'id' })
        if (profileError) throw profileError

        storage.set(STORAGE_KEYS.ONBOARDING_DONE, true); // only after the server agrees

        // 2. Save intent answers to user_intents
        const intentPayload = {
          user_id: user.id,
          city: form.city,
          bhk_types: form.bhkType,
          purpose: form.purpose,
          timeline: form.timeline,
          budget_min: form.budgetMin,
          budget_max: form.isOpenMax ? null : form.budgetMax,
          intent_data: intent, // the FULL intent (same shape as localStorage) so every device scores identically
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
        }

        const { error: intentError } = await supabase
          .from('user_intents')
          .upsert(intentPayload, { onConflict: 'user_id' })

        if (intentError) {
          if (intentError.code === '42P10') {
            // Unique constraint missing on user_id — SQL migration not run yet.
            // Fall back to manual check-then-insert/update.
            console.warn('[onboarding] upsert fallback: unique constraint missing on user_intents.user_id')
            const { data: existing } = await supabase
              .from('user_intents')
              .select('id')
              .eq('user_id', user.id)
              .maybeSingle()

            if (existing) {
              await supabase.from('user_intents').update(intentPayload).eq('user_id', user.id)
            } else {
              await supabase.from('user_intents').insert(intentPayload)
            }
          } else {
            console.error('[onboarding] user_intents upsert failed:', intentError)
          }
        }
      }
      saved = true
    } catch (err) {
      console.warn('[onboarding] Profile/intent upsert failed:', err)
      toast.error('Could not save your preferences. Please try again.')
      setIsLoading(false)
      return
    }

    // 4. Create cold lead — only after the profile/intent writes succeeded.
    //    Fire-and-forget. Never block the user. Never show this error in UI.
    if (user && saved) {
      // Strip +91 prefix before sending — API expects 10 bare digits
      const cleanPhone = toIndianMobile(phone)

      fetch('/api/leads/cold', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          phone:        cleanPhone,
          email,
          timeline:     form.timeline,
          purpose:      form.purpose,
          city:         form.city,
          budgetMin:    form.budgetMin  || 0,
          budgetMax:    form.isOpenMax  ? undefined : (form.budgetMax || 0),
          isOpenBudget: form.isOpenMax,
          bhkTypes:     form.bhkType,
          subLocations: form.subLocations,
          propertyType: form.propertyType,
          preferences:  form.preferences,
        }),
      })
        .then((res) => {
          if (!res.ok) console.error('[onboarding] cold lead rejected:', res.status)
        })
        .catch(err => console.error('[onboarding] cold lead creation failed:', err))
    }

    await new Promise(r => setTimeout(r, 1000));
    router.push('/dashboard');
  };

  const formatBudget = (val: number) => formatIndianPrice(val, 1);

  return (
    <div className="min-h-screen flex flex-col">
      <h1 className="sr-only">Tell us what you&apos;re looking for</h1>

      {/* Sticky editorial progress bar */}
      <div className="sticky top-0 z-10 bg-[var(--surface)]/95 backdrop-blur-md border-b border-[var(--border)] px-4 sm:px-6 py-3.5">
        <div className="max-w-xl mx-auto space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <PropcinityMark className="h-5 w-5 text-[var(--text-primary)] shrink-0" />
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                Step <span className="font-mono text-[var(--text-primary)]">{step}</span> of{' '}
                <span className="font-mono text-[var(--text-primary)]">{TOTAL_STEPS}</span>
              </span>
            </div>
            <span className="font-mono text-xs font-semibold text-[var(--primary-strong)]">
              {Math.round((step / TOTAL_STEPS) * 100)}%
            </span>
          </div>
          <div className="h-1 bg-[var(--surface-raised)] overflow-hidden rounded-[2px]">
            <div
              style={{ transform: `scaleX(${step / TOTAL_STEPS})` }}
              className="h-full w-full origin-left bg-[var(--primary)] transition-transform duration-300 ease-out"
            />
          </div>
        </div>
      </div>

      {/* Main framed editorial card */}
      <div className="flex-1 max-w-xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-10">
        <div className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] shadow-[var(--shadow-sm)] p-6 sm:p-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.18 }}
              className="space-y-6"
            >

              {/* STEP 1: Location */}
              {step === 1 && (
                <div className="space-y-6">
                  <div className="space-y-1.5">
                    <h2
                      className="text-2xl font-bold text-[var(--text-primary)]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      Where are you looking?
                    </h2>
                    <p className="text-sm text-[var(--text-secondary)]">
                      Select your city and preferred areas.
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      We only show projects in the city you pick. Match % is never compared across cities.
                    </p>
                  </div>

                  {/* City selector */}
                  <div className="space-y-2.5">
                    <p id="city-label" className="text-xs font-semibold text-[var(--text-secondary)]">
                      City
                    </p>
                    <div role="group" aria-labelledby="city-label" className="flex gap-2 flex-wrap">
                      {citiesLoading ? (
                        <span className="text-sm text-[var(--text-muted)]">Loading cities...</span>
                      ) : cities.length === 0 ? (
                        <span className="text-sm text-[var(--text-muted)]">No cities available yet</span>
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
                              "px-4 py-2 rounded-[var(--radius-xs)] text-sm font-semibold border transition-colors duration-150",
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

                  {/* Sub-locations */}
                  <div className="space-y-3 pt-4 border-t border-[var(--border)]">
                    <p className="text-xs font-semibold text-[var(--text-secondary)]">
                      {form.city ? `Areas in ${form.city}` : 'Preferred areas'}{' '}
                      <span className="font-normal text-[var(--text-muted)]">(add one or more)</span>
                    </p>
                    {!form.city && (
                      <p className="text-xs text-[var(--text-muted)]">
                        Pick a city first to see its localities.
                      </p>
                    )}

                    {/* Selected chips */}
                    {form.subLocations.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {form.subLocations.map(loc => (
                          <span
                            key={loc}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[var(--primary-light)] border border-[var(--primary)]/25 text-[var(--primary-strong)] rounded-[var(--radius-xs)] text-xs font-semibold"
                          >
                            {loc}
                            <button
                              type="button"
                              onClick={() => set('subLocations', form.subLocations.filter(l => l !== loc))}
                              aria-label={`Remove ${loc}`}
                              className="flex h-5 w-5 items-center justify-center rounded-[var(--radius-xs)] hover:bg-[var(--primary)]/15 transition-colors duration-150"
                            >
                              <X className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Available area chips */}
                    <div className="flex flex-wrap gap-1.5">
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
                                onClick={() => {
                                  set('subLocations', [...form.subLocations, loc]);
                                }}
                                className="px-3 py-1.5 border border-[var(--border-strong)] rounded-[var(--radius-xs)] text-xs font-medium text-[var(--text-secondary)] bg-[var(--background)] hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)] transition-colors duration-150"
                              >
                                + {loc}
                              </button>
                            ))}
                          {localities.map(l => l.name).filter(l => !form.subLocations.includes(l)).length > 8 && (
                            <button
                              type="button"
                              onClick={() => setShowMoreSubLocs(!showMoreSubLocs)}
                              className="px-3 py-1.5 border border-dashed border-[var(--primary-strong)]/50 text-[var(--primary-strong)] text-xs font-semibold rounded-[var(--radius-xs)] hover:border-[var(--primary-strong)] transition-colors duration-150"
                            >
                              {showMoreSubLocs
                                ? 'Show less'
                                : `+${localities.map(l => l.name).filter(l => !form.subLocations.includes(l)).length - 8} more`
                              }
                            </button>
                          )}
                        </>
                      )}
                    </div>

                    {/* Manual input */}
                    <div className="space-y-1.5 pt-2">
                      <label htmlFor="locality-input" className="block text-xs font-semibold text-[var(--text-secondary)]">
                        Add a locality we didn&apos;t list
                      </label>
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
                          placeholder="Type a locality and press Enter"
                          className="flex-1 px-3.5 py-2.5 bg-[var(--background)]/70 border border-[var(--border-strong)] rounded-[var(--radius-sm)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-150 focus:bg-[var(--surface)] focus:border-[var(--primary-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/20"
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
                          className="flex min-h-10 min-w-10 items-center justify-center px-3.5 py-2 bg-[var(--surface-dark)] text-[var(--text-inverse)] rounded-[var(--radius-sm)] hover:bg-[var(--primary-strong)] transition-colors duration-150"
                        >
                          <Plus className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 2: Purpose */}
              {step === 2 && (
                <div className="space-y-6">
                  <div className="space-y-1.5">
                    <h2
                      className="text-2xl font-bold text-[var(--text-primary)]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      What&apos;s the purpose?
                    </h2>
                    <p className="text-sm text-[var(--text-secondary)]">
                      We&apos;ll tailor recommendations to your goal.
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      Why we ask: investment buyers weigh rental yield and appreciation, while family buyers weigh amenities and locality.
                    </p>
                  </div>
                  <div className="space-y-3">
                    {[
                      { id: 'self-use', label: 'Home for my family', sub: 'Focus on amenities and locality', icon: Users },
                      { id: 'investment', label: 'Investment', sub: 'Focus on ROI and rental yield', icon: TrendingUp },
                      { id: 'both', label: 'Both', sub: 'Balanced approach', icon: Scale }
                    ].map(opt => {
                      const OptionIcon = opt.icon;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={form.purpose === opt.id}
                          onClick={() => { set('purpose', opt.id); next(); }}
                          className={cn(
                            "w-full flex items-center gap-4 p-4 rounded-[var(--radius-sm)] border text-left transition-colors duration-150",
                            form.purpose === opt.id
                              ? "bg-[var(--primary-light)] border-[var(--primary-strong)]"
                              : "bg-[var(--background)]/60 border-[var(--border-strong)] hover:border-[var(--primary-strong)] hover:bg-[var(--surface)]"
                          )}
                        >
                          <OptionIcon className="h-5 w-5 shrink-0 text-[var(--primary-strong)]" aria-hidden="true" />
                          <div className="flex-1">
                            <p className="font-semibold text-sm text-[var(--text-primary)]">{opt.label}</p>
                            <p className="text-xs text-[var(--text-secondary)] mt-0.5">{opt.sub}</p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* STEP 3: Property Type */}
              {step === 3 && (
                <div className="space-y-6">
                  <div className="space-y-1.5">
                    <h2
                      className="text-2xl font-bold text-[var(--text-primary)]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      What type of property?
                    </h2>
                    <p className="text-sm text-[var(--text-secondary)]">Select all that apply.</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      Why we ask: plots and villas are scored differently from apartments, and this filters what you see.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { id: 'apartment', label: 'Apartment', icon: Building2 },
                      { id: 'villa', label: 'Villa / Row House', icon: House },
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
                            "relative flex flex-col gap-3 rounded-[var(--radius-sm)] border p-4 text-left transition-colors duration-150",
                            selected
                              ? "border-[var(--primary-strong)] bg-[var(--primary-light)]"
                              : "border-[var(--border-strong)] bg-[var(--background)]/60 hover:border-[var(--primary-strong)] hover:bg-[var(--surface)]"
                          )}
                        >
                          <OptionIcon className="h-5 w-5 text-[var(--primary-strong)]" aria-hidden="true" />
                          <p className="text-sm font-semibold text-[var(--text-primary)]">{opt.label}</p>
                          {selected && (
                            <Check className="absolute right-3.5 top-3.5 h-4 w-4 text-[var(--primary-strong)]" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* STEP 4: BHK or Plot Size */}
              {step === 4 && (
                <div className="space-y-6">
                  {form.propertyType.some(t => ['apartment', 'villa', 'penthouse'].includes(t)) && (
                    <div>
                      <div className="space-y-1.5">
                        <h2
                          className="text-2xl font-bold text-[var(--text-primary)]"
                          style={{ fontFamily: 'var(--font-display)' }}
                        >
                          How many bedrooms?
                        </h2>
                        <p className="text-sm text-[var(--text-secondary)]">
                          Select all configurations you&apos;d consider.
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          Why we ask: BHK is 20% of your Match %, so a project without a matching size ranks lower.
                        </p>
                      </div>
                      <div role="group" aria-label="Bedroom configurations" className="grid grid-cols-3 gap-3 mt-4">
                        {BHK_OPTIONS_LIST.map(bhk => (
                          <button
                            key={bhk}
                            type="button"
                            aria-pressed={form.bhkType.includes(bhk)}
                            onClick={() => toggleArr('bhkType', bhk)}
                            className={cn(
                              "py-3 rounded-[var(--radius-sm)] border font-semibold text-sm transition-colors duration-150 flex flex-col items-center justify-center",
                              form.bhkType.includes(bhk)
                                ? "bg-[var(--primary-strong)] text-white border-[var(--primary-strong)]"
                                : "bg-[var(--background)]/60 border-[var(--border-strong)] text-[var(--text-primary)] hover:border-[var(--primary-strong)]"
                            )}
                          >
                            {bhk}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {form.propertyType.includes('plot') && (
                    <div>
                      <div className="space-y-1.5">
                        <h2
                          className="text-2xl font-bold text-[var(--text-primary)]"
                          style={{ fontFamily: 'var(--font-display)' }}
                        >
                          What plot size?
                        </h2>
                        <p className="text-sm text-[var(--text-secondary)]">
                          Select your preferred plot dimensions.
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          Why we ask: plot size replaces BHK when we score a plot.
                        </p>
                      </div>
                      <div role="group" aria-label="Plot sizes" className="grid grid-cols-2 gap-3 mt-4">
                        {['Under 1000 sqft', '1000 - 2000 sqft', '2000 - 4000 sqft', '4000+ sqft'].map(size => (
                          <button
                            key={size}
                            type="button"
                            aria-pressed={form.bhkType.includes(size)}
                            onClick={() => toggleArr('bhkType', size)}
                            className={cn(
                              "py-3.5 px-3 rounded-[var(--radius-sm)] border font-mono text-xs font-semibold text-center transition-colors duration-150",
                              form.bhkType.includes(size)
                                ? "bg-[var(--primary-strong)] text-white border-[var(--primary-strong)]"
                                : "bg-[var(--background)]/60 border-[var(--border-strong)] text-[var(--text-primary)] hover:border-[var(--primary-strong)]"
                            )}
                          >
                            {size}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* STEP 5: Budget */}
              {step === 5 && (
                <div className="space-y-6">
                  <div className="space-y-1.5">
                    <h2
                      className="text-2xl font-bold text-[var(--text-primary)]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      What&apos;s your budget?
                    </h2>
                    <p className="text-sm text-[var(--text-secondary)]">
                      Set your total property budget range.
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      Why we ask: budget is 25% of your Match %. We never hide projects above it, we just rank them lower.
                    </p>
                  </div>

                  {/* Quick range selector */}
                  <div className="space-y-2.5">
                    <p className="text-xs font-semibold text-[var(--text-secondary)]">
                      Choose a range
                    </p>
                    <div role="group" aria-label="Budget ranges" className="grid grid-cols-2 gap-2.5">
                      {BUDGET_OPTIONS_LIST.map(option => {
                        const isActive = form.budgetMin === option.min && form.budgetMax === option.max
                        return (
                          <button
                            key={option.label}
                            type="button"
                            aria-pressed={isActive}
                            onClick={() => {
                              set('budgetMin', option.min)
                              set('budgetMax', option.max)
                              set('isOpenMax', option.max === Infinity)
                            }}
                            className={cn(
                              "py-3 px-3.5 rounded-[var(--radius-sm)] border font-mono text-xs font-semibold text-left transition-colors duration-150",
                              isActive
                                ? "bg-[var(--primary-strong)] text-white border-[var(--primary-strong)]"
                                : "bg-[var(--background)]/60 border-[var(--border-strong)] text-[var(--text-primary)] hover:border-[var(--primary-strong)]"
                            )}
                          >
                            <span>{option.label}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Manual input */}
                  <div className="space-y-3 pt-4 border-t border-[var(--border)]">
                    <p className="text-xs font-semibold text-[var(--text-secondary)]">
                      Or enter manually (in Lakhs)
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <label htmlFor="budget-min" className="block text-xs font-semibold text-[var(--text-secondary)]">
                          Minimum (₹)
                        </label>
                        <div className="relative">
                          <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm font-medium text-[var(--text-muted)]">
                            ₹
                          </span>
                          <input
                            id="budget-min"
                            type="number"
                            inputMode="numeric"
                            value={form.budgetMin === 0 ? '' : Math.round(form.budgetMin / 100000)}
                            onChange={e => {
                              const lakhs = Number(e.target.value);
                              if (!isNaN(lakhs)) set('budgetMin', lakhs * 100000);
                            }}
                            placeholder="e.g. 50"
                            className="w-full pl-7 pr-8 py-2.5 bg-[var(--background)]/70 border border-[var(--border-strong)] rounded-[var(--radius-sm)] font-mono text-sm text-[var(--text-primary)] placeholder:font-sans placeholder:text-[var(--text-muted)] transition-colors duration-150 focus:bg-[var(--surface)] focus:border-[var(--primary-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/20"
                          />
                          <span aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-xs text-[var(--text-muted)]">
                            L
                          </span>
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <label htmlFor="budget-max" className="block text-xs font-semibold text-[var(--text-secondary)]">
                          Maximum (₹)
                        </label>
                        <div className="relative">
                          <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm font-medium text-[var(--text-muted)]">
                            ₹
                          </span>
                          <input
                            id="budget-max"
                            type="number"
                            inputMode="numeric"
                            value={form.isOpenMax ? '' : form.budgetMax === 0 ? '' : Math.round(form.budgetMax / 100000)}
                            onChange={e => {
                              const lakhs = Number(e.target.value);
                              if (!isNaN(lakhs)) {
                                set('budgetMax', lakhs * 100000);
                                set('isOpenMax', false);
                              }
                            }}
                            placeholder={form.isOpenMax ? 'No limit' : 'e.g. 200'}
                            disabled={form.isOpenMax}
                            className="w-full pl-7 pr-8 py-2.5 bg-[var(--background)]/70 border border-[var(--border-strong)] rounded-[var(--radius-sm)] font-mono text-sm text-[var(--text-primary)] placeholder:font-sans placeholder:text-[var(--text-muted)] transition-colors duration-150 focus:bg-[var(--surface)] focus:border-[var(--primary-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/20 disabled:opacity-50 disabled:cursor-not-allowed"
                          />
                          <span aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-xs text-[var(--text-muted)]">
                            L
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Summary */}
                  {(form.budgetMin > 0 || form.budgetMax > 0) && (
                    <div className="p-4 bg-[var(--surface-raised)] border-l-2 border-[var(--primary)] rounded-r-[var(--radius-xs)]">
                      <p className="text-xs font-semibold text-[var(--text-secondary)] mb-1">
                        Selected budget range
                      </p>
                      <p className="font-mono text-base font-semibold text-[var(--text-primary)]">
                        {form.budgetMin > 0 ? formatBudget(form.budgetMin) : '₹0'}{' '}
                        to{' '}
                        {form.isOpenMax ? 'Above ₹10Cr' : form.budgetMax > 0 ? formatBudget(form.budgetMax) : 'Flexible'}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* STEP 6: Timeline */}
              {step === 6 && (
                <div className="space-y-6">
                  <div className="space-y-1.5">
                    <h2
                      className="text-2xl font-bold text-[var(--text-primary)]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      When do you plan to buy?
                    </h2>
                    <p className="text-sm text-[var(--text-secondary)]">
                      Helps us find ready or near-ready projects.
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      Why we ask: timeline is 10% of your Match %, so a 2029 possession won&apos;t outrank a 2027 one for a near-term move.
                    </p>
                  </div>
                  <div role="group" aria-label="Purchase timeline" className="space-y-2.5">
                    {TIMELINE_OPTIONS_LIST.map(opt => {
                      const selected = form.timeline === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => set('timeline', opt.id)}
                          className={cn(
                            "w-full flex items-center justify-between gap-4 p-4 rounded-[var(--radius-sm)] border text-left transition-colors duration-150",
                            selected
                              ? "bg-[var(--primary-light)] border-[var(--primary-strong)]"
                              : "bg-[var(--background)]/60 border-[var(--border-strong)] hover:border-[var(--primary-strong)] hover:bg-[var(--surface)]"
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
                </div>
              )}

              {/* STEP 7: Optional preferences + consent */}
              {step === 7 && (
                <div className="space-y-6">
                  <div className="space-y-1.5">
                    <h2
                      className="text-2xl font-bold text-[var(--text-primary)]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      Almost there
                    </h2>
                    <p className="text-sm text-[var(--text-secondary)]">
                      A few nice-to-haves, then we&apos;ll build your matches.
                    </p>
                  </div>

                  {/* Optional preferences */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-semibold text-[var(--text-secondary)]">
                        Any preferences?
                      </p>
                      <span className="text-xs bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-secondary)] px-2 py-0.5 rounded-[var(--radius-xs)] font-medium">
                        Optional
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-muted)]">
                      These are the only criteria we score as a bonus. Skipping them doesn&apos;t lower your Match %.
                    </p>
                    <div role="group" aria-label="Optional preferences" className="flex flex-wrap gap-2">
                      {OPTIONAL_PREFS.map(pref => (
                        <button
                          key={pref}
                          type="button"
                          aria-pressed={form.preferences.includes(pref)}
                          onClick={() => toggleArr('preferences', pref)}
                          className={cn(
                            "px-3 py-1.5 rounded-[var(--radius-xs)] text-xs font-semibold border transition-colors duration-150",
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

                  {/* Privacy & Terms consent */}
                  <div className="pt-4 border-t border-[var(--border)]">
                    <label className="flex items-start gap-3 cursor-pointer group">
                      <div className="relative mt-0.5 flex-shrink-0">
                        <input
                          type="checkbox"
                          checked={consentGiven}
                          onChange={e => setConsentGiven(e.target.checked)}
                          className="peer sr-only"
                        />
                        <div
                          className={cn(
                            "w-5 h-5 rounded-[4px] border-2 flex items-center justify-center transition-colors duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--primary-strong)] peer-focus-visible:ring-offset-2",
                            consentGiven
                              ? "bg-[var(--primary-strong)] border-[var(--primary-strong)]"
                              : "bg-[var(--surface)] border-[var(--border-strong)] group-hover:border-[var(--primary-strong)]"
                          )}
                        >
                          {consentGiven && (
                            <Check className="w-3.5 h-3.5 text-white" aria-hidden="true" />
                          )}
                        </div>
                      </div>
                      <span className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        I agree to Propcinity&apos;s{' '}
                        <a
                          href="/terms-and-conditions"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[var(--primary-strong)] font-semibold underline underline-offset-2"
                          onClick={e => e.stopPropagation()}
                        >
                          Terms &amp; Conditions
                        </a>
                        {' '}and{' '}
                        <a
                          href="/privacy-policy"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[var(--primary-strong)] font-semibold underline underline-offset-2"
                          onClick={e => e.stopPropagation()}
                        >
                          Privacy Policy
                        </a>
                        . I consent to Propcinity contacting me about my enquiry, and to sharing my name, phone and email
                        with the builder of a project only after I explicitly enquire about it. I understand I can withdraw
                        this consent at any time from my profile or by contacting Propcinity.
                      </span>
                    </label>
                  </div>
                </div>
              )}

              {/* STEP 8: Importance Ratings */}
              {step === 8 && (
                <div className="space-y-6">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h2
                        className="text-2xl font-bold text-[var(--text-primary)]"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        What matters most to you?
                      </h2>
                      <span className="text-xs bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-secondary)] px-2 py-0.5 rounded-[var(--radius-xs)] font-medium">
                        Optional
                      </span>
                    </div>
                    <p className="text-sm text-[var(--text-secondary)]">
                      Rate each criterion from 1 (not important) to 5 (must have).
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      All seven default to 3, so you can skip this. Your ratings change the weights in your Match %, and never change the project facts we show.
                    </p>
                  </div>

                  <div className="divide-y divide-[var(--border)] border border-[var(--border-strong)] rounded-[var(--radius-sm)] bg-[var(--background)]/40">
                    {IMPORTANCE_CRITERIA.map(({ key, label, icon: Icon, description }) => (
                      <div key={key} className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <Icon className="w-4 h-4 text-[var(--text-secondary)] shrink-0 mt-0.5" aria-hidden="true" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[var(--text-primary)]">{label}</p>
                            <p className="text-xs text-[var(--text-muted)]">{description}</p>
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
                                "w-9 h-9 rounded-[var(--radius-xs)] font-mono text-xs font-semibold border transition-colors duration-150",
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

                  <div className="bg-[var(--surface-raised)] border-l-2 border-[var(--primary)] rounded-r-[var(--radius-xs)] p-4">
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      <span className="font-semibold text-[var(--text-primary)]">How it works:</span> Match % weighs location, budget, value per sqft, BHK, timeline, property type and your
                      optional preferences. Projects that score high on your top priorities rank first. A high Match % is not
                      a quality or safety rating; always check RERA status and the actual unit details.
                    </p>
                  </div>
                </div>
              )}

            </motion.div>
          </AnimatePresence>

          {/* Navigation buttons */}
          <div className="mt-8 pt-6 border-t border-[var(--border)] space-y-2.5">
            {step === 8 ? (
              <button
                type="button"
                onClick={handleFinish}
                disabled={!canNext() || isLoading}
                className="w-full flex items-center justify-center gap-2 py-3.5 bg-[var(--primary-strong)] text-white font-semibold rounded-[var(--radius-sm)] text-sm hover:bg-[#AD2E00] transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                {isLoading ? 'Building your matches...' : 'Build my matches'}
              </button>
            ) : (
              <button
                type="button"
                onClick={next}
                disabled={!canNext()}
                className="w-full flex items-center justify-center py-3.5 bg-[var(--primary-strong)] text-white font-semibold rounded-[var(--radius-sm)] text-sm hover:bg-[#AD2E00] transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Continue
              </button>
            )}

            {step > 1 && (
              <button
                type="button"
                onClick={prev}
                className="w-full py-2.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
              >
                Go Back
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
