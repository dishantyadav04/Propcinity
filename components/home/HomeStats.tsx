'use client';

import { useEffect, useState } from 'react';
import { Building2, TrendingUp } from 'lucide-react';
import FadeIn from '@/components/ui/FadeIn';

/**
 * The homepage is a server component; only the project count needs the client.
 * One shared promise keeps the desktop and mobile stats from double-fetching.
 */
let countPromise: Promise<number> | null = null;

function fetchProjectCount(): Promise<number> {
  if (!countPromise) {
    countPromise = fetch('/api/projects/count')
      .then(res => res.json())
      .then(data => (typeof data?.count === 'number' ? data.count : 0))
      .catch(() => 0);
  }
  return countPromise;
}

function useProjectCount(): number | null {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    fetchProjectCount().then(value => {
      if (alive) setCount(value);
    });
    return () => {
      alive = false;
    };
  }, []);

  return count;
}

function StatCard({ icon: Icon, value, label, delay }: {
  icon: React.ComponentType<{ className?: string }>;
  value: string; label: string; delay: number;
}) {
  return (
    <FadeIn
      delay={delay}
      className="flex items-center gap-3 bg-white/90 backdrop-blur-md
        border border-[var(--border)] rounded-[var(--radius-sm)] px-4 py-3
        shadow-[var(--shadow-md)]"
    >
      <div className="w-11 h-11 sm:w-12 sm:h-12 bg-[var(--primary-light)] rounded-[var(--radius-xs)]
        flex items-center justify-center flex-shrink-0">
        <Icon className="w-5 h-5 sm:w-6 sm:h-6 text-[var(--primary)]" />
      </div>
      <div>
        <p className="text-xl sm:text-2xl lg:text-3xl font-black text-[var(--text-primary)] leading-none"
          style={{ fontFamily: 'var(--font-display)' }}>{value}</p>
        <p className="text-xs text-[var(--text-muted)] font-bold mt-1 uppercase tracking-tight">{label}</p>
      </div>
    </FadeIn>
  );
}

/** Floating stat cards in the hero, desktop only. */
export function DesktopStats() {
  const projectCount = useProjectCount();

  return (
    <div className="hidden lg:flex flex-col gap-3 absolute right-0 top-1/2 -translate-y-1/2">
      {projectCount !== 0 && (
        <StatCard
          icon={Building2}
          value={projectCount === null ? '—' : `${projectCount}+`}
          label="Projects with Match %"
          delay={0.5}
        />
      )}
      <StatCard icon={TrendingUp} value="₹0" label="Brokerage for buyers" delay={0.6} />
    </div>
  );
}

/** The same stats as a mobile band under the hero. */
export function MobileStats() {
  const projectCount = useProjectCount();

  const stats = [
    ...(projectCount !== 0
      ? [{ icon: Building2, value: projectCount === null ? '—' : `${projectCount}+`, label: 'Projects with Match %' }]
      : []),
    { icon: TrendingUp, value: '₹0', label: 'Brokerage for buyers' },
  ];

  return (
    <section className="lg:hidden border-y border-[var(--border)] bg-white shadow-sm">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8
        grid grid-cols-2 gap-y-8 gap-x-6">
        {stats.map(stat => (
          <div key={stat.label} className="text-center space-y-1">
            <div className="mx-auto w-9 h-9 bg-[var(--primary-light)] rounded-full flex items-center justify-center mb-1">
              <stat.icon className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
            </div>
            <p className="text-3xl sm:text-4xl lg:text-5xl font-black text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}>{stat.value}</p>
            <p className="text-xs text-[var(--text-muted)] font-bold uppercase tracking-widest">
              {stat.label}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
