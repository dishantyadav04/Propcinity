'use client';

import { useState, useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck, Eye, Bell, Trash2, LogOut, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import SectionContainer from "@/components/layout/SectionContainer";
import { toast } from "sonner";

import { useGuestMode } from "@/hooks/useGuestMode";
import { useFinanceProfile } from "@/hooks/useFinanceProfile";
import { signOut } from "@/lib/supabase-auth";

export default function ProfilePrivacyPage() {
  const router = useRouter();
  const { isGuest, isChecking } = useGuestMode();
  const { saveToAccount, setSaveToAccount } = useFinanceProfile();
  const [notifications, setNotifications] = useState({ email: true, sms: false, updates: true });

  useEffect(() => {
    if (isChecking) return;
    if (isGuest) router.replace('/onboarding');
  }, [isGuest, isChecking, router]);

  // Load notification prefs from Supabase
  useEffect(() => {
    if (isChecking || isGuest) return
    import('@/lib/supabase').then(({ createClient }) => {
      const supabase = createClient()
      supabase.auth.getUser().then(({ data: { user } }) => {
        if (!user) return
        supabase
          .from('user_profiles')
          .select('notif_email, notif_sms, notif_updates')
          .eq('id', user.id)
          .single()
          .then(({ data }) => {
            if (data) {
              setNotifications({
                email: data.notif_email ?? true,
                sms: data.notif_sms ?? false,
                updates: data.notif_updates ?? true,
              })
            }
          })
      })
    })
  }, [isChecking, isGuest])

  if (isChecking || isGuest) {
    return (
      <div className="min-h-screen bg-[var(--background)] flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-[var(--text-muted)]" aria-hidden="true" />
      </div>
    );
  }

  const handleSignOut = async () => {
    await signOut();
    router.push('/');
  };

  const handleDeleteAccount = async () => {
    if (confirm('Are you sure you want to delete your account? This will permanently remove all your preferences and saved data. This action cannot be undone.')) {
      try {
        const { deleteUserAccount } = await import('./actions');
        await deleteUserAccount();
        await signOut();
        toast.success('Account deleted');
        router.push('/');
      } catch (err) {
        console.error('[deleteAccount] Failed:', err)
        toast.error('Account deletion failed. Please contact support@propcinity.in to delete your account.')
        // Do NOT sign out — user may want to try again
      }
    }
  };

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
            Privacy &amp; Security
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Manage communication preferences, data usage, and account controls.
          </p>
        </div>

        {/* Trust notice */}
        <div className="flex items-start gap-3 p-4 bg-[var(--success-light)] border border-[var(--success)]/25 rounded-[var(--radius)]">
          <ShieldCheck className="w-5 h-5 text-[var(--success)] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold text-[var(--text-primary)]">Your data is protected</p>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              We never sell your data or share it with builders without consent.
            </p>
          </div>
        </div>

        {/* Notifications */}
        <section className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] overflow-hidden divide-y divide-[var(--border)]">
          <div className="px-5 py-3.5 bg-[var(--surface-raised)]/50">
            <h2 className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-2">
              <Bell className="w-3.5 h-3.5" aria-hidden="true" />
              Notifications
            </h2>
          </div>
          {[
            { key: 'email', label: 'Email updates', desc: 'Consultation confirmations and project alerts' },
            { key: 'sms', label: 'SMS notifications', desc: 'Advisor follow-ups and visit reminders' },
            { key: 'updates', label: 'Product updates', desc: 'New features and platform improvements' },
          ].map(item => {
            const key = item.key as keyof typeof notifications;
            const enabled = notifications[key];
            return (
              <div
                key={item.key}
                className="px-5 py-4 flex items-center justify-between gap-4"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[var(--text-primary)]">{item.label}</p>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">{item.desc}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={item.label}
                  onClick={async () => {
                    const newVal = !notifications[key];
                    setNotifications(prev => ({ ...prev, [key]: newVal }));
                    try {
                      const { createClient } = await import('@/lib/supabase');
                      const supabase = createClient();
                      const { data: { user } } = await supabase.auth.getUser();
                      if (user) {
                        await supabase.from('user_profiles')
                          .update({ [`notif_${key}`]: newVal })
                          .eq('id', user.id);
                      }
                    } catch {
                      setNotifications(prev => ({ ...prev, [key]: !newVal }));
                      toast.error('Failed to save preference');
                    }
                  }}
                  className={`relative w-11 h-6 rounded-[var(--radius-xs)] transition-colors duration-150 shrink-0 ${
                    enabled ? 'bg-[var(--primary-strong)]' : 'bg-[var(--border-strong)]'
                  }`}
                >
                  <span
                    className={`absolute top-[3px] left-[3px] w-[18px] h-[18px] bg-white rounded-[4px] shadow-sm transition-transform duration-150 ${
                      enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </section>

        {/* Data actions */}
        <section className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] overflow-hidden divide-y divide-[var(--border)]">
          <div className="px-5 py-3.5 bg-[var(--surface-raised)]/50">
            <h2 className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-2">
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              Your data
            </h2>
          </div>

          <div className="px-5 py-4 space-y-2">
            <p className="text-sm font-semibold text-[var(--text-primary)]">What we collect</p>
            <ul className="text-xs text-[var(--text-secondary)] space-y-1.5 list-disc list-inside leading-relaxed">
              <li>Name, email, and phone number (from sign-up and property enquiries)</li>
              <li>Property preferences, synced to your account now that you&apos;re signed in</li>
              <li>Questions you ask our AI assistant (sent to OpenAI to generate answers)</li>
              <li>Usage and session analytics via PostHog, only with your consent</li>
              <li>Device and technical data for security and fraud prevention</li>
            </ul>
            <div className="pt-1">
              <Link
                href="/privacy-policy"
                className="text-xs font-semibold text-[var(--primary-strong)] hover:underline inline-block"
              >
                Read the full Privacy Policy
              </Link>
            </div>
          </div>

          <div className="px-5 py-4 space-y-2">
            <p className="text-sm font-semibold text-[var(--text-primary)]">What we never do</p>
            <ul className="text-xs text-[var(--text-secondary)] space-y-1.5 list-disc list-inside leading-relaxed">
              <li>Sell your data to third parties</li>
              <li>Share your details with builders without consent</li>
              <li>Store card, bank account, Aadhaar, or PAN numbers</li>
              <li>Send exact income, savings, or EMI figures with any advisor or builder lead</li>
            </ul>
          </div>

          <div className="px-5 py-4 flex items-center justify-between gap-4">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-[var(--text-primary)]">Saved finance details</p>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {saveToAccount
                  ? 'Your finance details are saved privately to your account (only you can read them). Turn off to delete them from our servers.'
                  : 'Your finance details stay on this device only and are not stored on our servers.'}
              </p>
            </div>
            {saveToAccount ? (
              <button
                type="button"
                onClick={async () => {
                  await setSaveToAccount(false);
                  toast.success('Removed saved finance details from your account');
                }}
                className="shrink-0 min-h-9 rounded-[var(--radius-xs)] border border-[var(--danger)]/35 px-3 py-1.5 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-light)] transition-colors"
              >
                Delete from account
              </button>
            ) : (
              <Link
                href="/profile/preferences"
                className="shrink-0 text-xs font-semibold text-[var(--primary-strong)] hover:underline"
              >
                Manage
              </Link>
            )}
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center gap-3.5 px-5 py-4 hover:bg-[var(--surface-raised)]/70 transition-colors duration-150 text-left"
          >
            <LogOut className="w-4 h-4 text-[var(--text-secondary)] shrink-0" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">Sign Out</p>
              <p className="text-xs text-[var(--text-secondary)]">Sign out of your account on this device</p>
            </div>
          </button>

          <button
            type="button"
            onClick={handleDeleteAccount}
            className="w-full flex items-center gap-3.5 px-5 py-4 hover:bg-[var(--danger-light)] transition-colors duration-150 text-left"
          >
            <Trash2 className="w-4 h-4 text-[var(--danger)] shrink-0" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-[var(--danger)]">Delete Account</p>
              <p className="text-xs text-[var(--text-secondary)]">Permanently remove all your data from your account</p>
            </div>
          </button>
        </section>

        <p className="text-xs text-[var(--text-muted)] text-center pb-4">
          Propcinity Privacy Policy, last updated January 2025
        </p>
      </SectionContainer>
    </div>
  );
}
