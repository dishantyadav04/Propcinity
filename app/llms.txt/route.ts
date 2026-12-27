const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://propcinity.in'

export async function GET() {
  const body = `# Propcinity

> Propcinity is an advisor-led home buying platform for Pune, India. We help homebuyers choose an apartment, arrange a home loan, book with the developer, and reach possession — with one dedicated advisor alongside. Buyers pay ₹0; developers pay standard channel-partner commission when a purchase completes.

## Key facts
- Zero brokerage for buyers — Propcinity is compensated by developers, never by homebuyers.
- Plain brief fit checks compare each project against your stated budget, preferred area, BHK needs, possession window, and MahaRERA status.
- Every listed project displays MahaRERA registration status and litigation disclosures where available.
- One dedicated advisor supports buyers from shortlist and loan planning through booking and possession.
- Operating market: Pune, Maharashtra, India.

## Key pages
- [Homepage](${BASE_URL}/): Overview of the four home-buying stages and advisor model.
- [Explore](${BASE_URL}/explore): Browse Pune residential projects with plain brief fit checks and MahaRERA details.
- [Compare](${BASE_URL}/compare): Side-by-side comparison of shortlisted properties.
- [Loans](${BASE_URL}/loans): Home loan hub with [Affordability Calculator](${BASE_URL}/loans/affordability), [EMI Calculator](${BASE_URL}/loans/emi-calculator), [Bank Comparison](${BASE_URL}/loans/compare), and [Guides](${BASE_URL}/loans/guides).
- [AI Advisor](${BASE_URL}/advisor): Plain-language answers about Pune projects, RERA records, and home loan costs.
- [Blog](${BASE_URL}/blogs): Guides and neighborhood insights for Pune homebuyers.
- [About](${BASE_URL}/about): How the advisor-led model works.
- [FAQ](${BASE_URL}/faq): Common questions about cost, advisors, loans, booking, and possession.
- [Contact](${BASE_URL}/contact): Get in touch with the Propcinity team.

## Sitemap
${BASE_URL}/sitemap.xml
`

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
    },
  })
}
