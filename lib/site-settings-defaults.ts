import { FINANCE_DEFAULTS, type CreditBand } from '@/lib/finance-engine'

export interface SiteContactSettings {
  generalEmail: string
  contactEmail: string
  privacyEmail: string
  legalEmail: string
  grievanceEmail: string
  phone: string
  address: string
  socialLinks: {
    instagram: string
    linkedin: string
    youtube: string
    x: string
  }
}

export interface SiteLoanRules {
  foirByBand: Record<CreditBand, number>
  defaultWomanConcessionPct: number
}

export interface SiteFaqItem {
  question: string
  answer: string
}

export interface SiteDocChecklistItem {
  id: string
  group: string
  label: string
}

export interface SiteLoanDocChecklist {
  baseKyc: SiteDocChecklistItem[]
  salaried: SiteDocChecklistItem[]
  selfEmployed: SiteDocChecklistItem[]
  propertyUc: SiteDocChecklistItem[]
  propertyRtm: SiteDocChecklistItem[]
}

export interface SiteLegalPages {
  aboutHtml: string
  termsHtml: string
  privacyHtml: string
  cookiesHtml: string
}

export interface SiteSettings {
  contact: SiteContactSettings
  loanRules: SiteLoanRules
  generalFaqs: SiteFaqItem[]
  loanFaqs: SiteFaqItem[]
  loanDocChecklist: SiteLoanDocChecklist
  legalPages: SiteLegalPages
}

export const DEFAULT_CONTACT_SETTINGS: SiteContactSettings = {
  generalEmail: 'hello@propcinity.in',
  contactEmail: 'contact@propcinity.in',
  privacyEmail: 'privacy@propcinity.in',
  legalEmail: 'legal@propcinity.in',
  grievanceEmail: 'grievance@propcinity.in',
  phone: '',
  address: 'Pune, Maharashtra',
  socialLinks: {
    instagram: '',
    linkedin: '',
    youtube: '',
    x: '',
  },
}

export const DEFAULT_LOAN_RULES: SiteLoanRules = {
  foirByBand: { ...FINANCE_DEFAULTS.foirByBand },
  defaultWomanConcessionPct: 0.05,
}

export const DEFAULT_GENERAL_FAQS: SiteFaqItem[] = [
  {
    question: 'Is Propcinity really free for buyers?',
    answer:
      'Yes. Propcinity charges buyers nothing. We are compensated by the developer when a purchase is completed through our platform, fully disclosed in our Terms & Conditions.',
  },
  {
    question: 'Is Propcinity a broker?',
    answer:
      'Propcinity operates as a real estate channel partner. We negotiate with developers directly on your behalf for pricing, terms, and unit selection throughout your property search and purchase process.',
  },
  {
    question: 'How is Propcinity different from sites like 99acres or Housing.com?',
    answer:
      'Most property portals show hundreds of listings and share your number with multiple brokers. Propcinity checks projects against your brief with plain facts, lets you plan your home loan, and assigns one dedicated advisor to support you from shortlist through booking and possession.',
  },
  {
    question: 'How do fit checks and project ordering work?',
    answer:
      'When you set a buyer brief, each project displays plain factual checks against your budget, preferred area, BHK needs, possession target, and MahaRERA status. Projects are ordered for your brief and compliance records—never by developer commission or paid placement.',
  },
  {
    question: 'Does Propcinity verify RERA registration?',
    answer:
      "Yes. We display RERA registration numbers for projects where available, sourced from MahaRERA's public portal. We recommend every buyer verify a project's RERA status directly on the MahaRERA portal before paying any advance.",
  },
  {
    question: 'Which cities does Propcinity cover?',
    answer: 'Propcinity currently operates in Pune, Maharashtra, with plans to expand to additional cities.',
  },
  {
    question: "How does Propcinity's AI assistant work?",
    answer:
      "Propcinity's AI assistant answers questions about specific properties using RERA data and publicly available project details, in plain language, instead of requiring you to dig through brochures.",
  },
  {
    question: 'Will Propcinity negotiate the price for me?',
    answer:
      'Yes. As your channel partner, Propcinity negotiates directly with the developer on pricing, terms, and unit selection on your behalf, at no cost to you.',
  },
  {
    question: 'How do I contact Propcinity?',
    answer: 'Email us at hello@propcinity.in or visit our Contact page.',
  },
]

export const DEFAULT_LOAN_FAQS: SiteFaqItem[] = [
  {
    question: 'How do banks decide the maximum home loan I can get?',
    answer:
      'Banks apply the lower of two limits: the RBI Loan-to-Value (LTV) cap on the property price (90% up to Rs 30L, 80% up to Rs 75L, 75% above Rs 75L) and the loan amount supported by your monthly income after existing EMIs (FOIR limit) within your age maturity cap.',
  },
  {
    question: 'Does using this Loan Advisor affect my CIBIL score?',
    answer:
      'No. Every eligibility check, bank comparison, and balance transfer calculation runs without a bureau pull. Your financial inputs stay on your device unless you explicitly opt in to share a summary or submit an application.',
  },
  {
    question: 'Why does MahaRERA status matter before choosing a bank?',
    answer:
      'Banks verify MahaRERA registration, expiry dates, commencement or occupancy certificates, and litigation before sanction. Even with strong income and CIBIL, an expired or unregistered RERA project can delay or block loan disbursement.',
  },
  {
    question: 'Is there a penalty for prepaying or transferring a floating-rate home loan?',
    answer:
      'Under RBI guidelines, banks and HFCs cannot charge prepayment or foreclosure penalties on floating-rate individual home loans. Balance transfer costs are primarily new lender processing fees and state MODT/legal charges.',
  },
]

