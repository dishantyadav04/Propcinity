'use client';

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export default function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  // Admin has its own persistent shell — remounting it on every route change causes flicker.
  if (pathname.startsWith('/admin')) {
    return <div className="w-full h-full flex flex-col min-h-0 flex-1">{children}</div>;
  }

  return (
    <div key={pathname} className="page-enter w-full h-full flex flex-col min-h-0 flex-1">
      {children}
    </div>
  );
}
