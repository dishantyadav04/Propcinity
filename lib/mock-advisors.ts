export interface PublicAdvisor {
  id: string
  name: string
  staff_role: 'advisor' | 'senior_advisor' | 'legal_reviewer' | 'finance_consultant'
  photo_url: string | null
  bio: string
  languages: string[]
  cities: string[]
  specialisations: string[]
}

export const STAFF_ROLE_LABELS: Record<PublicAdvisor['staff_role'], string> = {
  advisor: 'Property Advisor',
  senior_advisor: 'Senior Advisor',
  legal_reviewer: 'Licensed Advocate (Legal Reviewer)',
  finance_consultant: 'Home Finance Consultant',
}

/**
 * Fallback advisor roster used on /advisors and Home before live advisors_public rows exist.
 * Contains zero PII (no phone numbers, no email addresses, no auth user ids).
 */
export const MOCK_PUBLIC_ADVISORS: PublicAdvisor[] = [
  {
    id: 'mock-rohan-deshmukh',
    name: 'Rohan Deshmukh',
    staff_role: 'senior_advisor',
    photo_url: null,
    bio: '9 years guiding salaried families across Baner, Balewadi, Wakad, and Hinjewadi on carpet efficiency, DP roads, and builder track records.',
    languages: ['English', 'Marathi', 'Hindi'],
    cities: ['Pune'],
    specialisations: ['flat', 'loan'],
  },
  {
    id: 'mock-sneha-kulkarni',
    name: 'Sneha Kulkarni',
    staff_role: 'advisor',
    photo_url: null,
    bio: 'Specialises in East Pune IT corridors (Kharadi, Viman Nagar, Magarpatta) and long-term end-use and investment trade-offs.',
    languages: ['English', 'Marathi', 'Hindi'],
    cities: ['Pune'],
    specialisations: ['flat', 'investor', 'loan'],
  },
  {
    id: 'mock-amitabh-joshi',
    name: 'Amitabh Joshi',
    staff_role: 'senior_advisor',
    photo_url: null,
    bio: 'Focuses on Kothrud, Bavdhan, NIBM, independent houses, and NA plots for self-funded and multi-generational families.',
    languages: ['English', 'Marathi'],
    cities: ['Pune'],
    specialisations: ['house', 'land', 'cash'],
  },
  {
    id: 'mock-meera-deshpande',
    name: 'Adv. Meera Deshpande',
    staff_role: 'legal_reviewer',
    photo_url: null,
    bio: 'Licensed Pune property advocate reviewing 30-year title chains, MahaRERA filings, PMC/PCMC sanctions, and draft sale agreements.',
    languages: ['English', 'Marathi', 'Hindi'],
    cities: ['Pune'],
    specialisations: ['flat', 'house', 'land'],
  },
]
