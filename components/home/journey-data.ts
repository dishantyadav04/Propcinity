export type JourneyStageId = 'choose' | 'finance' | 'book' | 'possession'

export interface JourneyStage {
  id: JourneyStageId
  floorNumber: number
  floorLabel: string
  title: string
  shortSummary: string
  sampleStatus: string
  sampleNextAction: string
  whatYouDo: string
  whatAdvisorDoes: string
  whatYouHave: string
  actionLabel: string
  actionHref?: string
  opensAdvisor?: boolean
}

export const JOURNEY_STAGES: JourneyStage[] = [
  {
    id: 'choose',
    floorNumber: 1,
    floorLabel: 'Ground floor',
    title: 'Choose',
    shortSummary: 'Shortlist Pune apartments against your budget, area, BHK needs, and MahaRERA records.',
    sampleStatus: 'Shortlisted 3 apartments in Baner within ₹1.25 Cr, all MahaRERA registered.',
    sampleNextAction: 'Compare carpet area and all-in cost before scheduling site visits.',
    whatYouDo: 'Set your buyer brief, browse Pune projects with plain fit checks, and compare up to four side by side.',
    whatAdvisorDoes: 'Answers project-specific questions, flags MahaRERA or legal items to check, and coordinates focused site visits without broker spam.',
    whatYouHave: 'A shortlist of verified apartments with carpet area, all-in cost estimates, and honest trade-offs.',
    actionLabel: 'Explore projects',
    actionHref: '/explore',
  },
  {
    id: 'finance',
    floorNumber: 2,
    floorLabel: 'Floor 2',
    title: 'Finance',
    shortSummary: 'Estimate affordability, compare bank APRs with processing fees, and prepare sanction documents.',
    sampleStatus: 'Checked RBI LTV cap, monthly EMI comfort, and lowest APR bank offers.',
    sampleNextAction: 'Submit your loan request with explicit consent and gather income statements.',
    whatYouDo: 'Check borrowing capacity, compare active bank rates sorted by lowest APR, and review the sanction document checklist.',
    whatAdvisorDoes: 'Walks through pre-EMI versus full EMI options, helps line up sanction paperwork, and introduces you to lending desks when you are ready.',
    whatYouHave: 'Clear down-payment math, bank-by-bank APR comparison, and a document readiness plan before you book.',
    actionLabel: 'Open home loans',
    actionHref: '/loans',
  },
  {
    id: 'book',
    floorNumber: 3,
    floorLabel: 'Floor 3',
    title: 'Book',
    shortSummary: 'Negotiate pricing, verify the cost sheet, and confirm allotment terms with advisor support.',
    sampleStatus: 'Reviewing builder cost sheet, parking charges, and payment schedule with your advisor.',
    sampleNextAction: 'Confirm negotiated terms and MahaRERA registration directly before paying the token.',
    whatYouDo: 'Pick your preferred tower and unit, review the draft cost sheet and payment schedule, and complete booking directly with the developer.',
    whatAdvisorDoes: 'Negotiates unit pricing and terms directly with the developer, checks hidden charges on the cost sheet, and guides you through allotment and agreement review.',
    whatYouHave: 'A negotiated cost sheet, signed allotment terms, and registered agreement milestones reviewed alongside one advisor.',
    actionLabel: 'Talk to an advisor',
    opensAdvisor: true,
  },
  {
    id: 'possession',
    floorNumber: 4,
    floorLabel: 'Top floor',
    title: 'Possession',
    shortSummary: 'Stay supported through construction milestones, disbursement requests, and handover checks.',
    sampleStatus: 'Checking builder demand letters against construction stage and preparing handover inspection.',
    sampleNextAction: 'Review occupancy certificate copy and snag checklist with your advisor before key handover.',
    whatYouDo: 'Track demand letters from the developer, coordinate loan disbursements with your bank, and inspect the apartment at handover.',
    whatAdvisorDoes: 'Stays your single point of contact to follow up with the developer on demand notices, documentation queries, and possession handover steps.',
    whatYouHave: 'Advisor backup through every stage until you verify the occupancy certificate and collect your keys.',
    actionLabel: 'Talk to an advisor',
    opensAdvisor: true,
  },
]

export interface LandingFaqItem {
  topic: string
  question: string
  answer: string
}

export const LANDING_FAQS: LandingFaqItem[] = [
  {
    topic: 'Cost',
    question: 'Does Propcinity charge home buyers any brokerage or fee?',
    answer:
      'No. Home buyers pay ₹0 for browsing, brief fit checks, home loan comparison, and advisor support. When you buy a home through Propcinity, the developer pays us a standard channel-partner commission.',
  },
  {
    topic: 'Advisors',
    question: 'When is an advisor assigned, and who gets my phone number?',
    answer:
      'An advisor is assigned only when you request a callback or submit an enquiry. We do not sell your number to broker networks, and we only share your contact details with a specific developer or lender after your explicit consent.',
  },
  {
    topic: 'Loans',
    question: 'Can I compare home loans without affecting my credit score?',
    answer:
      'Yes. Our affordability calculator, EMI estimator, and APR offer comparison run without a credit bureau pull. Bank offers are sorted by lowest APR by default with no paid ranking.',
  },
  {
    topic: 'Booking',
    question: 'Does booking happen online on Propcinity?',
    answer:
      'No. You book and pay directly with the developer. Your Propcinity advisor supports you in person and over calls to negotiate pricing, check the cost sheet, and verify MahaRERA details before you pay any advance.',
  },
  {
    topic: 'Possession',
    question: 'How does Propcinity help after booking until possession?',
    answer:
      'Your advisor remains available for developer follow-ups, milestone demand questions, bank disbursement coordination, and handover preparation. We provide human advisor support rather than automated live construction tracking.',
  },
]
