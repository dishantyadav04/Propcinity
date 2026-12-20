'use client';

import { useEffect, useState, useRef } from "react";
import { UserIntent } from "@/types/user";
import {
  User, ShieldCheck, ChevronRight,
  LogOut, LayoutDashboard, MapPin, Target, Clock, Edit2,
  Wallet, Scale, Loader2
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SectionContainer from "@/components/layout/SectionContainer";
import { motion } from "framer-motion";

import { storage, STORAGE_KEYS } from "@/lib/storage";
import { formatIndianPrice } from "@/lib/utils";
import { useGuestMode } from "@/hooks/useGuestMode";
import { signOut } from "@/lib/supabase-auth";
import { createClient } from "@/lib/supabase";
import { fetchIntentFromSupabase } from "@/lib/intent-sync";

export default function ProfilePage() {
  const router = useRouter();
  const { isGuest, isChecking } = useGuestMode();
  const [intent, setIntent] = useState<UserIntent | null>(null);
  const [curatedCount, setCuratedCount] = useState(0);
  const [profile, setProfile] = useState<{ display_name?: string; email?: string; phone?: string } | null>(null);

  useEffect(() => {
    const saved = storage.get<UserIntent | null>(STORAGE_KEYS.USER_INTENT, null);
    if (saved) {
      setIntent(saved);
    } else {
      // Try Supabase fallback (cross-device)
      fetchIntentFromSupabase().then(remote => {
        if (remote) {
          storage.set(STORAGE_KEYS.USER_INTENT, remote);
          setIntent(remote as UserIntent);
        }
      });
    }
    const ids = storage.get<string[]>(STORAGE_KEYS.CURATED_IDS, []);
    setCuratedCount(ids.length);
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
        .single();
      if (data) setProfile(data);
    };
    fetchProfile();
  }, []);

  // Show a stable spinner instead of a blank page while the auth check runs,
  // and skip the avatar's entrance animation on the very first render after
  // the check resolves so it doesn't flash invisible.
  const hasCheckedOnce = useRef(false);
  useEffect(() => {
    if (!isChecking) hasCheckedOnce.current = true;
  }, [isChecking]);

  // Server redirect (Task 3) handles this first; these are client-side fallbacks
  if (isChecking) return (
    <div className="min-h-screen bg-[var(--background)] flex items-center justify-center">
      <Loader2 className="w-6 h-6 animate-spin text-[var(--text-muted)]" aria-hidden="true" />
    </div>
  );
  if (isGuest) return null;

  const formatBudget = (val: number) => formatIndianPrice(val, 1);

  const handleLogOut = async () => {
    await signOut();
    router.push('/');
  };

  const displayName = intent?.name || profile?.display_name || 'Your Profile';
  const initials = displayName !== 'Your Profile'
    ? displayName.split(' ').filter(Boolean).map(n => n[0]).join('').substring(0, 2).toUpperCase()
    : '';
  const contactLine = intent?.phone
    ? `+91 ${intent.phone.replace(/^\+91/, '')}`
    : profile?.phone || profile?.email || 'Setup your profile';
  const isPhoneContact = Boolean(intent?.phone || profile?.phone);

  const menuItems = [
    {
      icon: LayoutDashboard,
      label: 'My Dashboard',
      href: '/dashboard',
      desc: curatedCount > 0 ? `${curatedCount} curated matches saved` : 'Your personalized matches',
    },
    { icon: Scale, label: 'Compare Projects', href: '/compare', desc: 'Side-by-side analysis' },
    { icon: ShieldCheck, label: 'Privacy & Security', href: '/profile/privacy', desc: 'Data and account security' },
  ];

  return (
    <div className="min-h-screen bg-[var(--background)]">
      {/* Identity Header */}
      <div className="bg-[var(--surface)] border-b border-[var(--border)]">
        <SectionContainer className="max-w-3xl py-8">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <motion.div
              initial={hasCheckedOnce.current ? { opacity: 0 } : false}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.18 }}
              className="h-16 w-16 shrink-0 rounded-[var(--radius-sm)] bg-[var(--surface-dark)] text-[var(--text-inverse)] border border-[var(--border-strong)] flex items-center justify-center font-bold text-xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {initials || <User className="w-7 h-7 text-[var(--text-inverse)]" strokeWidth={1.75} aria-hidden="true" />}
            </motion.div>

            <div className="space-y-1 min-w-0">
              <p className="text-xs font-semibold text-[var(--text-secondary)]">Buyer profile</p>
              <h1
                className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] truncate"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {displayName}
              </h1>
              <p className={`text-sm text-[var(--text-secondary)] ${isPhoneContact ? 'font-mono' : ''}`}>
                {contactLine}
              </p>
            </div>
          </div>
        </SectionContainer>
      </div>

      <SectionContainer className="max-w-3xl py-8 space-y-8">
        {/* Search Preferences Summary */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2
              className="text-base font-bold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Current search preferences
            </h2>
            <Link
              href="/onboarding?step=1"
              className="text-xs font-semibold text-[var(--primary-strong)] hover:underline"
            >
              Retake quiz
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* City & Areas */}
            <div className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] p-5 space-y-3 relative">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                  <MapPin className="w-4 h-4 text-[var(--primary-strong)]" aria-hidden="true" />
                  <p className="text-xs font-semibold">Location</p>
                </div>
                <Link
                  href="/onboarding?step=2"
                  aria-label="Edit location"
                  className="p-1.5 rounded-[var(--radius-xs)] text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--primary-strong)] transition-colors duration-150"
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

            {/* Purpose */}
            <div className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] p-5 space-y-3 relative">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                  <Target className="w-4 h-4 text-[var(--primary-strong)]" aria-hidden="true" />
                  <p className="text-xs font-semibold">Goal</p>
                </div>
                <Link
                  href="/onboarding?step=3"
                  aria-label="Edit goal"
                  className="p-1.5 rounded-[var(--radius-xs)] text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--primary-strong)] transition-colors duration-150"
                >
                  <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
              <div>
                <p className="font-semibold text-[var(--text-primary)]">
                  {intent?.purpose === 'investment' ? 'Investment' : intent?.purpose === 'self-use' ? 'Home for Family' : 'Both'}
                </p>
                <p className="text-xs text-[var(--text-secondary)] mt-1">Focused on ROI and amenities</p>
              </div>
            </div>

            {/* Budget */}
            <div className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] p-5 space-y-3 relative">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                  <Wallet className="w-4 h-4 text-[var(--primary-strong)]" aria-hidden="true" />
                  <p className="text-xs font-semibold">Budget range</p>
                </div>
                <Link
                  href="/onboarding?step=6"
                  aria-label="Edit budget range"
                  className="p-1.5 rounded-[var(--radius-xs)] text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--primary-strong)] transition-colors duration-150"
                >
                  <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
              <div>
                <p className="font-mono text-sm font-semibold text-[var(--text-primary)]">
                  {intent?.budget
                    ? `${formatBudget(intent.budget.min)} - ${intent.budget.isOpenMax ? 'No Limit' : formatBudget(intent.budget.max)}`
                    : 'Not set'}
                </p>
                <p className="text-xs text-[var(--text-secondary)] mt-1">Total property cost</p>
              </div>
            </div>

            {/* Timeline */}
            <div className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] p-5 space-y-3 relative">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                  <Clock className="w-4 h-4 text-[var(--primary-strong)]" aria-hidden="true" />
                  <p className="text-xs font-semibold">Timeline</p>
                </div>
                <Link
                  href="/onboarding?step=7"
                  aria-label="Edit timeline"
                  className="p-1.5 rounded-[var(--radius-xs)] text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--primary-strong)] transition-colors duration-150"
                >
                  <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
              <div>
                <p className="font-semibold text-[var(--text-primary)] capitalize">
                  {intent?.timeline?.replace(/_/g, ' ') || 'Not set'}
                </p>
                <p className="text-xs text-[var(--text-secondary)] mt-1">Purchase window</p>
              </div>
            </div>
          </div>
        </section>

        {/* Navigation Menu */}
        <section className="space-y-4">
          <h2
            className="text-base font-bold text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Account and activity
          </h2>
          <div className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] overflow-hidden divide-y divide-[var(--border)]">
            {menuItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-4 px-5 py-4 hover:bg-[var(--surface-raised)]/70 transition-colors duration-150 group"
              >
                <item.icon className="w-5 h-5 text-[var(--text-secondary)] group-hover:text-[var(--primary-strong)] transition-colors duration-150 shrink-0" aria-hidden="true" />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-[var(--text-primary)] text-sm">{item.label}</p>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">{item.desc}</p>
                </div>
                <ChevronRight
                  className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--primary-strong)] transition-colors duration-150 shrink-0"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>
        </section>

        {/* Logout */}
        <button
          type="button"
          onClick={handleLogOut}
          className="w-full flex items-center justify-center gap-2.5 px-5 py-3.5 bg-[var(--surface)] border border-[var(--danger)]/35 rounded-[var(--radius-sm)] hover:bg-[var(--danger-light)] transition-colors duration-150"
        >
          <LogOut className="w-4 h-4 text-[var(--danger)]" aria-hidden="true" />
          <span className="text-sm font-semibold text-[var(--danger)]">Log Out</span>
        </button>
      </SectionContainer>

      {/* Legal links footer */}
      <div className="mt-4 pb-6">
        <SectionContainer>
          <nav aria-label="Legal" className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 py-4 border-t border-[var(--border)]">
            <Link
              href="/privacy-policy"
              className="text-xs text-[var(--text-secondary)] hover:text-[var(--primary-strong)] transition-colors duration-150 font-semibold"
            >
              Privacy Policy
            </Link>
            <Link
              href="/terms-and-conditions"
              className="text-xs text-[var(--text-secondary)] hover:text-[var(--primary-strong)] transition-colors duration-150 font-semibold"
            >
              Terms &amp; Conditions
            </Link>
            <Link
              href="/contact"
              className="text-xs text-[var(--text-secondary)] hover:text-[var(--primary-strong)] transition-colors duration-150 font-semibold"
            >
              Contact Us
            </Link>
          </nav>
        </SectionContainer>
      </div>
    </div>
  );
}
