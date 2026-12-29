'use client';

import Link from "next/link";
import { usePathname, useSelectedLayoutSegment } from "next/navigation";
import { useEffect, useState } from "react";
import { Compass, Bookmark, GitCompareArrows, Landmark, MessageSquareText } from "lucide-react";
import { cn } from "@/lib/utils";
import { storage, STORAGE_KEYS } from "@/lib/storage";

export default function BottomNav() {
  const pathname = usePathname();
  const topSegment = useSelectedLayoutSegment();
  const [shortlistCount, setShortlistCount] = useState(0);
  const [compareCount, setCompareCount] = useState(0);

  useEffect(() => {
    const syncCounts = () => {
      const curated = storage.get<string[]>(STORAGE_KEYS.CURATED_IDS, []);
      const saved = storage.get<string[]>(STORAGE_KEYS.SAVED_IDS, []);
      setShortlistCount(new Set([...curated, ...saved]).size);
      const cmp = storage.get<unknown[]>(STORAGE_KEYS.COMPARE_ITEMS, []);
      setCompareCount(Array.isArray(cmp) ? cmp.length : 0);
    };
    syncCounts();
    window.addEventListener('curatedUpdated', syncCounts);
    window.addEventListener('compareUpdated', syncCounts);
    window.addEventListener('storage', syncCounts);
    return () => {
      window.removeEventListener('curatedUpdated', syncCounts);
      window.removeEventListener('compareUpdated', syncCounts);
      window.removeEventListener('storage', syncCounts);
    };
  }, [pathname]);

  const isProjectDetail = /^\/projects\/[^/]+$/.test(pathname);

  if (
    topSegment === 'admin' ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/auth') ||
    pathname === '/onboarding' ||
    pathname === '/brief' ||
    pathname === '/privacy-policy' ||
    pathname === '/terms-and-conditions' ||
    pathname === '/cookies' ||
    isProjectDetail
  ) return null;

  const navItems = [
    { label: 'Explore', href: '/explore', matchPaths: ['/explore'], icon: Compass, badge: 0 },
    { label: 'Shortlist', href: '/shortlist', matchPaths: ['/shortlist', '/dashboard', '/saved'], icon: Bookmark, badge: shortlistCount },
    { label: 'Compare', href: '/compare', matchPaths: ['/compare'], icon: GitCompareArrows, badge: compareCount },
    { label: 'Loans', href: '/loans', matchPaths: ['/loans'], icon: Landmark, badge: 0 },
    { label: 'Advisor', href: '/ai-chat', matchPaths: ['/ai-chat', '/advisor'], icon: MessageSquareText, badge: 0 },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--border)] bg-[var(--surface)] pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className="grid h-16 grid-cols-5 px-1">
        {navItems.map((item) => {
          const isActive = item.matchPaths.some((p) => pathname === p || pathname.startsWith(`${p}/`));
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                "relative flex min-h-11 flex-col items-center justify-center gap-1 px-1 py-1.5 transition-colors duration-150",
                isActive
                  ? "text-[var(--primary-strong)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              )}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-2.5 right-2.5 h-0.5 bg-[var(--primary)]"
                />
              )}
              <span className="relative inline-flex">
                <item.icon className="h-5 w-5" aria-hidden="true" />
                {item.badge > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -right-2.5 -top-1.5 inline-flex min-w-4 items-center justify-center rounded-full bg-[var(--primary-strong)] px-1 font-mono text-[10px] font-bold leading-4 text-white"
                  >
                    {item.badge > 9 ? '9+' : item.badge}
                  </span>
                )}
              </span>
              <span className="text-[11px] font-semibold leading-none">
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
