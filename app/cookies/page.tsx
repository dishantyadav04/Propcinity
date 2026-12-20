'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Cookie } from 'lucide-react'

const SECTIONS = [
  {
    id: 'what-this-covers',
    title: '1. What this policy covers',
    body: `This Cookie Policy explains how Propcinity ("we", "us", "our") uses cookies and similar technologies (local storage, session storage) on propcinity.in and our mobile app, and how you can control them. It should be read together with our Privacy Policy (propcinity.in/privacy-policy).

Under India's Digital Personal Data Protection Act, 2023, any cookie that collects personal data requires your free, specific, informed, and unambiguous consent before it's set, except cookies strictly necessary for the site to function.`,
  },
  {
    id: 'categories',
    title: '2. Cookie categories we use',
    body: `STRICTLY NECESSARY (always active, no consent required, cannot be disabled)
These are required for the site to work at all and don't require consent under DPDPA 2023 since you can't meaningfully use the platform without them.

ANALYTICS (requires your consent)
Helps us understand how visitors use Propcinity, in aggregate. Only set if you actively enable Analytics via the cookie banner or Cookie Preferences.

FUNCTIONAL (requires your consent)
Improves your experience by remembering preferences and enabling features like the AI assistant. Only set if you actively enable Functional via the cookie banner or Cookie Preferences.

We do NOT use advertising or retargeting cookies, and we do NOT use third-party tracking pixels (Meta Pixel, Google Ads, etc.).`,
  },
  {
    id: 'specific-cookies',
    title: '3. The specific cookies and storage keys we use',
    body: `STRICTLY NECESSARY
- Supabase auth session cookies (sb-*-auth-token): keeps you signed in. Expires per session/refresh-token policy.
- admin_session: admin-panel authentication only (not set for regular visitors).
- onboarding_complete: remembers that you've finished the onboarding questionnaire, so you're not asked again. Set for 1 year.
- cookie-consent (local storage): remembers your cookie preferences so we don't ask again on every visit. Set for 1 year, or until you clear your browser storage.

ANALYTICS (only if you consent)
- PostHog cookies (ph_*): page views, feature usage, and (if separately enabled) session recording. IP addresses are anonymised. Typically expire after 1 year.

FUNCTIONAL (only if you consent)
- AI assistant conversation state (local storage): lets the AI assistant remember context within your session. Cleared when you close the conversation or after 30 days.
- Saved property-preference drafts (local storage): remembers in-progress preferences before you sign in, so you don't lose them.`,
  },
  {
    id: 'manage-preferences',
    title: '4. How to manage your cookie preferences',
    body: `You can change your cookie preferences at any time:

- Click "Cookie Preferences" in the footer of any page
- Choose "Accept All", "Essential Only", or open "Manage Preferences" to toggle Analytics and Functional cookies individually
- Your choice is saved locally and respected on every future visit until you change it again

You can also block or delete cookies directly through your browser settings, though this may affect how well Propcinity works, particularly the AI assistant and sign-in.

Withdrawing consent is exactly as easy as giving it, in line with Section 6 DPDPA 2023, with no extra step or hidden menu.`,
  },
  {
    id: 'third-party-cookies',
    title: '5. Third-party cookies',
    body: `Where we use a third-party service that sets its own cookies (currently only PostHog, under Analytics), that provider acts as our data processor and is contractually bound to only use the data for the purpose we specify. See our Privacy Policy, Section 5, for our full list of data processors.`,
  },
  {
    id: 'changes',
    title: '6. Changes to this policy',
    body: `We may update this Cookie Policy as our use of cookies changes. We'll update the "Last updated" date at the top of this page, and if we introduce a new category of non-essential cookie, we'll re-prompt you for consent via the cookie banner rather than relying on a prior blanket acceptance.`,
  },
  {
    id: 'contact',
    title: '7. Contact',
    body: `Questions about our use of cookies? Email privacy@propcinity.in. For broader data-protection queries, see the Grievance Officer details in Section 13 of our Privacy Policy.`,
  },
]

export default function CookiesPage() {
  const router = useRouter()

  return (
    <div className="min-h-screen bg-[var(--background)]">
      {/* Legal document header */}
      <header className="architectural-grid border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
          <button
            type="button"
            onClick={() => router.back()}
            className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-[var(--text-muted)] transition-colors duration-150 hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back
          </button>

          <div className="space-y-3">
            <p className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--success)]">
              <Cookie className="h-3.5 w-3.5" aria-hidden="true" />
              Transparent consent controls
            </p>
            <h1
              className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Cookie Policy
            </h1>
          </div>

          <dl className="mt-7 grid grid-cols-1 gap-px overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--border)] sm:grid-cols-3">
            <div className="bg-[var(--background)] px-4 py-3">
              <dt className="text-xs text-[var(--text-muted)]">Last updated</dt>
              <dd className="mt-0.5 font-mono text-xs font-semibold text-[var(--text-primary)]">
                August 2026
              </dd>
            </div>
            <div className="bg-[var(--background)] px-4 py-3">
              <dt className="text-xs text-[var(--text-muted)]">Effective date</dt>
              <dd className="mt-0.5 font-mono text-xs font-semibold text-[var(--text-primary)]">
                August 2026
              </dd>
            </div>
            <div className="bg-[var(--background)] px-4 py-3">
              <dt className="text-xs text-[var(--text-muted)]">Applies to</dt>
              <dd className="mt-0.5 text-xs font-semibold text-[var(--text-primary)]">
                Propcinity.in and mobile app
              </dd>
            </div>
          </dl>
        </div>
      </header>

      <main className="long-form mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-12">
        {/* Quick contents index */}
        <nav
          aria-label="Cookie policy sections"
          className="mb-10 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[var(--shadow-sm)]"
        >
          <p className="mb-3 text-xs font-semibold text-[var(--text-secondary)]">Contents</p>
          <ol className="grid grid-cols-1 gap-x-6 gap-y-1.5 text-xs sm:grid-cols-2">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  className="text-[var(--text-secondary)] transition-colors duration-150 hover:text-[var(--primary-strong)] hover:underline"
                >
                  {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="divide-y divide-[var(--border)]">
          {SECTIONS.map((s) => (
            <section key={s.id} id={s.id} className="scroll-mt-24 space-y-3 py-7 first:pt-0">
              <h2
                className="text-base font-bold text-[var(--text-primary)] sm:text-lg"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {s.title}
              </h2>
              <div className="whitespace-pre-line text-sm leading-relaxed text-[var(--text-secondary)]">
                {s.body}
              </div>
            </section>
          ))}
        </div>

        <div className="mt-10 space-y-3 border-t border-[var(--border)] pt-6 text-sm text-[var(--text-muted)]">
          <p>
            Questions? Email{' '}
            <a
              href="mailto:privacy@propcinity.in"
              className="font-semibold text-[var(--primary-strong)] hover:underline"
            >
              privacy@propcinity.in
            </a>
          </p>
          <nav aria-label="Legal pages" className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link
              href="/privacy-policy"
              className="font-medium text-[var(--primary-strong)] hover:underline"
            >
              Privacy Policy
            </Link>
            <Link
              href="/terms-and-conditions"
              className="font-medium text-[var(--primary-strong)] hover:underline"
            >
              Terms &amp; Conditions
            </Link>
            <Link href="/" className="font-medium text-[var(--primary-strong)] hover:underline">
              Back to Propcinity
            </Link>
          </nav>
        </div>
      </main>
    </div>
  )
}
