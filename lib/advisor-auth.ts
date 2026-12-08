import { redirect } from 'next/navigation'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import type { StaffRole } from '@/types/advisor'

export interface AdvisorSession {
  userId: string
  advisorId: string
  name: string
  staffRole: StaffRole
}

export async function getAdvisorSession(): Promise<AdvisorSession | null> {
  const supabase = await createServerSupabaseClient()
  if (!supabase) return null

  // getUser() validates the JWT with Supabase; never trust getSession() for authorization.
  let user = null
  try {
    const { data } = await supabase.auth.getUser()
    user = data.user
  } catch {
    return null
  }
  if (!user || user.app_metadata?.role !== 'advisor') return null

  const { data: advisor } = await supabase
    .from('advisors')
    .select('id, name, staff_role, is_active')
    .eq('user_id', user.id)
    .maybeSingle()

  if (!advisor || !advisor.is_active) return null
  return {
    userId: user.id,
    advisorId: advisor.id,
    name: advisor.name,
    staffRole: advisor.staff_role as StaffRole,
  }
}

export async function requireAdvisor(): Promise<AdvisorSession> {
  const session = await getAdvisorSession()
  if (!session) redirect('/advisor/login')
  return session
}

export async function requireStaffRole(...roles: StaffRole[]): Promise<AdvisorSession> {
  const session = await requireAdvisor()
  if (!roles.includes(session.staffRole)) redirect('/advisor?denied=1')
  return session
}
