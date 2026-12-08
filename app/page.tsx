import Link from "next/link";
import { ArrowRight, ShieldCheck, Star, Target, Handshake, House, Wallet } from "lucide-react";
import FadeIn from "@/components/ui/FadeIn";
import { DesktopStats, MobileStats } from "@/components/home/HomeStats";
import { CRITERIA_ICONS } from "@/components/property/MatchBreakdown";
import { CRITERIA_LABELS, CRITERIA_ORDER, CRITERIA_DESCRIPTIONS } from "@/lib/match-labels";
import type { Metadata } from 'next'
import { canonicalUrl } from '@/lib/seo'
import { isFeatureEnabled } from '@/lib/feature-flags'
import ConsultingHome from '@/components/home/ConsultingHome'

export const metadata: Metadata = {
  title: "Propcinity — Pune Home-Buying Consulting | Decide, don't scroll.",
  description:
    'Independent Pune home-buying consulting. Build your decision profile, get a curated shortlist of 5 to 10 homes with honest risks, and verify with a licensed advocate before booking.',
  alternates: { canonical: canonicalUrl('/') },
}

// Inline SVG background — architectural city silhouette
function CitySilhouette() {
  return (
    <svg
      className="absolute inset-0 w-full h-full"
      viewBox="0 0 1440 600"
      preserveAspectRatio="xMidYMax slice"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFF8F5" />
          <stop offset="100%" stopColor="#FAFAF8" />
        </linearGradient>
        <linearGradient id="buildingGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F0EDE8" />
          <stop offset="100%" stopColor="#E8E3DC" />
        </linearGradient>
      </defs>
      <rect width="1440" height="600" fill="url(#skyGrad)" />

      {/* Far background buildings — very light */}
      <g fill="#EDE9E3" opacity="0.6">
        <rect x="0" y="320" width="80" height="280" rx="2" />
        <rect x="70" y="280" width="50" height="320" rx="2" />
        <rect x="110" y="300" width="90" height="300" rx="2" />
        <rect x="190" y="260" width="60" height="340" rx="2" />
        <rect x="240" y="290" width="100" height="310" rx="2" />
        <rect x="330" y="250" width="70" height="350" rx="2" />
        <rect x="1100" y="290" width="80" height="310" rx="2" />
        <rect x="1170" y="260" width="60" height="340" rx="2" />
        <rect x="1220" y="280" width="100" height="320" rx="2" />
        <rect x="1310" y="250" width="70" height="350" rx="2" />
        <rect x="1370" y="300" width="70" height="300" rx="2" />
      </g>

      {/* Mid buildings */}
      <g fill="url(#buildingGrad)" opacity="0.8">
        <rect x="380" y="200" width="100" height="400" rx="3" />
        <rect x="370" y="180" width="30" height="220" rx="2" />
        <rect x="490" y="240" width="80" height="360" rx="3" />
        <rect x="560" y="160" width="120" height="440" rx="3" />
        <rect x="550" y="140" width="40" height="180" rx="2" />
        <rect x="690" y="220" width="90" height="380" rx="3" />
        <rect x="770" y="180" width="110" height="420" rx="3" />
        <rect x="760" y="155" width="35" height="200" rx="2" />
        <rect x="890" y="230" width="85" height="370" rx="3" />
        <rect x="960" y="200" width="100" height="400" rx="3" />
        <rect x="1050" y="240" width="70" height="360" rx="3" />
      </g>

      {/* Windows — small dots on buildings */}
      <g fill="white" opacity="0.5">
        {[400, 420, 440, 460, 480, 500, 520, 540].map(y =>
          [390, 410, 430, 450].map(x => (
            <rect key={`${x}-${y}`} x={x} y={y} width="6" height="8" rx="1" />
          ))
        )}
        {[180, 200, 220, 240, 260, 280, 300, 320, 340, 360].map(y =>
          [575, 595, 615, 635, 655].map(x => (
            <rect key={`${x}-${y}`} x={x} y={y} width="6" height="8" rx="1" />
          ))
        )}
        {[200, 220, 240, 260, 280, 300, 320, 340].map(y =>
          [785, 805, 825, 845].map(x => (
            <rect key={`${x}-${y}`} x={x} y={y} width="6" height="8" rx="1" />
          ))
        )}
      </g>

      {/* Ground line */}
      <rect x="0" y="590" width="1440" height="10" fill="#EDE9E3" opacity="0.6" />

      {/* Soft gradient overlay — fades bottom to white for content readability */}
      <defs>
        <linearGradient id="fadeBottom" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FAFAF8" stopOpacity="0" />
          <stop offset="60%" stopColor="#FAFAF8" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#FAFAF8" stopOpacity="1" />
        </linearGradient>
      </defs>
      <rect width="1440" height="600" fill="url(#fadeBottom)" />

      {/* Left fade for text readability */}
      <defs>
        <linearGradient id="fadeLeft" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#FAFAF8" stopOpacity="1" />
          <stop offset="50%" stopColor="#FAFAF8" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#FAFAF8" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="700" height="600" fill="url(#fadeLeft)" />
    </svg>
  );
}

