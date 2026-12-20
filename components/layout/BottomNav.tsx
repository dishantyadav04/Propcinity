'use client';

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Compass, MessageSquareText, GitCompareArrows } from "lucide-react";
import { cn } from "@/lib/utils";
import { useGuestMode } from "@/hooks/useGuestMode";
import { GUEST_AI_CHAT_HREF } from "@/lib/auth-links";

const GUEST_NAV_ITEMS = [
  { label: 'Home', href: '/', icon: Home },
  { label: 'Explore', href: '/explore', icon: Compass },
  { label: 'AI Chat', href: GUEST_AI_CHAT_HREF, icon: MessageSquareText },
  { label: 'Compare', href: '/compare', icon: GitCompareArrows },
];

const USER_NAV_ITEMS = [
  { label: 'Dashboard', href: '/dashboard', icon: Home },
  { label: 'Explore', href: '/explore', icon: Compass },
  { label: 'AI Chat', href: '/ai-chat', icon: MessageSquareText },
  { label: 'Compare', href: '/compare', icon: GitCompareArrows },
];

export default function BottomNav() {
  const pathname = usePathname();
  const { isGuest: isGuestRaw, isChecking } = useGuestMode();
  const isGuest = !isChecking && isGuestRaw;
  if (
    pathname.startsWith('/admin') ||
    pathname.startsWith('/auth') ||
    pathname === '/' ||
    pathname === '/onboarding' ||
    pathname === '/privacy-policy' ||
    pathname === '/terms-and-conditions' ||
    pathname === '/cookies'
  ) return null;

  const resolvedItems = isGuest ? GUEST_NAV_ITEMS : USER_NAV_ITEMS;

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--border)] bg-[var(--surface)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
    >
      <div className="grid h-16 grid-cols-4 px-2">
        {resolvedItems.map((item) => {
          // Hrefs may carry a query string (guest AI Chat); compare only the path.
          const itemPath = item.href.split('?')[0];
          const isActive = pathname === itemPath || pathname.startsWith(`${itemPath}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                "relative flex min-h-11 flex-col items-center justify-center gap-1 px-2 py-1.5 transition-colors duration-150",
                isActive
                  ? "text-[var(--primary-strong)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              )}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-4 right-4 h-0.5 bg-[var(--primary)]"
                />
              )}
              <item.icon className="h-5 w-5" aria-hidden="true" />
              <span className="text-xs font-semibold leading-none">
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