export const DEFAULT_LOAN_DOC_CHECKLIST: SiteLoanDocChecklist = {
  baseKyc: [
    { id: 'kyc_photo_addr', group: 'Identity & KYC', label: 'Government photo ID & current address proof (shared directly with lender)' },
    { id: 'photos_addr', group: 'Identity & KYC', label: 'Passport photos & current address proof' },
  ],
  salaried: [
    { id: 'salary_slips', group: 'Income & Banking', label: 'Last 3 months salary slips' },
    { id: 'form16_itr', group: 'Income & Banking', label: 'Latest Form 16 & last 2 years ITR' },
    { id: 'bank_stmt_6m', group: 'Income & Banking', label: 'Last 6 months salary account statements' },
  ],
  selfEmployed: [
    { id: 'gst_biz', group: 'Business & Income', label: 'GST / Shop Act / 3+ yr business continuity proof' },
    { id: 'itr_ca_3y', group: 'Business & Income', label: 'Last 3 years ITR + CA-certified P&L & Balance Sheet' },
    { id: 'bank_stmt_12m', group: 'Business & Income', label: 'Last 12 months personal & business bank statements' },
  ],
  propertyUc: [
    { id: 'allotment', group: 'Property & MahaRERA', label: 'Allotment letter / Draft Agreement to Sale & payment schedule' },
    { id: 'rera_cc', group: 'Property & MahaRERA', label: 'MahaRERA registration number, Commencement Certificate (CC) & Builder NOC' },
  ],
  propertyRtm: [
    { id: 'sale_deed', group: 'Property & MahaRERA', label: 'Agreement to Sale / Chain of Title deeds' },
    { id: 'oc_society', group: 'Property & MahaRERA', label: 'Occupancy Certificate (OC) & Society / Builder NOC' },
  ],
}

