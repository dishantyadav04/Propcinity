import Link from 'next/link'

const PLATFORM_TOOLS = [
  {
    name: 'Explore',
    href: '/explore',
    summary: 'Browse Pune residential projects with plain brief fit checks, carpet areas, and MahaRERA status.',
  },
  {
    name: 'Compare',
    href: '/compare',
    summary: 'Place up to four shortlisted projects side by side on all-in pricing, possession dates, and compliance.',
  },
  {
    name: 'Loans',
    href: '/loans',
    summary: 'Check affordability, calculate EMI, and compare bank offers sorted by lowest APR with zero bureau pull.',
  },
  {
    name: 'AI Advisor',
    href: '/advisor',
    summary: 'Ask plain-language questions about Pune projects, MahaRERA records, and home loan costs.',
  },
]

export default function PlatformToolsSection() {
  return (
    <section
      aria-labelledby="platform-tools-heading"
      className="border-b border-[var(--border)] bg-[var(--background)]"
    >
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-4">
            <h2
              id="platform-tools-heading"
              className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Tools you can use right now
            </h2>
            <p className="text-base leading-relaxed text-[var(--text-secondary)]">
              Every tool works before you sign up or speak with anyone.
            </p>
          </div>

          <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)] lg:col-span-8">
            {PLATFORM_TOOLS.map((tool) => (
              <li
                key={tool.name}
                className="flex flex-col justify-between gap-2 py-5 sm:flex-row sm:items-baseline sm:gap-6"
              >
                <div className="space-y-1">
                  <h3
                    className="text-lg font-bold text-[var(--text-primary)]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    <Link
                      href={tool.href}
                      className="underline-offset-4 hover:text-[var(--primary-strong)] hover:underline"
                    >
                      {tool.name}
                    </Link>
                  </h3>
                  <p className="max-w-[58ch] text-sm leading-relaxed text-[var(--text-secondary)]">
                    {tool.summary}
                  </p>
                </div>
                <Link
                  href={tool.href}
                  className="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-[var(--primary-strong)] underline underline-offset-4 hover:text-[var(--primary-hover)]"
                >
                  Open {tool.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