export default function LandingPage() {
  if (isFeatureEnabled('consulting_shell')) {
    return <ConsultingHome />
  }

  return (
    <div className="min-h-screen bg-[var(--background)] overflow-x-hidden">

      {/* ── Hero ────────────────────────────────────────────── */}
      <section className="relative min-h-[88vh] flex items-center overflow-hidden">
        <CitySilhouette />

        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 w-full py-24 sm:py-32">
          <div className="max-w-2xl space-y-8">

            {/* Eyebrow */}
            <FadeIn delay={0}
              className="inline-flex items-center gap-2 px-3 py-1.5
                bg-[var(--primary-light)] text-[var(--primary-strong)] text-xs font-bold rounded-full
                border border-[var(--primary)]/20">
              <Star className="w-3 h-3 fill-[var(--primary)]" />
              Free for buyers · Zero brokerage
            </FadeIn>

            {/* Headline */}
            <FadeIn
              as="h1"
              delay={0.1}
              className="text-5xl sm:text-6xl lg:text-7xl font-black text-[var(--text-primary)]
                leading-[1.0] tracking-tighter"
              style={{ fontFamily: 'var(--font-display)' }}>
              Find the right<br />
              property.<br />
              <span className="text-[var(--primary)]">Not just listings.</span>
            </FadeIn>

            {/* Subtext */}
            <FadeIn
              as="p"
              delay={0.2}
              className="text-lg sm:text-xl text-[var(--text-secondary)] max-w-lg leading-relaxed">
              Match % scores built around your needs. RERA status shown on every project.
              Expert advisors on your side — completely free for buyers.
            </FadeIn>

            {/* CTAs */}
            <FadeIn
              delay={0.3}
              className="flex flex-col sm:flex-row gap-4">
              <Link href="/auth/signup"
                className="inline-flex items-center justify-center gap-2 px-8 py-4
                  bg-[var(--primary-strong)] text-white text-base font-bold rounded-[var(--radius)]
                  shadow-[var(--shadow-primary)] hover:opacity-90 transition-opacity">
                Find My Property <ArrowRight className="w-4 h-4" />
              </Link>
              <Link href="/explore"
                className="inline-flex items-center justify-center gap-2 px-8 py-4
                  bg-white border-2 border-[var(--border-strong)] text-[var(--text-primary)]
                  text-base font-bold rounded-[var(--radius)] hover:border-[var(--primary)]
                  transition-colors">
                Explore Projects
              </Link>
            </FadeIn>

            {/* Trust line */}
            <FadeIn
              as="p"
              delay={0.4}
              className="text-sm text-[var(--text-muted)] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[var(--success)]" />
              Zero brokerage · Builders pay us · You pay nothing
            </FadeIn>
          </div>

          {/* Floating stat cards — desktop only, top-right area */}
          <DesktopStats />
        </div>
      </section>

      {/* ── Mobile stats ────────────────────────────────────── */}
      <MobileStats />

      {/* ── How it works ────────────────────────────────────── */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-28 sm:py-36 space-y-16">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "HowTo",
              "name": "How Propcinity works",
              "description": "How buyers find and secure the right property using Propcinity's AI matching and channel-partner negotiation.",
              "step": [
                { "@type": "HowToStep", "name": "Tell us what you want", "text": "Share your budget, location, and purpose. We build your buyer profile." },
                { "@type": "HowToStep", "name": "We curate your matches", "text": "Our AI generates Match % scores and honest pros and cons, narrowing thousands of listings to a shortlist." },
                { "@type": "HowToStep", "name": "We negotiate on your behalf", "text": "As your channel partner, we negotiate pricing and terms with the developer and support you through to possession — at zero cost to you." },
              ],
            }),
          }}
        />
        <div className="text-center space-y-4">
          <h2 className="text-3xl sm:text-4xl font-black text-[var(--text-primary)] tracking-tight"
            style={{ fontFamily: 'var(--font-display)' }}>How Propcinity works</h2>
          <p className="text-[var(--text-secondary)] max-w-lg mx-auto text-lg">
            We&apos;re on your side — our advisors help you choose right, for free.
          </p>
        </div>

        <div className="grid sm:grid-cols-3 gap-6">
          {[
            {
              step: '01',
              icon: Target,
              title: 'Tell us what you want',
              desc: 'Budget, location, purpose. 60 second quiz. We build your buyer profile.',
            },
            {
              step: '02',
              icon: Handshake,
              title: 'We curate your matches',
              desc: 'Personal Match % scores, honest pros & cons, no listing overload. Only 5–10 picks.',
            },
            {
              step: '03',
              icon: House,
              title: 'We guide you through',
              desc: 'Expert advisor, site visit, till possession. Zero brokerage, always.',
            },
          ].map((step) => {
            const StepIcon = step.icon;
            return (
              <div key={step.step}
                className="relative p-6 bg-white border border-[var(--border)]
                  rounded-[var(--radius)] shadow-[var(--shadow-sm)] card-hover space-y-4">
                <span className="text-xs font-black text-[var(--primary-strong)] uppercase tracking-widest">
                  Step {step.step}
                </span>
                <StepIcon className="h-10 w-10 text-[var(--primary)]" aria-hidden="true" />
                <h3 className="text-lg font-bold text-[var(--text-primary)]"
                  style={{ fontFamily: 'var(--font-display)' }}>{step.title}</h3>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{step.desc}</p>
              </div>
            );
          })}
        </div>

        {/* Zero brokerage banner */}
        <div className="p-6 sm:p-8 bg-[var(--primary)] rounded-[var(--radius-lg)]
          flex flex-col sm:flex-row items-center justify-between gap-6 shadow-[var(--shadow-primary)]">
          <div className="space-y-1 text-center sm:text-left">
            <p className="flex items-center justify-center gap-2 text-xl font-black text-white sm:justify-start"
              style={{ fontFamily: 'var(--font-display)' }}>
              <Wallet className="h-5 w-5" aria-hidden="true" />
              Builders pay us. You don&apos;t.
            </p>
            <p className="text-white/80 text-sm">
              We earn commission from builders when you buy. Your interests always come first.
            </p>
          </div>
          <Link href="/auth/signup"
            className="flex-shrink-0 px-8 py-3.5 bg-white text-[var(--primary-strong)]
              text-sm font-black rounded-[var(--radius)] hover:opacity-90 transition-opacity">
            Start Free →
          </Link>
        </div>
      </section>

      {/* ── What Match % means ──────────────────────────────── */}
      <section className="bg-white border-y border-[var(--border)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-20 sm:py-24 space-y-10">
          <div className="text-center space-y-4 max-w-2xl mx-auto">
            <h2 className="text-3xl sm:text-4xl font-black text-[var(--text-primary)] tracking-tight"
              style={{ fontFamily: 'var(--font-display)' }}>What Match % means</h2>
            <p className="text-[var(--text-secondary)] text-lg leading-relaxed">
              Every project gets a Match % built from the things you tell us in onboarding.
              It&apos;s not a black box — open the breakdown on any project card to see each factor.
            </p>
          </div>

          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {CRITERIA_ORDER.map(key => {
              const Icon = CRITERIA_ICONS[key];
              return (
                <li key={key}
                  className="flex gap-3 p-5 bg-[var(--background)] border border-[var(--border)] rounded-[var(--radius)]">
                  <div className="w-9 h-9 bg-[var(--primary-light)] rounded-[var(--radius-xs)]
                    flex items-center justify-center flex-shrink-0">
                    <Icon className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="font-bold text-[var(--text-primary)]">{CRITERIA_LABELS[key]}</p>
                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                      {CRITERIA_DESCRIPTIONS[key]}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>

          <p className="text-center text-sm text-[var(--text-muted)] max-w-2xl mx-auto">
            Match % shows fit with your preferences. It isn&apos;t legal verification or an investment forecast.
          </p>
        </div>
      </section>

      {/* ── Trust section ───────────────────────────────────── */}
      <section className="bg-[var(--surface-raised)] border-y border-[var(--border)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 space-y-10">
          <h2 className="text-2xl sm:text-3xl font-black text-[var(--text-primary)] tracking-tight text-center"
            style={{ fontFamily: 'var(--font-display)' }}>
            Propcinity vs other platforms
          </h2>
          <div className="max-w-3xl mx-auto overflow-x-auto">
            <table className="w-full border-collapse bg-white rounded-[var(--radius)] border border-[var(--border)] overflow-hidden shadow-[var(--shadow-sm)]">
              <thead className="bg-[var(--surface-raised)]">
                <tr>
                  <th scope="col" className="p-4 text-left text-xs font-black text-[var(--text-muted)] uppercase tracking-widest w-1/2">Other platforms</th>
                  <th scope="col" className="p-4 text-left text-xs font-black text-[var(--primary-strong)] uppercase tracking-widest w-1/2">Propcinity</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-[var(--border)]">
                  <td className="p-4 text-sm text-[var(--text-secondary)]">Hundreds of listings to scroll</td>
                  <td className="p-4 text-sm text-[var(--text-primary)] font-medium">5–10 curated picks only</td>
                </tr>
                <tr className="border-t border-[var(--border)] bg-[var(--surface-raised)]/30">
                  <td className="p-4 text-sm text-[var(--text-secondary)]">Broker calls within minutes</td>
                  <td className="p-4 text-sm text-[var(--text-primary)] font-medium">One dedicated channel partner</td>
                </tr>
                <tr className="border-t border-[var(--border)]">
                  <td className="p-4 text-sm text-[var(--text-secondary)]">No guidance, just listings</td>
                  <td className="p-4 text-sm text-[var(--text-primary)] font-medium">Match % scoring + AI analysis</td>
                </tr>
                <tr className="border-t border-[var(--border)] bg-[var(--surface-raised)]/30">
                  <td className="p-4 text-sm text-[var(--text-secondary)]">You pay brokerage</td>
                  <td className="p-4 text-sm text-[var(--text-primary)] font-medium">Free for buyers</td>
                </tr>
                <tr className="border-t border-[var(--border)]">
                  <td className="p-4 text-sm text-[var(--text-secondary)]">Gone after booking</td>
                  <td className="p-4 text-sm text-[var(--text-primary)] font-medium">Negotiates for you, with you till possession</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* ── Footer CTA ──────────────────────────────────────── */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-20 text-center space-y-6">
        <h2 className="text-3xl sm:text-4xl font-black text-[var(--text-primary)] tracking-tight"
          style={{ fontFamily: 'var(--font-display)' }}>
          Ready to find your right property?
        </h2>
        <p className="text-[var(--text-secondary)] max-w-md mx-auto">
          Takes 60 seconds. No broker calls. No spam. Just the right property for you.
        </p>
        <Link href="/auth/signup"
          className="inline-flex items-center gap-2 px-10 py-4 bg-[var(--primary-strong)] text-white
            text-base font-bold rounded-[var(--radius)] shadow-[var(--shadow-primary)]
            hover:opacity-90 transition-opacity">
          Find My Property <ArrowRight className="w-4 h-4" />
        </Link>
      </section>
    </div>
  );
}
