const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://propcinity.in'

export async function GET() {
  const body = `# Propcinity Consulting

> Propcinity is a Pune home-buying consulting platform. Instead of endless listing grids, buyers build a decision profile, receive a curated shortlist of 5 to 10 projects with transparent fit reasons and watch-outs, compare finalists in a Decision Room, and work with a dedicated human advisor through one shared case file from first search to handover. Free for buyers. Same advice whichever project you pick.

## Consulting principles
- Free for buyers: buyers pay zero brokerage or advisory fees.
- Unbiased scoring: commercial incentives are never an input to project rankings, locality scores, or advisor matching.
- Locality intelligence: every indicator displays its source and last-updated date; any unresolved red risk flag caps the locality score at 60; no demographic, caste, religion, or community inputs.
- Ranges, not promises: future outlooks are Low / Base / High ranges with stated assumptions, never guaranteed returns.
- Advocate-signed verification: AI never gives legal or tax advice; pre-booking verification summaries are reviewed and signed off by a human licensed advocate.
- Supported journeys: loan buyers and cash buyers across flats, independent houses, and land in Pune, Maharashtra.

## Key pages
- [Home](${BASE_URL}/): Consulting overview and Pune locality intelligence preview.
- [How it works](${BASE_URL}/how-it-works): The end-to-end consulting workflow from profile to handover.
- [Services](${BASE_URL}/services): Advisory scope for flats, independent houses, and land.
- [Trust Charter](${BASE_URL}/trust): Independence rules, scoring transparency, and verification gates.
- [Calculators](${BASE_URL}/tools): Budget readiness, EMI stress-test, and total cost of ownership tools.
- [Guides](${BASE_URL}/guides): Plain-language Pune homebuyer handbooks.
- [Advisors](${BASE_URL}/advisors): Meet the Pune advisors and licensed legal reviewers.
- [FAQ](${BASE_URL}/faq): Common questions about Propcinity Consulting.

## Sitemap
${BASE_URL}/sitemap.xml
`

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
    },
  })
}
