import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import BuyerCaseClient from '@/components/case/BuyerCaseClient'

export const metadata: Metadata = {
  title: 'My Case File | Propcinity',
  description: 'Your shared Pune home-buying consulting case file, advisor chat, visits, and legal verification.',
  robots: { index: false, follow: false },
}

export default async function BuyerCasePage() {
  const supabase = await createServerSupabaseClient()
  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      redirect('/auth/signin?next=/case')
    }
  }

  return <BuyerCaseClient />
}
