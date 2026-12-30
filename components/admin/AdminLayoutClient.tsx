'use client'

import { useState } from 'react'
import { usePathname, useSelectedLayoutSegment } from 'next/navigation'
import Sidebar from '@/components/admin/Sidebar'
import AdminHeader from '@/components/admin/AdminHeader'
import { ConfirmProvider } from '@/components/admin/ui/ConfirmDialog'
import { BreadcrumbLabelProvider } from '@/components/admin/BreadcrumbLabel'
import CommandPalette from '@/components/admin/CommandPalette'
import ThemeToggle from '@/components/theme/ThemeToggle'

export default function AdminLayoutClient({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const segment = useSelectedLayoutSegment()
  const [sidebarOpen, setSidebarOpen] = useState(false)

  // The login page must not mount Sidebar/AdminHeader: they poll authed APIs,
  // get 401, and bounce back to login in a loop.
  if (
    segment === 'login' ||
    pathname === '/login' ||
    pathname.startsWith('/login/') ||
    pathname === '/admin/login' ||
    pathname.startsWith('/admin/login/')
  ) {
    return (
      <>
        <div className="fixed right-4 top-4 z-50 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)]">
          <ThemeToggle />
        </div>
        {children}
      </>
    )
  }

  return (
    <ConfirmProvider>
      <BreadcrumbLabelProvider>
        <div className="flex flex-col md:flex-row md:h-dvh md:overflow-hidden bg-[var(--background)]">
          <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
          <div className="flex flex-col flex-1 min-w-0">
            <AdminHeader onToggleSidebar={() => setSidebarOpen(v => !v)} />
            <main className="flex-1 md:overflow-y-auto md:overscroll-contain">
              <div className="p-4 sm:p-6 lg:p-8 pb-24 sm:pb-8">
                {children}
              </div>
            </main>
          </div>
          <CommandPalette />
        </div>
      </BreadcrumbLabelProvider>
    </ConfirmProvider>
  )
}