export const DEFAULT_LEGAL_PAGES: SiteLegalPages = {
  aboutHtml: `<h2>From shortlist to keys, with one advisor beside you.</h2>
<p>Propcinity is an advisor-led home buying platform for Pune. We help homebuyers choose an apartment, arrange a home loan, book with the developer, and reach possession—with one dedicated advisor alongside.</p>
<p>Most property portals make money by selling your phone number to multiple brokers. We do the opposite. You browse Pune projects with plain factual checks against your budget, preferred area, BHK needs, possession timeline, and MahaRERA status, plan your loan privately, and request one advisor when you are ready to visit or negotiate.</p>
<h2>Why we're free for buyers</h2>
<p>Propcinity is compensated by the developer when a purchase is completed through our platform, never by you. We disclose this openly because it is the only honest way to explain how a ₹0-for-buyers service operates. Project ordering never uses commission.</p>
<h2>How brief fit checks work</h2>
<p>When you set a buyer brief, every project shows straightforward checks against the preferences you entered—whether it fits, does not fit, or whether a detail is not listed—alongside MahaRERA status and litigation notes. We never invent ratings or hide missing data.</p>
<h2>RERA verification</h2>
<p>We display RERA registration status for projects where available, sourced from MahaRERA's public portal. We recommend every buyer independently verify a project's RERA status on the MahaRERA portal before paying any advance.</p>
<h2>Where we operate</h2>
<p>Propcinity currently covers Pune, Maharashtra, with plans to expand to additional cities as our advisor-led process scales.</p>
<h2>Get in touch</h2>
<p>Questions, partnership inquiries, or feedback: contact us at hello@propcinity.in.</p>`,

  termsHtml: `<h2>1. Who we are</h2>
<p>Propcinity ("Company", "we", "us", "our") is a buyer-side real estate intelligence platform operated from Pune, Maharashtra, India. Our website is propcinity.in.</p>
<p>By accessing or using Propcinity, you agree to be bound by these Terms &amp; Conditions. If you do not agree, please discontinue use of the platform immediately.</p>
<h2>2. Eligibility</h2>
<p>You must be at least 18 years of age and legally capable of entering into contracts under Indian law to use Propcinity. You must provide accurate, complete, and current information when registering.</p>
<h2>3. Nature of our service</h2>
<p>Propcinity is a real estate channel partner platform. We curate residential projects in Pune, use AI to match properties to your stated preferences, and negotiate directly with RERA-registered developers at zero cost to buyers. All property data is sourced from developers or public sources; you must independently verify all information before making any purchase decision.</p>
<h2>4. Zero brokerage commitment</h2>
<p>Buyers pay zero brokerage, consultation fee, or advisory fee through Propcinity. We earn a referral commission from the developer when a transaction is completed through our platform. Email hello@propcinity.in if you have questions.</p>
<h2>5. Lead submission and developer contact</h2>
<p>When you submit an enquiry for a project, you consent to Propcinity sharing your name, phone number, and email with that developer. You may request removal by emailing hello@propcinity.in.</p>
<h2>6. AI recommendations and brief fit checks</h2>
<p>Brief fit checks and recommended project ordering are informational tools based on your stated preferences and public RERA/project data. They are not legal, structural, or financial advice, nor a guarantee of any outcome.</p>
<h2>7. RERA and legal compliance</h2>
<p>We display RERA numbers sourced from MahaRERA where available. Verify RERA status directly on the MahaRERA portal before paying any advance.</p>
<h2>8. User conduct &amp; Intellectual property</h2>
<p>You agree not to scrape, reverse-engineer, submit false enquiries, or misuse the platform. All platform content and software are owned by Propcinity or licensed to us.</p>
<h2>9. Limitation of liability &amp; Governing law</h2>
<p>To the maximum extent permitted by law, Propcinity's maximum aggregate liability shall not exceed Rs 5,000. These Terms are governed by the laws of India, with exclusive jurisdiction in Pune, Maharashtra.</p>
<h2>10. Contact</h2>
<p>Questions about these Terms: legal@propcinity.in (response within 3 business days). Propcinity, Pune, Maharashtra, India.</p>`,

  privacyHtml: `<h2>1. Who we are</h2>
<p>Propcinity ("we", "us", "our", or "Data Fiduciary" under India's Digital Personal Data Protection Act, 2023) is a buyer-side real estate intelligence platform operated from Pune, Maharashtra, India. For data-related queries, email privacy@propcinity.in.</p>
<h2>2. Scope &amp; Consent notice (Section 6 DPDPA)</h2>
<p>This Privacy Policy applies to personal data collected on propcinity.in. We collect identity and contact data when you register or submit an enquiry, property preference data (stored locally first), analytics data only with your cookie consent, and optional opt-in finance summaries.</p>
<p>Finance inputs (income, existing EMIs, savings, age, employment, credit score band) stay on your device by default and are cleared from this device when you sign out. If you sign in and explicitly tick &ldquo;Save my finance details to my account&rdquo;, we store them in your private account profile with owner-only access (no admin or builder can read them in the app). Unchecking that option or deleting your account deletes that stored record immediately. Exact income, savings, and EMI numbers are never sent with advisor or builder leads.</p>
<p>We do NOT collect Aadhaar, PAN, passport numbers, card numbers, bank account details, or real-time GPS location.</p>
<h2>3. Legal basis &amp; Data sharing</h2>
<p>We process data strictly under DPDPA 2023 Consent (Section 6), Voluntarily Provided Data for a Specified Purpose (Section 7(a)), and Legal Obligation. We share enquiry details only with the developer or lender you choose and contractually bound infrastructure processors (Supabase, Cloudflare R2, OpenAI, Sentry, PostHog, Upstash, Resend). We never sell your personal data.</p>
<h2>4. Data retention &amp; security</h2>
<p>We retain personal data only as long as necessary (account data up to 90 days post-deletion, enquiry records 3 years, AI chats 30 days, contact messages 12 months) and protect it with TLS 1.2+, AES-256 encryption at rest, and role-based access control.</p>
<h2>5. Your rights &amp; Grievance Officer</h2>
<p>You have the right to access, correction, erasure, grievance redressal, nomination, and withdrawal of consent under Sections 11–14 of DPDPA 2023. Email privacy@propcinity.in.</p>
<p>Grievance Officer: Dishant Shamjeet Yadav · Email: grievance@propcinity.in · Address: Pimpri Chinchwad, Pune, Maharashtra · Response time: within 30 days.</p>`,

  cookiesHtml: `<h2>1. What this policy covers</h2>
<p>This Cookie Policy explains how Propcinity uses cookies and local storage on propcinity.in and how you can control them under India's DPDPA 2023.</p>
<h2>2. Cookie categories we use</h2>
<ul>
<li><strong>Strictly Necessary</strong>: Always active for authentication (Supabase session cookies), security, onboarding state, and storing your cookie consent choice.</li>
<li><strong>Analytics (consent required)</strong>: PostHog aggregate usage metrics with IP anonymisation, set only if you opt in.</li>
<li><strong>Functional (consent required)</strong>: Local storage for AI assistant conversation context and saved preference drafts.</li>
</ul>
<p>We do NOT use advertising or retargeting cookies or third-party ad pixels.</p>
<h2>3. Managing preferences</h2>
<p>Update or withdraw consent any time via "Cookie Preferences" in the footer of any page. For questions, email privacy@propcinity.in.</p>`,
}

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  contact: DEFAULT_CONTACT_SETTINGS,
  loanRules: DEFAULT_LOAN_RULES,
  generalFaqs: DEFAULT_GENERAL_FAQS,
  loanFaqs: DEFAULT_LOAN_FAQS,
  loanDocChecklist: DEFAULT_LOAN_DOC_CHECKLIST,
  legalPages: DEFAULT_LEGAL_PAGES,
}
