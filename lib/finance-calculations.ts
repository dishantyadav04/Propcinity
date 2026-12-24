export function calculateEMI(
  principal: number,
  annualRatePercent: number,
  tenureMonths: number
): number {
  const n = Math.round(tenureMonths)
  if (!(principal > 0) || !(n > 0)) return 0

  const r = annualRatePercent / 12 / 100
  if (r <= 0) return Math.round(principal / n) // 0% interest loan

  const f = Math.pow(1 + r, n)
  return Math.round((principal * r * f) / (f - 1))
}

export function calculateTotalInterest(
  principal: number,
  annualRatePercent: number,
  tenureMonths: number
): number {
  const emi = calculateEMI(principal, annualRatePercent, tenureMonths)
  return Math.round(emi * tenureMonths - principal)
}

export function formatINR(amount: number): string {
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(2)} Cr`
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(2)} L`
  return `₹${amount.toLocaleString('en-IN')}`
}

/** Formats a positive rupee integer with Indian commas (e.g. 5000000 -> "50,00,000"). */
export function formatIndianNumber(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return ''
  return Math.round(amount).toLocaleString('en-IN')
}
