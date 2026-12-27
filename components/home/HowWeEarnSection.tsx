export default function HowWeEarnSection() {
  return (
    <section
      aria-labelledby="how-we-earn-heading"
      className="bg-[var(--surface-dark)] text-[var(--text-inverse)]"
    >
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="space-y-3 lg:col-span-5">
            <h2
              id="how-we-earn-heading"
              className="text-3xl font-bold tracking-tight text-white sm:text-4xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Buyers pay ₹0. Builders pay us.
            </h2>
            <p className="text-base leading-relaxed text-[#C2BDB2]">
              We are a registered channel partner in Pune. When you complete a purchase through Propcinity, the developer pays our standard commission. You pay nothing to use the tools or work with an advisor.
            </p>
          </div>

          <dl className="grid grid-cols-1 gap-8 border-t border-white/15 pt-6 sm:grid-cols-2 lg:col-span-7 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
            <div className="space-y-2">
              <dt className="text-base font-bold text-white">How projects are ordered</dt>
              <dd className="text-sm leading-relaxed text-[#C2BDB2]">
                When you set a brief, recommended ordering uses your budget, preferred areas, BHK needs, possession target, and public MahaRERA records. You can also sort directly by price, price per sq ft, or possession date. Commission never influences project order.
              </dd>
            </div>
            <div className="space-y-2">
              <dt className="text-base font-bold text-white">How bank offers are ordered</dt>
              <dd className="text-sm leading-relaxed text-[#C2BDB2]">
                Home loan offers are read from verified rate sheets in our database and sorted by lowest APR (including processing fees) by default. Lenders cannot pay to rank higher, and unmatched lenders are named with the exact reason.
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  )
}
