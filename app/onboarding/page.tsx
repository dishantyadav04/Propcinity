import { createServerSupabaseClient } from '@/lib/supabase-server'
import { redirect } from 'next/navigation'
import UserIntentForm from "@/components/onboarding/UserIntentForm";

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const params = await searchParams
  const isRetake = params.step !== undefined

  // Guests can now build their buyer brief locally before signing up.
  // Signed-in users who already completed onboarding (and aren't retaking) go to /shortlist.
  const supabase = await createServerSupabaseClient()
  if (supabase && !isRetake) {
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      const [{ data: intent }, { data: profile }] = await Promise.all([
        supabase.from('user_intents').select('id').eq('user_id', user.id).maybeSingle(),
        supabase.from('user_profiles').select('onboarding_complete').eq('id', user.id).maybeSingle(),
      ])
      if (intent && profile?.onboarding_complete) {
        redirect('/shortlist')
      }
    }
  }

  return (
    <div className="min-h-screen bg-[var(--background)] architectural-grid md:-mt-16">
      <UserIntentForm />
    </div>
  );
}
