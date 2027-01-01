'use client';

import { useEffect, useState, useRef } from "react";
import { UserIntent } from "@/types/user";
import {
  User, ShieldCheck, ChevronRight, LogOut, Bookmark, MapPin, Target,
  Clock, Edit2, Wallet, Scale, Loader2, Landmark, RotateCcw, Phone, Mail, Check
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SectionContainer from "@/components/layout/SectionContainer";
import ThemeToggle from "@/components/theme/ThemeToggle";
import { useCookieConsent } from "@/components/consent/CookieConsentProvider";
import { storage, STORAGE_KEYS } from "@/lib/storage";
import { formatIndianPrice } from "@/lib/utils";
import { useGuestMode } from "@/hooks/useGuestMode";
import { useFinanceProfile } from "@/hooks/useFinanceProfile";
import { maxAffordablePrice } from "@/lib/finance-engine";
import { formatINR } from "@/lib/finance-calculations";
import { signOut } from "@/lib/supabase-auth";
import { createClient } from "@/lib/supabase";
import { fetchIntentFromSupabase } from "@/lib/intent-sync";
import { stampIntent, pushIntent } from "@/lib/cloud-sync";
import { sanitizePhoneInput } from "@/lib/phone";
import { AUTH_SIGNUP_HREF } from "@/lib/auth-links";
import { toast } from "sonner";

type AccountTab = 'brief' | 'personal' | 'privacy';

function purposeMeta(purpose?: string) {
  if (purpose === 'investment') {
    return { title: 'Investment', desc: 'Prioritizes rental yield, appreciation & price/sq ft' };
  }
  if (purpose === 'both') {
    return { title: 'Both (Balanced)', desc: 'Balances family livability with long-term value' };
  }
  if (purpose === 'self-use') {
    return { title: 'Home for Family', desc: 'Prioritizes locality, commute & family amenities' };
  }
  return { title: 'Not set', desc: 'Set your goal to tailor project recommendations' };
}

export default function ProfilePage() {
  const router = useRouter();
  const { isGuest, isChecking } = useGuestMode();
  const { finance, clear: clearFinanceProfile, saveToAccount, ready: financeReady } = useFinanceProfile();
  const { openPreferences } = useCookieConsent();
  const [activeTab, setActiveTab] = useState<AccountTab>('brief');
  const [intent, setIntent] = useState<UserIntent | null>(null);
  const [curatedCount, setCuratedCount] = useState(0);
  const [profile, setProfile] = useState<{ display_name?: string; email?: string; phone?: string } | null>(null);
  const [personalForm, setPersonalForm] = useState({ name: '', phone: '', email: '', city: '' });
  const [savingPersonal, setSavingPersonal] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [clearFinancesOnReset, setClearFinancesOnReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  const hasAnyFinanceInput =
    finance.monthlyIncome > 0 ||
    (finance.coApplicantIncome ?? 0) > 0 ||
    finance.existingEmis > 0 ||
    finance.savings > 0 ||
    finance.age > 0;
  const estimatedMaxPrice = financeReady
    ? maxAffordablePrice(finance, { ratePct: finance.ratePct, tenureYears: finance.tenureYears })
    : 0;

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      if (typeof window !== 'undefined') {
        const tab = new URLSearchParams(window.location.search).get('tab');
        if (tab === 'brief' || tab === 'personal' || tab === 'privacy') {
          setActiveTab(tab);
        }
      }
      const saved = storage.get<UserIntent | null>(STORAGE_KEYS.USER_INTENT, null);
      if (saved) {
        setIntent(saved);
        setPersonalForm({
          name: saved.name || '',
          phone: saved.phone || '',
          email: saved.email || '',
          city: saved.city || '',
        });
      } else {
        fetchIntentFromSupabase().then(remote => {
          if (cancelled || !remote) return;
          storage.set(STORAGE_KEYS.USER_INTENT, remote);
          const typed = remote as UserIntent;
          setIntent(typed);
          setPersonalForm({
            name: typed.name || '',
            phone: typed.phone || '',
            email: typed.email || '',
            city: typed.city || '',
          });
        });
      }
      const ids = storage.get<string[]>(STORAGE_KEYS.CURATED_IDS, []);
      setCuratedCount(ids.length);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const fetchProfile = async () => {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from('user_profiles')
        .select('display_name, phone, email')
        .eq('id', user.id)
        .maybeSingle();
      if (data) {
        setProfile(data);
        setPersonalForm(prev => ({
          name: prev.name || data.display_name || '',
          phone: prev.phone || data.phone || '',
          email: prev.email || data.email || user.email || '',
          city: prev.city || '',
        }));
      }
    };
    void fetchProfile();
  }, []);

  const hasCheckedOnce = useRef(false);
  useEffect(() => {
    if (!isChecking) hasCheckedOnce.current = true;
  }, [isChecking]);

  if (isChecking) return (
    <div className="min-h-screen bg-[var(--background)] flex items-center justify-center">
      <Loader2 className="w-6 h-6 animate-spin text-[var(--text-muted)]" aria-hidden="true" />
    </div>
  );

  const formatBudget = (val: number) => formatIndianPrice(val, 1);

  const handleLogOut = async () => {
    await signOut();
    router.push('/');
  };

  const handleSavePersonal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPersonal(true);
    try {
      const existing = storage.get<Record<string, unknown> | null>(STORAGE_KEYS.USER_INTENT, null);
      const updated = stampIntent({ ...(existing ?? {}), ...personalForm });
      storage.set(STORAGE_KEYS.USER_INTENT, updated);
      setIntent(updated as unknown as UserIntent);
      void pushIntent(updated);

      if (!isGuest) {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          await supabase.from('user_profiles').upsert(
            {
              id: user.id,
              display_name: personalForm.name,
              phone: personalForm.phone,
              city: personalForm.city,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'id' }
          );
        }
      }
      toast.success('Personal details updated');
    } catch {
      toast.error('Could not save personal details. Please try again.');
    } finally {
      setSavingPersonal(false);
    }
  };

  const handleConfirmResetBrief = async () => {
    setResetting(true);
    try {
      storage.remove(STORAGE_KEYS.USER_INTENT);
      storage.set(STORAGE_KEYS.REJECTED_IDS, []);
      setIntent(null);
      window.dispatchEvent(new Event('propcinity:intent-updated'));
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
          ? 'Buyer brief and finance details reset.'
          : 'Buyer brief reset. Your finance details were kept.'
      );
    } catch {
      toast.error('Reset locally, but cloud sync failed. Please try again.');
    } finally {
      setResetting(false);
    }
  };

  const displayName = intent?.name || profile?.display_name || (isGuest ? 'Guest Buyer' : 'Your Profile');
  const initials = displayName !== 'Your Profile' && displayName !== 'Guest Buyer'
    ? displayName.split(' ').filter(Boolean).map(n => n[0]).join('').substring(0, 2).toUpperCase()
    : '';
  const contactLine = intent?.phone
    ? `+91 ${intent.phone.replace(/^\+91/, '')}`
    : profile?.phone || profile?.email || (isGuest ? 'Local session · Sign up free to sync across devices' : 'Complete your personal info');
  const isPhoneContact = Boolean(intent?.phone || profile?.phone);
  const goalInfo = purposeMeta(intent?.purpose);

  const menuItems = [
    {
      icon: Wallet,
      label: 'Preferences & My Finances',
      href: '/profile/preferences',
      desc: financeReady && estimatedMaxPrice > 0
        ? `Est. affordable price ${formatINR(estimatedMaxPrice)} · Edit or clear finances`
        : 'View and edit your buyer brief and personal finance profile',
    },
    {
      icon: Bookmark,
      label: 'My Shortlist',
      href: '/shortlist',
      desc: curatedCount > 0 ? `${curatedCount} saved picks & recommended projects` : 'Your saved picks and recommended projects',
    },
    { icon: Scale, label: 'Compare Projects', href: '/compare', desc: 'Side-by-side analysis (up to 4 projects)' },
    { icon: Landmark, label: 'Home Loans Hub', href: '/loans', desc: 'Private affordability, EMI & bank offers' },
    { icon: ShieldCheck, label: 'Privacy & Data Controls', href: '/profile/privacy', desc: 'Consent, data export & account deletion' },
  ];

  return (
    <div className="min-h-screen bg-[var(--background)] pb-24">
      {/* Identity Header */}
      <div className="bg-[var(--surface)] border-b border-[var(--border)]">
        <SectionContainer className="max-w-3xl py-6 sm:py-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div
                className="h-14 w-14 shrink-0 rounded-[var(--radius-sm)] bg-[var(--surface-dark)] text-[var(--text-inverse)] border border-[var(--border-strong)] flex items-center justify-center font-bold text-lg"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {initials || <User className="w-6 h-6 text-[var(--text-inverse)]" strokeWidth={1.75} aria-hidden="true" />}
              </div>
              <div className="space-y-0.5 min-w-0">
                <p className="text-xs font-semibold text-[var(--text-muted)]">Account &amp; preferences</p>
                <h1
                  className="text-2xl font-bold text-[var(--text-primary)] truncate"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {displayName}
                </h1>
                <p className={`text-xs sm:text-sm text-[var(--text-secondary)] truncate ${isPhoneContact ? 'font-mono' : ''}`}>
                  {contactLine}
                </p>
              </div>
            </div>

            {isGuest && (
              <Link
                href={AUTH_SIGNUP_HREF}
                className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--primary-hover)] transition-colors"
              >
                Create free account
              </Link>
            )}
          </div>

          {/* 3 Unified Inline Tabs */}
          <div role="tablist" aria-label="Account sections" className="flex gap-2 overflow-x-auto scrollbar-hide">
            {[
              { id: 'brief' as const, label: 'Buyer Brief' },
              { id: 'personal' as const, label: 'Personal Info' },
              { id: 'privacy' as const, label: 'Privacy & Appearance' },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-10 shrink-0 cursor-pointer rounded-[var(--radius-xs)] border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === tab.id
                    ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-[var(--text-inverse)]'
                    : 'border-[var(--border-strong)] bg-[var(--background)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </SectionContainer>
      </div>

      <SectionContainer className="max-w-3xl py-6 sm:py-8 space-y-8">
        {/* TAB 1: Buyer Brief (Fixed exact step links — solves AUD-01 & AUD-16!) */}
        {activeTab === 'brief' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-base font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                Current buyer brief
              </h2>
              <div className="flex items-center gap-3">
                <Link
                  href="/brief?step=1"
                  className="text-xs font-semibold text-[var(--primary-strong)] hover:underline"
                >
                  Edit full brief
                </Link>
                {intent && (
                  <button
                    type="button"
                    onClick={() => setShowResetConfirm(true)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--danger)] hover:underline"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reset
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* City & Areas -> exact /brief?step=1 */}
              <div className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                    <MapPin className="w-4 h-4 text-[var(--primary-strong)]" aria-hidden="true" />
                    <p className="text-xs font-semibold">Location</p>
                  </div>
                  <Link
                    href="/brief?step=1"
                    aria-label="Edit location"
                    className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--primary-strong)] transition-colors"
                  >
                    <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>
                <div>
                  <p className="font-semibold text-[var(--text-primary)]">{intent?.city || 'Not set'}</p>
                  <p className="text-xs text-[var(--text-secondary)] mt-1 truncate">
                    {intent?.subLocations?.length ? intent.subLocations.join(', ') : 'All areas'}
                  </p>
                </div>
              </div>

              {/* Purpose -> exact /brief?step=1 + dynamic description */}
              <div className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                    <Target className="w-4 h-4 text-[var(--primary-strong)]" aria-hidden="true" />
                    <p className="text-xs font-semibold">Goal</p>
                  </div>
                  <Link
                    href="/brief?step=1"
                    aria-label="Edit goal"
                    className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--primary-strong)] transition-colors"
                  >
                    <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>
                <div>
                  <p className="font-semibold text-[var(--text-primary)]">{goalInfo.title}</p>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">{goalInfo.desc}</p>
                </div>
              </div>

              {/* Budget & BHK -> exact /brief?step=3 */}
              <div className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                    <Wallet className="w-4 h-4 text-[var(--primary-strong)]" aria-hidden="true" />
                    <p className="text-xs font-semibold">Budget &amp; BHK</p>
                  </div>
                  <Link
                    href="/brief?step=3"
                    aria-label="Edit budget and bedrooms"
                    className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--primary-strong)] transition-colors"
                  >
                    <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>
                <div>
                  <p className="font-mono text-sm font-semibold text-[var(--text-primary)]">
                    {intent?.budget
                      ? `${formatBudget(intent.budget.min)} – ${intent.budget.isOpenMax ? 'No Limit' : formatBudget(intent.budget.max)}`
                      : 'Not set'}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">
                    {intent?.bhkType?.length ? intent.bhkType.join(', ') : 'All configurations'}
                  </p>
                </div>
              </div>

              {/* Timeline & Weights -> exact /brief?step=4 */}
              <div className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                    <Clock className="w-4 h-4 text-[var(--primary-strong)]" aria-hidden="true" />
                    <p className="text-xs font-semibold">Timeline &amp; weights</p>
                  </div>
                  <Link
                    href="/brief?step=4"
                    aria-label="Edit timeline and weights"
                    className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--primary-strong)] transition-colors"
                  >
                    <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>
                <div>
                  <p className="font-semibold text-[var(--text-primary)] capitalize">
                    {intent?.timeline?.replace(/_/g, ' ') || 'Not set'}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">Purchase window &amp; recommendation priorities</p>
                </div>
              </div>

              {/* Finances -> exact /brief?step=2 (part of the buyer brief) */}
              <div className="sm:col-span-2 bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                    <Landmark className="w-4 h-4 text-[var(--primary-strong)]" aria-hidden="true" />
                    <p className="text-xs font-semibold">Finances</p>
                  </div>
                  <Link
                    href="/brief?step=2"
                    aria-label={financeReady ? 'Edit finances' : 'Add finances'}
                    className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--primary-strong)] transition-colors"
                  >
                    <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>
                <div>
                  <p className="font-mono text-sm font-semibold text-[var(--text-primary)]">
                    {financeReady && estimatedMaxPrice > 0
                      ? `Affordable up to ${formatINR(estimatedMaxPrice)}`
                      : 'Not added yet'}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">
                    {financeReady
                      ? saveToAccount
                        ? 'Saved privately to your account · Drives affordability and loan tools'
                        : 'Saved on this device · Drives affordability and loan tools'
                      : 'Add income, savings, and age to check affordability on every project'}
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* TAB 2: Inline Personal Info (replaces orphaned /profile/personal-info) */}
        {activeTab === 'personal' && (
          <form onSubmit={handleSavePersonal} className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
              Personal details
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label htmlFor="acc-name" className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                  <User className="h-3.5 w-3.5" aria-hidden="true" /> Full name
                </label>
                <input
                  id="acc-name"
                  type="text"
                  value={personalForm.name}
                  onChange={e => setPersonalForm(p => ({ ...p, name: e.target.value }))}
                  placeholder="Your full name"
                  className="min-h-11 w-full px-3.5 py-2 bg-[var(--background)] border border-[var(--border-strong)] rounded-[var(--radius-sm)] text-sm text-[var(--text-primary)]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="acc-phone" className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" /> Mobile number (+91)
                </label>
                <input
                  id="acc-phone"
                  type="tel"
                  inputMode="numeric"
                  value={personalForm.phone}
                  onChange={e => setPersonalForm(p => ({ ...p, phone: sanitizePhoneInput(e.target.value) }))}
                  placeholder="10-digit mobile"
                  className="min-h-11 w-full px-3.5 py-2 bg-[var(--background)] border border-[var(--border-strong)] rounded-[var(--radius-sm)] font-mono text-sm text-[var(--text-primary)]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="acc-email" className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" /> Email address
                </label>
                <input
                  id="acc-email"
                  type="email"
                  value={personalForm.email}
                  onChange={e => setPersonalForm(p => ({ ...p, email: e.target.value }))}
                  placeholder="name@example.com"
                  className="min-h-11 w-full px-3.5 py-2 bg-[var(--background)] border border-[var(--border-strong)] rounded-[var(--radius-sm)] text-sm text-[var(--text-primary)]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="acc-city" className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> City
                </label>
                <input
                  id="acc-city"
                  type="text"
                  value={personalForm.city}
                  onChange={e => setPersonalForm(p => ({ ...p, city: e.target.value }))}
                  placeholder="e.g. Pune"
                  className="min-h-11 w-full px-3.5 py-2 bg-[var(--background)] border border-[var(--border-strong)] rounded-[var(--radius-sm)] text-sm text-[var(--text-primary)]"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingPersonal}
              className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-sm)] bg-[var(--primary-strong)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--primary-hover)] transition-colors disabled:opacity-50"
            >
              {savingPersonal ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />}
              <span>{savingPersonal ? 'Saving...' : 'Save personal info'}</span>
            </button>
          </form>
        )}

        {/* TAB 3: Privacy & Appearance */}
        {activeTab === 'privacy' && (
          <section className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] divide-y divide-[var(--border)] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">Appearance</p>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">Switch between Architectural Light and Dark themes.</p>
              </div>
              <ThemeToggle compact={false} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">Cookie preferences</p>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">Manage analytics and functional cookies anytime.</p>
              </div>
              <button
                type="button"
                onClick={openPreferences}
                className="min-h-10 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-strong)]"
              >
                Manage cookies
              </button>
            </div>
            <Link
              href="/profile/privacy"
              className="flex items-center justify-between gap-4 p-5 hover:bg-[var(--surface-raised)]/70 transition-colors"
            >
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">Data &amp; account security</p>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">Review consents, withdraw sharing permission, or delete account.</p>
              </div>
              <ChevronRight className="h-4 w-4 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
            </Link>
          </section>
        )}

        {/* Quick Activity Links */}
        <section className="space-y-3">
          <h2 className="text-base font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
            Activity &amp; tools
          </h2>
          <div className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] overflow-hidden divide-y divide-[var(--border)]">
            {menuItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-4 px-5 py-4 hover:bg-[var(--surface-raised)]/70 transition-colors duration-150 group"
              >
                <item.icon className="w-5 h-5 text-[var(--text-secondary)] group-hover:text-[var(--primary-strong)] transition-colors shrink-0" aria-hidden="true" />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-[var(--text-primary)] text-sm">{item.label}</p>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">{item.desc}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--primary-strong)] transition-colors shrink-0" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>

        {/* Logout (for signed-in users) */}
        {!isGuest && (
          <button
            type="button"
            onClick={handleLogOut}
            className="w-full min-h-12 flex items-center justify-center gap-2.5 px-5 py-3 bg-[var(--surface)] border border-[var(--danger)]/35 rounded-[var(--radius-sm)] hover:bg-[var(--danger-light)] transition-colors duration-150"
          >
            <LogOut className="w-4 h-4 text-[var(--danger)]" aria-hidden="true" />
            <span className="text-sm font-semibold text-[var(--danger)]">Log Out</span>
          </button>
        )}
      </SectionContainer>

      {/* Confirmation dialog for Reset Brief (fixes AUD-16) */}
      {showResetConfirm && (
        <div role="dialog" aria-modal="true" aria-labelledby="reset-brief-title" className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close confirmation"
            onClick={() => setShowResetConfirm(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
          />
          <div className="relative z-10 w-full max-w-md rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface)] p-6 shadow-[var(--shadow-lg)] space-y-4">
            <h2 id="reset-brief-title" className="text-lg font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
              Reset your buyer brief?
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              This clears your saved city, localities, budget, and brief preferences on this device{!isGuest ? ' and across your synced account' : ''}. You can set a new brief anytime in 60 seconds.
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
                onClick={handleConfirmResetBrief}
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
